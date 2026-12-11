import PDFKit
import UIKit
import XCTest
@testable import ApplicationInterface

final class PhotoScanTests: XCTestCase {
	@MainActor
	func testACroppedPhotographAndItsRotationFormTwoPagesOfOnePDF() async throws {
		let format = UIGraphicsImageRendererFormat()
		format.scale = 1
		let picture = UIGraphicsImageRenderer(size: CGSize(width: 600, height: 800), format: format).image { context in
			UIColor.white.setFill()
			context.fill(CGRect(x: 100, y: 100, width: 400, height: 600))
		}
		let source = try XCTUnwrap(picture.cgImage)
		let corners = PageCorners(points: [
			CGPoint(x: 0.2, y: 0.1), CGPoint(x: 0.8, y: 0.1),
			CGPoint(x: 0.8, y: 0.9), CGPoint(x: 0.2, y: 0.9),
		])
		let first = await PhotoScan.render(source, corners: corners, enhance: true)
		let rotated = await PhotoScan.rotate(source)
		let second = try await PhotoScan.render(XCTUnwrap(rotated), corners: corners.rotated(), enhance: false)
		let pages = try [XCTUnwrap(first), XCTUnwrap(second)].map { UIImage(cgImage: $0) }
		let file = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).pdf")
		defer { try? FileManager.default.removeItem(at: file) }
		_ = try ScanDocumentWriter.write(pages: pages, to: file)
		let document = try XCTUnwrap(PDFDocument(url: file))
		XCTAssertEqual(document.pageCount, 2)
		let portrait = try XCTUnwrap(document.page(at: 0)).bounds(for: .mediaBox)
		let landscape = try XCTUnwrap(document.page(at: 1)).bounds(for: .mediaBox)
		XCTAssertEqual(portrait.width, 86.4, accuracy: 1)
		XCTAssertEqual(portrait.height, 153.6, accuracy: 1)
		XCTAssertEqual(landscape.width, 153.6, accuracy: 1)
		XCTAssertEqual(landscape.height, 86.4, accuracy: 1)
	}
}
