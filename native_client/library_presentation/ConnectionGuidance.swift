import Foundation

/// What the connection form says about the two things it asks for, alike on the Mac and the
/// iPhone and in the words of the archive's Settings: where the address and the token come from,
/// and where a person without an archive begins.
public struct ConnectionGuidance: Equatable, Sendable {
	public static let browserNote = "You’ll approve access in your browser."
	public static let useToken = "Use an App Token"
	public static let useBrowser = "Use Browser"
	public static let domainExample = "archive.example.org"
	public static let addressExample = "https://\(domainExample)"
	/// The deployment guide, which the website's Support page links as well.
	public static let setupGuideAddress = "https://github.com/SzymonNastaly/schublade#deploy"

	public let addressNote: String
	public let tokenNote: String
	public let tokenQuestion: String
	/// Where the archive's Settings issues a token, in the order a person takes them.
	public let tokenSteps: [String]
	public let setupQuestion: String
	public let setupSentence: String
	public let setupLinkTitle: String

	public init(device: DeviceWording) {
		addressNote = "Copy the address from your browser while your archive is open. Any page of it will do."
		tokenNote = "Issue an app token for \(device.phrase) in your archive's Settings."
		tokenQuestion = "Where do I find the token?"
		tokenSteps = [
			"Open your archive in the browser and go to Settings.",
			"Under API tokens, describe \(device.phrase) and choose \u{201C}Issue app token\u{201D}.",
			"Copy the token, which the archive shows only once, and paste it here.",
		]
		setupQuestion = "No archive yet?"
		setupSentence = "Schublade runs on your own Cloudflare account, so your papers stay yours. "
			+ "The setup guide takes you through it in a few commands."
		setupLinkTitle = "Open the Setup Guide"
	}

	/// The origin of what a person typed or pasted: a page of the archive copied from the browser
	/// keeps only its scheme and host, and a host typed alone gains `https://`. Text that names no
	/// host stays as it was, so the archive's refusal speaks of what the person entered.
	public static func archiveAddress(entered text: String) -> String {
		let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
		let withScheme = trimmed.contains("://") ? trimmed : "https://" + trimmed
		guard
			!trimmed.contains(where: \.isWhitespace),
			let components = URLComponents(string: withScheme),
			let scheme = components.scheme?.lowercased(),
			let host = components.host?.lowercased(),
			!host.isEmpty
		else {
			return trimmed
		}
		let port = components.port.map { ":\($0)" } ?? ""
		return "\(scheme)://\(host)\(port)"
	}
}
