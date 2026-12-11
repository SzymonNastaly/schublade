import AppKit
import ApplicationBindings

extension MainWindowController {
	var importDestination: (origin: String, host: String)? {
		guard workspaceController != nil, case let .running(statuses) = latestSituation,
		      case let .configured(origin, host, _, _, false, _)? = statuses.library?.archive
		else {
			return nil
		}
		return (origin, host)
	}

	@objc func importDocuments(_: Any?) {
		showImport(.init())
	}

	func showImport(_ selection: DocumentDropView.Selection) {
		guard let window, window.attachedSheet == nil, let destination = importDestination else {
			return
		}
		let review = DocumentImportController(host: destination.host) { [libraryQueries] document in
			await libraryQueries.importDocument(document, origin: destination.origin)
		}
		let sheet = NSWindow(contentViewController: review)
		sheet.title = "Import Documents"
		sheet.styleMask = [.titled, .fullSizeContentView]
		sheet.titleVisibility = .hidden
		sheet.titlebarAppearsTransparent = true
		window.beginSheet(sheet)
		review.receive(selection)
	}
}
