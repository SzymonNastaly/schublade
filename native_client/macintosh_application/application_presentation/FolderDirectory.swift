import ApplicationBindings
import Foundation

/// One subfolder of a folder under review: its key as `FolderRules.excludedDirectories` names it,
/// its own name, how many new contents it and its subfolders hold, and those subfolders.
public struct FolderDirectory: Equatable, Sendable {
	public let key: String
	public let name: String
	public let contents: Int
	public let children: [FolderDirectory]

	public init(key: String, name: String, contents: Int, children: [FolderDirectory]) {
		self.key = key
		self.name = name
		self.contents = contents
		self.children = children
	}

	/// The subfolders of the root that hold new files, by name, each with its own. The root itself
	/// is no directory here, because a folder cannot leave itself out.
	public static func tree(of files: [FolderFile]) -> [FolderDirectory] {
		var contentsBelow: [String: Set<String>] = [:]
		var childKeys: [String: Set<String>] = [:]
		for file in files {
			var key = file.directory
			while !key.isEmpty {
				contentsBelow[key, default: []].insert(file.content)
				let parent = key.split(separator: "/").dropLast().joined(separator: "/")
				childKeys[parent, default: []].insert(key)
				key = parent
			}
		}
		func directories(under parent: String) -> [FolderDirectory] {
			(childKeys[parent] ?? []).map { key in
				FolderDirectory(
					key: key,
					name: key.split(separator: "/").last.map(String.init) ?? key,
					contents: contentsBelow[key]?.count ?? 0,
					children: directories(under: key)
				)
			}
			.sorted { $0.name.compare($1.name, options: [.caseInsensitive, .numeric]) == .orderedAscending }
		}
		return directories(under: "")
	}
}
