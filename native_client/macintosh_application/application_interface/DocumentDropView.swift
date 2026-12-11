import AppKit
import ApplicationBindings

/// Mail may offer the URL of an attachment or promise to save a message once it is dropped.
/// The files are read locally. A drop only opens the review.
final class DocumentDropView: NSView {
	struct Selection {
		var files: [URL] = []
		var promises: [NSFilePromiseReceiver] = []
	}

	var acceptsFiles: () -> Bool = { false }
	var receive: ((Selection) -> Void)?

	override init(frame: NSRect) {
		super.init(frame: frame)
		registerForDraggedTypes([.fileURL] + NSFilePromiseReceiver.readableDraggedTypes.map {
			NSPasteboard.PasteboardType($0)
		})
	}

	@available(*, unavailable)
	required init?(coder _: NSCoder) {
		fatalError("Interface Builder is not used")
	}

	override func draggingEntered(_ sender: any NSDraggingInfo) -> NSDragOperation {
		guard acceptsFiles(), sender.draggingSourceOperationMask.contains(.copy),
		      sender.draggingSource == nil || (sender.draggingSource as? NSView)?.window !== window
		else {
			return []
		}
		return .copy
	}

	override func performDragOperation(_ sender: any NSDraggingInfo) -> Bool {
		guard acceptsFiles(), let receive else {
			return false
		}
		let items = sender.draggingPasteboard.readObjects(
			// Pasteboard reading requires the Objective-C class object.
			// swiftlint:disable:next legacy_objc_type
			forClasses: [NSFilePromiseReceiver.self, NSURL.self],
			options: [.urlReadingFileURLsOnly: true]
		) ?? []
		let selection = Selection(
			files: items.compactMap { $0 as? URL },
			promises: items.compactMap { $0 as? NSFilePromiseReceiver }
		)
		guard !selection.files.isEmpty || !selection.promises.isEmpty else {
			return false
		}
		receive(selection)
		return true
	}
}

extension DocumentDropView.Selection {
	struct Review: Sendable {
		var documents: [ImportDocument] = []
		var skipped = false
	}

	func readDocuments() async -> Review {
		// AppKit only populates fileNames after receiving a promise has begun.
		let count = promises.reduce(files.count) { $0 + max(1, $1.fileTypes.count) }
		guard count <= 20 else { return Review(skipped: true) }
		guard !promises.isEmpty else { return await Self.read(files) }
		let manager = FileManager.default
		let folder = manager.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
		do {
			try manager.createDirectory(
				at: folder,
				withIntermediateDirectories: false,
				attributes: [.posixPermissions: 0o700]
			)
		} catch {
			return Review(skipped: true)
		}
		defer { try? manager.removeItem(at: folder) }
		var received = files
		for promise in promises {
			let (stream, continuation) = AsyncStream<URL?>.makeStream()
			promise.receivePromisedFiles(atDestination: folder, options: [:], operationQueue: .main) { url, error in
				continuation.yield(error == nil ? url : nil)
			}
			let expected = max(1, promise.fileNames.count, promise.fileTypes.count)
			// A source application may quit without finishing its promise.
			let timeout = Task {
				try await Task.sleep(for: .seconds(30))
				continuation.finish()
			}
			defer { timeout.cancel() }
			for await file in stream.prefix(expected) {
				guard let file else { continue }
				let parent = file.deletingLastPathComponent().resolvingSymlinksInPath()
				if parent == folder.resolvingSymlinksInPath() {
					received.append(file)
				}
			}
			continuation.finish()
		}
		var review = await Self.read(received)
		review.skipped = review.skipped || received.count != count
		return review
	}

	@concurrent
	private static func read(_ files: [URL]) async -> Review {
		var review = Review()
		var remaining = 50_000_000
		for file in files {
			let limit = min(remaining, 25_000_000)
			guard ["eml", "pdf"].contains(file.pathExtension.lowercased()),
			      let values = try? file.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey]),
			      values.isRegularFile == true, values.isSymbolicLink == false, let size = values.fileSize,
			      size > 0, size <= limit, let handle = try? FileHandle(forReadingFrom: file)
			else {
				review.skipped = true
				continue
			}
			defer { try? handle.close() }
			guard let data = try? handle.read(upToCount: size + 1), data.count == size else {
				review.skipped = true
				continue
			}
			remaining -= size
			let documents = readImportDocuments(name: file.lastPathComponent, data: data)
			review.skipped = review.skipped || documents.isEmpty
			review.documents.append(contentsOf: documents)
		}
		return review
	}
}
