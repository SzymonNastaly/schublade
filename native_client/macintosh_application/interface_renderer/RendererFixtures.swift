import ApplicationBindings
import ApplicationPresentation
import Foundation
import LibraryPresentation

/// Builds deterministic domain fixtures, cached PNG thumbnails, and scenarios for `InterfaceRenderer`.
final class RendererFixtures {
	let context: ApplicationWordingContext
	let queries: RendererLibraryQueries
	let sampleListing: FixedDocumentListing
	let searchListing: FixedDocumentListing
	var arrivingAndFailedListing: FixedDocumentListing {
		FixedDocumentListing(
			rows: RendererSampleCatalog.makeArrivingAndFailedRows(
				scanId: scanIdentifier,
				invoiceId: invoiceIdentifier,
				receiptId: receiptIdentifier
			),
			contentRevision: 12
		)
	}

	let emptyListing = FixedDocumentListing(rows: [])
	let invoiceIdentifier = DocumentIdentifier(value: "doc-electricity-invoice")
	let receiptIdentifier = DocumentIdentifier(value: "doc-supermarket-receipt")
	let scanIdentifier = DocumentIdentifier(value: "doc-arriving-scan")
	let invoiceDetail: DocumentDetail
	/// The invoice under a title that takes four lines in the inspector.
	var invoiceDetailWithLongTitle: DocumentDetail {
		var detail = invoiceDetail
		detail.title = "Haftpflichtversicherung Beitragsrechnung und Versicherungsschein "
			+ "für das Versicherungsjahr 2026 bis 2027"
		return detail
	}

	let electricityPdfPath: String
	let receiptImagePath: String
	let invoiceText: String
	let facets = RendererSampleCatalog.sampleFacets

	init(fixturesDirectory: URL, temporaryDirectory: URL) {
		context = Self.fixedContext()
		let pdfURL = fixturesDirectory.appending(path: "electricity_invoice_scanned.pdf")
		let imageURL = fixturesDirectory.appending(path: "supermarket_receipt_photograph.jpg")
		electricityPdfPath = pdfURL.path(percentEncoded: false)
		receiptImagePath = imageURL.path(percentEncoded: false)

		invoiceDetail = RendererSampleCatalog.makeInvoiceDetail(document: invoiceIdentifier)
		let receiptDetail = RendererSampleCatalog.makeReceiptDetail(document: receiptIdentifier)

		invoiceText = Self.sampleInvoiceText
		queries = RendererLibraryQueries(
			facetsResult: RendererSampleCatalog.sampleFacets,
			detailsByDocument: [
				invoiceIdentifier: invoiceDetail,
				receiptIdentifier: receiptDetail,
			],
			thumbnailPaths: RendererSampleCatalog.generateThumbnails(
				temporaryDirectory: temporaryDirectory,
				invoiceIdentifier: invoiceIdentifier,
				pdfPath: electricityPdfPath,
				receiptIdentifier: receiptIdentifier,
				imagePath: receiptImagePath
			).merging([scanIdentifier: receiptImagePath]) { kept, _ in kept },
			originalPaths: [
				invoiceIdentifier: electricityPdfPath,
				receiptIdentifier: receiptImagePath,
			],
			extractedTexts: [
				invoiceIdentifier: invoiceText,
			]
		)
		sampleListing = FixedDocumentListing(
			rows: RendererSampleCatalog.makeSampleRows(
				invoiceId: invoiceIdentifier,
				receiptId: receiptIdentifier
			),
			contentRevision: 12
		)
		searchListing = FixedDocumentListing(
			rows: RendererSampleCatalog.makeSearchRows(
				invoiceId: invoiceIdentifier,
				receiptId: receiptIdentifier
			),
			contentRevision: 12
		)
	}

	/// A fixed clock, calendar, and locale, so every rendering shows the same words.
	private static func fixedContext() -> ApplicationWordingContext {
		var calendar = Calendar(identifier: .gregorian)
		if let utc = TimeZone(secondsFromGMT: 0) {
			calendar.timeZone = utc
		}
		return ApplicationWordingContext(
			library: WordingContext(
				now: Date(timeIntervalSince1970: 1_790_000_000),
				calendar: calendar,
				locale: Locale(identifier: "en_GB")
			),
			folderName: { URL(fileURLWithPath: $0).lastPathComponent }
		)
	}

