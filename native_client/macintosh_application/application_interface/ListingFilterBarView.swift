import AppKit
import ApplicationBindings
import ApplicationPresentation

/// The slim bar above the list while a filter is set: a pull-down for each part that is set, such
/// as "Kind: PDF", offering the part's other values and Remove Filter, and Clear after them, as
/// Mail's filter and Finder's search tokens do. Parts that outgrow the list's width continue on a
/// second row, so the bar never widens the list's pane and never hides a part.
final class ListingFilterBarView: NSView {
	private let partsRows = WrappingRowView()
	private let clearButton = NSButton(title: "Clear", target: nil, action: nil)
	private let bottomSeparator = NSBox()
	private var shown: ListingFilterPresentation?
	private var onChoose: ((ListingFilter) -> Void)?

	override init(frame frameRect: NSRect) {
		super.init(frame: frameRect)
		configureControls()
		configureLayout()
	}

	@available(*, unavailable)
	required init?(coder _: NSCoder) {
		fatalError("Interface Builder is not used")
	}

	func render(_ presentation: ListingFilterPresentation?, onChoose: @escaping (ListingFilter) -> Void) {
		self.onChoose = onChoose
		isHidden = !(presentation?.isActive ?? false)
		guard presentation != shown else {
			return
		}
		shown = presentation
		let parts = (presentation?.activeDimensions ?? []).map(partButton)
		partsRows.subviews = parts + [clearButton]
	}

	private func partButton(_ dimension: ListingFilterDimensionPresentation) -> NSPopUpButton {
		let button = NSPopUpButton(frame: .zero, pullsDown: true)
		button.bezelStyle = .inline
		button.controlSize = .small
		button.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
		button.addItem(withTitle: dimension.activeTitle ?? dimension.title)
		let menu = button.menu ?? NSMenu()
		// A switch has nothing to choose but its removal, and a part's Any is its removal too.
		let values = dimension.isSwitch ? [] : dimension.choices.dropFirst()
		for choice in values {
			menu.addItem(choiceItem(choice.title, filter: choice.filter, isChosen: choice.isChosen))
		}
		if !dimension.isSwitch {
			menu.addItem(.separator())
		}
		menu.addItem(choiceItem(ListingFilterPresentation.removalTitle, filter: dimension.removal, isChosen: false))
		button.setAccessibilityLabel(dimension.activeTitle)
		return button
	}

	private func choiceItem(_ title: String, filter: ListingFilter, isChosen: Bool) -> NSMenuItem {
		let item = NSMenuItem(title: title, action: #selector(choiceMade(_:)), keyEquivalent: "")
		item.target = self
		item.representedObject = FilterMenuChoice(filter: filter)
		item.state = isChosen ? .on : .off
		return item
	}

	private func configureControls() {
		partsRows.translatesAutoresizingMaskIntoConstraints = false

		clearButton.bezelStyle = .inline
		clearButton.controlSize = .small
		clearButton.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
		clearButton.target = self
		clearButton.action = #selector(clearPressed)
		clearButton.toolTip = ListingFilterPresentation.clearingTitle

		bottomSeparator.boxType = .separator
		bottomSeparator.translatesAutoresizingMaskIntoConstraints = false
	}

	private func configureLayout() {
		addSubview(partsRows)
		addSubview(bottomSeparator)
		NSLayoutConstraint.activate([
			partsRows.topAnchor.constraint(equalTo: topAnchor, constant: 6),
			partsRows.bottomAnchor.constraint(equalTo: bottomSeparator.topAnchor, constant: -6),
			partsRows.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 10),
			partsRows.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -10),
			bottomSeparator.leadingAnchor.constraint(equalTo: leadingAnchor),
			bottomSeparator.trailingAnchor.constraint(equalTo: trailingAnchor),
			bottomSeparator.bottomAnchor.constraint(equalTo: bottomAnchor),
		])
	}

	@objc private func choiceMade(_ sender: NSMenuItem) {
		guard let choice = sender.representedObject as? FilterMenuChoice else {
			return
		}
		onChoose?(choice.filter)
	}

	@objc private func clearPressed() {
		onChoose?(ListingFilter())
	}
}

/// Sets its subviews in rows as wide as it is, each at its fitting size, and is as tall as its rows.
/// It has no width of its own, so it takes the width it is given and presses on nothing beside it.
private final class WrappingRowView: NSView {
	private static let spacing: CGFloat = 6
	private var rowsHeight: CGFloat = 0

	override var isFlipped: Bool {
		true
	}

	override var intrinsicContentSize: NSSize {
		NSSize(width: NSView.noIntrinsicMetric, height: rowsHeight)
	}

	override func didAddSubview(_ subview: NSView) {
		super.didAddSubview(subview)
		needsLayout = true
	}

	override func layout() {
		super.layout()
		var origin = NSPoint.zero
		var rowHeight: CGFloat = 0
		for view in subviews {
			let size = view.fittingSize
			let width = min(size.width, bounds.width)
			if origin.x > 0, origin.x + width > bounds.width {
				origin = NSPoint(x: 0, y: origin.y + rowHeight + Self.spacing)
				rowHeight = 0
			}
			view.frame = NSRect(origin: origin, size: NSSize(width: width, height: size.height))
			origin.x += width + Self.spacing
			rowHeight = max(rowHeight, size.height)
		}
		let height = origin.y + rowHeight
		if height != rowsHeight {
			rowsHeight = height
			invalidateIntrinsicContentSize()
		}
	}
}
