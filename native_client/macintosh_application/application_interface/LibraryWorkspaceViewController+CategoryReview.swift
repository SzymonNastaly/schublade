import AppKit
import ApplicationBindings
import ApplicationPresentation

extension LibraryWorkspaceViewController {
	/// The category itself is the scope, independent of the current search and other filters.
	func reviewOther(_ category: CategoryIdentifier) {
		Task {
			let request = ListingRequest.browse(
				scope: .category(category: category),
				order: .addition,
				filter: ListingFilter()
			)
			do {
				let listing = try await queries.listDocuments(request: request, preceding: nil).listing
				let documents = listing.rows(first: 0, count: listing.rowCount())
					.compactMap { row -> DocumentIdentifier? in
						guard case let .document(record) = row, case .archived = record.condition else { return nil }
						return record.document
					}
				reviewCategories(of: documents, onlyOther: true)
			} catch {
				guard let window = view.window else { return }
				let alert = NSAlert()
				alert.messageText = "Couldn’t Read Other"
				alert.informativeText = "Sync the library and try again."
				await alert.beginSheetModal(for: window)
			}
		}
	}

	func reviewCategories(of documents: [DocumentIdentifier], onlyOther: Bool) {
		guard let window = view.window, window.attachedSheet == nil, !deletionInProgress, categoryReview == nil else {
			return
		}
		let controller = CategoryReviewSheetController(queries: queries, documents: documents, onlyOther: onlyOther)
		categoryReview = controller
		window.beginSheet(controller.panel) { [weak self] _ in
			self?.categoryReview = nil
		}
	}
}
