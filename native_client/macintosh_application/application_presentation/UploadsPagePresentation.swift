import ApplicationBindings
import Foundation
import LibraryPresentation

/// The Uploads page: a heading that counts what waits and what is skipped, and the rows of one
/// filter, matched against a search and in the person's order or the order they upload in.
public struct UploadsPagePresentation: Equatable, Sendable {
	public let heading: String
	public let rows: [UploadRowPresentation]
	/// What the table says while it holds no row, or nil while it holds some.
	public let emptyText: String?

	public static func resolve(
		uploads: [WaitingUpload],
		folders: [FolderReference],
		query: UploadsQuery,
		context: ApplicationWordingContext
	) -> UploadsPagePresentation {
		let skipped = uploads.count(where: \.isSkipped)
		let roots = Dictionary(folders.map { ($0.identifier, $0.root) }) { first, _ in first }
		let terms = query.searchText.split(whereSeparator: \.isWhitespace).map(String.init)
		let entries = uploads.enumerated().compactMap { position, upload -> Entry? in
			guard upload.isSkipped == (query.filter == .skipped) else {
				return nil
			}
			let folderName = roots[upload.folder].map(context.folderName) ?? "Folder"
			let entry = Entry(position: position, upload: upload, folder: folderText(folderName, upload.relativePath))
			return terms.allSatisfy(entry.matches) ? entry : nil
		}
		let ordered = query.order.map { order in
			entries.sorted { $0.precedes($1, in: order, locale: context.library.locale) }
		} ?? entries
		return UploadsPagePresentation(
			heading: heading(waiting: UInt64(uploads.count - skipped), skipped: UInt64(skipped)),
			rows: ordered.map { $0.row(context: context) },
			emptyText: ordered.isEmpty ? emptyText(filter: query.filter, searchText: query.searchText) : nil
		)
	}

	/// "930 files waiting · 12 skipped", without the part that counts nothing.
	static func heading(waiting: UInt64, skipped: UInt64) -> String {
		switch (waiting, skipped) {
		case (0, 0):
			"Nothing waits to upload"
		case (_, 0):
			"\(DocumentFormatting.countText(waiting, singular: "file")) waiting"
		case (0, _):
			"No files waiting · \(DocumentFormatting.groupedNumber(skipped)) skipped"
		default:
			"\(DocumentFormatting.countText(waiting, singular: "file")) waiting · "
				+ "\(DocumentFormatting.groupedNumber(skipped)) skipped"
		}
	}

	private static func emptyText(filter: UploadsFilter, searchText: String) -> String {
		let trimmed = searchText.trimmingCharacters(in: .whitespacesAndNewlines)
		guard trimmed.isEmpty else {
			return "No file matches “\(trimmed)”."
		}
		return switch filter {
		case .waiting: "Nothing waits to upload."
		case .skipped: "No file is skipped."
		}
	}

	/// The folder's name and the subfolders below it that hold the file, such as "Downloads › Manuals".
	private static func folderText(_ folderName: String, _ relativePath: String) -> String {
		([folderName] + relativePath.split(separator: "/").dropLast().map(String.init)).joined(separator: " › ")
	}

	/// One upload with its place in the upload order, which breaks every tie of a sort.
	private struct Entry {
		let position: Int
		let upload: WaitingUpload
		let folder: String

		var name: String {
			upload.relativePath.split(separator: "/").last.map(String.init) ?? upload.relativePath
		}

		func matches(_ term: String) -> Bool {
			[name, folder].contains { $0.range(of: term, options: [.caseInsensitive, .diacriticInsensitive]) != nil }
		}

		func precedes(_ other: Entry, in order: UploadsSortOrder, locale: Locale) -> Bool {
			let comparison = compare(other, by: order.column, locale: locale)
			guard comparison != .orderedSame else {
				return position < other.position
			}
			return order.ascending == (comparison == .orderedAscending)
		}

		private func compare(_ other: Entry, by column: UploadsColumn, locale: Locale) -> ComparisonResult {
			switch column {
			case .name:
				compareText(name, other.name, locale: locale)
			case .folder:
				compareText(folder, other.folder, locale: locale)
			case .pages:
				compareValues(upload.pageCount ?? 0, other.upload.pageCount ?? 0)
			case .size:
				compareValues(upload.byteSize, other.upload.byteSize)
			case .modified:
				compareValues(upload.modifiedAt, other.upload.modifiedAt)
			case .status:
				compareValues(upload.disposition.rank, other.upload.disposition.rank)
			}
		}

		private func compareText(_ text: String, _ other: String, locale: Locale) -> ComparisonResult {
			text.compare(other, options: [.caseInsensitive, .diacriticInsensitive, .numeric], locale: locale)
		}

		private func compareValues<Value: Comparable>(_ value: Value, _ other: Value) -> ComparisonResult {
			value < other ? .orderedAscending : value > other ? .orderedDescending : .orderedSame
		}

		func row(context: ApplicationWordingContext) -> UploadRowPresentation {
			UploadRowPresentation(
				content: upload.content,
				path: upload.path,
				name: name,
				folder: folder,
				pages: upload.pageCount.map { DocumentFormatting.groupedNumber(UInt64($0)) } ?? "",
				size: DocumentFormatting.byteSize(upload.byteSize),
				modified: DocumentFormatting.dayOfTimestamp(upload.modifiedAt, context: context.library),
				status: upload.disposition.statusText
			)
		}
	}
}

