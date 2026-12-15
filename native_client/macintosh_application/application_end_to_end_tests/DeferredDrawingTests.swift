import AppKit
import XCTest
@testable import ApplicationInterface

/// AppKit can draw an image or resolve a color long after the window requested it.
final class DeferredDrawingTests: XCTestCase {
	@MainActor
	func testImagesCreatedOnTheMainThreadDrawOnAnotherThread() async {
		let glyph = DrawerGlyph.image(.submitting, frame: 3)
		let illustration = DrawerGlyph.emptyDrawer(width: 100)
		await Task.detached {
			XCTAssertFalse(Thread.isMainThread)
			XCTAssertNotNil(glyph.tiffRepresentation)
			XCTAssertNotNil(illustration.tiffRepresentation)
		}.value
	}

	func testTheArchiveColorResolvesOnTheDrawingThread() async throws {
		try await Task.detached {
			let appearance = try XCTUnwrap(NSAppearance(named: .darkAqua))
			appearance.performAsCurrentDrawingAppearance {
				let expected = NSColor(srgbRed: 125 / 255, green: 184 / 255, blue: 1, alpha: 1)
				XCTAssertEqual(InterfacePalette.archive.usingColorSpace(.sRGB), expected)
			}
		}.value
	}
}
