import ApplicationBindings

/// The one command that pauses or resumes every upload of the collector, as the menu bar item and
/// the File menu offer it.
public enum UploadPauseCommand: Equatable, Sendable {
	case pause
	case resume

	/// The command a collector's status offers, or `nil` while there is no collector.
	public static func offered(by collector: CollectorStatus?) -> UploadPauseCommand? {
		switch collector?.submissions {
		case nil: nil
		case .proceeding: .pause
		case .paused: .resume
		}
	}

	public var title: String {
		switch self {
		case .pause: "Pause Uploads"
		case .resume: "Resume Uploads"
		}
	}

	public var failureTitle: String {
		switch self {
		case .pause: "Could Not Pause Uploads"
		case .resume: "Could Not Resume Uploads"
		}
	}

	public var symbolName: String {
		switch self {
		case .pause: "pause.circle"
		case .resume: "play.circle"
		}
	}
}
