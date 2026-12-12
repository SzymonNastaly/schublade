import AppKit

/// The Document menu: what acts on the selected document, under the keys it had in File and View.
extension MainMenuBuilder {
	static func makeDocumentMenu(shareableItems: @escaping () -> [Any]) -> NSMenu {
		let menu = NSMenu(title: "Document")
		let updater = ShareMenuUpdater(shareableItems: shareableItems)
		shareMenuUpdater = updater
		menu.delegate = updater
		let deleteKey = String(UnicodeScalar(UInt8(NSBackspaceCharacter)))
		menu.items = [
			item(
				"Open Original",
				#selector(Workspace.openSelectedDocumentDefaultApplication(_:)),
				key: "o",
				symbol: "arrow.up.forward.app"
			),
			item("Quick Look", #selector(Workspace.toggleQuickLookAction(_:)), key: "y", symbol: "eye"),
			updater.shareItem,
			.separator(),
			item("Show Original", #selector(Workspace.showOriginalRepresentation(_:)), key: "1"),
			item("Show Text", #selector(Workspace.showExtractedTextRepresentation(_:)), key: "2"),
			.separator(),
			item(
				"Copy Link",
				#selector(Workspace.copyArchiveLinkAction(_:)),
				key: "c",
				modifiers: [.command, .option],
				symbol: "link"
			),
			item(
				"Open in Browser",
				#selector(Workspace.openSelectedDocumentInBrowser(_:)),
				key: "b",
				modifiers: [.command, .option],
				symbol: "safari"
			),
			item(
				"Export Original…",
				#selector(Workspace.exportSelectedDocument(_:)),
				key: "E",
				modifiers: [.command, .shift],
				symbol: "square.and.arrow.down"
			),
			.separator(),
			item(
				"Delete Document…",
				#selector(Workspace.deleteSelectedDocumentsAction(_:)),
				key: deleteKey,
				symbol: "trash"
			),
		]
		return menu
	}
}

/// Gives Document > Share the system's share menu for the selected document's original each time
/// the menu opens, and a disabled Share while no original is at hand.
final class ShareMenuUpdater: NSObject, NSMenuDelegate {
	private let shareableItems: () -> [Any]
	private(set) var shareItem: NSMenuItem

	init(shareableItems: @escaping () -> [Any]) {
		self.shareableItems = shareableItems
		shareItem = Self.unavailableShareItem()
		super.init()
	}

	func menuNeedsUpdate(_ menu: NSMenu) {
		let items = shareableItems()
		let replacement = items.isEmpty
			? Self.unavailableShareItem()
			: NSSharingServicePicker(items: items).standardShareMenuItem
		replacement.image = NSImage(systemSymbolName: "square.and.arrow.up", accessibilityDescription: nil)
		let index = menu.index(of: shareItem)
		if index >= 0 {
			menu.removeItem(at: index)
			menu.insertItem(replacement, at: index)
		}
		shareItem = replacement
	}

	private static func unavailableShareItem() -> NSMenuItem {
		let item = NSMenuItem(title: "Share", action: nil, keyEquivalent: "")
		item.image = NSImage(systemSymbolName: "square.and.arrow.up", accessibilityDescription: nil)
		item.isEnabled = false
		return item
	}
}
