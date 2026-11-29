import ApplicationBindings

/// A place the window showed: a destination and the document selected there.
public struct VisitedPlace: Equatable, Sendable {
	public let destination: NavigationDestination
	public let selectedDocument: DocumentIdentifier?

	public init(destination: NavigationDestination, selectedDocument: DocumentIdentifier?) {
		self.destination = destination
		self.selectedDocument = selectedDocument
	}
}

/// The places before and after the one the window shows, which Back and Forward step through, as
/// a browser's history does: a new step forgets the places after it.
public struct NavigationHistory: Equatable, Sendable {
	public enum Direction: Equatable, Sendable {
		case backward
		case forward
	}

	static let retainedPlaces = 50

	/// The places before the shown one, the most recent last.
	public private(set) var earlier: [VisitedPlace] = []
	/// The places Back left, the most recent last.
	public private(set) var later: [VisitedPlace] = []

	public init() {}

	mutating func leave(_ place: VisitedPlace) {
		earlier.append(place)
		if earlier.count > Self.retainedPlaces {
			earlier.removeFirst()
		}
		later = []
	}

	/// Whether a step in the direction reaches a place `admits` still holds.
	public func offersStep(_ direction: Direction, admitting admits: (NavigationDestination) -> Bool) -> Bool {
		self[direction].contains { admits($0.destination) }
	}

	/// The place a step reaches, recording `current` for the step back. A place `admits` no longer
	/// holds, such as a removed folder, is passed over and forgotten.
	mutating func step(
		_ direction: Direction,
		from current: VisitedPlace,
		admitting admits: (NavigationDestination) -> Bool
	) -> VisitedPlace? {
		while let place = self[direction].popLast() {
			if admits(place.destination) {
				self[direction == .backward ? .forward : .backward].append(current)
				return place
			}
		}
		return nil
	}

	private subscript(direction: Direction) -> [VisitedPlace] {
		get { direction == .backward ? earlier : later }
		set {
			switch direction {
			case .backward: earlier = newValue
			case .forward: later = newValue
			}
		}
	}
}

public extension NavigationDestination {
	/// Whether the window can show the destination now: a folder this Mac still collects from, and
	/// Uploads while it collects at all. A scope the sidebar no longer lists shows an empty list.
	func isReachable(in statuses: ApplicationStatuses) -> Bool {
		switch self {
		case .library, .needsAttention:
			true
		case let .folder(folder):
			statuses.collector?.folders.contains { $0.folder.identifier == folder } ?? false
		case .uploads:
			statuses.collector != nil
		}
	}
}
