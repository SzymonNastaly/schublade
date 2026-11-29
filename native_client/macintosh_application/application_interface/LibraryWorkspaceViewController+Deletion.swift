import AppKit
import ApplicationBindings
import ApplicationPresentation

/// Deleting the selected document: Document > Delete Document… and Delete in the list ask first,
/// and a token that cannot delete is said before anything is sent.
extension LibraryWorkspaceViewController {
	@objc func deleteSelectedDocumentAction(_: Any?) {
		requestDeletionOfSelectedDocument()
	}

	/// Whether the menu offers the deletion. A field being typed in keeps Command-Delete for its text.
	var offersDocumentDeletion: Bool {
		guard latestWorkspace?.detailMode == .documents, (view.window?.firstResponder as? NSText)?.isEditable != true,
		      case .confirm? = deletionStep
		else {
			return false
		}
		return true
	}

	func requestDeletionOfSelectedDocument() {
		guard latestWorkspace?.detailMode == .documents, let window = view.window, let step = deletionStep else {
			NSSound.beep()
			return
		}
		switch step {
		case .explainTokenCannotDelete:
			presentDeletionNotice(DocumentDeletionWording.tokenCannotDelete, in: window)
		case let .confirm(document):
			let title = listController.shownTitle(of: document) ?? detailLoader.detail?.title ?? "Untitled Document"
			let alert = DocumentDeletionAlert.confirmation(DocumentDeletionWording.confirmation(title: title))
			alert.beginSheetModal(for: window) { [weak self] response in
				if DocumentDeletionAlert.confirmsDeletion(response) {
					self?.delete(document)
				}
			}
		}
	}

	/// Escape in the list ends a search, as it does in the search field.
	func endSearchFromList() {
		guard !latestNavigation.searchText.isEmpty else {
			return
		}
		onNavigationChange? { $0.search("") }
	}

	private var deletionStep: DocumentDeletionStep? {
		DocumentDeletionStep.resolve(
			selection: latestNavigation.selectedDocument,
			archive: latestStatuses.library?.archive
		)
	}

	private func delete(_ document: DocumentIdentifier) {
		Task {
			do throws(DeletionRefusal) {
				try await queries.deleteDocument(document)
				listController.concealDeletedDocument(
					document,
					wasSelected: latestNavigation.selectedDocument == document
				)
			} catch {
				if let window = view.window {
					presentDeletionNotice(DocumentDeletionWording.refusal(error), in: window)
				}
			}
		}
	}

	private func presentDeletionNotice(_ notice: DocumentDeletionNotice, in window: NSWindow) {
		DocumentDeletionAlert.notice(notice).beginSheetModal(for: window) { [weak self] response in
			if notice.offersTokenReplacement, response == .alertFirstButtonReturn {
				self?.onReplaceTokenRequested?()
			}
		}
	}
}
