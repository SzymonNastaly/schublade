import AppKit

/// Document table view subclass handling Space for Quick Look, Return and Command-Down Arrow for
/// opening in the default application, Delete and Forward Delete for deleting, and Escape for
/// ending a search. Letters fall through to the table's type selection.
final class DocumentListTableView: NSTableView {
	private enum KeyCode {
		static let space: UInt16 = 49
		static let returnKey: UInt16 = 36
		static let enter: UInt16 = 76
		static let delete: UInt16 = 51
		static let forwardDelete: UInt16 = 117
		static let escape: UInt16 = 53
		static let downArrow: UInt16 = 125
	}

	var onQuickLook: (() -> Void)?
	var onOpenSelectedDocument: (() -> Void)?
	var onDeleteSelectedDocuments: (() -> Void)?
	var onCancel: (() -> Void)?

	override func keyDown(with event: NSEvent) {
		let modifiers = event.modifierFlags.intersection([.command, .option, .control, .shift])
		switch (event.keyCode, modifiers) {
		case (KeyCode.space, []):
			onQuickLook?()
		case (KeyCode.returnKey, []), (KeyCode.enter, []), (KeyCode.downArrow, .command):
			onOpenSelectedDocument?()
		case (KeyCode.delete, []), (KeyCode.delete, .command), (KeyCode.forwardDelete, []):
			onDeleteSelectedDocuments?()
		case (KeyCode.escape, []):
			onCancel?()
		default:
			super.keyDown(with: event)
		}
	}
}
