import AppKit
import ApplicationBindings
import ApplicationPresentation

/// The filter a menu item of a filter menu gives, as the item carries it.
final class FilterMenuChoice: NSObject {
	let filter: ListingFilter

	init(filter: ListingFilter) {
		self.filter = filter
	}
}

/// The Filter menu, the same in the toolbar and in View: a submenu for each part with values, then
/// the switches, then Clear Filters. Its items are enabled here and not by validation, because the
/// toolbar's target validates nothing.
enum ListingFilterMenu {
	/// Fills `menu` from `presentation`, or with every item disabled where no list shows.
	static func populate(
		_ menu: NSMenu,
		from presentation: ListingFilterPresentation?,
		target: AnyObject?,
		action: Selector
	) {
		menu.removeAllItems()
		menu.autoenablesItems = false
		let offered = presentation != nil
		let shown = presentation
			?? ListingFilterPresentation.resolve(filter: ListingFilter(), scope: .allDocuments, facets: nil)
		let entry = { (title: String, filter: ListingFilter, isChosen: Bool) -> NSMenuItem in
			let item = NSMenuItem(title: title, action: action, keyEquivalent: "")
			item.target = target
			item.representedObject = FilterMenuChoice(filter: filter)
			item.state = isChosen ? .on : .off
			item.isEnabled = offered
			return item
		}
		for dimension in shown.dimensions where !dimension.isSwitch {
			let parent = NSMenuItem(title: dimension.title, action: nil, keyEquivalent: "")
			let submenu = NSMenu(title: dimension.title)
			submenu.autoenablesItems = false
			for choice in dimension.choices {
				submenu.addItem(entry(choice.title, choice.filter, choice.isChosen))
			}
			parent.submenu = submenu
			parent.isEnabled = offered && dimension.offersChoices
			menu.addItem(parent)
		}
		menu.addItem(.separator())
		for dimension in shown.dimensions where dimension.isSwitch {
			for choice in dimension.choices {
				menu.addItem(entry(choice.title, choice.filter, choice.isChosen))
			}
		}
		menu.addItem(.separator())
		let clearing = entry(ListingFilterPresentation.clearingTitle, ListingFilter(), false)
		clearing.isEnabled = offered && shown.isActive
		menu.addItem(clearing)
	}
}

/// Fills View's Filter submenu each time it opens, from the workspace that would receive its
/// command.
final class FilterMenuUpdater: NSObject, NSMenuDelegate {
	func menuNeedsUpdate(_ menu: NSMenu) {
		let action = #selector(LibraryWorkspaceViewController.chooseListingFilter(_:))
		let workspace = NSApp.target(forAction: action, to: nil, from: nil) as? LibraryWorkspaceViewController
		ListingFilterMenu.populate(menu, from: workspace?.latestWorkspace?.filter, target: nil, action: action)
	}
}
