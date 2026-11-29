import AppKit

/// The Uploads page's table: Space shows the selection in Quick Look, and Delete skips it.
final class UploadsTableView: NSTableView {
	var onQuickLook: (() -> Void)?
	var onSkip: (() -> Void)?

	override func keyDown(with event: NSEvent) {
		switch event.keyCode {
		case 49:
			onQuickLook?()
		case 51, 117:
			onSkip?()
		default:
			super.keyDown(with: event)
		}
	}
}
