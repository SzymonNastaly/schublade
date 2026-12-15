import Foundation
import SubmissionQueue
import UniformTypeIdentifiers
import XCTest

final class ShareIntakeTests: XCTestCase {
	func testOnlyTheSharedPDFIsQueuedEvenWhenAnImageClaimsToBeAPDF() async throws {
		let directory = try DocumentImport.workingDirectory()
		defer { try? FileManager.default.removeItem(at: directory) }
		let queue = SubmissionQueue(root: directory.appending(path: "queue", directoryHint: .isDirectory))
		let letter = try TestLetter.write(
			"A letter from the Stadtwerke about the electricity bill shared from Mail",
			to: directory.appending(path: "Letter")
		)
		let sharedAt = Date(timeIntervalSince1970: 1_795_420_800)

		XCTAssertNil(DocumentImport.preferredType(among: [.heic, .png, .jpeg, .webP]))
		XCTAssertEqual(DocumentImport.preferredType(among: [.jpeg, .pdf]), .pdf)
		let entry = try await ShareIntake.receive(
			ShareIntake.SharedFile(file: letter, type: .pdf, suggestedName: "Letter from the Stadtwerke.pdf"),
			into: queue,
			now: sharedAt
		)
		XCTAssertEqual(entry.manifest.fileName, "Letter from the Stadtwerke.pdf")
		XCTAssertEqual(entry.manifest.origin, .share)
		XCTAssertEqual(entry.manifest.uploadClaimedAt, sharedAt)
		XCTAssertNotNil(queue.pictureFile(of: entry.id))

		let picture = directory.appending(path: "Image.pdf")
		try Data([0xFF, 0xD8, 0xFF, 0xE0]).write(to: picture)
		do {
			_ = try await ShareIntake.receive(
				ShareIntake.SharedFile(file: picture, type: .pdf, suggestedName: nil),
				into: queue
			)
			XCTFail("An image cannot be shared as a PDF")
		} catch {
			XCTAssertEqual(error as? DocumentImport.ImportFailure, .unacceptedKind("Image.pdf"))
		}
		XCTAssertEqual(queue.entries().map(\.id), [entry.id])
	}
}
