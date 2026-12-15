import Foundation
import XCTest
@testable import ApplicationInterface

final class OriginalFileCopyTests: XCTestCase {
	func testReplacingAnExportPreservesTheOldFileUntilTheCopySucceeds() throws {
		let folder = URL.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
		try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
		defer { try? FileManager.default.removeItem(at: folder) }
		let original = folder.appending(path: "original.pdf")
		let destination = folder.appending(path: "My notes.pdf")
		try Data("previous notes".utf8).write(to: destination)

		XCTAssertThrowsError(try OriginalFileCopy.write(from: original, to: destination))
		XCTAssertEqual(try Data(contentsOf: destination), Data("previous notes".utf8))

		try Data("new contents".utf8).write(to: original)
		try OriginalFileCopy.write(from: original, to: destination)
		XCTAssertEqual(try Data(contentsOf: destination), Data("new contents".utf8))
	}

	func testAnExportCannotReplaceADirectory() throws {
		let folder = URL.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
		let destination = folder.appending(path: "existing.pdf", directoryHint: .isDirectory)
		try FileManager.default.createDirectory(at: destination, withIntermediateDirectories: true)
		defer { try? FileManager.default.removeItem(at: folder) }
		let original = folder.appending(path: "original.pdf")
		let notes = destination.appending(path: "notes.txt")
		try Data("original".utf8).write(to: original)
		try Data("notes".utf8).write(to: notes)

		XCTAssertThrowsError(try OriginalFileCopy.write(from: original, to: destination))
		XCTAssertEqual(try Data(contentsOf: notes), Data("notes".utf8))
		XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: folder.path).sorted(), [
			"existing.pdf", "original.pdf",
		])
	}
}
