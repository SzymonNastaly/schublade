import AppKit
import XCTest
@testable import ApplicationInterface

@MainActor
extension ApplicationEndToEndTests {
	func verifyDocumentDeletion(in window: NSWindow, controller: ApplicationController) async throws {
		let workspace = try XCTUnwrap(controller.mainWindowController.workspaceController)
		let list = workspace.listController
		let table = list.tableView
		XCTAssertTrue(table.allowsMultipleSelection)
		table.selectAll(nil)
		XCTAssertEqual(table.selectedRowIndexes, IndexSet([1, 3, 5, 6, 7, 8, 9]))
		table.selectRowIndexes(IndexSet([5, 7, 8]), byExtendingSelection: false)
		XCTAssertNil(controller.mainWindowController.navigation.selectedDocument)
		let targets = list.selectedDocuments
		let survivor = try XCTUnwrap(list.model.documentIdentifier(at: 6))
		let menu = NSMenu()
		list.fill(menu, forRow: 6)
		XCTAssertEqual(menu.items.last?.title, "Delete Document…")
		menu.performActionForItem(at: menu.numberOfItems - 1)
		try await pressKey(in: window, code: 53, character: "\u{1b}")
		try await waitForCondition("Escape cancels the deletion") { window.attachedSheet == nil }
		XCTAssertEqual(list.selectedDocuments, targets)
		list.fill(menu, forRow: 7)
		XCTAssertEqual(
			menu.items.filter { !$0.isSeparatorItem }.map(\.title),
			["Reclassify 3 Documents…", "Delete 3 Documents…"]
		)
		menu.performActionForItem(at: menu.numberOfItems - 1)
		try await pressKey(in: window, code: 36, character: "\r")
		try await waitForCondition("Return deletes only the three selected documents") {
			window.attachedSheet == nil && targets.allSatisfy { list.model.position(of: $0) == nil }
		}
		XCTAssertNotNil(list.model.position(of: survivor))
		XCTAssertEqual(list.shownDocuments, 4)
		try table.selectRowIndexes(
			IndexSet(integer: XCTUnwrap(list.model.position(of: survivor))),
			byExtendingSelection: false
		)
		table.onDeleteSelectedDocuments?()
		try await pressKey(in: window, code: 76, character: "\u{3}")
		try await waitForCondition("keypad Enter deletes the selected document") {
			window.attachedSheet == nil && list.model.position(of: survivor) == nil
		}
		try await verifyPartialDeletion(in: window, list: list)
	}

	private func verifyPartialDeletion(in window: NSWindow, list: DocumentListViewController) async throws {
		let processing = try XCTUnwrap(list.model.documentIdentifier(at: 1))
		let statement = try XCTUnwrap(list.model.documentIdentifier(at: 3))
		list.tableView.selectRowIndexes(IndexSet([1, 3]), byExtendingSelection: false)
		list.tableView.onDeleteSelectedDocuments?()
		try await pressKey(in: window, code: 36, character: "\r")
		try await waitForCondition("the archive refused the processing document but deleted the statement") {
			window.attachedSheet?.defaultButtonCell?.title == "OK" && list.model.position(of: statement) == nil
		}
		XCTAssertEqual(list.selectedDocuments, [processing])
		window.attachedSheet?.defaultButtonCell?.performClick(nil)
		try await waitForCondition("the single refusal notice closes") { window.attachedSheet == nil }
	}

	private func pressKey(in window: NSWindow, code: UInt16, character: String) async throws {
		try await waitForCondition("the confirmation sheet opens") { window.attachedSheet?.isVisible == true }
		let sheet = try XCTUnwrap(window.attachedSheet)
		XCTAssertEqual(sheet.defaultButtonCell?.title, "Delete")
		let event = try XCTUnwrap(NSEvent.keyEvent(
			with: .keyDown, location: .zero, modifierFlags: code == 76 ? .numericPad : [],
			timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: sheet.windowNumber,
			context: nil, characters: character, charactersIgnoringModifiers: character, isARepeat: false, keyCode: code
		))
		XCTAssertTrue(sheet.performKeyEquivalent(with: event))
	}
}
