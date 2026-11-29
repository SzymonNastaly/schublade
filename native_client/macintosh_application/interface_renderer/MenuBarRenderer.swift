import AppKit
import ApplicationInterface
import ApplicationPresentation

/// Writes the menu bar as text: every menu's items in order with their key equivalents, the Go
/// menu with the fixtures' folders, and the Dock tile's menu.
final class MenuBarRenderer {
	private static let modifierSymbols: [(NSEvent.ModifierFlags, String)] = [
		(.control, "⌃"), (.option, "⌥"), (.shift, "⇧"), (.command, "⌘"),
	]
	private static let keySymbols = ["\u{8}": "⌫", "\u{7f}": "⌦", "\r": "↩", "\u{1b}": "⎋"]

	private let outputDirectory: URL
	private let fixtures: RendererFixtures

	init(outputDirectory: URL, fixtures: RendererFixtures) {
		self.outputDirectory = outputDirectory
		self.fixtures = fixtures
	}

	func renderAll() throws {
		let statuses = fixtures.makeStatuses()
		let places = ApplicationMenuPresentation.goPlaces(statuses: statuses, context: fixtures.context)
		let mainMenu = MainMenuBuilder.makeMainMenu(
			offersUpdates: true,
			shareableItems: { [] },
			folderPlaces: { places.folders }
		)
		var text = ""
		for menu in mainMenu.items.compactMap(\.submenu) {
			menu.delegate?.menuNeedsUpdate?(menu)
			text += "\(menu.title)\n" + Self.describe(menu, indent: "") + "\n"
		}
		let dock = MainMenuBuilder.makeDockMenu(
			ApplicationMenuPresentation.dockCommands(statuses: statuses),
			target: nil
		)
		text += "Dock tile\n" + Self.describe(dock, indent: "")
		try text.write(to: outputDirectory.appending(path: "menu_bar.txt"), atomically: true, encoding: .utf8)
	}

	private static func describe(_ menu: NSMenu, indent: String) -> String {
		var text = ""
		for item in menu.items {
			if item.isSeparatorItem {
				text += "\(indent)  ----\n"
				continue
			}
			let keys = keyText(of: item)
			text += "\(indent)  \(item.title)\(keys.isEmpty ? "" : "    \(keys)")"
				+ "\(item.isAlternate ? "    (while Option is held)" : "")\n"
			if let submenu = item.submenu {
				text += describe(submenu, indent: indent + "    ")
			}
		}
		return text
	}

	/// A key equivalent as a menu shows it, such as ⇧⌘E; an uppercase letter implies Shift.
	private static func keyText(of item: NSMenuItem) -> String {
		let key = item.keyEquivalent
		guard !key.isEmpty else {
			return ""
		}
		var modifiers = item.keyEquivalentModifierMask
		if key.lowercased() != key {
			modifiers.insert(.shift)
		}
		let symbols = modifierSymbols.filter { modifiers.contains($0.0) }.map(\.1).joined()
		return symbols + (keySymbols[key] ?? key.uppercased())
	}
}
