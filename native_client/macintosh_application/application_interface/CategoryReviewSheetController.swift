import AppKit
import ApplicationBindings

/// A sheet is bound to the initial selection. No inference runs before Find Suggestions.
final class CategoryReviewSheetController {
	let panel = NSPanel(
		contentRect: .zero,
		styleMask: [.titled, .fullSizeContentView],
		backing: .buffered,
		defer: false
	)
	let primary = NSButton(title: "Find Suggestions", target: nil, action: nil)
	let cancel = NSButton(title: "Cancel", target: nil, action: nil)
	let review = CategoryReviewTable()
	private let selectAll = NSButton(title: "Deselect All", target: nil, action: nil)
	private let heading = PageText.heading("")
	private let information = PageText.body("")
	private let progress = NSProgressIndicator()
	private let queries: any LibraryQueries
	private let documents: [DocumentIdentifier]
	private let onlyOther: Bool
	private var running = false
	private var stopped = false
	private var finished = false
	private var skipped = 0
	private var unchanged = 0
	private var interruption: String?

	init(queries: any LibraryQueries, documents: [DocumentIdentifier], onlyOther: Bool) {
		self.queries = queries
		self.documents = documents
		self.onlyOther = onlyOther
		panel.title = "Category Review"
		panel.titleVisibility = .hidden
		panel.titlebarAppearsTransparent = true
		panel.isReleasedWhenClosed = false
		progress.isIndeterminate = false
		primary.target = self
		primary.action = #selector(proceed)
		primary.keyEquivalent = "\r"
		cancel.target = self
		cancel.action = #selector(cancelPressed)
		cancel.keyEquivalent = "\u{1b}"
		selectAll.target = self
		selectAll.action = #selector(toggleAll)
		review.selectionChanged = { [weak self] in self?.updateSelection() }
		let count = documents.count
		let quantity = count == 1 ? "1 document" : "\(count) documents"
		heading.stringValue = onlyOther ? "Review Other" : "Reclassify Documents"
		let scope = onlyOther ? "in Other" : "in your selection"
		information.stringValue = "Check \(quantity) \(scope) using the saved text. "
			+ "Each eligible document uses one billed AI request. You’ll review the suggestions before anything changes."
		if documents.isEmpty {
			complete(title: "Nothing to Review", message: "There are no archived documents in Other.")
		} else {
			layout()
		}
	}

	private func layout(showTable: Bool = false) {
		let width: CGFloat = showTable ? 656 : 436
		var buttons: [NSView] = showTable ? [selectAll] : []
		buttons.append(NSView())
		if !finished {
			buttons.append(cancel)
		}
		if !running {
			buttons.append(primary)
		}
		let actions = NSStackView(views: buttons)
		actions.spacing = 12
		var body: [NSView] = [heading, information]
		if running {
			body.append(progress)
		}
		if showTable {
			review.table.reloadData()
			let height = min(320, 28 + 34 * review.suggestions.count)
			review.scrollView.heightAnchor.constraint(equalToConstant: CGFloat(height)).isActive = true
			body.append(review.scrollView)
		}
		body.append(actions)
		let content = NSStackView(views: body)
		content.orientation = .vertical
		content.alignment = .leading
		content.spacing = 14
		content.edgeInsets = NSEdgeInsets(top: 24, left: 24, bottom: 22, right: 24)
		content.setCustomSpacing(6, after: heading)
		for child in body {
			child.widthAnchor.constraint(equalTo: content.widthAnchor, constant: -48).isActive = true
		}
		content.widthAnchor.constraint(equalToConstant: width + 48).isActive = true
		panel.contentView = content
		panel.setContentSize(content.fittingSize)
		panel.defaultButtonCell = running ? nil : primary.cell as? NSButtonCell
	}

	@objc private func toggleAll() {
		review.selectAll(!review.suggestions.allSatisfy(\.selected))
	}

	private func updateSelection() {
		let count = review.suggestions.filter(\.selected).count
		selectAll.title = count == review.suggestions.count ? "Deselect All" : "Select All"
		primary.title = count == 1 ? "Apply 1 Change" : "Apply \(count) Changes"
		primary.isEnabled = count > 0
	}

