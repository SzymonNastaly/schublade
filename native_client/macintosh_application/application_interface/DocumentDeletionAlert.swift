import AppKit
import ApplicationPresentation

/// The alerts of a deletion. The question's default button is Cancel, because a deletion cannot be
/// undone: Return keeps the document, and Command-Delete, which asked, confirms.
public enum DocumentDeletionAlert {
	public static func confirmation(_ wording: DocumentDeletionConfirmation) -> NSAlert {
		let alert = NSAlert()
		alert.messageText = wording.message
		alert.informativeText = wording.information
		alert.addButton(withTitle: wording.cancelTitle)
		let delete = alert.addButton(withTitle: wording.deleteTitle)
		delete.hasDestructiveAction = true
		delete.keyEquivalent = String(UnicodeScalar(UInt8(NSBackspaceCharacter)))
		delete.keyEquivalentModifierMask = .command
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
