import AppKit
import ApplicationBindings
import ApplicationPresentation

extension LibrarySidebarViewController: NSMenuDelegate {
	/// A folder offers Show in Finder and Remove Folder…, the folders' heading offers Add Folder…,
	/// and Other offers a review of its archived documents.
	func menuNeedsUpdate(_ menu: NSMenu) {
		menu.removeAllItems()
		let row = outlineView.clickedRow >= 0 ? outlineView.clickedRow : outlineView.selectedRow
		guard row >= 0 else {
			return
		}
		let clicked = outlineView.item(atRow: row)
		let section = clicked as? SidebarSectionNode
		if section?.presentation.id == SidebarPresentation.foldersSectionIdentifier {
			menu.addItem(contextItem("Add Folder…", "folder.badge.plus", #selector(addFolderChosen), folder: nil))
		}
		guard let item = clicked as? SidebarItemNode else { return }
		switch item.presentation.kind {
		case let .destination(.library(.category(category), title)):
			guard title?.caseInsensitiveCompare("Other") == .orderedSame else { return }
			let review = contextItem(
				"Review Other…",
				"folder.badge.questionmark",
				#selector(reviewOtherChosen(_:)),
				folder: nil
			)
			review.representedObject = category.value
			menu.addItem(review)
		case let .destination(.folder(folder)):
			menu.addItem(contextItem("Show in Finder", "folder", #selector(showInFinderChosen(_:)), folder: folder))
			menu.addItem(contextItem(
				"Remove Folder…",
				"minus.circle",
				#selector(removeFolderChosen(_:)),
				folder: folder
			))
		default: break
		}
	}

	private func contextItem(
		_ title: String,
		_ symbolName: String,
		_ action: Selector,
		folder: FolderIdentifier?
	) -> NSMenuItem {
		let item = NSMenuItem(title: title, action: action, keyEquivalent: "")
		item.target = self
		item.image = NSImage(systemSymbolName: symbolName, accessibilityDescription: nil)
		item.representedObject = folder?.value
		return item
	}

	@objc private func reviewOtherChosen(_ sender: NSMenuItem) {
		if let value = sender.representedObject as? String {
			onReviewOther(CategoryIdentifier(value: value))
		}
	}

	@objc private func addFolderChosen() {
		onRequestAddFolder()
	}

	@objc private func showInFinderChosen(_ sender: NSMenuItem) {
		if let value = sender.representedObject as? Int64 {
			onShowFolderInFinder(FolderIdentifier(value: value))
		}
	}

	@objc private func removeFolderChosen(_ sender: NSMenuItem) {
		if let value = sender.representedObject as? Int64 {
			onRequestFolderRemoval(FolderIdentifier(value: value))
		}
	}
}
