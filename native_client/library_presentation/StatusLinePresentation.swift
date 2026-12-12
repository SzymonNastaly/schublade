import ApplicationBindings
import Foundation

/// The one line that says how the local copy of the archive stands, resolved in strict precedence order.
public struct StatusLinePresentation: Equatable, Sendable {
	public let symbolName: String
	public let text: String
	public let tone: StatusLineTone
	public let progress: Double?
	public let allowsTokenReplacement: Bool
	public let allowsSynchronize: Bool

	public init(
		symbolName: String,
		text: String,
		tone: StatusLineTone,
		progress: Double?,
		allowsTokenReplacement: Bool,
		allowsSynchronize: Bool
	) {
		self.symbolName = symbolName
		self.text = text
		self.tone = tone
		self.progress = progress
		self.allowsTokenReplacement = allowsTokenReplacement
		self.allowsSynchronize = allowsSynchronize
	}

	/// `fault` is the newest fault of the device's cores, and `uploads` is what the device is
	/// sending to the archive now.
	public static func resolve(
		library: LibraryStatus?,
		fault: ApplicationFault?,
		uploads: UploadActivity,
		context: WordingContext
	) -> StatusLinePresentation {
		if let fault {
			return StatusLinePresentation(
				symbolName: "exclamationmark.triangle.fill",
				text: LibraryFailureWording.faultSentence(fault),
				tone: .attention,
				progress: nil,
				allowsTokenReplacement: false,
				allowsSynchronize: false
			)
		}
		guard let library else {
			return StatusLinePresentation(
				symbolName: "clock",
				text: "Starting…",
				tone: .normal,
				progress: nil,
				allowsTokenReplacement: false,
				allowsSynchronize: false
			)
		}
		switch library.archive {
		case .notConfigured:
			return StatusLinePresentation(
				symbolName: "minus.circle",
				text: "Not connected",
				tone: .normal,
				progress: nil,
				allowsTokenReplacement: false,
				allowsSynchronize: false
			)
		case let .configured(_, _, condition, _, _, _):
			return resolveConfigured(
				condition: condition,
				copy: library.copy,
				uploads: uploads,
				context: context
			)
		}
	}

	private static func resolveConfigured(
		condition: ConnectionCondition,
		copy: LibraryCopy,
		uploads: UploadActivity,
		context: WordingContext
	) -> StatusLinePresentation {
		if let issueStatus = issuePresentation(condition: condition, copy: copy, context: context) {
			return issueStatus
		}
		if case let .filling(received, remaining) = copy {
			return fillingPresentation(received: received, remaining: remaining)
		}
		switch uploads {
		case .idle:
			return completeOrCheckingPresentation(copy: copy, context: context)
		case let .uploading(files):
			return StatusLinePresentation(
				symbolName: "arrow.up.circle.fill",
				text: "Uploading \(DocumentFormatting.countText(files, singular: "file"))",
				tone: .active,
				progress: nil,
				allowsTokenReplacement: false,
				allowsSynchronize: true
			)
		case let .waiting(files):
			return StatusLinePresentation(
				symbolName: "clock",
				text: UploadActivity.waitingSentence(files: files),
				tone: .normal,
				progress: nil,
				allowsTokenReplacement: false,
				allowsSynchronize: true
			)
		case let .examining(files):
			return StatusLinePresentation(
				symbolName: "magnifyingglass.circle",
				text: UploadActivity.examiningSentence(files: files),
				tone: .active,
				progress: nil,
				allowsTokenReplacement: false,
				allowsSynchronize: true
			)
		case let .paused(waitingFiles):
			return StatusLinePresentation(
				symbolName: "pause.circle",
				text: UploadActivity.pausedSentence(waitingFiles: waitingFiles),
				tone: .normal,
				progress: nil,
				allowsTokenReplacement: false,
				allowsSynchronize: true
			)
		}
	}

