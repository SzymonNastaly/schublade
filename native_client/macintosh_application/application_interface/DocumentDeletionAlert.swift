import AppKit
import ApplicationPresentation

/// The alerts of a deletion. The question names what it deletes and that it cannot be undone, so
/// Return confirms, as it does in Finder's and Mail's deletion questions, and Escape keeps the
/// document.
public enum DocumentDeletionAlert {
	public static func confirmation(_ wording: DocumentDeletionConfirmation) -> NSAlert {
		let alert = NSAlert()
		alert.messageText = wording.message
		alert.informativeText = wording.information
		let cancel = alert.addButton(withTitle: wording.cancelTitle)
		let delete = alert.addButton(withTitle: wording.deleteTitle)
		delete.hasDestructiveAction = true
		cancel.keyEquivalent = "\u{1b}"
		return alert
	}

	/// AppKit clears a destructive button's Return equivalent when it presents the sheet.
	/// Assign it afterwards so Return and keypad Enter reach Delete, and Escape still cancels.
	static func ask(
		_ wording: DocumentDeletionConfirmation,
		in window: NSWindow,
		confirmed: @escaping () -> Void
	) {
		let alert = confirmation(wording)
		alert.beginSheetModal(for: window) { response in
			if confirmsDeletion(response) {
				confirmed()
			}
		}
		let delete = alert.buttons[1]
		alert.window.defaultButtonCell = delete.cell as? NSButtonCell
		delete.keyEquivalent = "\r"
		delete.keyEquivalentModifierMask = []
	}

	static func confirmsDeletion(_ response: NSApplication.ModalResponse) -> Bool {
		response == .alertSecondButtonReturn
	}

	/// A refusal, or a token that cannot delete, with Replace Token… as its default where a new
	/// token would let the deletion through.
	public static func notice(_ notice: DocumentDeletionNotice) -> NSAlert {
		let alert = NSAlert()
		alert.messageText = notice.message
		alert.informativeText = notice.information
		if notice.offersTokenReplacement {
			alert.addButton(withTitle: DocumentDeletionNotice.replaceTokenTitle)
			alert.addButton(withTitle: "Cancel")
		} else {
			alert.addButton(withTitle: "OK")
		}
		return alert
	}
}

/// Stop leaves the current request to finish and prevents the next request.
final class DocumentDeletionProgress {
	private let alert = NSAlert()
	private let indicator = NSProgressIndicator(frame: NSRect(x: 0, y: 0, width: 250, height: 12))
	private let label = NSTextField(labelWithString: "")
	private(set) var stopped = false

	init(count: Int, in window: NSWindow) {
		alert.messageText = "Deleting \(count) Documents…"
		let stop = alert.addButton(withTitle: "Stop")
		stop.keyEquivalent = "\u{1b}"
		indicator.isIndeterminate = false
		indicator.maxValue = Double(count)
		label.lineBreakMode = .byTruncatingMiddle
		let stack = NSStackView(views: [label, indicator])
		stack.orientation = .vertical
		stack.frame = NSRect(x: 0, y: 0, width: 250, height: 48)
		indicator.widthAnchor.constraint(equalTo: stack.widthAnchor).isActive = true
		label.widthAnchor.constraint(equalTo: stack.widthAnchor).isActive = true
		alert.accessoryView = stack
		alert.beginSheetModal(for: window) { [weak self] response in
			self?.stopped = response == .alertFirstButtonReturn
		}
	}

	func advance(to index: Int, title: String) {
		label.stringValue = "\(index + 1) of \(Int(indicator.maxValue)) · \(title)"
		indicator.doubleValue = Double(index)
	}

	func finish() {
		alert.window.sheetParent?.endSheet(alert.window, returnCode: .stop)
	}
}
