import AppKit
import ApplicationBindings
import ApplicationPresentation
import LibraryPresentation

/// A deleted document leaves the list at once, and the selection moves to the document below it.
extension DocumentListViewController {
	/// The title a document's row shows, which the deletion's question names.
	func shownTitle(of document: DocumentIdentifier) -> String? {
		guard let row = model.position(of: document), case let .document(documentRow)? = model.row(at: row) else {
			return nil
		}
		return DocumentRowPresentation.from(documentRow, context: wordingContextProvider()).title
	}

	/// Preserve the rest of a selection, including any document the archive refused to delete.
	/// A right-click outside the selection leaves the selection alone.
	func concealDeletedDocument(_ document: DocumentIdentifier) {
		let selection = selectedDocuments
		guard let row = model.conceal(document) else {
			return
		}
		isApplyingTableUpdates = true
		tableView.removeRows(at: IndexSet(integer: row), withAnimation: .effectFade)
		isApplyingTableUpdates = false
		onShownDocumentsChanged?(model.documentCount)
		updateEmptyAndFooterViews()
		var remaining = selection.filter { $0 != document }
		if selection == [document] {
			let successor = ConcealedListingRows.selectionSuccessor(ofRemovedRow: row, rowCount: model.rowCount) {
				!model.isHeading(at: $0)
			}
			remaining = successor.flatMap(model.documentIdentifier(at:)).map { [$0] } ?? []
		}
		restoreSelection(to: remaining, notify: true)
	}
}
