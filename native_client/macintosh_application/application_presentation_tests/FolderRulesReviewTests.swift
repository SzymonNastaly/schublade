import ApplicationBindings
import ApplicationPresentation
import Foundation
import LibraryPresentation
import Testing

struct FolderRulesReviewTests {
	private static let firstOfJanuary2020 = Date(timeIntervalSince1970: 1_577_836_800)

	private static func file(
		_ relativePath: String,
		content: String? = nil,
		pages: UInt32? = nil,
		counted: Bool = true,
		modifiedAt: Date = Date(timeIntervalSince1970: 1_790_000_000)
	) -> FolderFile {
		let directory = relativePath.split(separator: "/").dropLast().joined(separator: "/")
		return FolderFile(
			content: content ?? relativePath,
			directory: directory,
			relativePath: relativePath,
			path: "/Users/owner/Downloads/\(relativePath)",
			byteSize: 1000,
			modifiedAt: modifiedAt,
			pageCount: pages,
			pagesCounted: counted
		)
	}

	/// An invoice in the root, a book and a copy of it, a statistics book below Books, a shelf
	/// whose name starts like Books, an old paper, a long paper not counted yet, and a photograph.
	private static let files = [
		file("Rechnung.pdf", pages: 2),
		file("Books/Kafka.pdf", content: "kafka", pages: 320),
		file("Books/Statistics/Einführung.pdf", pages: 412),
		file("Bookshelf/Regal.pdf", pages: 4),
		file("Papers/Kafka copy.pdf", content: "kafka", pages: 320),
		file("Papers/Old.pdf", pages: 12, modifiedAt: Date(timeIntervalSince1970: 1_500_000_000)),
		file("Papers/Attention.pdf", counted: false),
		file("Papers/Whiteboard.jpg"),
	]

	private static let context = ApplicationWordingContext(
		library: WordingContext(
			now: Date(timeIntervalSince1970: 1_790_000_000),
			calendar: DocumentFormatting.universalGregorianCalendar,
			locale: Locale(identifier: "en_GB")
		),
		folderName: { URL(fileURLWithPath: $0).lastPathComponent }
	)

	private static func rules(
		excluding directories: [String] = [],
		since: Date? = nil,
		pages: UInt32? = nil
	) -> FolderRules {
		FolderRules(excludedDirectories: directories, modifiedSince: since, maximumPages: pages)
	}

