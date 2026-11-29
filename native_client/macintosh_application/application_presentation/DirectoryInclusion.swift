/// Whether a subfolder's files upload under a folder's rules, as its checkbox shows it.
public enum DirectoryInclusion: Equatable, Sendable {
	/// Neither the subfolder nor anything below it is left out.
	case included
	/// Some of its subfolders are left out: the checkbox is mixed.
	case partlyExcluded
	/// The subfolder itself is left out, with everything below it.
	case excluded
	/// A folder above it is left out, so its checkbox cannot be checked on its own.
	case excludedWithParent
}
