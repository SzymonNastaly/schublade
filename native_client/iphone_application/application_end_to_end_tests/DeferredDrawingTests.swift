import UIKit
import XCTest
@testable import ApplicationInterface

final class DeferredDrawingTests: XCTestCase {
	func testTheArchiveColorResolvesOnTheDrawingThread() async {
		await Task.detached {
			let traits = UITraitCollection(userInterfaceStyle: .dark)
			let expected = UIColor(red: 92 / 255, green: 168 / 255, blue: 240 / 255, alpha: 1)
			XCTAssertEqual(InterfacePalette.archive.resolvedColor(with: traits), expected)
		}.value
	}
}
