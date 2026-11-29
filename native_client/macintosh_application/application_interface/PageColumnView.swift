import AppKit

/// A page that is not about one document, such as a folder or Needs Attention: a vertical column
/// at most 680 points wide, centred, that scrolls when it outgrows the window.
final class PageColumnView: NSView {
	private static let widestColumn: CGFloat = 680
	private static let columnMargin: CGFloat = 28

	let column = NSStackView()
	private let scrollView = NSScrollView()
	private let documentView = FlippedClipDocumentView()
	/// Set from the page's width in `layout()`. A constraint between the column and the page would
	/// press on the split view with its priority and widen the sidebar whenever a page shows.
	private lazy var columnWidth = column.widthAnchor.constraint(equalToConstant: Self.widestColumn)

	override init(frame frameRect: NSRect) {
		super.init(frame: frameRect)
		column.orientation = .vertical
		column.alignment = .leading
		column.spacing = 14
		column.translatesAutoresizingMaskIntoConstraints = false
		documentView.translatesAutoresizingMaskIntoConstraints = false
		documentView.addSubview(column)

		scrollView.documentView = documentView
		scrollView.hasVerticalScroller = true
		scrollView.drawsBackground = true
		scrollView.backgroundColor = .windowBackgroundColor
		scrollView.translatesAutoresizingMaskIntoConstraints = false
		addSubview(scrollView)

		// Below the window's own size, which holds at 500, so a page never resizes the window.
		columnWidth.priority = NSLayoutConstraint.Priority(490)
		NSLayoutConstraint.activate([
			scrollView.topAnchor.constraint(equalTo: topAnchor),
			scrollView.leadingAnchor.constraint(equalTo: leadingAnchor),
			scrollView.trailingAnchor.constraint(equalTo: trailingAnchor),
			scrollView.bottomAnchor.constraint(equalTo: bottomAnchor),
			documentView.widthAnchor.constraint(equalTo: scrollView.contentView.widthAnchor),
			documentView.heightAnchor.constraint(greaterThanOrEqualTo: scrollView.contentView.heightAnchor),
			column.topAnchor.constraint(equalTo: documentView.topAnchor, constant: Self.columnMargin),
			column.bottomAnchor.constraint(lessThanOrEqualTo: documentView.bottomAnchor, constant: -Self.columnMargin),
			column.centerXAnchor.constraint(equalTo: documentView.centerXAnchor),
			columnWidth,
		])
	}

	override func layout() {
		let width = min(Self.widestColumn, max(0, bounds.width - 2 * Self.columnMargin))
		if columnWidth.constant != width {
			columnWidth.constant = width
		}
		super.layout()
	}

	@available(*, unavailable)
	required init?(coder _: NSCoder) {
		fatalError("Interface Builder is not used")
	}

	/// Replaces the column's content, each view stretched to the column's width.
	func show(_ views: [NSView]) {
		for view in column.arrangedSubviews {
			column.removeArrangedSubview(view)
			view.removeFromSuperview()
		}
		for view in views {
			column.addArrangedSubview(view)
			view.widthAnchor.constraint(equalTo: column.widthAnchor).isActive = true
		}
	}
}
