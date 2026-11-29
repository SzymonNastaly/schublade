import ApplicationBindings

/// What one pass changes in Spotlight so that it holds what the catalog lists, decided from the
/// record of the passes before. Removals come first, then the documents to index, each of which
/// enters the record only once Spotlight has accepted it, so a pass that ends early leaves a record
/// the next pass continues from.
public struct SpotlightIndexPlan: Equatable, Sendable {
	/// The archive whose every item leaves Spotlight, because the library mirrors another one or none.
	public let abandonedDomain: String?
	/// Documents of the archive that stays which the library no longer lists, by identifier.
	public let removedDocuments: [String]
	/// New documents and those whose revision moved, in the order of the catalog.
	public let indexedDocuments: [SpotlightRevision]
	/// The record once the removals are done, nil when Spotlight then holds nothing of the library.
	public let recordAfterRemovals: SpotlightIndexRecord?

	public init(record: SpotlightIndexRecord?, catalog: SpotlightCatalog) {
		guard case let .attached(archiveOrigin, copyIdentifier, documents) = catalog else {
			abandonedDomain = record?.archiveOrigin
			removedDocuments = []
			indexedDocuments = []
			recordAfterRemovals = nil
			return
		}
		let keptRecord = record.flatMap { $0.archiveOrigin == archiveOrigin ? $0 : nil }
		abandonedDomain = keptRecord == nil ? record?.archiveOrigin : nil
		let listed = Set(documents.map(\.document.value))
		let heldRevisions = keptRecord?.revisions ?? [:]
		removedDocuments = heldRevisions.keys.filter { !listed.contains($0) }.sorted()
		// A revision of another file of the copy says nothing of this one, so every document is
		// indexed again, and an item that stays is replaced under its identifier.
		let comparedRevisions = keptRecord?.copyIdentifier == copyIdentifier
			? heldRevisions.filter { listed.contains($0.key) }
			: [:]
		indexedDocuments = documents.filter { comparedRevisions[$0.document.value] != $0.contentRevision }
		recordAfterRemovals = SpotlightIndexRecord(
			archiveOrigin: archiveOrigin,
			copyIdentifier: copyIdentifier,
			revisions: comparedRevisions
		)
	}
}