/// One file of the table: the first file that holds a content awaiting upload.
public struct UploadRowPresentation: Equatable, Identifiable, Sendable {
	/// The content's SHA-256, which a selection keeps across reloads and the arrangement names.
	public let id: String
	public let path: String
	public let name: String
	public let folder: String
	/// Empty while the pages are being counted, and for a picture.
	public let pages: String
	public let size: String
	public let modified: String
	public let status: String

	public init(
		content: String,
		path: String,
		name: String,
		folder: String,
		pages: String,
		size: String,
		modified: String,
		status: String
	) {
		id = content
		self.path = path
		self.name = name
		self.folder = folder
		self.pages = pages
		self.size = size
		self.modified = modified
		self.status = status
	}

	/// The text of a column, so the table fills every cell alike.
	public func text(of column: UploadsColumn) -> String {
		switch column {
		case .name: name
		case .folder: folder
		case .pages: pages
		case .size: size
		case .modified: modified
		case .status: status
		}
	}
}

/// What a person asked the table to show: a filter, the words of a search, and a column's order,
/// or the upload order without one.
public struct UploadsQuery: Equatable, Sendable {
	public var filter: UploadsFilter
	public var searchText: String
	public var order: UploadsSortOrder?

	public init(filter: UploadsFilter = .waiting, searchText: String = "", order: UploadsSortOrder? = nil) {
		self.filter = filter
		self.searchText = searchText
		self.order = order
	}
}

/// Which uploads the page lists: those that wait, or those a person skipped.
public enum UploadsFilter: Int, CaseIterable, Equatable, Sendable {
	case waiting
	case skipped

	public var title: String {
		switch self {
		case .waiting: "Waiting"
		case .skipped: "Skipped"
		}
	}

	/// The commands of the buttons and the context menu, in their order.
	public var commands: [UploadSelectionCommand] {
		switch self {
		case .waiting: [.uploadNext, .skip, .quickLook, .showInFinder]
		case .skipped: [.restore, .uploadNext, .quickLook, .showInFinder]
		}
	}
}

/// A column of the table; its raw value is the column's identifier and its sort key.
public enum UploadsColumn: String, CaseIterable, Sendable {
	case name
	case folder
	case pages
	case size
	case modified
	case status

	public var title: String {
		switch self {
		case .name: "Name"
		case .folder: "Folder"
		case .pages: "Pages"
		case .size: "Size"
		case .modified: "Modified"
		case .status: "Status"
		}
	}

	/// Counts and sizes line up on their last digit.
	public var alignsTrailing: Bool {
		self == .pages || self == .size
	}
}

/// The column a person sorted by, and in which direction.
public struct UploadsSortOrder: Equatable, Sendable {
	public let column: UploadsColumn
	public let ascending: Bool

	public init(column: UploadsColumn, ascending: Bool) {
		self.column = column
		self.ascending = ascending
	}
}

/// What a person can do with the selected rows of the table.
public enum UploadSelectionCommand: Equatable, Sendable {
	case uploadNext
	case skip
	case restore
	case quickLook
	case showInFinder

	public var title: String {
		switch self {
		case .uploadNext: "Upload Next"
		case .skip: "Skip"
		case .restore: "Restore"
		case .quickLook: "Quick Look"
		case .showInFinder: "Show in Finder"
		}
	}

	public var symbolName: String {
		switch self {
		case .uploadNext: "arrow.up.to.line"
		case .skip: "nosign"
		case .restore: "arrow.uturn.backward"
		case .quickLook: "eye"
		case .showInFinder: "folder"
		}
	}

	/// The collector's arrangement of the selected contents, or nil for a command on their files.
	public var arrangement: UploadArrangement? {
		switch self {
		case .uploadNext: .prioritize
		case .skip: .skip
		case .restore: .restore
		case .quickLook, .showInFinder: nil
		}
	}

	public var failureTitle: String {
		switch self {
		case .uploadNext: "Could Not Upload These Files Next"
		case .skip: "Could Not Skip These Files"
		case .restore: "Could Not Restore These Files"
		case .quickLook, .showInFinder: "Could Not Open These Files"
		}
	}
}

extension WaitingUpload {
	/// Skipped by a person or held back by its folder's rules: either way it does not upload, so
	/// the Skipped tab lists it.
	var isSkipped: Bool {
		switch disposition {
		case .skipped, .heldByRule: true
		case .waiting, .next, .uploading, .retrying: false
		}
	}
}

extension UploadDisposition {
	/// "Waiting", "Next", "Uploading", "Retrying after 2 failures", "Skipped", or the folder rule
	/// that holds it back.
	var statusText: String {
		switch self {
		case .waiting: "Waiting"
		case .next: "Next"
		case .uploading: "Uploading"
		case let .retrying(failures, _):
			"Retrying after \(DocumentFormatting.countText(UInt64(failures), singular: "failure"))"
		case .skipped: "Skipped"
		case .heldByRule(.excludedDirectory): "Subfolder left out"
		case .heldByRule(.modifiedBefore): "Older than the folder's limit"
		case .heldByRule(.exceedsPages): "Longer than the folder's limit"
		}
	}

	/// The Status column's order: what moves now first, what never moves last.
	var rank: Int {
		switch self {
		case .uploading: 0
		case .next: 1
		case .retrying: 2
		case .waiting: 3
		case .skipped: 4
		case .heldByRule: 5
		}
	}
}
