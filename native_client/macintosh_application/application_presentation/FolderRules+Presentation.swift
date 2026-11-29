import ApplicationBindings

public extension FolderRules {
	/// A folder without rules: every file of it uploads.
	static let none = FolderRules(excludedDirectories: [], modifiedSince: nil, maximumPages: nil)
}
