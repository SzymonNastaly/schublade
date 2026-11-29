import ApplicationBindings
import Foundation
import LibraryPresentation

/// What a person currently views in the window: the selected destination, search, order, filter,
/// document, reader tab, inspector visibility, the places Back and Forward reach, and any token
/// replacement in progress.
public struct LibraryNavigationState: Equatable, Sendable {
	public var destination: NavigationDestination
	public private(set) var history = NavigationHistory()
	public var searchText: String
	public var browseOrder: ListingOrder
	/// What the list keeps of its destination. A filter belongs to the place it was chosen in, so
	/// leaving the place, by a visit or by Back and Forward, clears it.
	public var filter: ListingFilter
	public var selectedDocument: DocumentIdentifier?
	/// The tab a person chose.
	public var readerTab: ReaderTab
	/// The document whose text the reader shows for a search's match that its original cannot mark.
	/// The reader turned to it by itself, so `readerTab` keeps the person's choice.
	public var textShownForMatch: DocumentIdentifier?
	public var inspectorVisible: Bool
	public var replacingTokenOrigin: String?

	public init(
		destination: NavigationDestination = .library(.allDocuments, title: nil),
		searchText: String = "",
		browseOrder: ListingOrder = .documentDate,
		filter: ListingFilter = ListingFilter(),
		selectedDocument: DocumentIdentifier? = nil,
		readerTab: ReaderTab = .original,
		inspectorVisible: Bool = true,
		replacingTokenOrigin: String? = nil
	) {
		self.destination = destination
		self.searchText = searchText
		self.browseOrder = browseOrder
		self.filter = filter
		self.selectedDocument = selectedDocument
		self.readerTab = readerTab
		self.inspectorVisible = inspectorVisible
		self.replacingTokenOrigin = replacingTokenOrigin
	}

	/// Takes a search's text. A page such as a folder or Needs Attention has no list to search, so a
	/// search typed there moves to All Documents.
	public mutating func search(_ text: String) {
		searchText = text
		guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
			return
		}
		switch destination {
		case .library:
			break
		case .needsAttention, .folder, .uploads:
			visit(.library(.allDocuments, title: nil))
		}
	}

	/// Moves to a destination, with a document selected there or none, as a step Back returns from.
	/// Choosing the shown destination again only changes the selection.
	public mutating func visit(_ next: NavigationDestination, selecting document: DocumentIdentifier? = nil) {
		if next != destination {
			history.leave(VisitedPlace(destination: destination, selectedDocument: selectedDocument))
			filter = ListingFilter()
		}
		destination = next
		selectedDocument = document
	}

	/// Returns to the place before or after this one with the document selected there, and reports
	/// whether a place `admits` still holds was left to return to.
	@discardableResult
	public mutating func step(
		_ direction: NavigationHistory.Direction,
		admitting admits: (NavigationDestination) -> Bool
	) -> Bool {
		let current = VisitedPlace(destination: destination, selectedDocument: selectedDocument)
		guard let place = history.step(direction, from: current, admitting: admits) else {
			return false
		}
		destination = place.destination
		selectedDocument = place.selectedDocument
		filter = ListingFilter()
		return true
	}

	public var trimmedSearchText: String {
		searchText.trimmingCharacters(in: .whitespacesAndNewlines)
	}

	public var activeListingRequest: ListingRequest? {
		guard case let .library(scope, name) = destination else {
			return nil
		}
		return LibraryScopePresentation.resolve(
			scope: scope,
			name: name,
			searchText: searchText,
			browseOrder: browseOrder,
			filter: filter
		).request
	}

	/// The tab the reader shows: the person's, or the text of the selected document while the search
	/// matched only its text.
	public var shownReaderTab: ReaderTab {
		if let textShownForMatch, textShownForMatch == selectedDocument, !searchTerms.isEmpty {
			return .text
		}
		return readerTab
	}

	public var searchTerms: [String] {
		trimmedSearchText
			.split(whereSeparator: { $0.isWhitespace })
			.map(String.init)
	}
}
