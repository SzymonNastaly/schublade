import LibraryPresentation

/// What the connection form asks for: the first archive, on the welcome, or a new token for the
/// connected one.
public enum ConnectionFormPurpose: Equatable, Sendable {
	case welcome
	/// `reason` says why the archive needs a new token, and is nil when a person chose to replace it.
	case replaceToken(origin: String, reason: String?, cancellable: Bool)

	/// Where the address and the token come from, under the fields and behind the question.
	public static let guidance = ConnectionGuidance(device: MacintoshDevice.wording)

	public var title: String {
		switch self {
		case .welcome: "Connect Your Archive"
		case .replaceToken: "Reconnect Archive"
		}
	}

	/// The sentence under the title.
	public var sentence: String? {
		switch self {
		case .welcome: nil
		case let .replaceToken(_, reason, _): reason
		}
	}

	/// What Schublade is, beside the form, on the welcome alone.
	public var welcome: WelcomePresentation? {
		switch self {
		case .welcome: .standard
		case .replaceToken: nil
		}
	}

	public var address: String? {
		switch self {
		case .welcome: nil
		case let .replaceToken(origin, _, _): origin
		}
	}

	public var cancellable: Bool {
		switch self {
		case .welcome: false
		case let .replaceToken(_, _, cancellable): cancellable
		}
	}
}
