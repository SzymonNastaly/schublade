import ApplicationBindings
import ApplicationPresentation
import Foundation
import LibraryPresentation
import Testing

/// What a pass changes in Spotlight, and what Spotlight shows of a document.
struct SpotlightIndexingTests {
	private static let origin = "https://archive.example.org"

	private static func revision(_ document: String, _ contentRevision: UInt64) -> SpotlightRevision {
		SpotlightRevision(document: DocumentIdentifier(value: document), contentRevision: contentRevision)
	}

	private static func indexed(_ plan: SpotlightIndexPlan) -> [String] {
		plan.indexedDocuments.map { "\($0.document.value)@\($0.contentRevision)" }
	}

	@Test func aFirstPassIndexesEveryDocumentAndRemovesNothing() {
		let plan = SpotlightIndexPlan(
			record: nil,
			catalog: .attached(archiveOrigin: Self.origin, copyIdentifier: "c1", documents: [
				Self.revision("d1", 4),
				Self.revision("d2", 7),
			])
		)
		#expect(plan.abandonedDomain == nil)
		#expect(plan.removedDocuments.isEmpty)
		#expect(Self.indexed(plan) == ["d1@4", "d2@7"])
		#expect(plan.recordAfterRemovals == SpotlightIndexRecord(
			archiveOrigin: Self.origin,
			copyIdentifier: "c1",
			revisions: [:]
		))
	}

	@Test func aLaterPassRenewsOnlyWhatMovedAndRemovesWhatTheLibraryLost() {
		let record = SpotlightIndexRecord(
			archiveOrigin: Self.origin,
			copyIdentifier: "c1",
			revisions: ["d1": 4, "d2": 7, "d3": 9]
		)
		let plan = SpotlightIndexPlan(
			record: record,
			catalog: .attached(archiveOrigin: Self.origin, copyIdentifier: "c1", documents: [
				Self.revision("d1", 4),
				Self.revision("d2", 12),
				Self.revision("d4", 12),
			])
		)
		#expect(plan.abandonedDomain == nil)
		#expect(plan.removedDocuments == ["d3"])
		#expect(Self.indexed(plan) == ["d2@12", "d4@12"])
		#expect(plan.recordAfterRemovals?.revisions == ["d1": 4, "d2": 7])
	}

	@Test func aNewFileOfTheCopyIsIndexedAgainWithoutTrustingItsRevisions() {
		let record = SpotlightIndexRecord(
			archiveOrigin: Self.origin,
			copyIdentifier: "c1",
			revisions: ["d1": 4, "d2": 7]
		)
		let plan = SpotlightIndexPlan(
			record: record,
			catalog: .attached(archiveOrigin: Self.origin, copyIdentifier: "c2", documents: [
				Self.revision("d1", 4),
			])
		)
		#expect(plan.abandonedDomain == nil)
		#expect(plan.removedDocuments == ["d2"])
		#expect(Self.indexed(plan) == ["d1@4"])
		#expect(plan.recordAfterRemovals?.copyIdentifier == "c2")
		#expect(plan.recordAfterRemovals?.revisions.isEmpty == true)
	}

	@Test func anotherArchiveOrNoneTakesTheFormerArchivesItemsOutOfSpotlight() {
		let record = SpotlightIndexRecord(archiveOrigin: Self.origin, copyIdentifier: "c1", revisions: ["d1": 4])
		let replaced = SpotlightIndexPlan(
			record: record,
			catalog: .attached(archiveOrigin: "https://other.example.org", copyIdentifier: "c1", documents: [
				Self.revision("d1", 4),
			])
		)
		#expect(replaced.abandonedDomain == Self.origin)
		#expect(replaced.removedDocuments.isEmpty)
		#expect(Self.indexed(replaced) == ["d1@4"])
		#expect(replaced.recordAfterRemovals?.archiveOrigin == "https://other.example.org")

		let unattached = SpotlightIndexPlan(record: record, catalog: .unattached)
		#expect(unattached.abandonedDomain == Self.origin)
		#expect(unattached.indexedDocuments.isEmpty)
		#expect(unattached.recordAfterRemovals == nil)
	}

	@Test func anEntryShowsTheSenderDateAndCategoryAndIsFoundByItsNamesAndText() {
		let detail = DocumentDetail(
			document: DocumentIdentifier(value: "d1"),
			condition: .archived,
			title: "Jahresabrechnung Strom",
			documentDate: CalendarDate(year: 2026, month: 9, day: 22),
			sender: NamedScope(scope: .sender(sender: SenderIdentifier(value: "s1")), name: "Stadtwerke Talbrück"),
			category: NamedScope(scope: .category(category: CategoryIdentifier(value: "c1")), name: "Invoice"),
			person: .member(scope: NamedScope(scope: .member(member: MemberIdentifier(value: "m1")), name: "Anna")),
			tags: [NamedScope(scope: .tag(tag: TagIdentifier(value: "t1")), name: "strom")],
			summary: nil,
			fields: [],
			originalKind: .portableDocument,
			byteSize: 125_400,
			pageCount: 2,
			arrivedAt: Date(timeIntervalSince1970: 1_790_000_000),
			archivePage: "https://archive.example.org/documents/d1",
			suggestedFileName: "2026-09-22 Stadtwerke Talbrück Jahresabrechnung Strom.pdf"
		)
		let longText = String(repeating: "Zählerstand ", count: 5000)
		let entry = SpotlightEntry(
			SpotlightDocument(detail: detail, text: longText, thumbnail: LocalFile(path: "/cache/thumbnails/ab")),
			archiveOrigin: Self.origin,
			context: WindowContentAndSidebarTests.fixedContext().library
		)
		#expect(entry.document == "d1")
		#expect(entry.archiveOrigin == Self.origin)
		#expect(entry.title == "Jahresabrechnung Strom")
		#expect(entry.summary == "Stadtwerke Talbrück · 22 Sep 2026 · Invoice")
		#expect(entry.keywords == ["Stadtwerke Talbrück", "Invoice", "Anna", "strom"])
		#expect(entry.text?.count == 50000)
		#expect(entry.text?.hasPrefix("Zählerstand Zählerstand") == true)
		#expect(entry.documentDate == Date(timeIntervalSince1970: 1_790_035_200))
		#expect(entry.thumbnailPath == "/cache/thumbnails/ab")
	}

	@Test func anUntitledEntryOfTheHouseholdIsFoundByTheHousehold() {
		let untitled = SpotlightEntry(
			SpotlightDocument(
				detail: DocumentDetail(
					document: DocumentIdentifier(value: "d2"),
					condition: .archived,
					title: nil,
					documentDate: nil,
					sender: nil,
					category: nil,
					person: .household,
					tags: [],
					summary: nil,
					fields: [],
					originalKind: .jpegImage,
					byteSize: 1000,
					pageCount: nil,
					arrivedAt: Date(timeIntervalSince1970: 1_790_000_000),
					archivePage: "https://archive.example.org/documents/d2",
					suggestedFileName: "2026-09-21 Document.jpg"
				),
				text: nil,
				thumbnail: nil
			),
			archiveOrigin: Self.origin,
			context: WindowContentAndSidebarTests.fixedContext().library
		)
		#expect(untitled.title == "Untitled Document")
		#expect(untitled.summary.isEmpty)
		#expect(untitled.keywords == ["Household"])
		#expect(untitled.text == nil)
		#expect(untitled.documentDate == nil)
	}
}
