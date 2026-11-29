import ApplicationBindings
import Foundation

public extension FolderRules {
	/// The checkbox of subfolder `key`. A left out key takes every key that starts with it and `/`,
	/// so leaving out "Books" keeps "Bookshelf".
	func inclusion(of key: String) -> DirectoryInclusion {
		if excludedDirectories.contains(key) {
			.excluded
		} else if excludedDirectories.contains(where: { Self.key(key, isBelow: $0) }) {
			.excludedWithParent
		} else if excludedDirectories.contains(where: { Self.key($0, isBelow: key) }) {
			.partlyExcluded
		} else {
			.included
		}
	}

	/// The rules after a click on subfolder `key`'s checkbox: a checked subfolder is left out
	/// whole, a mixed one is taken back whole, and a left out one is taken back.
	func togglingDirectory(_ key: String) -> FolderRules {
		var excluded = excludedDirectories
		switch inclusion(of: key) {
		case .included:
			excluded.removeAll { Self.key($0, isBelow: key) }
			excluded.append(key)
		case .partlyExcluded:
			excluded.removeAll { Self.key($0, isBelow: key) }
		case .excluded:
			excluded.removeAll { $0 == key }
		case .excludedWithParent:
			return self
		}
		return FolderRules(
			excludedDirectories: excluded.sorted(),
			modifiedSince: modifiedSince,
			maximumPages: maximumPages
		)
	}

	/// Whether the rules let `file` upload, as the core decides it: a left out subfolder, then the
	/// modification time, then the page limit, which holds a PDF back until its pages are counted
	/// and passes a picture, counted without pages.
	func admission(of file: FolderFile) -> FileAdmission {
		if excludedDirectories.contains(where: { file.directory == $0 || Self.key(file.directory, isBelow: $0) }) {
			return .refused
		}
		if let modifiedSince, file.modifiedAt < modifiedSince {
			return .refused
		}
		// The core stores a limit of zero as no limit.
		guard let maximumPages, maximumPages > 0 else {
			return .admitted
		}
		guard file.pagesCounted else {
			return .awaitingPageCount
		}
		return (file.pageCount ?? 0) > maximumPages ? .refused : .admitted
	}

	private static func key(_ key: String, isBelow ancestor: String) -> Bool {
		key.hasPrefix(ancestor + "/")
	}
}
