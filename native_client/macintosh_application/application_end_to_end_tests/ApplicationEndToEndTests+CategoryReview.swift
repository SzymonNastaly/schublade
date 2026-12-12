import AppKit
import XCTest
@testable import ApplicationInterface

@MainActor
extension ApplicationEndToEndTests {
	func verifyCategoryReview(
		in window: NSWindow,
		controller: ApplicationController,
		server: ScriptedArchiveProcess
	) async throws {
		let workspace = try XCTUnwrap(controller.mainWindowController.workspaceController)
		let examples = [
			("Computer Science · Midterm Exam", "University of Talbrück"),
			("Employment Questionnaire", "Nordwind Studio"),
			("Train Ticket · Zürich to Milan", "Alpine Rail"),
			("Transcript of Records", "University of Talbrück"),
		]
		for (index, example) in examples.enumerated() {
			try await server.seedDocument(SeededDocument(
				identifier: "50000000-0000-4000-8000-00000000012\(index)",
				title: example.0,
				documentDate: "2026-11-2\(index)",
				senderName: example.1,
				categoryName: "Other",
				summary: example.0
			))
		}
		workspace.synchronizeLibrary(nil)
		let sidebar = workspace.sidebarController
		let outline = sidebar.outlineView
		func otherRow() -> Int? {
			(0 ..< outline.numberOfRows)
				.first { (outline.item(atRow: $0) as? SidebarItemNode)?.presentation.title == "Other" }
		}
		try await waitForCondition("Other appears in the sidebar") { otherRow() != nil && window.attachedSheet == nil }
		try outline.selectRowIndexes(IndexSet(integer: XCTUnwrap(otherRow())), byExtendingSelection: false)
		let list = workspace.listController
		try await waitForCondition("Other lists four archived documents") { list.shownDocuments == 4 }
		try await verifyReviewSelection(workspace, list: list)
		let menu = NSMenu()
		sidebar.menuNeedsUpdate(menu)
		XCTAssertEqual(menu.items.map(\.title), ["Review Other…"])
		menu.performActionForItem(at: 0)
		try await waitForCondition("review offers to check all of Other") { workspace.categoryReview != nil }
		let sheet = try XCTUnwrap(workspace.categoryReview)
		XCTAssertEqual(sheet.primary.title, "Find Suggestions")
		sheet.primary.performClick(nil)
		try await waitForCondition("four category suggestions are ready") { sheet.primary.title == "Apply 4 Changes" }
		let table = sheet.review.table
		window.attachedSheet?.contentView?.layoutSubtreeIfNeeded()
		let checkbox = try XCTUnwrap(table.view(atColumn: 0, row: 1, makeIfNecessary: true) as? NSButton)
		checkbox.performClick(nil)
		XCTAssertEqual(sheet.primary.title, "Apply 3 Changes")
		sheet.primary.performClick(nil)
		try await waitForCondition("three changes synchronize and the unchecked document remains in Other") {
			workspace.categoryReview == nil && list.shownDocuments == 1
		}
		XCTAssertEqual(list.model.documentIdentifier(at: 1)?.value, "50000000-0000-4000-8000-000000000122")
	}

	private func verifyReviewSelection(
		_ workspace: LibraryWorkspaceViewController,
		list: DocumentListViewController
	) async throws {
		list.tableView.selectRowIndexes(IndexSet([1, 3]), byExtendingSelection: false)
		let menu = NSMenu()
		list.fill(menu, forRow: 3)
		XCTAssertEqual(menu.items.first?.title, "Reclassify 2 Documents…")
		menu.performActionForItem(at: 0)
		let sheet = try XCTUnwrap(workspace.categoryReview)
		sheet.primary.performClick(nil)
		try await waitForCondition("only the two selected documents are proposed") {
			sheet.primary.title == "Apply 2 Changes"
		}
		sheet.cancel.performClick(nil)
		try await waitForCondition("cancel leaves every document in Other") {
			workspace.categoryReview == nil && list.shownDocuments == 4
		}
	}
}
