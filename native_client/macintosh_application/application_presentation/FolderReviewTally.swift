import ApplicationBindings

/// What a folder's rules let upload of its new files, counted as distinct contents, because a
/// content with copies in several places uploads once.
public struct FolderReviewTally: Equatable, Sendable {
	public let contents: Int
	/// Contents with at least one file the rules admit.
	public let uploading: Int
	/// Contents that upload once their pages are counted, if they pass the page limit.
	public let awaitingPageCount: Int

	public init(contents: Int, uploading: Int, awaitingPageCount: Int) {
		self.contents = contents
		self.uploading = uploading
		self.awaitingPageCount = awaitingPageCount
	}

	public static func make(files: [FolderFile], rules: FolderRules) -> FolderReviewTally {
		var best: [String: FileAdmission] = [:]
		for file in files {
			let admission = rules.admission(of: file)
			switch (best[file.content], admission) {
			case (.admitted, _), (.awaitingPageCount, .refused):
				break
			default:
				best[file.content] = admission
			}
		}
		return FolderReviewTally(
			contents: best.count,
			uploading: best.values.filter { $0 == .admitted }.count,
			awaitingPageCount: best.values.filter { $0 == .awaitingPageCount }.count
		)
	}
}
