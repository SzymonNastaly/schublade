import AppKit
import ApplicationInterface
import ApplicationPresentation

/// The alerts of a deletion as they show over the window: the question, and the token that cannot
/// delete. Offscreen the alert's own panel draws nothing, so its content is captured alone.
extension ScreenRenderer {
	func renderDeletionScenes() async throws {
		let scenes: [(String, () -> NSAlert)] = [
			("document_deletion_confirmation", {
				DocumentDeletionAlert
					.confirmation(DocumentDeletionWording.confirmation(title: "Abschlagsrechnung Oktober"))
			}),
			("document_deletion_token_cannot_delete", {
				DocumentDeletionAlert.notice(DocumentDeletionWording.tokenCannotDelete)
			}),
		]
		for (name, makeAlert) in scenes {
			let probe = makeAlert()
			probe.layout()
			let size = probe.window.contentView?.frame.size ?? probe.window.frame.size
			try await renderAppearances(name: name, size: size, queries: nil) {
				let alert = makeAlert()
				alert.layout()
				let controller = NSViewController()
				controller.view = alert.window.contentView ?? NSView()
				alert.window.contentView = NSView()
				return Scene(controller: controller)
			}
		}
	}
}