	private static func fillingPresentation(received: UInt64, remaining: UInt64) -> StatusLinePresentation {
		let total = received + remaining
		let text = if total == 0 {
			"Loading…"
		} else if remaining == 0 {
			"Loading · \(DocumentFormatting.groupedNumber(received))"
		} else {
			"Loading · \(DocumentFormatting.groupedNumber(received)) of \(DocumentFormatting.groupedNumber(total))"
		}
		let fraction = total > 0 ? min(1, max(0, Double(received) / Double(total))) : nil
		return StatusLinePresentation(
			symbolName: "arrow.triangle.2.circlepath",
			text: text,
			tone: .active,
			progress: fraction,
			allowsTokenReplacement: false,
			allowsSynchronize: true
		)
	}

	private static func issuePresentation(
		condition: ConnectionCondition,
		copy: LibraryCopy,
		context: WordingContext
	) -> StatusLinePresentation? {
		switch condition {
		case let .suspended(reason):
			let text = reason == .credentialRefused ? "Token refused" : "Token lacks permission"
			return StatusLinePresentation(
				symbolName: "exclamationmark.triangle.fill",
				text: text,
				tone: .attention,
				progress: nil,
				allowsTokenReplacement: true,
				allowsSynchronize: false
			)
		case .archiveOutdated:
			return StatusLinePresentation(
				symbolName: "exclamationmark.triangle.fill",
				text: "Archive update required",
				tone: .attention,
				progress: nil,
				allowsTokenReplacement: false,
				allowsSynchronize: true
			)
		case .unreachable, .deferred:
			return deferredOrOfflinePresentation(condition: condition, copy: copy, context: context)
		case .connected, .checking:
			return nil
		}
	}

	private static func deferredOrOfflinePresentation(
		condition: ConnectionCondition,
		copy: LibraryCopy,
		context: WordingContext
	) -> StatusLinePresentation {
		let prefix = if case .deferred = condition {
			"Archive busy"
		} else {
			"Offline"
		}
		let suffix = if case let .complete(synchronizedAt) = copy {
			" · updated \(DocumentFormatting.clockTime(synchronizedAt, context: context))"
		} else {
			""
		}
		return StatusLinePresentation(
			symbolName: "wifi.slash",
			text: "\(prefix)\(suffix)",
			tone: .normal,
			progress: nil,
			allowsTokenReplacement: false,
			allowsSynchronize: true
		)
	}

	private static func completeOrCheckingPresentation(
		copy: LibraryCopy,
		context: WordingContext
	) -> StatusLinePresentation {
		switch copy {
		case let .complete(synchronizedAt):
			StatusLinePresentation(
				symbolName: "checkmark.circle",
				text: "Up to date · \(DocumentFormatting.clockTime(synchronizedAt, context: context))",
				tone: .normal,
				progress: nil,
				allowsTokenReplacement: false,
				allowsSynchronize: true
			)
		case .absent, .filling:
			StatusLinePresentation(
				symbolName: "arrow.triangle.2.circlepath",
				text: "Checking archive…",
				tone: .active,
				progress: nil,
				allowsTokenReplacement: false,
				allowsSynchronize: true
			)
		}
	}
}

/// What a device sends to the archive, as its status line says it.
public enum UploadActivity: Equatable, Sendable {
	case idle
	case uploading(files: UInt64)
	case waiting(files: UInt64)
	/// Files the device is reading before it decides what to upload; zero while it still lists its
	/// folders and has counted none.
	case examining(files: UInt64)
	/// A person paused the uploads; `waitingFiles` may be zero.
	case paused(waitingFiles: UInt64)

	/// "Checking 91 files…", or "Checking folders…" while no file is counted yet.
	public static func examiningSentence(files: UInt64) -> String {
		guard files > 0 else {
			return "Checking folders…"
		}
		return "Checking \(DocumentFormatting.countText(files, singular: "file"))…"
	}

	public static func waitingSentence(files: UInt64) -> String {
		"\(DocumentFormatting.countText(files, singular: "file")) waiting"
	}

	/// "Uploads paused · 930 files waiting", or "Uploads paused" while nothing waits.
	public static func pausedSentence(waitingFiles: UInt64) -> String {
		guard waitingFiles > 0 else {
			return "Uploads paused"
		}
		return "Uploads paused · \(waitingSentence(files: waitingFiles))"
	}
}
