import AppKit
import ApplicationPresentation

/// A subfolder as an outline's item, which must be an object that stays the same between reads.
final class FolderDirectoryItem: NSObject {
	let directory: FolderDirectory
	let children: [FolderDirectoryItem]

	init(_ directory: FolderDirectory) {
		self.directory = directory
		children = directory.children.map(FolderDirectoryItem.init)
	}
}
