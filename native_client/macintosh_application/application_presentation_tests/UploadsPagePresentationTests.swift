import ApplicationBindings
import ApplicationPresentation
import Foundation
import LibraryPresentation
import Testing

struct UploadsPagePresentationTests {
	private static let downloads = FolderReference(
		identifier: FolderIdentifier(value: 1),
		root: "/Users/owner/Downloads"
	)
	private static let paperwork = FolderReference(
		identifier: FolderIdentifier(value: 2),
		root: "/Users/owner/Paperwork"
	)

	private static func upload(
		_ relativePath: String,
		folder: FolderReference = downloads,
		pages: UInt32? = nil,
		bytes: UInt64 = 1000,
		daysAgo: Double = 1,
		_ disposition: UploadDisposition = .waiting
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

	/// An invoice in flight, a paper sent next, a book, a photograph, and a skipped manual.
	private static let uploads = [
		upload("Rechnung November.pdf", pages: 2, bytes: 184_320, daysAgo: 1, .uploading),
		upload("Papers/Attention.pdf", pages: 15, bytes: 2_215_244, daysAgo: 40, .next),
		upload("Books/Einführung in die Statistik.pdf", pages: 412, bytes: 18_402_113, daysAgo: 900),
		upload("Beleg Baumarkt.jpg", folder: paperwork, bytes: 1_204_771, daysAgo: 3),
		upload(
			"Manuals/Bedienungsanleitung.pdf",
			pages: 64,
			bytes: 5_830_002,
			daysAgo: 2400,
			.skipped(since: Date(timeIntervalSince1970: 1_789_900_000))
		),
	]

	private static func resolve(
		_ uploads: [WaitingUpload] = uploads,
		filter: UploadsFilter = .waiting,
		search: String = "",
		order: UploadsSortOrder? = nil
	) -> UploadsPagePresentation {
		UploadsPagePresentation.resolve(
			uploads: uploads,
			folders: [downloads, paperwork],
			query: UploadsQuery(filter: filter, searchText: search, order: order),
			context: WindowContentAndSidebarTests.fixedContext()
		)
	}

	@Test func eachRowNamesItsFileWhereItLiesAndWhenItUploads() {
		let page = Self.resolve()
		#expect(page.heading == "4 files waiting · 1 skipped")
		#expect(page.emptyText == nil)
		#expect(page.rows.map(\.name) == [
			"Rechnung November.pdf",
			"Attention.pdf",
			"Einführung in die Statistik.pdf",
			"Beleg Baumarkt.jpg",
		])
		let book = page.rows[2]
		#expect(UploadsColumn.allCases.map { book.text(of: $0) } == [
			"Einführung in die Statistik.pdf",
			"Downloads › Books",
			"412",
			"18.4 MB",
			"4 Apr 2024",
			"Waiting",
		])
		#expect(book.path == "/Users/owner/Downloads/Books/Einführung in die Statistik.pdf")
		#expect(page.rows.map(\.status) == ["Uploading", "Next", "Waiting", "Waiting"])
		#expect(page.rows[3].folder == "Paperwork")
		#expect(page.rows[3].pages.isEmpty)

		let skipped = Self.resolve(filter: .skipped)
		#expect(skipped.heading == "4 files waiting · 1 skipped")
		#expect(skipped.rows.map(\.status) == ["Skipped"])
		#expect(skipped.rows.map(\.folder) == ["Downloads › Manuals"])
	}

	@Test func aFileHeldByItsFolderRulesIsListedAsSkippedWithTheRuleThatHoldsIt() {
		let page = Self.resolve(
			[
				Self.upload("Rechnung.pdf", pages: 1),
				Self.upload("Books/Statistik.pdf", pages: 412, .heldByRule(rule: .excludedDirectory)),
				Self.upload("Papers/Long.pdf", pages: 80, .heldByRule(rule: .exceedsPages)),
				Self.upload("Old/Brief.pdf", pages: 1, daysAgo: 4000, .heldByRule(rule: .modifiedBefore)),
			],
			filter: .skipped
		)
		#expect(page.heading == "1 file waiting · 3 skipped")
		#expect(page.rows.map(\.status) == [
			"Subfolder left out",
			"Longer than the folder's limit",
			"Older than the folder's limit",
		])
	}

	@Test func aRetryCountsItsFailures() {
		let page = Self.resolve([
			Self.upload("a.pdf", .retrying(failures: 1, retryNotBefore: nil)),
			Self.upload("bb.pdf", .retrying(failures: 3, retryNotBefore: Date(timeIntervalSince1970: 1_790_000_100))),
		])
		#expect(page.rows.map(\.status) == ["Retrying after 1 failure", "Retrying after 3 failures"])
	}

	@Test func theHeadingLeavesOutWhatCountsNothing() {
		let skippedManual = Self.uploads[4]
		#expect(Self.resolve([]).heading == "Nothing waits to upload")
		#expect(Self.resolve([Self.uploads[0]]).heading == "1 file waiting")
		#expect(Self.resolve([skippedManual]).heading == "No files waiting · 1 skipped")
		let many = (0 ..< 930).map { Self.upload("Scan \($0).pdf") } + Array(repeating: skippedManual, count: 12)
		#expect(Self.resolve(many).heading == "930 files waiting · 12 skipped")
	}

	@Test func aSortKeepsTheUploadOrderAmongEqualValues() {
		#expect(Self.resolve(order: UploadsSortOrder(column: .pages, ascending: false)).rows.map(\.pages)
			== ["412", "15", "2", ""])
		#expect(Self.resolve(order: UploadsSortOrder(column: .size, ascending: true)).rows.map(\.size)
			== ["184.3 KB", "1.2 MB", "2.2 MB", "18.4 MB"])
		#expect(Self.resolve(order: UploadsSortOrder(column: .modified, ascending: false)).rows.map(\.modified)
			== ["20 Sep 2026", "18 Sep 2026", "12 Aug 2026", "4 Apr 2024"])
		#expect(Self.resolve(order: UploadsSortOrder(column: .folder, ascending: true)).rows.map(\.folder)
			== ["Downloads", "Downloads › Books", "Downloads › Papers", "Paperwork"])

		let scans = ["Scan 10.pdf", "scan 2.pdf", "Scan 1.pdf", "Scan 2.pdf"].map { Self.upload($0) }
		#expect(Self.resolve(scans, order: UploadsSortOrder(column: .name, ascending: true)).rows.map(\.name)
			== ["Scan 1.pdf", "scan 2.pdf", "Scan 2.pdf", "Scan 10.pdf"])
		#expect(Self.resolve(scans, order: UploadsSortOrder(column: .status, ascending: true)).rows.map(\.name)
			== ["Scan 10.pdf", "scan 2.pdf", "Scan 1.pdf", "Scan 2.pdf"])
	}

	@Test func aSearchMatchesEveryWordInTheNameOrFolder() {
		#expect(Self.resolve(search: "statistik").rows.map(\.name) == ["Einführung in die Statistik.pdf"])
		#expect(Self.resolve(search: "einfuhrung").rows.map(\.name) == ["Einführung in die Statistik.pdf"])
		#expect(Self.resolve(search: "paperwork").rows.map(\.name) == ["Beleg Baumarkt.jpg"])
		#expect(Self.resolve(search: "downloads pdf").rows.count == 3)
		#expect(Self.resolve(filter: .skipped, search: "manuals").rows.count == 1)

		let unmatched = Self.resolve(search: " zebra ")
		#expect(unmatched.rows.isEmpty)
		#expect(unmatched.emptyText == "No file matches “zebra”.")
		#expect(Self.resolve([]).emptyText == "Nothing waits to upload.")
		#expect(Self.resolve([Self.uploads[0]], filter: .skipped).emptyText == "No file is skipped.")
	}

	@Test func eachFilterOffersTheCommandsThatChangeItsRows() {
		#expect(UploadsFilter.waiting.commands.map(\.title) == ["Upload Next", "Skip", "Quick Look", "Show in Finder"])
		#expect(UploadsFilter.skipped.commands.map(\.title) == [
			"Restore",
			"Upload Next",
			"Quick Look",
			"Show in Finder",
		])
		#expect(UploadsFilter.waiting.commands.map(\.arrangement) == [.prioritize, .skip, nil, nil])
		#expect(UploadsFilter.skipped.commands.map(\.arrangement) == [.restore, .prioritize, nil, nil])
	}

	@Test func theSidebarCountsWaitingFilesAndTheStatusLineOpensUploadsWhileTheyMove() throws {
		let context = WindowContentAndSidebarTests.fixedContext()
		var statuses = WindowContentAndSidebarTests.makeStatuses()
		let idle = SidebarPresentation.resolve(statuses: statuses, facets: nil, context: context)
		let idleRow = try #require(idle.sections.first { $0.id == "folders" }?.items.first)
		#expect(idleRow.title == "Uploads")
		#expect(idleRow.kind == .destination(.uploads))
		#expect(idleRow.accessory == .none)
		#expect(!idle.statusLineOpensUploads)

		statuses.collector?.progress.documentsAwaitingSubmission = 930
		let uploading = SidebarPresentation.resolve(statuses: statuses, facets: nil, context: context)
		#expect(uploading.sections.first { $0.id == "folders" }?.items.first?.accessory == .count("930"))
		#expect(uploading.statusLine.text == "Uploading 930 files")
		#expect(uploading.statusLineOpensUploads)

		statuses.collector?.submissions = .paused(since: Date(timeIntervalSince1970: 1_789_990_000))
		let paused = SidebarPresentation.resolve(statuses: statuses, facets: nil, context: context)
		#expect(paused.statusLine.text == "Uploads paused · 930 files waiting")
		#expect(paused.statusLineOpensUploads)

		let window = WindowContent.resolve(
			situation: .running(statuses),
			navigation: LibraryNavigationState(destination: .uploads),
			facets: nil,
			context: context
		)
		guard case let .libraryWorkspace(workspace) = window else {
			Issue.record("The Uploads page shows in the library's window")
			return
		}
		#expect(workspace.windowTitle == "Uploads")
		#expect(workspace.detailMode == .uploads)
	}
}
