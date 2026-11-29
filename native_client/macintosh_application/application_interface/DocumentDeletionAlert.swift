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
		delete.keyEquivalent = "\r"
		return alert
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
