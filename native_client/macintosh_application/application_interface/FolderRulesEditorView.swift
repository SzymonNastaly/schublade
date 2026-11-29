import AppKit
import ApplicationBindings
import ApplicationPresentation

/// What a folder uploads, as a person chooses it: its subfolders with a checkbox each, a limit on
/// when a file last changed, a limit on a PDF's pages, and the sentence of what the choices let
/// upload. The choices stay while the folder's files are read again.
final class FolderRulesEditorView: NSStackView {
	private static let defaultPageLimit = 50
	/// The page field's formatter states the same largest limit.
	private static let largestPageLimit = 9999
	private static let rowHeight: CGFloat = 24
	private static let visibleRows = 1 ... 8

	/// Called after every change of a choice and every read of the files.
	var onChange: () -> Void = {}
	let context: ApplicationWordingContext
	private(set) var files: [FolderFile]?
	private(set) var readFailed = false
	/// False while a command runs, so the choices cannot change under it.
	var editable = true {
		didSet {
			if editable != oldValue {
				update()
			}
		}
	}

	var excludedDirectories: [String]
	var items: [FolderDirectoryItem] = []
	let outlineView = NSOutlineView()
	private let outlineScroll = NSScrollView()
	private let subfolderHint = PageText.secondary("Uncheck a subfolder to leave it out with everything in it.")
	private lazy var outlineHeight = outlineScroll.heightAnchor.constraint(equalToConstant: Self.rowHeight)
	private let dateCheckbox = NSButton(checkboxWithTitle: "Only files changed since", target: nil, action: nil)
	private let datePicker = NSDatePicker()
	private var chosenDate: Date
	private let pagesCheckbox = NSButton(checkboxWithTitle: "Leave out PDFs with more than", target: nil, action: nil)
	private let pagesField = NSTextField()
	private let pagesStepper = NSStepper()
	private let tallyLabel = PageText.body("")

	init(rules: FolderRules, context: ApplicationWordingContext) {
		self.context = context
		excludedDirectories = rules.excludedDirectories
		chosenDate = rules.modifiedSince ?? Self.suggestedDate(context: context)
		super.init(frame: .zero)
		orientation = .vertical
		alignment = .leading
		spacing = 10
		configureOutline()
		configureLimits(rules)
		for view in [subfolderHint, outlineScroll, dateRow(), pagesRow(), tallyLabel] {
			addArrangedSubview(view)
		}
		for view in [subfolderHint, outlineScroll, tallyLabel] {
			view.widthAnchor.constraint(equalTo: widthAnchor).isActive = true
		}
		setCustomSpacing(4, after: subfolderHint)
		setCustomSpacing(14, after: outlineScroll)
		setCustomSpacing(14, after: arrangedSubviews[3])
		update()
	}

	@available(*, unavailable)
	required init(coder _: NSCoder) {
		fatalError("Interface Builder is not used")
	}

	/// The rules the choices make. Unchanged choices make the rules the editor opened with.
	var rules: FolderRules {
		FolderRules(
			excludedDirectories: excludedDirectories,
			modifiedSince: dateCheckbox.state == .on ? chosenDate : nil,
			maximumPages: pagesCheckbox.state == .on ? UInt32(pageLimit) : nil
		)
	}

	/// What the choices let upload, once the files are read.
	var tally: FolderReviewTally? {
		files.map { FolderReviewTally.make(files: $0, rules: rules) }
	}

	func show(files: [FolderFile]) {
		self.files = files
		readFailed = false
		showDirectories(FolderDirectory.tree(of: files))
		update()
	}

	func showReadFailure(_ sentence: String) {
		readFailed = true
		guard files == nil else {
			return
		}
		tallyLabel.stringValue = sentence
		tallyLabel.textColor = InterfacePalette.attention
		onChange()
	}

	/// Redraws every control from the choices and tells the owner.
	func update() {
		dateCheckbox.isEnabled = editable
		pagesCheckbox.isEnabled = editable
		datePicker.isEnabled = editable && dateCheckbox.state == .on
		pagesField.isEnabled = editable && pagesCheckbox.state == .on
		pagesStepper.isEnabled = pagesField.isEnabled
		refreshDirectoryCells()
		if let tally {
			tallyLabel.stringValue = FolderRulesWording.tallySentence(tally, rules: rules)
			tallyLabel.textColor = .labelColor
		} else if !readFailed {
			tallyLabel.stringValue = "Reading the files in this folder…"
			tallyLabel.textColor = .secondaryLabelColor
		}
		onChange()
	}

