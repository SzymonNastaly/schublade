import AppKit
import ApplicationPresentation

/// Builds the main menu. Every command of the window is here under the name it has elsewhere, the
/// application's own items carry a symbol as the system's do, and the Help menu lets a person
/// search them. Go opens the places of the sidebar, and Document
/// holds what acts on the selected document.
public enum MainMenuBuilder {
	typealias Workspace = LibraryWorkspaceViewController

	/// The menus' delegates, which a menu holds only weakly.
	static var shareMenuUpdater: ShareMenuUpdater?
	static var goMenuUpdater: GoMenuUpdater?
	static let filterMenuUpdater = FilterMenuUpdater()

	static func installMainMenu(
		offersUpdates: Bool,
		shareableItems: @escaping () -> [Any],
		folderPlaces: @escaping () -> [GoMenuPlace]
	) {
		NSWindow.allowsAutomaticWindowTabbing = false
		let mainMenu = makeMainMenu(
			offersUpdates: offersUpdates,
			shareableItems: shareableItems,
			folderPlaces: folderPlaces
		)
		NSApp.mainMenu = mainMenu
		NSApp.windowsMenu = mainMenu.items.lazy.compactMap(\.submenu).first { $0.title == "Window" }
		NSApp.helpMenu = mainMenu.items.lazy.compactMap(\.submenu).first { $0.title == "Help" }
	}

	public static func makeMainMenu(
		offersUpdates: Bool,
		shareableItems: @escaping () -> [Any],
		folderPlaces: @escaping () -> [GoMenuPlace]
	) -> NSMenu {
		let mainMenu = NSMenu()
		for menu in [
			makeApplicationMenu(offersUpdates: offersUpdates),
			makeFileMenu(),
			makeEditMenu(),
			makeViewMenu(),
			makeGoMenu(folderPlaces: folderPlaces),
			makeDocumentMenu(shareableItems: shareableItems),
			makeWindowMenu(),
			makeHelpMenu(),
		] {
			let root = NSMenuItem()
			root.submenu = menu
			mainMenu.addItem(root)
		}
		return mainMenu
	}

	/// The Dock tile's menu: Pause or Resume Uploads and Add Folder… while this Mac collects.
	public static func makeDockMenu(_ commands: [DockMenuCommand], target: AnyObject?) -> NSMenu {
		let menu = NSMenu()
		for command in commands {
			let action = switch command {
			case .controlUploads: #selector(ApplicationDelegate.controlUploadsFromDock(_:))
			case .addFolder: #selector(ApplicationDelegate.addFolderFromDock(_:))
			}
			let entry = NSMenuItem(title: command.title, action: action, keyEquivalent: "")
			entry.target = target
			menu.addItem(entry)
		}
		return menu
	}

