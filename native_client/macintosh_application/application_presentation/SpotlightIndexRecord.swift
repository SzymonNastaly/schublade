import Foundation

/// What Spotlight holds of the library, as the passes that indexed it left it: the archive whose
/// documents it holds, the file of the copy whose revisions it compares, and the revision each
/// document was indexed at. The application keeps it in a file of its own, because Spotlight
/// answers no question of what it holds.
public struct SpotlightIndexRecord: Codable, Equatable, Sendable {
	public var archiveOrigin: String
	public var copyIdentifier: String
	/// By document identifier.
	public var revisions: [String: UInt64]

	public init(archiveOrigin: String, copyIdentifier: String, revisions: [String: UInt64]) {
		self.archiveOrigin = archiveOrigin
		self.copyIdentifier = copyIdentifier
		self.revisions = revisions
	}
}
