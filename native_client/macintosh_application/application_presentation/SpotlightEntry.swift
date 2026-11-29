import ApplicationBindings
import Foundation
import LibraryPresentation

/// What Spotlight shows of one document and finds it by, as plain values that Core Spotlight's
/// attribute set is built from.
public struct SpotlightEntry: Equatable, Sendable {
	/// Spotlight keeps every character it is given, and a contract's tail adds little to finding it.
	public static let longestText = 50000

	/// The document identifier, under which Spotlight replaces the item and opens the document.
	public let document: String
	/// The archive origin, so that the items of an archive the library left go together.
	public let archiveOrigin: String
	public let title: String
	/// "Stadtwerke Talbrück · 22 Sep 2026 · Invoice", the line under the title.
	public let summary: String
	/// The sender, the category, the person, and the tags.
	public let keywords: [String]
	/// The extracted text, at most `longestText` characters.
	public let text: String?
	public let documentDate: Date?
	public let arrivedAt: Date
	public let originalKind: OriginalKind
	/// The picture this Mac keeps of the first page.
	public let thumbnailPath: String?

	public init(_ document: SpotlightDocument, archiveOrigin: String, context: WordingContext) {
		let detail = document.detail
		self.document = detail.document.value
		self.archiveOrigin = archiveOrigin
		title = DocumentDetailPresentation.from(detail, context: context).title
		let category = detail.category.map(\.name).flatMap { $0.isEmpty ? nil : $0 }
		summary = [DocumentDetailPresentation.senderAndDate(of: detail, context: context), category ?? ""]
			.filter { !$0.isEmpty }
			.joined(separator: " · ")
		let person: String? = switch detail.person {
		case .household: "Household"
		case let .member(scope): scope.name
		case nil: nil
		}
		keywords = ([detail.sender?.name, category, person].compactMap(\.self) + detail.tags.map(\.name))
			.filter { !$0.isEmpty }
		text = document.text.map { String($0.prefix(Self.longestText)) }
		documentDate = detail.documentDate.flatMap(Self.startOfDay)
		arrivedAt = detail.arrivedAt
		originalKind = detail.originalKind
		thumbnailPath = document.thumbnail?.path
	}

	/// The day in universal time, as the library's dates are written, nil for a day the calendar lacks.
	private static func startOfDay(_ date: CalendarDate) -> Date? {
		let calendar = DocumentFormatting.universalGregorianCalendar
		return calendar.date(from: DateComponents(
			year: Int(date.year),
			month: Int(date.month),
			day: Int(date.day)
		))
	}
}
