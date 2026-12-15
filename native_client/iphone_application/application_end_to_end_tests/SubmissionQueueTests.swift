import Foundation
import XCTest
@testable import SubmissionQueue

final class SubmissionQueueTests: XCTestCase {
	private static let document = "0b7c4c1e-5d1f-4b8e-9a43-2f6d1c0e7a51"
	private static let archivedAt = Date(timeIntervalSince1970: 1_795_420_800)

	func testACopiedManifestCannotPresentTheSameSubmissionTwice() throws {
		let queue = try Self.queue()
		defer { try? FileManager.default.removeItem(at: queue.root.deletingLastPathComponent()) }
		let entry = try Self.enqueueLetter(into: queue)
		let directory = try XCTUnwrap(queue.documentFile(of: entry)).deletingLastPathComponent()
		let other = UUID()
		let duplicate = directory.deletingLastPathComponent().appending(path: other.uuidString)
		try FileManager.default.copyItem(at: directory, to: duplicate)

		let reopened = SubmissionQueue(root: queue.root)
		XCTAssertEqual(reopened.entries().map(\.id), [entry.id])
		XCTAssertNil(reopened.entry(other))
	}

	/// Another process may record an answer after the archived one, such as the share extension's
	/// late upload or a body prepared after the document left.
	func testAnArchivedAnswerStandsWhateverIsRecordedAfterIt() throws {
		let queue = try Self.queue()
		let entry = try Self.enqueueLetter(into: queue)

		try queue.record(
			.archived(document: Self.document, alreadyHeld: false, answeredAt: Self.archivedAt),
			for: entry.id
		)
		try queue.record(.rejected(reason: "The file is no longer on this iPhone.", answeredAt: .now), for: entry.id)
		try queue.receive(nil, for: SubmissionAttempt(submission: entry.id))

		XCTAssertEqual(
			queue.entry(entry.id)?.answer,
			.archived(document: Self.document, alreadyHeld: false, answeredAt: Self.archivedAt)
		)
	}

	/// When both processes send one submission, the archive answers one upload as newly archived and
	/// the other as already held, in either order, and the submission shows the document as new.
	func testANewlyArchivedAnswerStandsOverAnAlreadyHeldOneInEitherOrder() throws {
		let queue = try Self.queue()
		let heldAnsweredLast = try Self.enqueueLetter(into: queue)
		let newlyAnsweredLast = try Self.enqueueLetter(into: queue)
		let newly = SubmissionAnswerRecord.archived(
			document: Self.document,
			alreadyHeld: false,
			answeredAt: Self.archivedAt
		)
		let held = SubmissionAnswerRecord.archived(
			document: Self.document,
			alreadyHeld: true,
			answeredAt: Self.archivedAt.addingTimeInterval(5)
		)

		try queue.record(newly, for: heldAnsweredLast.id)
		try queue.record(held, for: heldAnsweredLast.id)
		try queue.record(held, for: newlyAnsweredLast.id)
		try queue.record(newly, for: newlyAnsweredLast.id)

		XCTAssertEqual(queue.entry(heldAnsweredLast.id)?.answer, newly)
		XCTAssertEqual(queue.entry(newlyAnsweredLast.id)?.answer, newly)
	}

	/// The other process's archived answer removed the document after this one read the entry.
	func testPreparingASubmissionWhoseDocumentIsGoneAnswersTheAnswerItHolds() async throws {
		let queue = try Self.queue()
		let entry = try Self.enqueueLetter(into: queue)
		try queue.record(
			.archived(document: Self.document, alreadyHeld: false, answeredAt: Self.archivedAt),
			for: entry.id
		)

		let preparation = await queue.prepare(entry, archiveOrigin: "http://127.0.0.1:9", credentials: .processMemory)

		guard case let .answered(answer) = preparation else {
			return XCTFail("a body was prepared for a document that is gone")
		}
		XCTAssertEqual(answer, .archived(document: Self.document, alreadyHeld: false, answeredAt: Self.archivedAt))
	}

