import ApplicationBindings
import PDFKit
import UIKit
import XCTest
@testable import ApplicationInterface

@MainActor
extension ApplicationEndToEndTests {
	func testATextMatchOpensTheMatchingPageOfTheOriginal() async throws {
		let file = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).pdf")
		defer { try? FileManager.default.removeItem(at: file) }
		let renderer = UIGraphicsPDFRenderer(bounds: CGRect(x: 0, y: 0, width: 400, height: 800))
		try renderer.writePDF(to: file) { context in
			for line in ["Cover", "Electricity consumption", "End"] {
				context.beginPage()
				NSAttributedString(string: line, attributes: [.font: UIFont.systemFont(ofSize: 16)])
					.draw(at: CGPoint(x: 40, y: 32))
			}
		}
		try await Self.addDocument([
			"title": "Meter reading",
			"original_file": file.path,
			"page_count": 3,
			"text": "## Page 1\nCover\n## Page 2\nElectricity consumption\n## Page 3\nEnd",
		])
		let controller = ApplicationController(environment: .isolated())
		controller.launch()
		try await waitUntil("the core starts") { controller.situation != .starting }
		let refusal = try await controller.connect(address: Self.archiveAddress(), token: Self.token)
		XCTAssertNil(refusal)
		let library = LibraryViewController(controller: controller)
		let navigation = UINavigationController(rootViewController: library)
		let window = try TestWindow.showing(navigation)
		defer { window.close() }
		library.searchTextChanged("consump")
		try await waitUntil("the match appears in the list") {
			guard case .excerpt = Self.listedRows(library).first?.passage else { return false }
			return true
		}
		let page = try await Self.tap(XCTUnwrap(Self.listedRows(library).first), in: library)
		try await waitUntil("the matching PDF page is visible") {
			guard let view = page.original?.portableDocumentView, let second = view.document?.page(at: 1),
			      let first = view.highlightedSelections?.first, first.string == "consump" else { return false }
			let match = view.convert(first.bounds(for: second), from: second)
			return view.currentPage === second && view.safeAreaLayoutGuide.layoutFrame.contains(match)
		}
		XCTAssertNil(page.presentedViewController)
		XCTAssertEqual(navigation.viewControllers.count, 2)
		await controller.gateway.shutdown()
	}

	/// Adds one archived document to the scripted archive.
	static func addDocument(_ fields: [String: Any] = [
		"title": "Water bill", "document_date": "2026-11-01", "sender_name": "Stadtwerke",
		"category_name": "Invoice", "summary": "The water bill for October.",
	]) async throws {
		let address = try XCTUnwrap(URL(string: archiveAddress()))
		var request = URLRequest(url: address.appending(path: "scripted/documents"))
		request.httpMethod = "POST"
		request.setValue("application/json", forHTTPHeaderField: "Content-Type")
		var record = fields
		record["identifier"] = UUID().uuidString.lowercased()
		request.httpBody = try JSONSerialization.data(withJSONObject: record)
		let (_, response) = try await URLSession.shared.data(for: request)
		let status = try XCTUnwrap(response as? HTTPURLResponse).statusCode
		guard status == 200 else {
			throw ConditionNotReached(expectation: "POST /scripted/documents answers 200", detail: "status \(status)")
		}
	}
}
