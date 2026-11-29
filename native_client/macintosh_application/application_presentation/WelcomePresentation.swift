/// The welcome's account of Schublade beside the connection form: what it is, what this Mac does
/// with the archive once connected, and where a person without an archive begins.
public struct WelcomePresentation: Equatable, Sendable {
	public let title: String
	public let sentence: String
	public let features: [WelcomeFeature]

	public static let standard = WelcomePresentation(
		title: "Welcome to Schublade",
		sentence: "Your letters, bills, and contracts in one archive, read and filed for you.",
		features: [
			WelcomeFeature(
				symbol: "archivebox",
				color: .archive,
				title: "An archive of your own",
				detail: "It runs on your own Cloudflare account. Your papers never reach the Schublade project."
			),
			WelcomeFeature(
				symbol: "magnifyingglass",
				color: .archive,
				title: "At hand, even offline",
				detail: "This Mac keeps a copy of your archive's records, so you can browse and search "
					+ "without a connection."
			),
			WelcomeFeature(
				symbol: "folder",
				color: .collector,
				title: "Folders you choose",
				detail: "Add a folder, and Schublade uploads its papers once you have reviewed what it found."
			),
		]
	)
}

/// One row of the welcome: a symbol in the colour of its part of Schublade, a title, and a sentence.
public struct WelcomeFeature: Equatable, Sendable {
	public enum SymbolColor: Equatable, Sendable {
		/// Blue, the archive's colour.
		case archive
		/// Green, the colour of the folders on this Mac.
		case collector
	}

	public let symbol: String
	public let color: SymbolColor
	public let title: String
	public let detail: String
}
