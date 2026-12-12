import AppKit
import ApplicationBindings
import ApplicationPresentation

/// Every deletion command confirms one fixed set of identifiers, even if the listing changes.
extension LibraryWorkspaceViewController {
	@objc func deleteSelectedDocumentsAction(_: Any?) {
		requestDeletionOfSelectedDocuments()
	}

	var offersDocumentDeletion: Bool {
		latestWorkspace?.detailMode == .documents && !deletionInProgress
			&& (view.window?.firstResponder as? NSText)?.isEditable != true
			&& listController.tableView.numberOfSelectedRows > 0
			&& latestStatuses.library?.archive.permitsDeletion == true
	}

	func requestDeletionOfSelectedDocuments() {
		requestDeletion(of: listController.selectedDocuments)
	}

	func requestDeletion(of documents: [DocumentIdentifier]) {
		guard latestWorkspace?.detailMode == .documents, !deletionInProgress, let window = view.window,
		      window.attachedSheet == nil,
		      let step = DocumentDeletionStep.resolve(selection: documents, archive: latestStatuses.library?.archive)
		else {
			NSSound.beep()
			return
		}
		switch step {
		case .explainTokenCannotDelete:
			presentDeletionNotice(DocumentDeletionWording.tokenCannotDelete, in: window)
		case let .confirm(targets):
			let wording: DocumentDeletionConfirmation
			if targets.count == 1, let document = targets.first {
				guard let title = listController.shownTitle(of: document) else {
					return
				}
				wording = DocumentDeletionWording.confirmation(title: title)
			} else {
				wording = DocumentDeletionWording.confirmation(count: targets.count)
			}
			DocumentDeletionAlert.ask(wording, in: window) { [weak self] in
				self?.delete(targets, in: window)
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

	private func delete(_ documents: [DocumentIdentifier], in window: NSWindow) {
		deletionInProgress = true
		Task {
			defer { deletionInProgress = false }
			let progress = documents.count > 1 ? DocumentDeletionProgress(count: documents.count, in: window) : nil
			var result = DocumentDeletionResult(count: documents.count)
			for (index, document) in documents.enumerated() {
				guard progress?.stopped != true else {
					break
				}
				let title = listController.shownTitle(of: document) ?? "Untitled Document"
				progress?.advance(to: index, title: title)
				do throws(DeletionRefusal) {
					try await queries.deleteDocument(document)
					listController.concealDeletedDocument(document)
					result.recordDeletion()
				} catch {
					result.recordRefusal(error, title: title)
					if case .StillIngesting = error {
						continue
					}
					break
				}
			}
			progress?.finish()
			if let notice = result.notice {
				presentDeletionNotice(notice, in: window)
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
