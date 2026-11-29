import ApplicationBindings
import ApplicationPresentation
import CoreSpotlight
import Foundation
import UniformTypeIdentifiers

/// The calls into Core Spotlight and the file of the indexer's record, away from the main actor.
/// An application's own items in the default index need no entitlement.
enum SpotlightIndexWriter {
	@concurrent
	static func index(_ entries: [SpotlightEntry]) async throws {
		try await CSSearchableIndex.default().indexSearchableItems(entries.map(searchableItem))
	}

	@concurrent
	static func removeDocuments(_ identifiers: [String]) async throws {
		try await CSSearchableIndex.default().deleteSearchableItems(withIdentifiers: identifiers)
	}

	@concurrent
	static func removeDomain(_ archiveOrigin: String) async throws {
		try await CSSearchableIndex.default().deleteSearchableItems(withDomainIdentifiers: [archiveOrigin])
	}

	@concurrent
	static func removeEverything() async throws {
		try await CSSearchableIndex.default().deleteAllSearchableItems()
	}

	/// Nil without a file, or for one that cannot be read, after which every document is indexed again.
	@concurrent
	static func readRecord(at location: URL) async -> SpotlightIndexRecord? {
		guard let data = try? Data(contentsOf: location) else {
			return nil
		}
		return try? JSONDecoder().decode(SpotlightIndexRecord.self, from: data)
	}

	/// Nil removes the file.
	@concurrent
	static func store(_ record: SpotlightIndexRecord?, at location: URL) async throws {
		guard let record else {
			try? FileManager.default.removeItem(at: location)
			return
		}
		try FileManager.default.createDirectory(
			at: location.deletingLastPathComponent(),
			withIntermediateDirectories: true
		)
		try JSONEncoder().encode(record).write(to: location, options: .atomic)
	}

	nonisolated static func searchableItem(_ entry: SpotlightEntry) -> CSSearchableItem {
		let attributes = CSSearchableItemAttributeSet(contentType: contentType(of: entry.originalKind))
		attributes.title = entry.title
		attributes.displayName = entry.title
		attributes.contentDescription = entry.summary.isEmpty ? nil : entry.summary
		attributes.keywords = entry.keywords
		attributes.textContent = entry.text
		attributes.contentCreationDate = entry.documentDate ?? entry.arrivedAt
		attributes.addedDate = entry.arrivedAt
		attributes.thumbnailData = entry.thumbnailPath.flatMap { try? Data(contentsOf: URL(fileURLWithPath: $0)) }
		let item = CSSearchableItem(
			uniqueIdentifier: entry.document,
			domainIdentifier: entry.archiveOrigin,
			attributeSet: attributes
		)
		// An item expires a month after it was indexed unless it says otherwise, and a document that
		// does not change is never indexed again.
		item.expirationDate = .distantFuture
		return item
	}

	nonisolated static func contentType(of kind: OriginalKind) -> UTType {
		switch kind {
		case .portableDocument: .pdf
		case .jpegImage: .jpeg
		case .pngImage: .png
		case .webpImage: .webP
		case .unprintedEmail: .emailMessage
		case .unrecognized: .data
		}
	}
}
