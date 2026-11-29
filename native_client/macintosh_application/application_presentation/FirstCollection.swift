import ApplicationBindings

/// What this Mac's folders are doing while the archive holds no document, which decides what the
/// archive's empty page says: an archive that is about to receive its first documents is not empty.
public enum FirstCollection: Equatable, Sendable {
	/// This Mac does not collect.
	case absent
	/// Nothing is on its way: no folder is enrolled, or the enrolled ones hold nothing to upload.
	case idle(hasFolders: Bool)
	/// Folders still being looked through, by name.
	case surveying(folderNames: [String])
	/// A folder whose new documents wait for the person's decision before any is uploaded.
	case awaitingDecision(FolderIdentifier, name: String, documents: UInt64)
	/// Documents on their way to the archive; zero while their number is not known yet.
	case uploading(documents: UInt64)
	/// Documents that would upload but wait while the person paused uploads.
	case paused(documents: UInt64)

	public static func resolve(_ collector: CollectorStatus?, context: ApplicationWordingContext) -> FirstCollection {
		guard let collector else {
			return .absent
		}
		for folder in collector.folders {
			if case let .awaitingDecision(backlog) = folder.admission {
				return .awaitingDecision(
					folder.folder.identifier,
					name: context.folderName(folder.folder.root),
					documents: backlog.newContents
				)
			}
		}
		let surveying = collector.folders.compactMap { folder -> String? in
			if case .surveying = folder.admission {
				return context.folderName(folder.folder.root)
			}
			return nil
		}
		if !surveying.isEmpty {
			return .surveying(folderNames: surveying)
		}
		let awaiting = collector.progress.documentsAwaitingSubmission
		if case .paused = collector.submissions, awaiting > 0 {
			return .paused(documents: awaiting)
		}
		if awaiting > 0 || collector.progress.filesUnderExamination > 0 || !collector.activities.isEmpty {
			return .uploading(documents: awaiting)
		}
		return .idle(hasFolders: !collector.folders.isEmpty)
	}
}
