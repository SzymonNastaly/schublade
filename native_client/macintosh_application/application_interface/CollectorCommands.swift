import ApplicationBindings
import ApplicationPresentation

/// Everything a screen asks of the collector. Each command throws the one refusal it can answer.
public protocol CollectorCommands {
	func enrollFolder(root: String) async throws(EnrollmentRefusal) -> FolderReference
	func withdrawFolder(_ folder: FolderIdentifier) async throws(FolderRefusal)
	func decideBacklog(_ folder: FolderIdentifier) async throws(DecisionRefusal)
	/// The folder's files whose contents the archive lacks, for the review of its rules.
	func folderFiles(_ folder: FolderIdentifier) async throws(FolderRefusal) -> [FolderFile]
	/// Replaces the folder's rules, for its backlog and every later file alike.
	func setFolderRules(_ folder: FolderIdentifier, rules: FolderRules) async throws(FolderRefusal)
	func controlUploads(_ command: UploadPauseCommand) async throws(ApplicationFault)
	/// Every content of the collecting folders that the archive lacks, in upload order, skipped ones last.
	func waitingUploads() async throws(ApplicationFault) -> [WaitingUpload]
	/// Skips, restores, or prioritizes the contents named by their SHA-256.
	func arrangeUploads(_ arrangement: UploadArrangement, contents: [String]) async throws(ApplicationFault)
}
