import ApplicationBindings
import ApplicationPresentation

/// Everything a screen asks of the collector. Each command throws the one refusal it can answer.
public protocol CollectorCommands {
	func enrollFolder(root: String) async throws(EnrollmentRefusal) -> FolderReference
	func withdrawFolder(_ folder: FolderIdentifier) async throws(WithdrawalRefusal)
	func decideBacklog(_ folder: FolderIdentifier) async throws(DecisionRefusal)
	func controlUploads(_ command: UploadPauseCommand) async throws(ApplicationFault)
	/// Every content of the collecting folders that the archive lacks, in upload order, skipped ones last.
	func waitingUploads() async throws(ApplicationFault) -> [WaitingUpload]
	/// Skips, restores, or prioritizes the contents named by their SHA-256.
	func arrangeUploads(_ arrangement: UploadArrangement, contents: [String]) async throws(ApplicationFault)
}
