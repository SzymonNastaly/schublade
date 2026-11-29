import AppKit
import ApplicationBindings
import ApplicationPresentation
import LibraryPresentation

/// The commands that apply without the window: the places of the Go menu, which open the window
/// on them, Schublade Help, and the Dock tile's menu.
extension ApplicationDelegate: NSMenuItemValidation {
	var statuses: ApplicationStatuses? {
		guard case let .running(statuses) = controller.situation else {
			return nil
		}
		return statuses
	}

	var goPlaces: (library: [GoMenuPlace], folders: [GoMenuPlace]) {
		ApplicationMenuPresentation.goPlaces(statuses: statuses, context: .current())
	}

	public func validateMenuItem(_ menuItem: NSMenuItem) -> Bool {
		guard menuItem.action == #selector(showPlace(_:)) else {
			return true
		}
		guard let choice = menuItem.representedObject as? PlaceChoice else {
			return false
		}
		let places = goPlaces
		return (places.library + places.folders).first { $0.destination == choice.destination }?.isAvailable ?? false
	}

	@objc func showPlace(_ sender: NSMenuItem) {
		guard let choice = sender.representedObject as? PlaceChoice else {
			return
		}
		controller.mainWindowController.show(choice.destination, selecting: nil)
	}

	@objc func showHelp(_: Any?) {
		let language = Locale.preferredLanguages.first
			.flatMap { Locale.Language(identifier: $0).languageCode?.identifier }
		if let page = URL(string: ApplicationMenuPresentation.supportPageAddress(languageCode: language)) {
			NSWorkspace.shared.open(page)
		}
	}

	public func applicationDockMenu(_: NSApplication) -> NSMenu? {
		let commands = ApplicationMenuPresentation.dockCommands(statuses: statuses)
		return commands.isEmpty ? nil : MainMenuBuilder.makeDockMenu(commands, target: self)
	}

	@objc func controlUploadsFromDock(_: Any?) {
		guard let command = UploadPauseCommand.offered(by: statuses?.collector) else {
			return
		}
		Task {
			do throws(ApplicationFault) {
				try await controller.collectorCommands.controlUploads(command)
			} catch {
				let alert = NSAlert()
				alert.messageText = command.failureTitle
				alert.informativeText = LibraryFailureWording.faultSentence(error)
				NSApp.activate()
				alert.runModal()
			}
		}
	}

	@objc func addFolderFromDock(_: Any?) {
		controller.statusItem.onAddFolder?()
	}
}
