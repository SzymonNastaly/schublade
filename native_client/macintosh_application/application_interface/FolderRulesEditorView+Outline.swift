import AppKit
import ApplicationPresentation

/// The subfolders as an outline whose checkboxes leave a subfolder out or take it back.
extension FolderRulesEditorView: NSOutlineViewDataSource, NSOutlineViewDelegate {
	/// Replaces the subfolders when a read found others, keeping the ones a person opened open.
	func showDirectories(_ tree: [FolderDirectory]) {
		guard tree != items.map(\.directory) else {
			return
		}
		let expanded = Set((0 ..< outlineView.numberOfRows).compactMap { row in
			(outlineView.item(atRow: row) as? FolderDirectoryItem).flatMap { item in
				outlineView.isItemExpanded(item) ? item.directory.key : nil
			}
		})
		items = tree.map(FolderDirectoryItem.init)
		outlineView.reloadData()
		var pending = items
		while let item = pending.first {
			pending.removeFirst()
			if expanded.contains(item.directory.key) {
				outlineView.expandItem(item)
				pending += item.children
			}
		}
		fitOutline()
	}

	func refreshDirectoryCells() {
		let current = rules
		for row in 0 ..< outlineView.numberOfRows {
			guard let item = outlineView.item(atRow: row) as? FolderDirectoryItem,
			      let cell = outlineView.view(atColumn: 0, row: row, makeIfNecessary: false) as? FolderDirectoryCellView
			else {
				continue
			}
			cell.show(item.directory, inclusion: current.inclusion(of: item.directory.key), editable: editable)
		}
	}

	@objc func directoryToggled(_ sender: NSButton) {
		guard let item = outlineView.item(atRow: outlineView.row(for: sender)) as? FolderDirectoryItem else {
			return
		}
		excludedDirectories = rules.togglingDirectory(item.directory.key).excludedDirectories
		update()
	}

	func outlineView(_: NSOutlineView, numberOfChildrenOfItem item: Any?) -> Int {
		children(of: item).count
	}

	func outlineView(_: NSOutlineView, child index: Int, ofItem item: Any?) -> Any {
		children(of: item)[index]
	}

	func outlineView(_: NSOutlineView, isItemExpandable item: Any) -> Bool {
		!children(of: item).isEmpty
	}

	func outlineView(_ outlineView: NSOutlineView, viewFor _: NSTableColumn?, item: Any) -> NSView? {
		guard let item = item as? FolderDirectoryItem else {
			return nil
		}
		let cell = outlineView.makeView(withIdentifier: FolderDirectoryCellView.identifier, owner: self)
			as? FolderDirectoryCellView
			?? FolderDirectoryCellView(target: self, action: #selector(directoryToggled(_:)))
		cell.show(item.directory, inclusion: rules.inclusion(of: item.directory.key), editable: editable)
		return cell
	}

	func outlineView(_: NSOutlineView, shouldSelectItem _: Any) -> Bool {
		false
	}

	func outlineViewItemDidExpand(_: Notification) {
		fitOutline()
	}

	func outlineViewItemDidCollapse(_: Notification) {
		fitOutline()
	}

	private func children(of item: Any?) -> [FolderDirectoryItem] {
		guard let item else {
			return items
		}
		return (item as? FolderDirectoryItem)?.children ?? []
	}
}
