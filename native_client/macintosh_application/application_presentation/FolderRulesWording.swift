import ApplicationBindings
import Foundation
import LibraryPresentation

/// The words of a folder's rules: what they let upload, the button that starts it, and the one
/// line a collecting folder's page shows.
public enum FolderRulesWording {
	/// "212 of 930 new files will upload.", with the files that wait for their page count.
	public static func tallySentence(_ tally: FolderReviewTally, rules: FolderRules) -> String {
		let total = UInt64(tally.contents)
		let uploading = UInt64(tally.uploading)
		let waiting = UInt64(tally.awaitingPageCount)
		let sentence = if total == 0 {
			"Nothing new to upload now."
		} else if uploading == total {
			total == 1 ? "The new file will upload." : "All \(count(total, "new file")) will upload."
		} else if uploading == 0 {
			"None of the \(count(total, "new file")) will upload now."
		} else {
			"\(DocumentFormatting.groupedNumber(uploading)) of \(count(total, "new file")) will upload."
		}
		guard waiting > 0, let pages = rules.maximumPages else {
			return sentence
		}
		let number = DocumentFormatting.groupedNumber(waiting)
		let lead = uploading == 0 ? number : "\(number) more"
		let limit = "\(DocumentFormatting.groupedNumber(UInt64(pages))) \(pages == 1 ? "page" : "pages") or fewer"
		return waiting == 1
			? "\(sentence) \(lead) waits for its page count and uploads if it has \(limit)."
			: "\(sentence) \(lead) wait for their page count and upload if they have \(limit)."
	}

	/// The review's default button: "Upload 212 Files", or "Start Collecting" when none upload now.
	public static func uploadLabel(_ tally: FolderReviewTally) -> String {
		let uploading = UInt64(tally.uploading)
		return uploading == 0
			? "Start Collecting"
			: "Upload \(DocumentFormatting.groupedNumber(uploading)) \(uploading == 1 ? "File" : "Files")"
	}

	/// "Leaves out Books and Papers · files changed since 1 Jan 2020 · PDFs up to 50 pages".
	public static func summary(_ rules: FolderRules, context: ApplicationWordingContext) -> String {
		var parts: [String] = []
		if !rules.excludedDirectories.isEmpty {
			parts.append("Leaves out \(directoryList(rules.excludedDirectories))")
		}
		if let since = rules.modifiedSince {
			parts.append("files changed since \(DocumentFormatting.dayOfTimestamp(since, context: context.library))")
		}
		if let pages = rules.maximumPages, pages > 0 {
			parts.append("PDFs up to \(count(UInt64(pages), "page"))")
		}
		guard let first = parts.first else {
			return "Every new PDF and picture uploads."
		}
		parts[0] = first.prefix(1).uppercased() + first.dropFirst()
		return parts.joined(separator: " · ")
	}

	/// "Books", "Books and Papers", "Books, Papers, and Manuals", or the first two and how many more.
	private static func directoryList(_ keys: [String]) -> String {
		switch keys.count {
		case 1:
			keys[0]
		case 2:
			"\(keys[0]) and \(keys[1])"
		case 3:
			"\(keys[0]), \(keys[1]), and \(keys[2])"
		default:
			"\(keys[0]), \(keys[1]), and \(count(UInt64(keys.count - 2), "other subfolder"))"
		}
	}

	private static func count(_ value: UInt64, _ noun: String) -> String {
		DocumentFormatting.countText(value, singular: noun)
	}
}
