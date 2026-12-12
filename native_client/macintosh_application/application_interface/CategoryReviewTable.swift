import AppKit
import ApplicationBindings

struct CategorySuggestion {
	let document: DocumentIdentifier
	let revision: UInt64
	let title: String
	let current: String?
	let proposed: String
	var selected: Bool
}

/// One checkbox per changed document. Reuse the same suggestion when the person changes their mind.
final class CategoryReviewTable: NSObject, NSTableViewDataSource, NSTableViewDelegate {
	let table = NSTableView()
	let scrollView = NSScrollView()
	var suggestions: [CategorySuggestion] = []
	var selectionChanged: (() -> Void)?

	override init() {
		super.init()
		table.style = .plain
		table.usesAlternatingRowBackgroundColors = true
		table.allowsColumnReordering = false
		table.allowsColumnResizing = false
		table.rowHeight = 34
		table.intercellSpacing = NSSize(width: 8, height: 0)
		for (title, width) in [("Document", 302), ("Current", 140), ("Suggested", 170)] {
			let column = NSTableColumn(identifier: NSUserInterfaceItemIdentifier(title))
			column.title = title
			column.width = CGFloat(width)
			table.addTableColumn(column)
		}
		table.dataSource = self
		table.delegate = self
		scrollView.documentView = table
		scrollView.hasVerticalScroller = true
		scrollView.borderType = .bezelBorder
	}

	func numberOfRows(in _: NSTableView) -> Int {
		suggestions.count
	}

	func tableView(_: NSTableView, shouldSelectRow _: Int) -> Bool {
		false
	}

	func tableView(_: NSTableView, viewFor column: NSTableColumn?, row: Int) -> NSView? {
		let suggestion = suggestions[row]
		if column === table.tableColumns[0] {
			let checkbox = NSButton(checkboxWithTitle: suggestion.title, target: self, action: #selector(toggle(_:)))
			checkbox.state = suggestion.selected ? .on : .off
			checkbox.tag = row
			checkbox.lineBreakMode = .byTruncatingTail
			checkbox.toolTip = suggestion.title
			checkbox.setAccessibilityLabel("Change category for \(suggestion.title) to \(suggestion.proposed)")
			return checkbox
		}
		let proposed = column === table.tableColumns[2]
		let label = NSTextField(labelWithString: proposed ? suggestion.proposed : suggestion.current ?? "Unfiled")
		label.lineBreakMode = .byTruncatingTail
		label.textColor = proposed ? .labelColor : .secondaryLabelColor
		if proposed {
			label.font = .systemFont(ofSize: NSFont.systemFontSize, weight: .medium)
		}
		label.toolTip = label.stringValue
		let container = NSView()
		container.addSubview(label)
		label.translatesAutoresizingMaskIntoConstraints = false
		NSLayoutConstraint.activate([
			label.leadingAnchor.constraint(equalTo: container.leadingAnchor),
			label.trailingAnchor.constraint(equalTo: container.trailingAnchor),
			label.centerYAnchor.constraint(equalTo: container.centerYAnchor),
		])
		return container
	}

	@objc private func toggle(_ sender: NSButton) {
		suggestions[sender.tag].selected = sender.state == .on
		selectionChanged?()
	}

	func selectAll(_ selected: Bool) {
		for index in suggestions.indices {
			suggestions[index].selected = selected
		}
		table.reloadData()
		selectionChanged?()
	}
}
