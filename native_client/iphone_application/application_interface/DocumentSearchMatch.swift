import ApplicationBindings
import LibraryPresentation
import PDFKit
import UIKit

/// A result can name a page even when the words came from recognition and the PDF has no text layer.
nonisolated struct DocumentSearchMatch: Equatable {
	let searchText: String
	private let pageNumber: UInt32?

	init(searchText: String, passage: RowPassage?) {
		self.searchText = searchText
		pageNumber = if case let .excerpt(_, number) = passage {
			number
		} else {
			nil
		}
	}

	/// Read only the page that produced the excerpt. A missing or invalid page leaves the
	/// original in its ordinary opening position.
	@MainActor
	func openingOffset(in view: PDFView, pages: UIScrollView) -> CGFloat? {
		guard let document = view.document, let pageNumber, pageNumber > 0,
		      Int(pageNumber) <= document.pageCount, let page = document.page(at: Int(pageNumber) - 1)
		else {
			return nil
		}
		let highlights = selections(on: page)
		view.highlightedSelections = highlights
		// PDFView.go(to:) can hide the first lines behind the navigation bar. Align the sheet of
		// paper below it, scrolling farther only for a match below the visible part of a tall page.
		let insets = pages.adjustedContentInset
		let visibleHeight = pages.bounds.height - insets.top - insets.bottom
		let frame = view.convert(page.bounds(for: view.displayBox), from: page)
		var top = pages.convert(frame, from: view).minY - insets.top
		if let first = highlights.first {
			let match = view.convert(first.bounds(for: page), from: page)
			let location = pages.convert(match, from: view)
			if location.maxY > top + insets.top + visibleHeight {
				top = location.midY - insets.top - visibleHeight / 2
			}
		}
		let end = pages.contentSize.height + insets.bottom - pages.bounds.height
		return max(-insets.top, min(top, end))
	}

	@MainActor
	private func selections(on page: PDFPage) -> [PDFSelection] {
		guard let text = page.string else {
			return []
		}
		let selections = SearchTextMarking.matchedRanges(in: text, searchText: searchText).prefix(120)
			.compactMap { page.selection(for: NSRange($0, in: text)) }
		for selection in selections {
			selection.color = UIColor.systemYellow.withAlphaComponent(0.55)
		}
		return selections
	}
}
