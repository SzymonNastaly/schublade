import ApplicationBindings
import ApplicationPresentation
import Foundation
import LibraryPresentation
import os

/// Keeps the items Spotlight holds of the library equal to the archived documents of the local
/// copy. After each change of the copy's content it compares every document's revision with the
/// one it indexed, indexes what is new or changed in batches, and removes what the copy no longer
/// holds, so a change of one document renews one item. Titles and texts never reach the log.
final class SpotlightIndexer: SpotlightIndexingSetting {
	private static let log = Logger(subsystem: "org.schublade.application", category: "spotlight")
	/// Each batch enters the record once Spotlight accepted it, so a quit loses at most one batch.
	private static let batchSize = 100

	private let queries: any SpotlightQueries
	private let preferences: ApplicationPreferences
	/// Nil when this process leaves Spotlight alone, as the isolated environment does.
	private let recordLocation: URL?
	private var observedContentRevision: UInt64?
	private var passRequested = false
	private var passes: Task<Void, Never>?

	init(queries: any SpotlightQueries, preferences: ApplicationPreferences, environment: ApplicationEnvironment) {
		self.queries = queries
		self.preferences = preferences
		recordLocation = environment.spotlightRecordLocation
	}

	/// Turning it off takes every item of the application out of Spotlight; turning it on indexes the
	/// library again.
	var isEnabled: Bool {
		get { preferences.showsDocumentsInSpotlight }
		set {
			preferences.showsDocumentsInSpotlight = newValue
			requestPass()
		}
	}

	/// The first status, and each one whose content revision moved, starts a pass.
	func observe(_ status: LibraryStatus) {
		guard status.contentRevision != observedContentRevision else {
			return
		}
		observedContentRevision = status.contentRevision
		if isEnabled {
			requestPass()
		}
	}

	/// A request during a pass runs one more pass after it, however many requests came.
	private func requestPass() {
		guard let recordLocation else {
			return
		}
		passRequested = true
		guard passes == nil else {
			return
		}
		passes = Task { [weak self] in
			await self?.runRequestedPasses(recordLocation: recordLocation)
		}
	}

	private func runRequestedPasses(recordLocation: URL) async {
		while passRequested {
			passRequested = false
			do {
				if isEnabled {
					try await synchronize(recordLocation: recordLocation)
				} else {
					try await SpotlightIndexWriter.removeEverything()
					try await SpotlightIndexWriter.store(nil, at: recordLocation)
					Self.log.info("Removed every document from Spotlight")
				}
			} catch ApplicationFault.Stopped {
				break
			} catch {
				// The next change of the copy tries again from the record.
				Self.log.error("Spotlight pass failed: \(String(describing: error), privacy: .public)")
			}
		}
		passes = nil
	}

	private func synchronize(recordLocation: URL) async throws {
		let catalog = try await queries.spotlightCatalog()
		let storedRecord = await SpotlightIndexWriter.readRecord(at: recordLocation)
		let plan = SpotlightIndexPlan(record: storedRecord, catalog: catalog)
		if let abandonedDomain = plan.abandonedDomain {
			try await SpotlightIndexWriter.removeDomain(abandonedDomain)
		}
		if !plan.removedDocuments.isEmpty {
			try await SpotlightIndexWriter.removeDocuments(plan.removedDocuments)
		}
		if plan.recordAfterRemovals != storedRecord {
			try await SpotlightIndexWriter.store(plan.recordAfterRemovals, at: recordLocation)
		}
		guard var record = plan.recordAfterRemovals else {
			return
		}
		for start in stride(from: 0, to: plan.indexedDocuments.count, by: Self.batchSize) {
			// A switch turned off during the pass leaves the rest to the removal that follows it.
			guard isEnabled else {
				return
			}
			let batch = plan.indexedDocuments[start ..< min(start + Self.batchSize, plan.indexedDocuments.count)]
			var entries: [SpotlightEntry] = []
			for revision in batch {
				if let document = try await queries.spotlightDocument(revision.document) {
					entries.append(SpotlightEntry(document, archiveOrigin: record.archiveOrigin, context: .current()))
				}
			}
			try await SpotlightIndexWriter.index(entries)
			// A document the copy lost since the catalog was read is not recorded, and the next pass
			// removes it.
			let indexed = Set(entries.map(\.document))
			for revision in batch where indexed.contains(revision.document.value) {
				record.revisions[revision.document.value] = revision.contentRevision
			}
			try await SpotlightIndexWriter.store(record, at: recordLocation)
		}
		let indexedCount = plan.indexedDocuments.count
		let removedCount = plan.removedDocuments.count
		Self.log.info(
			"Spotlight indexed \(indexedCount, privacy: .public) and removed \(removedCount, privacy: .public) documents"
		)
	}
}
