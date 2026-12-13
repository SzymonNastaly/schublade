import AppKit
import ApplicationPresentation

/// The form itself: the Mac's grid of labels and fields, a note under each field, the question
/// that unfolds the steps to a token, and the buttons.
extension ConnectionFormViewController {
	/// The title, the reason for a new token, and the form, leading on the welcome beside its
	/// account of Schublade, and centred when the form stands alone.
	func makeFormColumn() -> NSStackView {
		let standsAlone = purpose.welcome == nil
		let column = NSStackView()
		column.orientation = .vertical
		column.alignment = standsAlone ? .centerX : .leading
		column.spacing = 0

		let titleLabel = NSTextField(labelWithString: purpose.title)
		titleLabel.font = standsAlone
			? NSFont.boldSystemFont(ofSize: NSFont.preferredFont(forTextStyle: .title1).pointSize)
			: NSFont.systemFont(ofSize: NSFont.preferredFont(forTextStyle: .title3).pointSize, weight: .semibold)
		column.addArrangedSubview(titleLabel)
		column.setCustomSpacing(standsAlone ? 24 : 16, after: titleLabel)

		if let sentence = purpose.sentence {
			let sentenceLabel = NSTextField(wrappingLabelWithString: sentence)
			sentenceLabel.font = NSFont.preferredFont(forTextStyle: .body)
			sentenceLabel.textColor = .secondaryLabelColor
			sentenceLabel.alignment = standsAlone ? .center : .natural
			column.setCustomSpacing(8, after: titleLabel)
			column.addArrangedSubview(sentenceLabel)
			column.setCustomSpacing(24, after: sentenceLabel)
			sentenceLabel.widthAnchor.constraint(equalToConstant: Self.formWidth + 20).isActive = true
		}

		let grid = makeFormGrid()
		column.addArrangedSubview(grid)
		grid.widthAnchor.constraint(equalToConstant: Self.formWidth).isActive = true
		return column
	}

	/// The Mac's form: labels at the trailing edge of the first column, the fields in the second,
	/// a note under each field, the question that unfolds the steps to a token, then the buttons.
	func makeFormGrid() -> NSGridView {
		let addressLabel = NSTextField(labelWithString: "Address:")
		let tokenLabel = NSTextField(labelWithString: "Token:")
		let addressNote = Self.secondaryLabel(
			Self.guidance.addressNote,
			style: .subheadline,
			width: Self.fieldColumnWidth
		)
		refusalRow.orientation = .horizontal
		refusalRow.alignment = .firstBaseline
		refusalRow.spacing = 5
		let notes = NSStackView(views: [noteLabel, refusalRow])
		notes.orientation = .vertical
		notes.alignment = .leading
		notes.spacing = 0
		notes.detachesHiddenViews = true

		let question = NSStackView(views: [guidanceTriangle, guidanceQuestion])
		question.orientation = .horizontal
		question.spacing = 2

		let buttonRow = makeButtonRow()

		let grid = NSGridView(views: [
			[addressLabel, addressField],
			[NSGridCell.emptyContentView, addressNote],
			[tokenLabel, tokenField],
			[NSGridCell.emptyContentView, notes],
			[NSGridCell.emptyContentView, question],
			[NSGridCell.emptyContentView, guidanceSteps],
			[NSGridCell.emptyContentView, buttonRow],
		])
		placeFields(in: grid, buttonRow: buttonRow, notes: notes, question: question)
		return grid
	}

	private func placeFields(in grid: NSGridView, buttonRow: NSView, notes: NSView, question: NSView) {
		grid.rowSpacing = 10
		grid.columnSpacing = 8
		grid.rowAlignment = .firstBaseline
		grid.column(at: 0).xPlacement = .trailing
		grid.column(at: 0).width = Self.labelColumnWidth
		grid.column(at: 1).xPlacement = .fill
		grid.column(at: 1).width = Self.fieldColumnWidth
		grid.row(at: 1).topPadding = -4
		grid.row(at: 2).topPadding = 6
		grid.row(at: 3).topPadding = -4
		grid.row(at: 4).topPadding = 4
		grid.row(at: 5).topPadding = -2
		grid.row(at: 6).topPadding = 10
		grid.cell(for: buttonRow)?.xPlacement = .fill
		grid.cell(for: notes)?.rowAlignment = .none
		grid.cell(for: question)?.xPlacement = .leading
		grid.cell(for: guidanceSteps)?.rowAlignment = .none
		guidanceRow = grid.row(at: 5)
		manualRows = [grid.row(at: 1), grid.row(at: 2), grid.row(at: 4)]
		selectMethod(enteringToken: false)
	}

	/// Connect at the trailing edge, with Cancel before it on the replace form and the spinner first.
	func makeButtonRow() -> NSStackView {
		let space = NSView()
		space.setContentHuggingPriority(.defaultLow, for: .horizontal)
		var buttons: [NSView] = [changeMethodButton, space, progressIndicator]
		if purpose.cancellable {
			buttons.append(cancelButton)
		}
		buttons.append(submitButton)
		let buttonRow = NSStackView(views: buttons)
		buttonRow.orientation = .horizontal
		buttonRow.spacing = 12
		if purpose.cancellable {
			buttonRow.setCustomSpacing(8, after: cancelButton)
		}
		return buttonRow
	}

	/// The steps to a token in the archive's Settings, numbered, under the question.
	func makeGuidanceSteps() -> NSView {
		let steps = NSStackView()
		steps.orientation = .vertical
		steps.alignment = .leading
		steps.spacing = 6
		let font = NSFont.preferredFont(forTextStyle: .subheadline)
		for (index, step) in Self.guidance.tokenSteps.enumerated() {
			let number = NSTextField(labelWithString: "\(index + 1).")
			number.font = NSFont.monospacedDigitSystemFont(ofSize: font.pointSize, weight: .semibold)
			number.textColor = InterfacePalette.archive
			number.alignment = .right
			number.setAccessibilityElement(false)
			let text = NSTextField(wrappingLabelWithString: step)
			text.font = font
			text.preferredMaxLayoutWidth = Self.fieldColumnWidth - 26
			text.setAccessibilityLabel("\(index + 1). \(step)")
			let row = NSStackView(views: [number, text])
			row.orientation = .horizontal
			row.alignment = .firstBaseline
			row.spacing = 6
			number.widthAnchor.constraint(equalToConstant: 16).isActive = true
			text.widthAnchor.constraint(equalToConstant: Self.fieldColumnWidth - 26).isActive = true
			steps.addArrangedSubview(row)
		}
		return steps
	}
}
