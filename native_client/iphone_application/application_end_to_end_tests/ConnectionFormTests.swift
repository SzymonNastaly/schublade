import UIKit
import XCTest
@testable import ApplicationInterface

final class ConnectionFormTests: XCTestCase {
	/// The simulator may use a hardware keyboard. Give the form the space above a software keyboard
	/// while the instructions between the token and Connect take several lines.
	@MainActor
	func testTheTokenStaysVisibleWhenTheKeyboardLeavesNoRoomForConnect() async throws {
		let host = UIViewController()
		let window = try TestWindow.showing(host)
		defer { window.close() }
		window.traitOverrides.preferredContentSizeCategory = .accessibilityExtraExtraExtraLarge
		let form = ConnectionFormViewController(
			controller: ApplicationController(environment: .isolated()),
			purpose: .firstConnection
		)
		host.addChild(form)
		form.view.frame = host.view.bounds
		host.view.addSubview(form.view)
		form.didMove(toParent: host)
		window.layoutIfNeeded()

		XCTAssertNil(form.dataSource?.indexPath(for: .token))
		form.changeMethod()
		window.layoutIfNeeded()
		let list = form.collectionView
		let path = try XCTUnwrap(form.dataSource?.indexPath(for: .token))
		list.scrollToItem(at: path, at: .centeredVertically, animated: false)
		list.layoutIfNeeded()
		let token = try XCTUnwrap(Self.tokenField(in: list))
		XCTAssertTrue(token.becomeFirstResponder())
		form.view.frame.size.height -= 330
		window.layoutIfNeeded()
		try await Task.sleep(for: .milliseconds(700))

		let visible = list.bounds.inset(by: list.adjustedContentInset)
		XCTAssertTrue(token.isFirstResponder)
		XCTAssertTrue(visible.contains(token.convert(token.bounds, to: list)))

		window.traitOverrides.preferredContentSizeCategory = .large
		window.layoutIfNeeded()
		try await Task.sleep(for: .milliseconds(500))
		let connect = try XCTUnwrap(form.dataSource?.indexPath(for: .connect))
		let button = try XCTUnwrap(list.layoutAttributesForItem(at: connect)?.frame)
		let resized = list.bounds.inset(by: list.adjustedContentInset)
		XCTAssertTrue(resized.contains(token.convert(token.bounds, to: list)))
		XCTAssertTrue(resized.contains(button))
	}

	@MainActor
	private static func tokenField(in view: UIView) -> TokenField? {
		if let token = view as? TokenField {
			return token
		}
		return view.subviews.lazy.compactMap { tokenField(in: $0) }.first
	}
}
