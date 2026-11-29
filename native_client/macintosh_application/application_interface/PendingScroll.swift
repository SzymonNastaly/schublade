import ApplicationBindings

/// Where the list scrolls once its next listing arrives.
enum PendingScroll {
	case unchanged
	/// To the selected document, which came from outside the list: a launch, the menu bar, or a sort.
	case selection
	/// To the first result of a new search or scope, above any document still selected.
	case top

	static func after(_ previous: ListingRequest?, changedTo next: ListingRequest?) -> PendingScroll {
		switch (previous, next) {
		case (nil, _):
			.selection
		case let (.browse(previousScope, _, _)?, .browse(nextScope, _, _)?) where previousScope == nextScope:
			.selection
		default:
			.top
		}
	}
}
