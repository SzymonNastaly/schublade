import ApplicationBindings
import LibraryPresentation

/// What a request to delete the selected document leads to.
public enum DocumentDeletionStep: Equatable, Sendable {
	/// The token deletes, so Schublade asks before it deletes the document.
	case confirm([DocumentIdentifier])
	/// The token cannot delete, which Schublade says before anything is sent.
	case explainTokenCannotDelete

	/// The step for the selected document, or `nil` while nothing is selected.
	public static func resolve(
		selection: [DocumentIdentifier],
		archive: ArchiveConnection?
	) -> DocumentDeletionStep? {
		guard !selection.isEmpty else {
			return nil
		}
		return archive?.permitsDeletion == true ? .confirm(selection) : .explainTokenCannotDelete
	}
}

public extension ArchiveConnection {
	/// Whether the copy's token may delete documents: an app token that sees the whole archive.
	var permitsDeletion: Bool {
		guard case let .configured(_, _, _, _, _, deletes) = self else {
			return false
		}
		return deletes
	}
}

/// The question before a deletion.
public struct DocumentDeletionConfirmation: Equatable, Sendable {
	public let message: String
	public let information: String
	public let deleteTitle = "Delete"
	public let cancelTitle = "Cancel"
}

/// An alert after a deletion was refused, or before one the token cannot make. A token the archive
/// does not accept for deleting offers its replacement.
public struct DocumentDeletionNotice: Equatable, Sendable {
	public let message: String
	public let information: String
	public let offersTokenReplacement: Bool
	public static let replaceTokenTitle = "Replace Token…"
}

public enum DocumentDeletionWording {
	private static let failureMessage = "Could Not Delete Document"

	public static func commandTitle(count: Int) -> String {
		count > 1 ? "Delete \(DocumentFormatting.groupedNumber(UInt64(count))) Documents…" : "Delete Document…"
	}

	public static func confirmation(count: Int) -> DocumentDeletionConfirmation {
		DocumentDeletionConfirmation(
			message: "Delete \(DocumentFormatting.groupedNumber(UInt64(count))) documents?",
			information: "This removes the selected documents from the archive and all connected devices. "
				+ "Original files in your Mac folders stay in place and won’t upload again. This cannot be undone."
		)
	}

	public static func confirmation(title: String) -> DocumentDeletionConfirmation {
		DocumentDeletionConfirmation(
			message: "Delete “\(title)”?",
			information: "This removes the document from the archive and all connected devices. "
				+ "The original file in your Mac folder stays in place and won’t upload again. This cannot be undone."
		)
	}

	public static let tokenCannotDelete = DocumentDeletionNotice(
		message: "This Token Cannot Delete Documents",
		information: "Tokens issued before deletion read and add documents only. "
			+ "In your archive's Settings in the browser, issue a token for the Schublade app, "
			+ "then replace the token here.",
		offersTokenReplacement: true
	)

	public static func refusal(_ refusal: DeletionRefusal) -> DocumentDeletionNotice {
		switch refusal {
		case .NotPermitted:
			tokenCannotDelete
		case .StillIngesting:
			failure("The archive is still reading this document. You can delete it once it is archived or failed.")
		case .ArchiveOutdated:
			failure("This archive cannot delete documents yet. Update your archive first.")
		case .TokenRefused:
			DocumentDeletionNotice(
				message: failureMessage,
				information: "The archive refused this Mac's token. Check that it was not revoked, or replace it.",
				offersTokenReplacement: true
			)
		case .ArchiveUnreachable:
			failure("The archive could not be reached. Check your internet connection and try again.")
		case .ArchiveFailed:
			failure("The archive had a problem answering. Try again in a few minutes.")
		case .NotConnected:
			DocumentDeletionNotice(
				message: failureMessage,
				information: "Schublade found no token for this archive when it started. Replace the token to delete.",
				offersTokenReplacement: true
			)
		case let .Application(fault):
			failure(LibraryFailureWording.faultSentence(fault))
		}
	}

	private static func failure(_ information: String) -> DocumentDeletionNotice {
		DocumentDeletionNotice(message: failureMessage, information: information, offersTokenReplacement: false)
	}
}

/// A document still in ingestion can be skipped. Other refusals end the batch.
public struct DocumentDeletionResult {
	private let count: Int
	private var deleted = 0
	private var stillIngesting: [String] = []
	private var interruption: DocumentDeletionNotice?

	public init(count: Int) {
		self.count = count
	}

	public mutating func recordDeletion() {
		deleted += 1
	}

	public mutating func recordRefusal(_ reason: DeletionRefusal, title: String) {
		if case .StillIngesting = reason, count > 1 {
			stillIngesting.append(title)
		} else {
			let notice = DocumentDeletionWording.refusal(reason)
			interruption = count == 1 ? notice : DocumentDeletionNotice(
				message: notice.message,
				information: "Stopped at “\(title.prefix(80))”. \(notice.information)",
				offersTokenReplacement: notice.offersTokenReplacement
			)
		}
	}

	public var notice: DocumentDeletionNotice? {
		guard count > 1, deleted < count else {
			return interruption
		}
		var details: [String] = []
		if !stillIngesting.isEmpty {
			let names = stillIngesting.prefix(3).map { "“\($0.prefix(80))”" }.joined(separator: ", ")
			let remainder = stillIngesting.count > 3 ? " and \(stillIngesting.count - 3) more" : ""
			details.append("The archive is still reading \(names)\(remainder). Try again when it finishes.")
		}
		if let interruption {
			details.append(interruption.information)
		}
		let remaining = count - deleted - stillIngesting.count - (interruption == nil ? 0 : 1)
		if remaining > 0 {
			details.append("Schublade stopped before attempting the remaining \(remaining).")
		}
		return DocumentDeletionNotice(
			message: "Deleted \(deleted) of \(count) Documents",
			information: details.joined(separator: "\n\n"),
			offersTokenReplacement: interruption?.offersTokenReplacement ?? false
		)
	}
}
