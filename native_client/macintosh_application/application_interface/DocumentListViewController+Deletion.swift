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

	/// Removes a deleted document's row before the listing that lacks it arrives, and selects the
	/// document that took its place while the deleted one was still selected.
	func concealDeletedDocument(_ document: DocumentIdentifier, wasSelected: Bool) {
		guard let row = model.conceal(document) else {
			return
		}
		isApplyingTableUpdates = true
		tableView.removeRows(at: IndexSet(integer: row), withAnimation: .effectFade)
		isApplyingTableUpdates = false
		onShownDocumentsChanged?(model.documentCount)
		updateEmptyAndFooterViews()
		guard wasSelected else {
			return
		}
		let successor = ConcealedListingRows.selectionSuccessor(ofRemovedRow: row, rowCount: model.rowCount) {
			!model.isHeading(at: $0)
		}
		onSelectionChanged(successor.flatMap(model.documentIdentifier(at:)))
	}
}
