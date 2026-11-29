import ApplicationBindings

/// A place the Go menu opens, and whether it applies now.
public struct GoMenuPlace: Equatable, Sendable {
	public let title: String
	public let symbolName: String
	public let destination: NavigationDestination
	public let isAvailable: Bool
}

/// A command of the Dock tile's menu.
public enum DockMenuCommand: Equatable, Sendable {
	case controlUploads(UploadPauseCommand)
	case addFolder

	public var title: String {
		switch self {
		case let .controlUploads(command): command.title
		case .addFolder: "Add Folder…"
		}
	}
}

/// What the Go menu, the Dock tile's menu, and the Help menu offer for the application's statuses.
public enum ApplicationMenuPresentation {
	/// The library's places, then the folders of this Mac, as the sidebar names them. A library place
	/// applies while the window shows the library, Needs Attention while something needs a person,
	/// and Uploads while this Mac collects.
	public static func goPlaces(
		statuses: ApplicationStatuses?,
		context: ApplicationWordingContext
	) -> (library: [GoMenuPlace], folders: [GoMenuPlace]) {
		let readsLibrary = if case let .configured(_, _, _, permission, _, _)? = statuses?.library?.archive {
			permission != .collectOnly
		} else {
			false
		}
		let failed = statuses?.library?.counts.documentsFailed ?? 0
		let needsAttention = (statuses?.attentionCount(failedDocuments: failed) ?? 0) > 0
		let collects = statuses?.collector != nil
		let library = [
			GoMenuPlace(
				title: "All Documents",
				symbolName: "tray.full",
				destination: .library(.allDocuments, title: nil),
				isAvailable: readsLibrary
			),
			GoMenuPlace(
				title: "Recently Added",
				symbolName: "clock",
				destination: .library(.recentlyAdded, title: nil),
				isAvailable: readsLibrary
			),
			GoMenuPlace(
				title: "Needs Attention",
				symbolName: "exclamationmark.triangle",
				destination: .needsAttention,
				isAvailable: needsAttention
			),
			GoMenuPlace(title: "Uploads", symbolName: "arrow.up.circle", destination: .uploads, isAvailable: collects),
		]
		let folders = (statuses?.collector?.folders ?? []).map {
			GoMenuPlace(
				title: context.folderName($0.folder.root),
				symbolName: "folder",
				destination: .folder($0.folder.identifier),
				isAvailable: true
			)
		}
		return (library, folders)
	}

	/// Pause or Resume Uploads and Add Folder… while this Mac collects, and nothing otherwise.
	public static func dockCommands(statuses: ApplicationStatuses?) -> [DockMenuCommand] {
		guard let command = UploadPauseCommand.offered(by: statuses?.collector) else {
			return []
		}
		return [.controlUploads(command), .addFolder]
	}

	public static let helpTitle = "Schublade Help"

	/// The website's support page in German for a German system language, and in English otherwise.
	public static func supportPageAddress(languageCode: String?) -> String {
		languageCode == "de" ? "https://schublade.org/de/support/" : "https://schublade.org/support/"
	}
}
