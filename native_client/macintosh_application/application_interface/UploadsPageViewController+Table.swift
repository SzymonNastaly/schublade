import AppKit
import ApplicationPresentation
import UniformTypeIdentifiers

/// The table of the Uploads page: one column for each fact of a file, each sorting by a click on
/// its header, and a cell of text, with the file's icon before its name.
extension UploadsPageViewController: NSTableViewDataSource, NSTableViewDelegate {
	func configureTable() {
		for column in UploadsColumn.allCases {
			let tableColumn = NSTableColumn(identifier: NSUserInterfaceItemIdentifier(column.rawValue))
			tableColumn.title = column.title
			let widths = Self.widths(of: column)
			tableColumn.width = widths.preferred
			tableColumn.minWidth = widths.range.lowerBound
			tableColumn.maxWidth = widths.range.upperBound
			tableColumn.headerCell.alignment = column.alignsTrailing ? .right : .left
			// Counts, sizes, and dates sort the largest or newest first at the first click.
			let ascending = column == .name || column == .folder || column == .status
			tableColumn.sortDescriptorPrototype = NSSortDescriptor(key: column.rawValue, ascending: ascending)
			tableView.addTableColumn(tableColumn)
		}
		tableView.style = .inset
		tableView.usesAlternatingRowBackgroundColors = true
		tableView.allowsMultipleSelection = true
		tableView.allowsColumnReordering = false
		tableView.columnAutoresizingStyle = .uniformColumnAutoresizingStyle
		tableView.rowHeight = 22
		tableView.dataSource = self
		tableView.delegate = self
		tableView.onQuickLook = { [weak self] in
			self?.perform(.quickLook, on: self?.selectedRows ?? [])
		}
		tableView.onSkip = { [weak self] in
			guard let self, filter.commands.contains(.skip) else {
				return
			}
			perform(.skip, on: selectedRows)
		}
		tableView.menu = rowMenu()
	}

	func numberOfRows(in _: NSTableView) -> Int {
		rows.count
	}

	func tableView(_ tableView: NSTableView, viewFor tableColumn: NSTableColumn?, row: Int) -> NSView? {
		guard let tableColumn, let column = UploadsColumn(rawValue: tableColumn.identifier.rawValue),
		      rows.indices.contains(row)
		else {
			return nil
		}
		let cell = tableView.makeView(withIdentifier: tableColumn.identifier, owner: self) as? NSTableCellView
			?? Self.makeCell(column, identifier: tableColumn.identifier)
		let shown = rows[row]
		cell.textField?.stringValue = shown.text(of: column)
		if let icon = cell.imageView {
			icon.image = Self.icon(forFileNamed: shown.name)
		}
		return cell
	}

	func tableView(_: NSTableView, sortDescriptorsDidChange _: [NSSortDescriptor]) {
		present()
	}

	func tableViewSelectionDidChange(_: Notification) {
		updateCommandButtons()
		QuickLookCoordinator.shared.updatePreviewIfVisible(item: selectedRows.first.map(Self.previewItem))
	}

	static func previewItem(_ row: UploadRowPresentation) -> PreviewedDocumentItem {
		PreviewedDocumentItem(url: URL(fileURLWithPath: row.path), title: row.name)
	}

	/// The width a column opens at and the widths it may take; counts and sizes keep theirs.
	private static func widths(of column: UploadsColumn) -> (preferred: CGFloat, range: ClosedRange<CGFloat>) {
		switch column {
		case .name: (300, 140 ... 10000)
		case .folder: (180, 90 ... 10000)
		case .pages: (52, 52 ... 52)
		case .size: (72, 72 ... 72)
		case .modified: (100, 90 ... 140)
		case .status: (170, 90 ... 240)
		}
	}

	private static func makeCell(
		_ column: UploadsColumn,
		identifier: NSUserInterfaceItemIdentifier
	) -> NSTableCellView {
		let cell = NSTableCellView()
		cell.identifier = identifier
		let text = NSTextField(labelWithString: "")
		text.lineBreakMode = column == .name ? .byTruncatingMiddle : .byTruncatingTail
		text.alignment = column.alignsTrailing ? .right : .left
		text.textColor = column == .name ? .labelColor : .secondaryLabelColor
		let size = NSFont.systemFontSize
		text.font = column.alignsTrailing
			? NSFont.monospacedDigitSystemFont(ofSize: size, weight: .regular)
			: NSFont.systemFont(ofSize: size)
		text.translatesAutoresizingMaskIntoConstraints = false
		text.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
		cell.addSubview(text)
		cell.textField = text
		var leading = cell.leadingAnchor
		if column == .name {
			let icon = NSImageView()
			icon.translatesAutoresizingMaskIntoConstraints = false
			cell.addSubview(icon)
			cell.imageView = icon
			NSLayoutConstraint.activate([
				icon.leadingAnchor.constraint(equalTo: cell.leadingAnchor, constant: 2),
				icon.centerYAnchor.constraint(equalTo: cell.centerYAnchor),
				icon.widthAnchor.constraint(equalToConstant: 16),
				icon.heightAnchor.constraint(equalToConstant: 16),
			])
			leading = icon.trailingAnchor
		}
		NSLayoutConstraint.activate([
			text.leadingAnchor.constraint(equalTo: leading, constant: column == .name ? 6 : 2),
			text.trailingAnchor.constraint(equalTo: cell.trailingAnchor, constant: -2),
			text.centerYAnchor.constraint(equalTo: cell.centerYAnchor),
		])
		return cell
	}

	/// The icon of the file's kind, from its extension, so a list of hundreds reads no file.
	private static func icon(forFileNamed name: String) -> NSImage {
		let kind = UTType(filenameExtension: URL(fileURLWithPath: name).pathExtension) ?? .data
		return NSWorkspace.shared.icon(for: kind)
	}
}
