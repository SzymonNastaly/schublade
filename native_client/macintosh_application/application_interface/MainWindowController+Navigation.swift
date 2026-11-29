import AppKit
import ApplicationBindings
import ApplicationPresentation

/// How the window's navigation changes, and the scope and document it reopens on.
extension MainWindowController {
	func updateNavigation(_ mutate: (inout LibraryNavigationState) -> Void) {
		mutate(&navigation)
		rememberPlace()
		if preferences.inspectorVisible != navigation.inspectorVisible {
			preferences.inspectorVisible = navigation.inspectorVisible
		}
		render(latestSituation)
	}

	func setBrowseOrder(_ order: ListingOrder) {
		updateNavigation { $0.browseOrder = order }
	}

	func setSearchText(_ text: String) {
		guard navigation.searchText != text else {
			return
		}
		updateNavigation { $0.search(text) }
	}

	/// The toolbar's Back, which a sender's documents show, leaves for All Documents when no earlier
	/// place is left.
	func navigateBack() {
		updateNavigation { navigation in
			if !navigation.step(.backward, admitting: destinationIsReachable) {
				navigation.visit(.library(.allDocuments, title: nil))
			}
		}
	}

	@objc func goBackAction(_: Any?) {
		updateNavigation { $0.step(.backward, admitting: destinationIsReachable) }
	}

	@objc func goForwardAction(_: Any?) {
		updateNavigation { $0.step(.forward, admitting: destinationIsReachable) }
	}

	func offersHistoryStep(_ direction: NavigationHistory.Direction) -> Bool {
		workspaceController != nil && navigation.history.offersStep(direction, admitting: destinationIsReachable)
	}

	private func destinationIsReachable(_ destination: NavigationDestination) -> Bool {
		guard case let .running(statuses) = latestSituation else {
			return false
		}
		return destination.isReachable(in: statuses)
	}

	func rememberPlace() {
		if let place = RememberedLibraryPlace(navigation), place != preferences.libraryPlace {
			preferences.libraryPlace = place
		}
	}

	/// The restored place takes the title the sidebar shows now, and a place the sidebar no longer
	/// lists, such as a removed category or Arriving with nothing arriving, leaves All Documents.
	func checkRestoredPlace(against facets: LibraryFacets) {
		guard let place = restoredPlace, case let .running(statuses) = latestSituation else {
			return
		}
		restoredPlace = nil
		guard navigation.destination == .library(place.scope, title: place.scopeName) else {
			return
		}
		let sidebar = SidebarPresentation.resolve(statuses: statuses, facets: facets, context: wordingContextProvider())
		navigation.destination = place.listedDestination(in: sidebar) ?? .library(.allDocuments, title: nil)
		rememberPlace()
	}
}