	@Test func listsEachSubfolderWithTheDistinctNewFilesInItAndBelowIt() {
		#expect(FolderDirectory.tree(of: Self.files) == [
			FolderDirectory(key: "Books", name: "Books", contents: 2, children: [
				FolderDirectory(key: "Books/Statistics", name: "Statistics", contents: 1, children: []),
			]),
			FolderDirectory(key: "Bookshelf", name: "Bookshelf", contents: 1, children: []),
			FolderDirectory(key: "Papers", name: "Papers", contents: 4, children: []),
		])
	}

	@Test func leavingOutASubfolderTakesItsSubtreeAndNoFolderWhoseNameOnlyStartsTheSame() {
		let withoutBooks = FolderRules.none.togglingDirectory("Books")

		#expect(withoutBooks.excludedDirectories == ["Books"])
		#expect(withoutBooks.inclusion(of: "Books") == .excluded)
		#expect(withoutBooks.inclusion(of: "Books/Statistics") == .excludedWithParent)
		#expect(withoutBooks.inclusion(of: "Bookshelf") == .included)
		#expect(withoutBooks.togglingDirectory("Books/Statistics") == withoutBooks)
		#expect(withoutBooks.togglingDirectory("Books") == FolderRules.none)
	}

	@Test func aSubfolderWithPartLeftOutIsMixedAndAClickTakesItBackWhole() {
		let withoutStatistics = FolderRules.none.togglingDirectory("Books/Statistics")

		#expect(withoutStatistics.inclusion(of: "Books") == .partlyExcluded)
		#expect(withoutStatistics.togglingDirectory("Books") == FolderRules.none)
		#expect(
			withoutStatistics.togglingDirectory("Bookshelf").excludedDirectories == ["Books/Statistics", "Bookshelf"]
		)
		#expect(
			withoutStatistics.togglingDirectory("Papers").togglingDirectory("Books").excludedDirectories == ["Papers"]
		)
	}

	@Test func countsDistinctContentsAndUploadsACopyAnotherRuleKeepsInAnotherSubfolder() {
		#expect(FolderReviewTally.make(files: Self.files, rules: .none) == FolderReviewTally(
			contents: 7,
			uploading: 7,
			awaitingPageCount: 0
		))
		#expect(FolderReviewTally.make(files: Self.files, rules: Self.rules(excluding: ["Books"])) == FolderReviewTally(
			contents: 7,
			uploading: 6,
			awaitingPageCount: 0
		))
	}

	@Test func aDateLimitComparesTheModificationAndAPageLimitHoldsUncountedPdfsAndPassesPictures() {
		let rules = Self.rules(since: Self.firstOfJanuary2020, pages: 50)

		#expect(Self.files.map { rules.admission(of: $0) } == [
			.admitted, .refused, .refused, .admitted, .refused, .refused, .awaitingPageCount, .admitted,
		])
		#expect(FolderReviewTally.make(files: Self.files, rules: rules) == FolderReviewTally(
			contents: 7,
			uploading: 3,
			awaitingPageCount: 1
		))
		#expect(Self.rules(pages: 0).admission(of: Self.file("Papers/Attention.pdf", counted: false)) == .admitted)
	}

	@Test func saysHowManyUploadAndHowManyWaitForTheirPageCount() {
		let pageLimit = Self.rules(pages: 50)
		let sentence = { (uploading: Int, waiting: Int, total: Int) in
			FolderRulesWording.tallySentence(
				FolderReviewTally(contents: total, uploading: uploading, awaitingPageCount: waiting),
				rules: pageLimit
			)
		}

		#expect(sentence(212, 0, 930) == "212 of 930 new files will upload.")
		#expect(sentence(212, 14, 930) == "212 of 930 new files will upload. 14 more wait for their page count "
			+ "and upload if they have 50 pages or fewer.")
		#expect(sentence(0, 1, 3) == "None of the 3 new files will upload now. 1 waits for its page count and "
			+ "uploads if it has 50 pages or fewer.")
		#expect(sentence(12, 1, 19) == "12 of 19 new files will upload. 1 more waits for its page count and "
			+ "uploads if it has 50 pages or fewer.")
		#expect(sentence(1930, 0, 1930) == "All 1,930 new files will upload.")
		#expect(sentence(1, 0, 1) == "The new file will upload.")
		#expect(sentence(0, 0, 0) == "Nothing new to upload now.")
	}

	@Test func theButtonNamesHowManyFilesUpload() {
		let label = { (uploading: Int) in
			FolderRulesWording.uploadLabel(FolderReviewTally(contents: 930, uploading: uploading, awaitingPageCount: 0))
		}

		#expect(label(212) == "Upload 212 Files")
		#expect(label(1) == "Upload 1 File")
		#expect(label(0) == "Start Collecting")
	}

	@Test func summarizesTheRulesOfACollectingFolderInOneLine() {
		let summary = { (rules: FolderRules) in FolderRulesWording.summary(rules, context: Self.context) }

		#expect(summary(.none) == "Every new PDF and picture uploads.")
		#expect(summary(Self.rules(excluding: ["Books", "Papers"], since: Self.firstOfJanuary2020, pages: 50))
			== "Leaves out Books and Papers · files changed since 1 Jan 2020 · PDFs up to 50 pages")
		#expect(summary(Self.rules(since: Self.firstOfJanuary2020)) == "Files changed since 1 Jan 2020")
		#expect(summary(Self.rules(excluding: ["Books", "Manuals", "Papers", "Papers/Old"], pages: 1))
			== "Leaves out Books, Manuals, and 2 other subfolders · PDFs up to 1 page")
		#expect(summary(Self.rules(excluding: ["Books", "Manuals", "Papers"])) ==
			"Leaves out Books, Manuals, and Papers")
	}
}
