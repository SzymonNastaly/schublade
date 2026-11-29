import AppKit
import ApplicationPresentation

/// What the Uploads page does with a selection, offered as the buttons under the table and as the
/// table's context menu: the filter's arrangements, Quick Look, and Show in Finder.
extension UploadsPageViewController: NSMenuDelegate {
	/// One button for each command of the filter: the arrangements on the left, the file's on the right.
	func configureCommandButtons() {
		for stack in [arrangementButtons, fileButtons] {
			for button in stack.arrangedSubviews {
				stack.removeArrangedSubview(button)
				button.removeFromSuperview()
			}
		}
		for (index, command) in filter.commands.enumerated() {
			let button = NSButton(title: command.title, target: self, action: #selector(commandPressed(_:)))
			button.bezelStyle = .push
			button.image = NSImage(systemSymbolName: command.symbolName, accessibilityDescription: nil)
			button.imagePosition = .imageLeading
			button.tag = index
			(command.arrangement == nil ? fileButtons : arrangementButtons).addArrangedSubview(button)
		}
		updateCommandButtons()
	}

	func updateCommandButtons() {
		let enabled = !selectedRows.isEmpty
		for case let button as NSButton in arrangementButtons.arrangedSubviews + fileButtons.arrangedSubviews {
			button.isEnabled = enabled
		}
	}

	func rowMenu() -> NSMenu {
		let menu = NSMenu()
		menu.delegate = self
		return menu
	}

	/// The clicked row's commands, or the selection's while the clicked row is selected, as Finder does.
	func menuNeedsUpdate(_ menu: NSMenu) {
		menu.removeAllItems()
		let clicked = tableView.clickedRow
		guard rows.indices.contains(clicked) else {
			return
		}
		let chosen = tableView.selectedRowIndexes.contains(clicked) ? selectedRows : [rows[clicked]]
		for (index, command) in filter.commands.enumerated() {
			if index > 0, command.arrangement == nil, filter.commands[index - 1].arrangement != nil {
				menu.addItem(.separator())
			}
			let item = NSMenuItem(title: command.title, action: #selector(menuCommandChosen(_:)), keyEquivalent: "")
			item.target = self
			item.image = NSImage(systemSymbolName: command.symbolName, accessibilityDescription: nil)
			item.tag = index
			item.representedObject = chosen.map(\.id)
			menu.addItem(item)
		}
	}

	func perform(_ command: UploadSelectionCommand, on chosen: [UploadRowPresentation]) {
		guard !chosen.isEmpty else {
			return
		}
		switch command {
		case .uploadNext, .skip, .restore:
			if let arrangement = command.arrangement {
				arrange(arrangement, chosen.map(\.id), failureTitle: command.failureTitle)
			}
		case .quickLook:
			if let first = chosen.first {
				QuickLookCoordinator.shared.togglePreview(for: Self.previewItem(first))
			}
		case .showInFinder:
			NSWorkspace.shared.activateFileViewerSelecting(chosen.map { URL(fileURLWithPath: $0.path) })
		}
	}

	@objc private func commandPressed(_ sender: NSButton) {
		guard filter.commands.indices.contains(sender.tag) else {
			return
		}
		perform(filter.commands[sender.tag], on: selectedRows)
	}

	@objc private func menuCommandChosen(_ sender: NSMenuItem) {
		guard filter.commands.indices.contains(sender.tag), let contents = sender.representedObject as? [String] else {
			return
		}
		perform(filter.commands[sender.tag], on: rows.filter { contents.contains($0.id) })
	}
}