	@objc private func cancelPressed() {
		if running {
			stopped = true
			cancel.title = "Stopping…"
			cancel.isEnabled = false
			return
		}
		panel.sheetParent?.endSheet(panel)
	}

	@objc private func proceed() {
		guard !running else { return }
		if finished {
			cancelPressed()
			return
		}
		let selection = review.suggestions.filter(\.selected)
		let suggesting = review.suggestions.isEmpty
		guard suggesting || !selection.isEmpty else { return }
		running = true
		stopped = false
		interruption = nil
		progress.doubleValue = 0
		progress.maxValue = Double(suggesting ? documents.count : selection.count)
		cancel.title = "Stop"
		heading.stringValue = suggesting ? "Finding Suggestions…" : "Applying Changes…"
		information.stringValue = "Preparing…"
		layout()
		Task {
			if suggesting {
				await findSuggestions()
			} else {
				await apply(selection)
			}
		}
	}

	private func advance(_ index: Int) {
		progress.doubleValue = Double(index)
		information.stringValue = "Document \(index + 1) of \(Int(progress.maxValue))"
	}

	private func findSuggestions() async {
		for (index, document) in documents.enumerated() {
			guard !stopped else { break }
			advance(index)
			let answer = await queries.reviewCategory(document, request: .suggest(onlyOther: onlyOther))
			switch answer {
			case let .suggestion(revision, title, current, proposed):
				review.suggestions.append(CategorySuggestion(
					document: document, revision: revision, title: title ?? "Untitled Document",
					current: current, proposed: proposed,
					selected: proposed.caseInsensitiveCompare("Other") != .orderedSame
				))
			case .unchanged: unchanged += 1
			case .skipped: skipped += 1
			default: interruption = explanation(for: answer)
			}
			if interruption != nil {
				break
			}
		}
		running = false
		let summary = [
			interruption,
			stopped ? "Review stopped." : nil,
			unchanged > 0 ? "\(unchanged) unchanged." : nil,
			skipped > 0 ? "\(skipped) skipped." : nil,
		].compactMap(\.self).joined(separator: " ")
		guard !review.suggestions.isEmpty else {
			let title = interruption != nil ? "Review Interrupted" : "No Changes Suggested"
			complete(title: title, message: summary)
			return
		}
		let count = review.suggestions.count
		heading.stringValue = count == 1 ? "Review 1 Suggestion" : "Review \(count) Suggestions"
		information
			.stringValue = "Only checked documents will move. Titles, people and other details stay the same. " +
			summary
		cancel.title = "Cancel"
		cancel.isEnabled = true
		updateSelection()
		layout(showTable: true)
	}

	private func apply(_ selection: [CategorySuggestion]) async {
		var applied = 0
		for (index, suggestion) in selection.enumerated() {
			guard !stopped else { break }
			advance(index)
			let change = CategoryReview.apply(
				revision: suggestion.revision, current: suggestion.current, proposed: suggestion.proposed
			)
			let answer = await queries.reviewCategory(suggestion.document, request: change)
			switch answer {
			case .applied: applied += 1
			case .skipped: continue
			default: interruption = explanation(for: answer)
			}
			if interruption != nil {
				break
			}
		}
		queries.synchronize()
		if applied == selection.count {
			panel.sheetParent?.endSheet(panel)
		} else {
			let reason = interruption ?? (stopped ? "Stopped." : "Documents edited during review were skipped.")
			complete(title: "Applied \(applied) of \(selection.count) Changes", message: reason)
		}
	}

	private func complete(title: String, message: String) {
		running = false
		finished = true
		heading.stringValue = title
		information.stringValue = message
		primary.title = "Done"
		layout()
	}

	private func explanation(for answer: CategoryReviewResult) -> String {
		switch answer {
		case .archiveOutdated: "Update the archive to a version that supports category review."
		case .notPermitted: "Connect with an unrestricted app token that can change categories."
		case .tooManyCategories: "The archive has more categories than the classifier can consider."
		default: "The archive couldn’t complete the request. Check the connection and try again."
		}
	}
}