	/// After the share extension's claim lapsed, the application sends the submission again while the
	/// extension's upload may still wait to read its body.
	func testAnAnswerToOneUploadLeavesTheBodyOfAnotherInPlace() throws {
		let queue = try Self.queue()
		let entry = try Self.enqueueLetter(into: queue)
		let extensionUpload = SubmissionAttempt(submission: entry.id)
		let applicationUpload = SubmissionAttempt(submission: entry.id)
		for attempt in [extensionUpload, applicationUpload] {
			try Data("the body of one upload".utf8).write(to: queue.bodyFile(of: attempt))
		}

		try queue.receive(nil, for: applicationUpload)

		XCTAssertTrue(FileManager.default
			.fileExists(atPath: queue.bodyFile(of: extensionUpload).path(percentEncoded: false)))
		XCTAssertFalse(FileManager.default
			.fileExists(atPath: queue.bodyFile(of: applicationUpload).path(percentEncoded: false)))
	}

	/// A force quit cancels an upload, which is never answered, so no answer to it removes its body.
	func testAnArchivedAnswerRemovesTheBodyOfAnUploadThatWasNeverAnswered() throws {
		let queue = try Self.queue()
		let entry = try Self.enqueueLetter(into: queue)
		let cancelledUpload = SubmissionAttempt(submission: entry.id)
		let answeredUpload = SubmissionAttempt(submission: entry.id)
		for attempt in [cancelledUpload, answeredUpload] {
			try Data("the body of one upload".utf8).write(to: queue.bodyFile(of: attempt))
		}

		try queue.record(
			.archived(document: Self.document, alreadyHeld: false, answeredAt: Self.archivedAt),
			for: answeredUpload.submission
		)

		XCTAssertFalse(FileManager.default
			.fileExists(atPath: queue.bodyFile(of: cancelledUpload).path(percentEncoded: false)))
		XCTAssertNil(queue.entries().first.flatMap(queue.documentFile(of:)))
	}

	/// An upload under way while a person replaced a refused token carries the old token, and the
	/// archive's refusal of it says nothing of the new one, so the submission is sent again at once,
	/// even a share whose extension claimed it a moment ago. A refusal of the new token stands.
	func testARefusalOfATokenReplacedSinceSendsTheSubmissionAgainAtOnce() throws {
		let queue = try Self.queue()
		let sharedAt = Self.archivedAt
		let acceptedAt = sharedAt.addingTimeInterval(60)
		let share = try Self.enqueueLetter(into: queue, claimedAt: sharedAt)
		queue.tokenAccepted(at: acceptedAt)

		try queue.receive(.tokenRefused, for: SubmissionAttempt(submission: share.id, preparedAt: sharedAt))

		XCTAssertEqual(queue.entry(share.id)?.sendingDueAt, acceptedAt)
		let preparedAfter = SubmissionAttempt(submission: share.id, preparedAt: acceptedAt.addingTimeInterval(1))
		try queue.receive(.tokenRefused, for: preparedAfter)
		XCTAssertNil(queue.entry(share.id)?.sendingDueAt)
	}

	private static func queue() throws -> SubmissionQueue {
		let directory = URL.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
		try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
		return SubmissionQueue(root: directory.appending(path: "queue", directoryHint: .isDirectory))
	}

	private static func enqueueLetter(into queue: SubmissionQueue, claimedAt: Date? = nil) throws -> SubmissionEntry {
		let letter = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).pdf")
		try Data("%PDF-1.4\nA letter answered twice \(UUID().uuidString)\n%%EOF\n".utf8).write(to: letter)
		return try queue.enqueue(
			document: letter,
			fileName: "Letter.pdf",
			kind: .pdf,
			origin: .share,
			claimingUpload: claimedAt != nil,
			now: claimedAt ?? .now
		)
	}
}
