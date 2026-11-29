import ApplicationBindings

/// What the Spotlight indexer reads from the local library. Neither query asks the archive.
protocol SpotlightQueries {
	func spotlightCatalog() async throws(ApplicationFault) -> SpotlightCatalog
	func spotlightDocument(_ document: DocumentIdentifier) async throws(ApplicationFault) -> SpotlightDocument?
}
