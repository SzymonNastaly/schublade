import ApplicationBindings
import LibraryPresentation

/// The picture above an empty state's title.
public enum EmptyStatePicture: Equatable, Sendable {
	case symbol(String)
	/// The drawer of the application's icon, empty.
	case emptyDrawer
	/// A spinner, while the copy fills.
	case progress
}

/// The one way out an empty state offers.
public enum EmptyStateAction: Equatable, Sendable {
	case addFolder
	case searchAllDocuments
	case replaceToken
	case tryAgain
	/// Opens the page of a folder whose new documents wait for a decision.
	case reviewFolder(FolderIdentifier)
	case showUploads
	case resumeUploads
	case clearFilters
	case deleteSelection

	public var title: String {
		switch self {
		case .deleteSelection: "Delete Documents…"
		case .clearFilters: ListingFilterPresentation.clearingTitle
		case .addFolder: "Add Folder…"
		case .reviewFolder: "Review Folder"
		case .showUploads: "Show Uploads"
		case .resumeUploads: "Resume Uploads"
		case .searchAllDocuments: "Search All Documents"
		case .replaceToken: "Reconnect Archive…"
		case .tryAgain: "Try Again"
		}
	}
}

/// What a list or a page shows when it has nothing to show: a picture, a title, a detail, and at
/// most one action.
public struct EmptyStatePresentation: Equatable, Sendable {
	public let picture: EmptyStatePicture
	public let title: String
	public let detail: String
	public let action: EmptyStateAction?

	public init(picture: EmptyStatePicture, title: String, detail: String, action: EmptyStateAction?) {
		self.picture = picture
		self.title = title
		self.detail = detail
		self.action = action
	}

	public static func selectedDocuments(_ count: Int) -> EmptyStatePresentation {
		EmptyStatePresentation(
			picture: .symbol("doc.on.doc"),
			title: "\(DocumentFormatting.groupedNumber(UInt64(count))) Documents Selected",
			detail: "Command-click to add or remove a document. Shift-click to select a range.",
			action: .deleteSelection
		)
	}

	/// The archive holds no document at all. While this Mac's folders are bringing the first ones,
	/// the page says what they are doing; only once nothing is on its way does it call the archive
	/// empty, and only a Mac that collects can add a folder.
	public static func emptyArchive(_ collection: FirstCollection) -> EmptyStatePresentation {
		switch collection {
		case .absent:
			noDocumentsYet("Documents from your iPhone and the browser appear here.", action: nil)
		case .idle(hasFolders: false):
			noDocumentsYet(
				"Add a folder, and Schublade archives the PDFs in it. "
					+ "Documents from your iPhone and the browser appear here too.",
				action: .addFolder
			)
		case .idle(hasFolders: true):
			noDocumentsYet(
				"Your folders hold no PDFs to archive. Add another folder, "
					+ "or send documents from your iPhone or the browser.",
				action: .addFolder
			)
		case let .surveying(folderNames):
			EmptyStatePresentation(
				picture: .progress,
				title: "Looking Through \(namedList(folderNames))…",
				detail: "Schublade is finding the PDFs to archive. "
					+ "Nothing uploads before you decide.",
				action: nil
			)
		case let .awaitingDecision(folder, name, documents):
			readyToUpload(folder, name: name, documents: documents)
		case let .uploading(documents):
			EmptyStatePresentation(
				picture: .progress,
				title: "Uploading Your First Documents…",
				detail: documents > 0
					? "\(DocumentFormatting.countText(documents, singular: "document")) on the way. "
					+ "They appear here as the archive receives them."
					: "Documents appear here as the archive receives them.",
				action: .showUploads
			)
		case let .paused(documents):
			EmptyStatePresentation(
				picture: .symbol("pause.circle"),
				title: "Uploads Paused",
				detail: "\(DocumentFormatting.countText(documents, singular: "document")) wait to upload. "
					+ "They appear here once the archive receives them.",
				action: .resumeUploads
			)
		}
	}

