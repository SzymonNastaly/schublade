/// The rows of a listing the list no longer shows, such as a document deleted a moment ago, until
/// the listing that lacks them arrives. Positions count the listing's rows; shown rows count the
/// table's.
public struct ConcealedListingRows: Equatable, Sendable {
	/// The concealed listing positions in ascending order.
	public private(set) var positions: [Int]

	public init(positions: [Int] = []) {
		self.positions = Array(Set(positions)).sorted()
	}

	public var isEmpty: Bool {
		positions.isEmpty
	}

	/// The shown row of a listing position, or `nil` for a concealed one.
	public func shownRow(ofListingPosition position: Int) -> Int? {
		positions.contains(position) ? nil : position - positions.prefix { $0 < position }.count
	}

	public func listingPosition(ofShownRow row: Int) -> Int {
		var position = row
		for concealed in positions where concealed <= position {
			position += 1
		}
		return position
	}

	/// The row that takes the selection once the row at `removedRow` has left the table: the first
	/// document at or below its place, else the nearest one above.
	public static func selectionSuccessor(
		ofRemovedRow removedRow: Int,
		rowCount: Int,
		isDocument: (Int) -> Bool
	) -> Int? {
		let start = min(max(removedRow, 0), rowCount)
		return (start ..< rowCount).first(where: isDocument)
			?? (0 ..< start).last(where: isDocument)
	}
}
