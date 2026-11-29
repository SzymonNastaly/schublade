import AppKit
import ApplicationPresentation

/// The Go menu, as Finder has one: Back and Forward through the places the window showed, the
/// library's places, and the folders of this Mac, which change while the application runs.
extension MainMenuBuilder {
	/// Shift-Command and a letter opens a library place, as Finder's Go menu does.
	private static let placeKeys: [NavigationDestination: String] = [
		.library(.allDocuments, title: nil): "A",
		.library(.recentlyAdded, title: nil): "R",
		.needsAttention: "N",
		.uploads: "U",
	]

	static func makeGoMenu(folderPlaces: @escaping () -> [GoMenuPlace]) -> NSMenu {
		let menu = NSMenu(title: "Go")
		menu.addItem(item("Back", #selector(MainWindowController.goBackAction(_:)), key: "["))
		menu.addItem(item("Forward", #selector(MainWindowController.goForwardAction(_:)), key: "]"))
		menu.addItem(.separator())
		let library = ApplicationMenuPresentation.goPlaces(statuses: nil, context: .current()).library
		for place in library {
			menu.addItem(placeItem(place, key: placeKeys[place.destination] ?? ""))
		}
		let updater = GoMenuUpdater(folderPlaces: folderPlaces)
		goMenuUpdater = updater
		menu.delegate = updater
		return menu
	}

	static func placeItem(_ place: GoMenuPlace, key: String) -> NSMenuItem {
		let entry = item(
			place.title,
			#selector(ApplicationDelegate.showPlace(_:)),
			key: key,
			modifiers: [.command, .shift],
			symbol: place.symbolName
		)
		entry.representedObject = PlaceChoice(destination: place.destination)
		return entry
	}
}

/// The destination a Go menu item opens, as the item carries it.
final class PlaceChoice: NSObject {
	let destination: NavigationDestination

	init(destination: NavigationDestination) {
		self.destination = destination
	}
}

/// Lists the folders of this Mac at the foot of the Go menu each time it opens.
final class GoMenuUpdater: NSObject, NSMenuDelegate {
	private static let folderTag = 1
	private let folderPlaces: () -> [GoMenuPlace]

	init(folderPlaces: @escaping () -> [GoMenuPlace]) {
		self.folderPlaces = folderPlaces
	}

	func menuNeedsUpdate(_ menu: NSMenu) {
		for entry in menu.items where entry.tag == Self.folderTag {
			menu.removeItem(entry)
		}
		let folders = folderPlaces()
		guard !folders.isEmpty else {
			return
		}
		let separator = NSMenuItem.separator()
		separator.tag = Self.folderTag
		menu.addItem(separator)
		for folder in folders {
			let entry = MainMenuBuilder.placeItem(folder, key: "")
			entry.tag = Self.folderTag
			menu.addItem(entry)
		}
	}
}
