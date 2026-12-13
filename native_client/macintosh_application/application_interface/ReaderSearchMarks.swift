import AppKit
import ApplicationBindings
import PDFKit

/// The words of a search that the reader marks on the page and in the text, and the one a person
/// stepped to with Find Next or Find Previous. Each surface is marked once for each document and
/// search, so a render that changes neither keeps the person's place.
final class ReaderSearchMarks {
	/// How far below the toolbar a match the reader goes to stands, in points.
	private static let matchClearance: CGFloat = 48

	enum Surface {
		case page
		case text
	}

	struct Placement: Equatable {
		let document: DocumentIdentifier
		let terms: [String]
		let pageNumber: UInt32?

		func matchingPage(in document: PDFDocument) -> PDFPage? {
			guard let pageNumber, pageNumber > 0, Int(pageNumber) <= document.pageCount else {
				return nil
			}
			return document.page(at: Int(pageNumber) - 1)
		}
	}

	private let pdfView: PDFView
	private let textView: ExtractedTextView
	private var pageMatches: [PDFSelection] = []
	private var pagePlacement: Placement?
	private var textMatches: [NSRange] = []
	private var textPlacement: Placement?
	private var position = 0

	init(pdfView: PDFView, textView: ExtractedTextView) {
		self.pdfView = pdfView
		self.textView = textView
	}

	func reset() {
		pageMatches = []
		pagePlacement = nil
		textMatches = []
		textPlacement = nil
		textView.string = ""
		textView.widestTableRow = 0
	}

	func count(on surface: Surface) -> Int {
		surface == .page ? pageMatches.count : textMatches.count
	}

	/// Marks the search's words on the page and goes to the first.
	func mark(_ document: PDFDocument, as placement: Placement) {
		guard pagePlacement != placement else {
			return
		}
		pagePlacement = placement
		pageMatches = SearchWordHighlighting.selections(in: document, terms: placement.terms)
		pdfView.highlightedSelections = pageMatches.isEmpty ? nil : pageMatches
		position = 0
		guard !pageMatches.isEmpty || placement.pageNumber != nil else {
			return
		}
		// PDFView scales the page to its width at its next layout, which would move it again.
		Task { @MainActor [weak self] in
			guard let self, pagePlacement == placement else {
				return
			}
			pdfView.layoutDocumentView()
			if let page = placement.matchingPage(in: document) {
				guard let match = pageMatches.firstIndex(where: { $0.pages.first === page }) else {
					// The match may come from recognition on a page without a PDF text layer.
					reveal(page, top: page.bounds(for: pdfView.displayBox).maxY)
					return
				}
				position = match
			}
			reveal(on: .page, selecting: false)
		}
	}

	/// Shows the text as a page to read with the search's words on the find colour, and scrolls to
	/// the first.
	func mark(_ markdown: String, as placement: Placement) {
		guard textPlacement != placement else {
			return
		}
		textPlacement = placement
		let composition = ExtractedTextComposition(markdown: markdown)
		textMatches = SearchWordHighlighting.ranges(in: composition.text.string, terms: placement.terms)
		textView.widestTableRow = composition.widestTableRow
		textView.textStorage?.setAttributedString(Self.markedText(composition.text, matches: textMatches))
		position = 0
		if textMatches.isEmpty {
			textView.scrollToBeginningOfDocument(nil)
		} else {
			reveal(on: .text, selecting: false)
		}
	}

	/// Shows the next match, or the previous one for a negative step, and wraps at either end.
	func step(by step: Int, on surface: Surface) {
		let count = count(on: surface)
		guard count > 0 else {
			return
		}
		position = ((position + step) % count + count) % count
		reveal(on: surface, selecting: true)
	}

	/// A destination at the very top of the view would be behind the toolbar.
	private func reveal(_ page: PDFPage, top: CGFloat) {
		let margin = (pdfView.safeAreaInsets.top + Self.matchClearance) / max(pdfView.scaleFactor, 0.01)
		pdfView.go(to: PDFDestination(
			page: page,
			at: NSPoint(x: page.bounds(for: pdfView.displayBox).minX, y: top + margin)
		))
	}

	private func reveal(on surface: Surface, selecting: Bool) {
		switch surface {
		case .page where pageMatches.indices.contains(position):
			let match = pageMatches[position]
			if selecting {
				pdfView.setCurrentSelection(match, animate: true)
			}
			guard let page = match.pages.first else {
				return
			}
			reveal(page, top: match.bounds(for: page).maxY)
		case .text where textMatches.indices.contains(position):
			let range = textMatches[position]
			// AppKit draws showFindIndicator on a later run loop. A selection change can
			// replace the text before then, leaving that indicator with an invalid range.
			textView.scrollRangeToVisible(range)
			if selecting {
				textView.setSelectedRange(range)
			}
		default:
			break
		}
	}

	/// The text with each match on the find colour, which is yellow in both appearances, so a
	/// match's letters stay dark on it.
	private static func markedText(_ text: NSAttributedString, matches: [NSRange]) -> NSAttributedString {
		let marked = NSMutableAttributedString(attributedString: text)
		for range in matches {
			marked.addAttributes(
				[.backgroundColor: NSColor.findHighlightColor, .foregroundColor: NSColor.black],
				range: range
			)
		}
		return marked
	}
}
