import LibraryPresentation
import UIKit
import XCTest
@testable import ApplicationInterface

final class DocumentDetailsTests: XCTestCase {
	/// A fact crossing the toolbar used to grow by the part of its height behind the bar.
	/// With enough layout passes to resolve that height, UIKit stopped the application.
	@MainActor
	func testFactsKeepTheirHeightWhileScrollingPastTheToolbar() async throws {
		let page = UIViewController()
		let window = try TestWindow.showing(page)
		defer { window.close() }
		let details = DocumentDetailsViewController(showScope: { _ in }, showText: {})
		let sheet = DocumentDetailsSheet(
			details: details,
			toolbarItems: [UIBarButtonItem(systemItem: .action)],
			page: page,
			preferences: ApplicationPreferences(defaults: .standard),
			covering: { _ in }
		)
		let fact = InspectorDetailRow(label: "Date", displayValue: "27 Aug 2026", copyValue: nil, linkedScope: nil)
		details.show(DocumentDetailPresentation(
			title: "Invoice",
			headerSubtitle: "",
			detailRows: Array(repeating: fact, count: 25),
			tags: [],
			summary: nil,
			fileFacts: [],
			archivePageURL: nil,
			originalKind: .portableDocument,
			suggestedFileName: "Invoice.pdf"
		))
		sheet.present(animated: false)
		try await waitUntil("the sheet opens") { page.presentedViewController?.isBeingPresented == false }
		let list = try XCTUnwrap(details.view.subviews.compactMap { $0 as? UICollectionView }.first)
		// Scroll one sheet height in steps so that several identical facts cross the toolbar.
		var heights = Set<CGFloat>()
		for position in stride(from: 0, to: list.bounds.height, by: 60) {
			list.contentOffset.y = position
			list.layoutIfNeeded()
			for indexPath in list.indexPathsForVisibleItems where indexPath.section == 1 {
				let cell = try XCTUnwrap(list.cellForItem(at: indexPath))
				heights.insert(cell.bounds.height)
			}
		}
		XCTAssertEqual(heights.count, 1)
	}
}