	/// Shows the subfolders as an outline as tall as its rows, up to eight, or nothing without any.
	func fitOutline() {
		let rows = min(max(outlineView.numberOfRows, Self.visibleRows.lowerBound), Self.visibleRows.upperBound)
		outlineHeight.constant = CGFloat(rows) * (Self.rowHeight + outlineView.intercellSpacing.height)
		subfolderHint.isHidden = items.isEmpty
		outlineScroll.isHidden = items.isEmpty
	}

	/// The first of January of last year: recent enough for paperwork, and a round date to adjust.
	private static func suggestedDate(context: ApplicationWordingContext) -> Date {
		let calendar = context.library.calendar
		let year = calendar.component(.year, from: context.library.now) - 1
		return calendar.date(from: DateComponents(year: year, month: 1, day: 1)) ?? context.library.now
	}

	private var pageLimit: Int {
		min(max(Int(pagesField.stringValue) ?? Self.defaultPageLimit, 1), Self.largestPageLimit)
	}

	private func configureOutline() {
		let column = NSTableColumn(identifier: NSUserInterfaceItemIdentifier("subfolder"))
		column.resizingMask = .autoresizingMask
		outlineView.addTableColumn(column)
		outlineView.outlineTableColumn = column
		outlineView.headerView = nil
		outlineView.style = .plain
		outlineView.backgroundColor = .clear
		outlineView.rowSizeStyle = .custom
		outlineView.rowHeight = Self.rowHeight
		outlineView.selectionHighlightStyle = .none
		outlineView.focusRingType = .none
		outlineView.columnAutoresizingStyle = .uniformColumnAutoresizingStyle
		outlineView.setAccessibilityLabel("Subfolders")
		outlineView.dataSource = self
		outlineView.delegate = self
		outlineScroll.documentView = outlineView
		outlineScroll.hasVerticalScroller = true
		outlineScroll.autohidesScrollers = true
		outlineScroll.drawsBackground = false
		outlineScroll.borderType = .noBorder
		outlineHeight.isActive = true
		fitOutline()
	}

	private func configureLimits(_ rules: FolderRules) {
		dateCheckbox.state = rules.modifiedSince == nil ? .off : .on
		dateCheckbox.target = self
		dateCheckbox.action = #selector(limitChanged)
		datePicker.datePickerStyle = .textFieldAndStepper
		datePicker.datePickerElements = .yearMonthDay
		datePicker.calendar = context.library.calendar
		datePicker.timeZone = context.library.calendar.timeZone
		datePicker.locale = context.library.locale
		datePicker.dateValue = chosenDate
		datePicker.target = self
		datePicker.action = #selector(dateChosen)

		let limit = rules.maximumPages.map(Int.init) ?? Self.defaultPageLimit
		pagesCheckbox.state = rules.maximumPages == nil ? .off : .on
		pagesCheckbox.target = self
		pagesCheckbox.action = #selector(limitChanged)
		let formatter = NumberFormatter()
		formatter.allowsFloats = false
		formatter.minimum = 1
		formatter.maximum = 9999
		pagesField.formatter = formatter
		pagesField.stringValue = String(limit)
		pagesField.alignment = .right
		pagesField.delegate = self
		pagesField.setAccessibilityLabel("Most pages")
		pagesField.widthAnchor.constraint(equalToConstant: 56).isActive = true
		pagesStepper.minValue = 1
		pagesStepper.maxValue = Double(Self.largestPageLimit)
		pagesStepper.increment = 1
		pagesStepper.integerValue = limit
		pagesStepper.target = self
		pagesStepper.action = #selector(stepperChanged)
	}

	private func dateRow() -> NSView {
		let row = NSStackView(views: [dateCheckbox, datePicker])
		row.spacing = 8
		return row
	}

	private func pagesRow() -> NSView {
		let row = NSStackView(views: [pagesCheckbox, pagesField, pagesStepper, PageText.body("pages")])
		row.spacing = 6
		row.setCustomSpacing(2, after: pagesField)
		return row
	}

	@objc private func limitChanged() {
		update()
	}

	@objc private func dateChosen() {
		chosenDate = context.library.calendar.startOfDay(for: datePicker.dateValue)
		update()
	}

	@objc private func stepperChanged() {
		pagesField.stringValue = String(pagesStepper.integerValue)
		update()
	}
}

extension FolderRulesEditorView: NSTextFieldDelegate {
	func controlTextDidChange(_: Notification) {
		pagesStepper.integerValue = pageLimit
		update()
	}
}
