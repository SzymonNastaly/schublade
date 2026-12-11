import AppKit
import XCTest
@testable import ApplicationInterface

@MainActor
extension ApplicationEndToEndTests {
	func verifyMailImport(
		in window: NSWindow,
		controller: ApplicationController,
		server: ScriptedArchiveProcess,
		token: String
	) async throws {
		let file = repositoryRoot().appending(path: "test_fixtures/documents/telecommunication_invoice_digital.pdf")
		let message = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).eml")
		defer { try? FileManager.default.removeItem(at: message) }
		let body = try """
		Subject: October
		MIME-Version: 1.0
		Content-Type: multipart/mixed; boundary=documents

		--documents
		Content-Type: text/plain

		Private note
		--documents
		Content-Type: application/pdf
		Content-Disposition: attachment; filename="October invoice.pdf"
		Content-Transfer-Encoding: base64

		\(Data(contentsOf: file).base64EncodedString())
		--documents--
		"""
		try Data(body.utf8).write(to: message)
		controller.mainWindowController.showImport(.init(files: [message]))
		let sheet = try XCTUnwrap(window.attachedSheet)
		let submit = try await waitForView(
			"the PDF in the selected message", in: sheet, identifier: InterfaceIdentifier.importSubmit,
			as: NSButton.self
		) { $0.isEnabled }
		XCTAssertEqual(submit.title, "Import 1 PDF")
		submit.performClick(nil)
		let close = try await waitForView(
			"the completed import", in: sheet, identifier: InterfaceIdentifier.importClose, as: NSButton.self
		) { $0.title == "Done" }
		let text = try await server.text(ofDocumentHolding: file, token: token)
		XCTAssertTrue(text.contains("Nordkabel"))
		XCTAssertFalse(text.contains("Private note"))
		close.performClick(nil)
	}
}
