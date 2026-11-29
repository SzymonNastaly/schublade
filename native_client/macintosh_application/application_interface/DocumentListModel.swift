import ApplicationBindings
import ApplicationPresentation
import Foundation

/// Owns the current `DocumentListingSnapshot`, caches row windows, and converts listing headings
/// using `DocumentFormatting`. A deleted document's row is concealed at once, until the listing that
/// lacks it arrives, so every index here counts the rows the table shows.
final class DocumentListModel {
	/// How the document list table should apply a newly fetched `DocumentListingReply`.
	enum Update {
		case reload
		case difference(removed: IndexSet, inserted: IndexSet, revised: IndexSet)
	}

	private struct CachedWindow {
		let firstRow: Int
		let rows: [ListingRow]
	}

	private static let windowSize = 64
	private static let maximumCachedWindows = 4

	private(set) var listing: (any DocumentListingSnapshot)?
	private var listingRowCount = 0
	private var listingDocumentCount = 0
	private var headingPositions = IndexSet()
	private var cachedWindows: [CachedWindow] = []
	private var concealedDocuments: Set<DocumentIdentifier> = []
	private var concealed = ConcealedListingRows()

	var rowCount: Int {
		listingRowCount - concealed.positions.count
	}

	var documentCount: Int {
		listingDocumentCount - concealed.positions.count
	}

	func adopt(
		_ reply: DocumentListingReply,
		preceding: (any DocumentListingSnapshot)?
	) -> Update {
		let previousListing = listing
		listing = reply.listing
		listingRowCount = Int(reply.listing.rowCount())
		listingDocumentCount = Int(reply.listing.documentCount())
		headingPositions = IndexSet(reply.listing.headingPositions().map(Int.init))
		cachedWindows = []
		let concealedBefore = !concealed.isEmpty
		concealedDocuments = concealedDocuments.filter { reply.listing.positionOf(document: $0) != nil }
		concealed = ConcealedListingRows(positions: concealedDocuments.compactMap {
			reply.listing.positionOf(document: $0).map(Int.init)
		})

		// A difference counts the rows of both listings, concealed ones included.
		guard
			!concealedBefore,
			concealed.isEmpty,
			let previousListing,
			let preceding,
			previousListing === preceding,
			let difference = reply.difference
		else {
			return .reload
		}

		return .difference(
			removed: IndexSet(difference.removedPositions.map(Int.init)),
			inserted: IndexSet(difference.insertedPositions.map(Int.init)),
			revised: IndexSet(difference.revisedPositions.map(Int.init))
		)
	}

	func isHeading(at index: Int) -> Bool {
		headingPositions.contains(concealed.listingPosition(ofShownRow: index))
	}

	/// The heading of the section a row stands in.
	func heading(above index: Int) -> ListingHeading? {
		guard let position = headingPositions.integerLessThan(concealed.listingPosition(ofShownRow: index)),
		      case let .heading(heading)? = listingRow(at: position)
		else {
			return nil
		}
		return heading
	}

	func position(of document: DocumentIdentifier) -> Int? {
		listing?.positionOf(document: document).flatMap { concealed.shownRow(ofListingPosition: Int($0)) }
	}

	/// Stops showing a document's row and answers the row it showed in.
	func conceal(_ document: DocumentIdentifier) -> Int? {
		guard let row = position(of: document) else {
			return nil
		}
		concealedDocuments.insert(document)
		concealed = ConcealedListingRows(positions: concealed.positions + [concealed.listingPosition(ofShownRow: row)])
		return row
	}

	func documentIdentifier(at index: Int) -> DocumentIdentifier? {
		guard case let .document(documentRow) = row(at: index) else {
			return nil
		}
		return documentRow.document
	}

	func row(at index: Int) -> ListingRow? {
		guard index >= 0, index < rowCount else {
			return nil
		}
		return listingRow(at: concealed.listingPosition(ofShownRow: index))
	}

	/// Returns the listing's row at `index` from a bounded window LRU cache, loading an aligned 64-row
	/// page when absent.
	private func listingRow(at index: Int) -> ListingRow? {
		guard let listing, index >= 0, index < listingRowCount else {
			return nil
		}

		let windowStart = (index / Self.windowSize) * Self.windowSize
		if let cachePosition = cachedWindows.firstIndex(where: { $0.firstRow == windowStart }) {
			let window = cachedWindows.remove(at: cachePosition)
			cachedWindows.append(window)
			let offset = index - window.firstRow
			return offset < window.rows.count ? window.rows[offset] : nil
		}

		let windowCount = min(Self.windowSize, listingRowCount - windowStart)
		let rows = listing.rows(first: UInt32(windowStart), count: UInt32(windowCount))
		cachedWindows.append(CachedWindow(firstRow: windowStart, rows: rows))
		if cachedWindows.count > Self.maximumCachedWindows {
			cachedWindows.removeFirst()
		}

		let offset = index - windowStart
		return offset < rows.count ? rows[offset] : nil
	}
}
