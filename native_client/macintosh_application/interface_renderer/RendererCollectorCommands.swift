import ApplicationBindings
import ApplicationInterface
import ApplicationPresentation

/// Inert `CollectorCommands` fake used by `InterfaceRenderer`, which lists the Uploads scene's files
/// and the new files of Downloads for its review.
final class RendererCollectorCommands: CollectorCommands {
	func enrollFolder(root _: String) async throws(EnrollmentRefusal) -> FolderReference {
		throw .Application(fault: .Stopped)
	}

	func withdrawFolder(_: FolderIdentifier) async throws(FolderRefusal) {
		throw .Application(fault: .Stopped)
	}

	func decideBacklog(_: FolderIdentifier) async throws(DecisionRefusal) {
		throw .Application(fault: .Stopped)
	}

	func folderFiles(_ folder: FolderIdentifier) async throws(FolderRefusal) -> [FolderFile] {
		folder == RendererFixtures.downloads.identifier ? CollectorScenes.downloadsFiles : []
	}

	func setFolderRules(_: FolderIdentifier, rules _: FolderRules) async throws(FolderRefusal) {
		throw .Application(fault: .Stopped)
	}

	func controlUploads(_: UploadPauseCommand) async throws(ApplicationFault) {
		throw .Stopped
	}

	func waitingUploads() async throws(ApplicationFault) -> [WaitingUpload] {
		CollectorScenes.waitingUploads
	}

	func arrangeUploads(_: UploadArrangement, contents _: [String]) async throws(ApplicationFault) {
		throw .Stopped
	}
}
