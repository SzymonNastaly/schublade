import ApplicationBindings
import ApplicationPresentation

/// Reads one folder's new files for its rules' review, and reads them again when the collector's
/// status moves, because page counts arrive over time, at most once a second.
final class FolderFileReader {
	private static let readInterval = Duration.seconds(1)

	let folder: FolderIdentifier
	private let commands: any CollectorCommands
	private let onRead: (Result<[FolderFile], FolderRefusal>) -> Void
	private var readRevision: UInt64?
	private var wantedRevision: UInt64?
	private var hasRead = false
	private var task: Task<Void, Never>?
	private var lastRead: ContinuousClock.Instant?

	init(
		folder: FolderIdentifier,
		commands: any CollectorCommands,
		onRead: @escaping (Result<[FolderFile], FolderRefusal>) -> Void
	) {
		self.folder = folder
		self.commands = commands
		self.onRead = onRead
	}

	/// Reads the files unless the last read already followed `revision`.
	func follow(revision: UInt64?) {
		wantedRevision = revision
		guard task == nil, !hasRead || wantedRevision != readRevision else {
			return
		}
		let wait = lastRead.map { Self.readInterval - (ContinuousClock.now - $0) } ?? .zero
		task = Task { [weak self] in
			if wait > .zero {
				try? await Task.sleep(for: wait)
			}
			await self?.read()
		}
	}

	func stop() {
		task?.cancel()
		task = nil
	}

	private func read() async {
		guard !Task.isCancelled else {
			return
		}
		let revision = wantedRevision
		lastRead = .now
		let result: Result<[FolderFile], FolderRefusal>
		do throws(FolderRefusal) {
			let files = try await commands.folderFiles(folder)
			result = .success(files)
		} catch {
			result = .failure(error)
		}
		guard !Task.isCancelled else {
			return
		}
		readRevision = revision
		hasRead = true
		task = nil
		onRead(result)
		follow(revision: wantedRevision)
	}
}