	/// The invoice's text as the archive writes it: a page mark before each page, a heading, a table,
	/// and paragraphs.
	private static let sampleInvoiceText = """
	## Page 1

	# Stadtwerke Talbrück GmbH — Jahresabrechnung Strom 2026

	Rechnungsnummer: RE-2026-44109
	Vertragskonto: 88120419
	Zahlungsbetrag: **1.234,50 EUR**, fällig am 06.10.2026
	IBAN: DE89 3704 0044 0532 0130 00

	| Zeitraum                | Verbrauch | Arbeitspreis    | Betrag       |
	|-------------------------|----------:|----------------:|-------------:|
	| 01.09.2025 – 28.02.2026 | 1.904 kWh | 0,3184 EUR/kWh  |   606,23 EUR |
	| 01.03.2026 – 31.08.2026 | 1.508 kWh | 0,3241 EUR/kWh  |   488,74 EUR |
	| Grundpreis, 12 Monate   |           | 11,63 EUR/Monat |   139,53 EUR |
	| Summe                   | 3.412 kWh |                 | 1.234,50 EUR |

	## Page 2

	Sehr geehrter Herr Becker,

	vielen Dank für Ihre Treue. Die Haftpflichtversicherung und Abschlagszahlung wurden verrechnet.
	Ihr neuer monatlicher Abschlag beträgt ab Oktober 105,00 EUR.

	Mit freundlichen Grüßen
	Ihre Stadtwerke Talbrück
	"""

	func makeStatuses(
		condition: ConnectionCondition = .connected,
		collector: CollectorStatus? = RendererFixtures.makeCollectorStatus(),
		facets: LibraryFacets = RendererSampleCatalog.sampleFacets,
		copy: LibraryCopy? = nil
	) -> ApplicationStatuses {
		let library = LibraryStatus(
			revision: 12,
			archive: .configured(
				origin: "https://archive.example.org",
				host: "archive.example.org",
				condition: condition,
				permission: collector == nil ? .readOnly : .readAndCollect,
				restricted: false,
				deletes: true
			),
			copy: copy ?? .complete(synchronizedAt: context.library.now),
			contentRevision: 12,
			counts: LibraryCounts(
				documents: facets.documents,
				documentsInIngestion: facets.documentsInIngestion,
				documentsFailed: facets.documentsFailed,
				documentsAwaitingText: 308
			)
		)
		return ApplicationStatuses(library: library, collector: collector)
	}

	/// Downloads and Paperwork in the admission, rules, and availability a scene shows.
	static func makeCollectorStatus(
		downloadsAdmission: FolderAdmission = .collecting,
		downloadsRules: FolderRules = .none,
		paperworkAdmission: FolderAdmission = .collecting,
		paperworkUnavailability: FolderUnavailability? = nil,
		attention: [AttentionItem] = [],
		activities: [Activity] = [],
		receipts: [Receipt] = []
	) -> CollectorStatus {
		CollectorStatus(
			revision: 4,
			folders: [
				FolderStatus(
					folder: downloads,
					admission: downloadsAdmission,
					unavailability: nil,
					rules: downloadsRules
				),
				FolderStatus(
					folder: paperwork,
					admission: paperworkAdmission,
					unavailability: paperworkUnavailability,
					rules: .none
				),
			],
			submissions: .proceeding,
			progress: CollectionProgress(
				documentsInArchive: 98,
				documentsAwaitingSubmission: 0,
				documentsSkipped: 0,
				filesUnderExamination: 0
			),
			activities: activities,
			attention: attention,
			recentReceipts: receipts
		)
	}

	static let downloads = FolderReference(identifier: FolderIdentifier(value: 1), root: "/Users/owner/Downloads")
	static let paperwork = FolderReference(identifier: FolderIdentifier(value: 2), root: "/Users/owner/Paperwork")
}
