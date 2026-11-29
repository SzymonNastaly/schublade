/// What a folder's rules decide for one of its files.
public enum FileAdmission: Equatable, Sendable {
	case admitted
	/// A page limit is set and the file's pages are not counted yet.
	case awaitingPageCount
	case refused
}
