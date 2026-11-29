import ApplicationBindings
import ApplicationPresentation
import Foundation

/// Downloads as its review shows it: invoices in the root and in Invoices, books, papers, and
/// manuals in their subfolders, one invoice whose pages are not counted yet.
extension CollectorScenes {
	/// The review of Downloads with Books left out and a page limit, and Downloads collecting
	/// without rules and with them.
	static func reviewScenes(_ fixtures: RendererFixtures, receipts: [Receipt]) -> [Scene] {
		let downloads = NavigationDestination.folder(RendererFixtures.downloads.identifier)
		return [
			scene("folder_review", fixtures, downloads, RendererFixtures.makeCollectorStatus(
				downloadsAdmission: .awaitingDecision(backlog: downloadsBacklog),
				downloadsRules: reviewedRules,
				attention: [.backlogAwaitsDecision(folder: RendererFixtures.downloads)]
			)),
			scene("folder_collecting", fixtures, downloads, RendererFixtures.makeCollectorStatus(receipts: receipts)),
			scene("folder_collecting_rules", fixtures, downloads, RendererFixtures.makeCollectorStatus(
				downloadsRules: collectingRules,
				receipts: receipts
			)),
		]
	}

	/// Books left out and PDFs up to 50 pages, as a person chose them in the review.
	static let reviewedRules = FolderRules(excludedDirectories: ["Books"], modifiedSince: nil, maximumPages: 50)

	/// The rules of Downloads once it collects.
	static let collectingRules = FolderRules(
		excludedDirectories: ["Books", "Papers"],
		modifiedSince: Date(timeIntervalSince1970: 1_577_836_800),
		maximumPages: 50
	)

	static let downloadsBacklog = BacklogSummary(
		filesNew: 19,
		newContents: 19,
		filesAlreadyArchived: 7,
		filesDeletedFromArchive: 0,
		filesRefusedByArchive: 0,
		skipped: [
			SkippedCount(reason: .unrecognizedContent, count: 23),
			SkippedCount(reason: .incompleteDownload, count: 1),
		],
		filesUnderExamination: 0
	)

	static let downloadsFiles = [
		file("Rechnung Stadtwerke November 2026.pdf", pages: 2, daysAgo: 2),
		file("Kontoauszug Oktober 2026.pdf", pages: 3, daysAgo: 30),
		file("Beleg Baumarkt.jpg", pages: nil, daysAgo: 3),
		file("Books/Einführung in die Statistik.pdf", pages: 412, daysAgo: 900),
		file("Books/Der Process.pdf", pages: 288, daysAgo: 1400),
		file("Books/Python Crashkurs.pdf", pages: 560, daysAgo: 700),
		file("Books/Programming/Rust in Action.pdf", pages: 456, daysAgo: 300),
		file("Invoices/Telekom 2026-08.pdf", pages: 2, daysAgo: 50),
		file("Invoices/Telekom 2026-09.pdf", pages: 2, daysAgo: 20),
		file("Invoices/Haftpflichtversicherung 2026.pdf", pages: 4, daysAgo: 200),
		file("Invoices/Zahnarzt Rechnung.pdf", pages: nil, counted: false, daysAgo: 1),
		file("Manuals/Bedienungsanleitung Waschmaschine.pdf", pages: 64, daysAgo: 2400),
		file("Manuals/Router Kurzanleitung.pdf", pages: 8, daysAgo: 600),
		file("Manuals/Kitchen/Geschirrspüler.pdf", pages: 48, daysAgo: 1800),
		file("Papers/Attention in Neural Translation.pdf", pages: 15, daysAgo: 40),
		file("Papers/Deep Residual Learning.pdf", pages: 12, daysAgo: 90),
		file("Papers/Thesis Draft.pdf", pages: 96, daysAgo: 10),
		file("Papers/Conference 2024/Poster.pdf", pages: 1, daysAgo: 500),
		file("Papers/Conference 2024/Slides.pdf", pages: 38, daysAgo: 500),
	]

	private static func file(
		_ relativePath: String,
		pages: UInt32?,
		counted: Bool = true,
		daysAgo: Double
	) -> FolderFile {
		let root = RendererFixtures.downloads.root
		return FolderFile(
			content: relativePath.utf8.map { String($0, radix: 16) }.joined()
				.padding(toLength: 64, withPad: "0", startingAt: 0),
			directory: relativePath.split(separator: "/").dropLast().joined(separator: "/"),
			relativePath: relativePath,
			path: "\(root)/\(relativePath)",
			byteSize: 1_000_000,
			modifiedAt: Date(timeIntervalSince1970: 1_790_000_000 - daysAgo * 86400),
			pageCount: pages,
			pagesCounted: counted
		)
	}
}
