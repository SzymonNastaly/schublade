import ApplicationBindings

/// Which workspace detail view occupies the content area beside the sidebar.
public enum WorkspaceDetailMode: Equatable, Sendable {
	case documents
	/// The archive holds no document, and what this Mac's folders are doing about that.
	case emptyArchive(FirstCollection)
	case archiveOutdated(message: String)
	case tokenCannotRead(message: String)
	case needsAttention(summary: String)
	case folder(FolderIdentifier, name: String)
	case uploads
}