	private static func makeApplicationMenu(offersUpdates: Bool) -> NSMenu {
		let menu = NSMenu(title: "Schublade")
		menu.addItem(item("About Schublade", #selector(NSApplication.orderFrontStandardAboutPanel(_:))))
		if offersUpdates {
			menu.addItem(item("Check for Updates…", #selector(ApplicationDelegate.checkForUpdates(_:))))
		}
		menu.addItem(.separator())
		menu.addItem(item("Settings…", #selector(ApplicationDelegate.showSettings(_:)), key: ","))
		menu.addItem(.separator())
		menu.addItem(item("Hide Schublade", #selector(NSApplication.hide(_:)), key: "h"))
		menu.addItem(item(
			"Hide Others",
			#selector(NSApplication.hideOtherApplications(_:)),
			key: "h",
			modifiers: [.command, .option]
		))
		menu.addItem(item("Show All", #selector(NSApplication.unhideAllApplications(_:))))
		menu.addItem(.separator())
		menu.addItem(item("Quit Schublade", #selector(NSApplication.terminate(_:)), key: "q"))
		return menu
	}

	private static func makeFileMenu() -> NSMenu {
		let menu = NSMenu(title: "File")
		menu.items = [
			item(
				"Import Documents…",
				#selector(MainWindowController.importDocuments(_:)),
				key: "I",
				modifiers: [.command, .shift],
				symbol: "square.and.arrow.down"
			),
			.separator(),
			item(
				"Add Folder…",
				#selector(Workspace.enrollFolderAction(_:)),
				key: "O",
				modifiers: [.command, .shift],
				symbol: "folder.badge.plus"
			),
			item("Remove Folder…", #selector(Workspace.removeShownFolderAction(_:)), symbol: "minus.circle"),
			item(
				"Pause Uploads",
				#selector(Workspace.toggleUploadPauseAction(_:)),
				key: "p",
				modifiers: [.command, .option],
				symbol: "pause.circle"
			),
			.separator(),
			item("Synchronize Now", #selector(Workspace.synchronizeLibrary(_:)), key: "r", symbol: "arrow.clockwise"),
			.separator(),
			item("Close Window", #selector(NSWindow.performClose(_:)), key: "w"),
		]
		return menu
	}

	private static func makeEditMenu() -> NSMenu {
		let menu = NSMenu(title: "Edit")
		menu.addItem(item("Undo", Selector(("undo:")), key: "z"))
		menu.addItem(item("Redo", Selector(("redo:")), key: "Z", modifiers: [.command, .shift]))
		menu.addItem(.separator())
		menu.addItem(item("Cut", #selector(NSText.cut(_:)), key: "x"))
		menu.addItem(item("Copy", #selector(NSText.copy(_:)), key: "c"))
		menu.addItem(item("Paste", #selector(NSText.paste(_:)), key: "v"))
		menu.addItem(item("Select All", #selector(NSText.selectAll(_:)), key: "a"))
		menu.addItem(.separator())

		let findMenu = NSMenu(title: "Find")
		findMenu.addItem(item("Search", #selector(Workspace.focusSearchFieldAction(_:)), key: "f"))
		findMenu.addItem(item("Find Next", #selector(MainWindowController.findNextMatch(_:)), key: "g"))
		findMenu.addItem(item(
			"Find Previous",
			#selector(MainWindowController.findPreviousMatch(_:)),
			key: "G",
			modifiers: [.command, .shift]
		))
		let find = NSMenuItem(title: "Find", action: nil, keyEquivalent: "")
		find.submenu = findMenu
		menu.addItem(find)
		return menu
	}

	private static func makeViewMenu() -> NSMenu {
		let menu = NSMenu(title: "View")
		menu.addItem(makeSortMenuItem())
		menu.addItem(makeFilterMenuItem())
		menu.addItem(.separator())
		menu.addItem(item(
			"Hide Sidebar",
			#selector(NSSplitViewController.toggleSidebar(_:)),
			key: "s",
			modifiers: [.command, .control]
		))
		menu.addItem(item("Hide Inspector", #selector(NSSplitViewController.toggleInspector(_:)), key: "i"))
		// Option shows the inspector's former key, which keeps working.
		let formerInspectorKey = item(
			"Hide Inspector",
			#selector(NSSplitViewController.toggleInspector(_:)),
			key: "i",
			modifiers: [.command, .option]
		)
		formerInspectorKey.isAlternate = true
		menu.addItem(formerInspectorKey)
		menu.addItem(.separator())
		menu.addItem(item(
			"Enter Full Screen",
			#selector(NSWindow.toggleFullScreen(_:)),
			key: "f",
			modifiers: [.command, .control]
		))
		return menu
	}

	private static func makeSortMenuItem() -> NSMenuItem {
		let sortMenu = NSMenu(title: "Sort By")
		for (tag, choice) in SortOrderMenu.entries.enumerated() {
			let entry = item(choice.title, #selector(Workspace.selectSortOrder(_:)))
			entry.tag = tag
			sortMenu.addItem(entry)
		}
		let sortItem = NSMenuItem(title: "Sort By", action: nil, keyEquivalent: "")
		sortItem.submenu = sortMenu
		return sortItem
	}

	/// Filled each time it opens, because its values are the archive's years, people, categories,
	/// and tags.
	private static func makeFilterMenuItem() -> NSMenuItem {
		let filterMenu = NSMenu(title: "Filter")
		filterMenu.delegate = filterMenuUpdater
		let filterItem = NSMenuItem(title: "Filter", action: nil, keyEquivalent: "")
		filterItem.submenu = filterMenu
		return filterItem
	}

	private static func makeWindowMenu() -> NSMenu {
		let menu = NSMenu(title: "Window")
		menu.addItem(item("Minimize", #selector(NSWindow.performMiniaturize(_:)), key: "m"))
		menu.addItem(item("Zoom", #selector(NSWindow.performZoom(_:))))
		menu.addItem(.separator())
		menu.addItem(item("Library", #selector(ApplicationDelegate.showLibraryWindow(_:)), key: "0"))
		menu.addItem(.separator())
		menu.addItem(item("Bring All to Front", #selector(NSApplication.arrangeInFront(_:))))
		return menu
	}

	/// The system adds its search field, which finds the menus' items.
	private static func makeHelpMenu() -> NSMenu {
		let menu = NSMenu(title: "Help")
		menu.addItem(item(ApplicationMenuPresentation.helpTitle, #selector(ApplicationDelegate.showHelp(_:)), key: "?"))
		return menu
	}

	static func item(
		_ title: String,
		_ action: Selector,
		key: String = "",
		modifiers: NSEvent.ModifierFlags = .command,
		symbol: String? = nil
	) -> NSMenuItem {
		let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
		item.keyEquivalentModifierMask = modifiers
		item.image = symbol.flatMap { NSImage(systemSymbolName: $0, accessibilityDescription: nil) }
		return item
	}
}