	private static func readyToUpload(
		_ folder: FolderIdentifier,
		name: String,
		documents: UInt64
	) -> EmptyStatePresentation {
		let found = documents > 0
			? "Schublade found \(DocumentFormatting.countText(documents, singular: "new document")) in \(name)."
			: "Schublade finished looking through \(name)."
		return EmptyStatePresentation(
			picture: .symbol("checklist"),
			title: "Ready to Upload",
			detail: "\(found) Review them to choose what goes into the archive.",
			action: .reviewFolder(folder)
		)
	}

	private static func noDocumentsYet(_ detail: String, action: EmptyStateAction?) -> EmptyStatePresentation {
		EmptyStatePresentation(picture: .emptyDrawer, title: "No Documents Yet", detail: detail, action: action)
	}

	/// "Documents", "Documents and Downloads", or "Documents, Downloads, and Scans".
	private static func namedList(_ names: [String]) -> String {
		switch names.count {
		case 0: "Your Folders"
		case 1: names[0]
		case 2: "\(names[0]) and \(names[1])"
		default: names.dropLast().joined(separator: ", ") + ", and \(names[names.count - 1])"
		}
	}

	/// The page that takes the place of the list, the reader, and the inspector, for a mode that
	/// shows no documents and is not a folder or Needs Attention.
	public static func page(_ mode: WorkspaceDetailMode) -> EmptyStatePresentation? {
		switch mode {
		case let .emptyArchive(collection):
			emptyArchive(collection)
		case let .archiveOutdated(message):
			EmptyStatePresentation(
				picture: .symbol("exclamationmark.triangle"),
				title: "Update Required",
				detail: message,
				action: nil
			)
		case let .tokenCannotRead(message):
			EmptyStatePresentation(
				picture: .symbol("lock"),
				title: "Token Cannot Read Archive",
				detail: message,
				action: .replaceToken
			)
		case .documents, .needsAttention, .folder, .uploads:
			nil
		}
	}

	/// A list that a filter emptied, once the copy is read, offers to clear the filter: the scope
	/// may hold documents, only none that match.
	private static func filteredList(
		navigation: LibraryNavigationState,
		libraryStatus: LibraryStatus?,
		faulted: Bool
	) -> EmptyStatePresentation? {
		guard navigation.filter != ListingFilter(), !faulted, case .complete? = libraryStatus?.copy else {
			return nil
		}
		let query = navigation.trimmedSearchText
		return EmptyStatePresentation(
			picture: .symbol("line.3.horizontal.decrease.circle"),
			title: "No Matching Documents",
			detail: query.isEmpty
				? "No document here matches the filters."
				: "Nothing here matched \"\(query)\" with the filters.",
			action: .clearFilters
		)
	}

	/// The list of a scope that holds no row, from the wording both devices share.
	public static func list(
		navigation: LibraryNavigationState,
		libraryStatus: LibraryStatus?,
		libraryFault: ApplicationFault?,
		listingFault: String?,
		hasCollector: Bool
	) -> EmptyStatePresentation {
		let scope: LibraryScope? = if case let .library(listedScope, _) = navigation.destination {
			listedScope
		} else {
			nil
		}
		if let filtered = filteredList(
			navigation: navigation,
			libraryStatus: libraryStatus,
			faulted: libraryFault != nil || listingFault != nil
		) {
			return filtered
		}
		guard let shared = EmptyListPresentation.resolve(
			scope: scope,
			searchText: navigation.searchText,
			libraryStatus: libraryStatus,
			libraryFault: libraryFault,
			listingFault: listingFault
		) else {
			if case .complete = libraryStatus?.copy {
				return emptyArchive(hasCollector ? .idle(hasFolders: false) : .absent)
			}
			return EmptyStatePresentation(
				picture: .progress,
				title: "Loading Documents…",
				detail: "Reading the archive into your local copy.",
				action: nil
			)
		}
		let picture: EmptyStatePicture = if listingFault != nil || libraryFault != nil {
			.symbol("exclamationmark.triangle")
		} else if !navigation.trimmedSearchText.isEmpty {
			.symbol("magnifyingglass")
		} else if case .filling = libraryStatus?.copy {
			.progress
		} else {
			.symbol("tray")
		}
		return EmptyStatePresentation(
			picture: picture,
			title: shared.title,
			detail: shared.detail,
			action: shared.showsSearchAllDocumentsButton ? .searchAllDocuments : nil
		)
	}
}
