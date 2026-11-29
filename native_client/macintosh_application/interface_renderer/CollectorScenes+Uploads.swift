import ApplicationBindings
import ApplicationPresentation
import Foundation

/// The Uploads page while an invoice uploads, with the files `RendererCollectorCommands` lists.
extension CollectorScenes {
	static func uploadsScene(_ fixtures: RendererFixtures) -> Scene {
		var collector = RendererFixtures.makeCollectorStatus(
			activities: [.submitting(fileName: "Rechnung Stadtwerke November 2026.pdf", byteSize: 184_320)]
		)
		collector.progress.documentsAwaitingSubmission = 5
		collector.progress.documentsSkipped = 1
		return scene("uploads", fixtures, .uploads, collector)
	}

	/// The invoice in flight, the paper a person sent next, a statement that failed twice, a book,
	/// a photographed receipt whose pages are not counted, and a skipped manual.
	static let waitingUploads = [
		upload("Rechnung Stadtwerke November 2026.pdf", pages: 2, bytes: 184_320, daysAgo: 1, .uploading),
		upload("Papers/Attention in Neural Translation.pdf", pages: 15, bytes: 2_215_244, daysAgo: 40, .next),
		upload(
			"Bank/Kontoauszug Oktober 2026.pdf",
			in: RendererFixtures.paperwork,
			pages: 3,
			bytes: 96400,
			daysAgo: 30,
			.retrying(failures: 2, retryNotBefore: nil)
		),
		upload("Books/Einführung in die Statistik.pdf", pages: 412, bytes: 18_402_113, daysAgo: 900, .waiting),
		upload(
			"Beleg Baumarkt.jpg",
			in: RendererFixtures.paperwork,
			pages: nil,
			bytes: 1_204_771,
			daysAgo: 3,
			.waiting
		),
		upload(
			"Manuals/Bedienungsanleitung Waschmaschine.pdf",
			pages: 64,
			bytes: 5_830_002,
			daysAgo: 2400,
			.skipped(since: Date(timeIntervalSince1970: 1_789_900_000))
		),
	]

	private static func upload(
		_ relativePath: String,
		in folder: FolderReference = RendererFixtures.downloads,
		pages: UInt32?,
		bytes: UInt64,
		daysAgo: Double,
		_ disposition: UploadDisposition
	) -> WaitingUpload {
		WaitingUpload(
			content: relativePath.utf8.map { String($0, radix: 16) }.joined()
				.padding(toLength: 64, withPad: "0", startingAt: 0),
			folder: folder.identifier,
			relativePath: relativePath,
			path: "\(folder.root)/\(relativePath)",
			byteSize: bytes,
			modifiedAt: Date(timeIntervalSince1970: 1_790_000_000 - daysAgo * 86400),
			copies: 1,
			pageCount: pages,
			disposition: disposition
		)
	}
}
