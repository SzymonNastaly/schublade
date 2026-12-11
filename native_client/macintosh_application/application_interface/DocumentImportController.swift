import AppKit
import ApplicationBindings
import UniformTypeIdentifiers

/// A drop is a local selection. Only a separate confirmation starts transmission.
final class DocumentImportController: NSViewController {
	private let host: String
	private let send: (ImportDocument) async -> DocumentSubmissionAnswer
	private let list = NSStackView()
	private let scroll = NSScrollView()
	private let notice = NSTextField(labelWithString: "Up to 20 files, 25 MB each and 50 MB in total.")
	private let choose = NSButton(title: "Choose Files…", target: nil, action: nil)
	private let close = NSButton(title: "Cancel", target: nil, action: nil)
	private let submit = NSButton(title: "Import", target: nil, action: nil)
	private var rows: [ImportRow] = []
	private var busy = false
	private var sent = false

	init(host: String, send: @escaping (ImportDocument) async -> DocumentSubmissionAnswer) {
		self.host = host
		self.send = send
		super.init(nibName: nil, bundle: nil)
	}

	@available(*, unavailable)
	required init?(coder _: NSCoder) {
		fatalError("Interface Builder is not used")
	}

	override func loadView() {
		let area = DocumentDropView(frame: NSRect(x: 0, y: 0, width: 536, height: 402))
		area.acceptsFiles = { [weak self] in self?.busy == false }
		area.receive = { [weak self] in self?.receive($0) }
		view = area
		let title = NSTextField(labelWithString: "Import Documents")
		title.font = .systemFont(ofSize: 20, weight: .semibold)
		let detail = NSTextField(labelWithString: "Only the PDFs you select will be sent to \(host).")
		detail.lineBreakMode = .byTruncatingMiddle
		detail.toolTip = detail.stringValue
		detail.textColor = .secondaryLabelColor
		notice.textColor = .secondaryLabelColor
		notice.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
		notice.lineBreakMode = .byTruncatingTail
		let footer = buttons()
		let box = selectionBox()
		let column = NSStackView(views: [title, detail, box, notice, footer])
		column.orientation = .vertical
		column.alignment = .leading
		column.spacing = 12
		column.setCustomSpacing(4, after: title)
		column.translatesAutoresizingMaskIntoConstraints = false
		view.addSubview(column)
		NSLayoutConstraint.activate([
			column.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 24),
			column.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -24),
			column.topAnchor.constraint(equalTo: view.topAnchor, constant: 24),
			column.bottomAnchor.constraint(equalTo: view.bottomAnchor, constant: -22),
			footer.widthAnchor.constraint(equalTo: column.widthAnchor),
			box.widthAnchor.constraint(equalTo: column.widthAnchor),
			detail.widthAnchor.constraint(equalTo: column.widthAnchor),
			notice.widthAnchor.constraint(equalTo: column.widthAnchor),
			notice.heightAnchor.constraint(equalToConstant: 16),
		])
		refresh()
	}

	func receive(_ selection: DocumentDropView.Selection) {
		guard selection.files.count + selection.promises.count <= 20 else {
			notice.stringValue = "Choose up to 20 files at a time."
			return
		}
		guard !busy, !selection.files.isEmpty || !selection.promises.isEmpty else { return }
		busy = true
		notice.stringValue = "Looking for PDFs…"
		refresh()
		Task {
			let result = await selection.readDocuments()
			var skipped = result.skipped
			var total = rows.reduce(0) { $0 + $1.document.original.count }
			for document in result.documents {
				guard rows.count < 20, total + document.original.count <= 50_000_000,
				      !rows.contains(where: { $0.document.original == document.original })
				else {
					skipped = true
					continue
				}
				total += document.original.count
				let row = ImportRow(document: document)
				row.check.target = self
				row.check.action = #selector(refresh)
				rows.append(row)
				let line = row.line()
				list.addArrangedSubview(line)
				line.widthAnchor.constraint(equalTo: list.widthAnchor, constant: -28).isActive = true
			}
			notice.stringValue = skipped
				? "Skipped duplicates, unreadable files or files outside the PDF and size limits."
				: "Drop more PDFs or messages to add them to this list."
			if rows.isEmpty {
				notice.stringValue = "No PDFs found. Choose PDFs or .eml messages up to 25 MB each."
			}
			busy = false
			refresh()
		}
	}

	@objc private func chooseFiles() {
		guard let window = view.window else { return }
		let panel = NSOpenPanel()
		panel.allowedContentTypes = [.pdf, UTType(filenameExtension: "eml") ?? .emailMessage]
		panel.allowsMultipleSelection = true
		panel.beginSheetModal(for: window) { [weak self] response in
			if response == .OK {
				self?.receive(.init(files: panel.urls))
			}
		}
	}

	@objc private func finish() {
		guard !busy, let window = view.window else { return }
		window.sheetParent?.endSheet(window)
	}

	@objc private func refresh() {
		let count = rows.count(where: { $0.check.state == .on })
		for row in rows {
			row.check.isEnabled = !busy && !row.archived
		}
		scroll.isHidden = rows.isEmpty
		choose.isEnabled = !busy
		close.isEnabled = !busy
		close.title = sent ? "Done" : "Cancel"
		submit.isHidden = sent && count == 0
		submit.isEnabled = count > 0 && !busy
		submit.title = count == 0 ? "Import" : "Import \(count) PDF\(count == 1 ? "" : "s")"
	}

	@objc private func importSelected() {
		guard !busy else { return }
		let chosen = rows.filter { $0.check.state == .on }
		busy = true
		refresh()
		Task {
			for (index, row) in chosen.enumerated() {
				notice.stringValue = "Importing \(index + 1) of \(chosen.count)…"
				row.detail.stringValue = "Importing…"
				await row.show(send(row.document))
			}
			busy = false
			sent = true
			notice.stringValue = chosen.allSatisfy(\.archived)
				? "All selected PDFs are in your archive."
				: "Some PDFs could not be imported. You can try again."
			refresh()
		}
	}
}

private extension DocumentImportController {
	func buttons() -> NSStackView {
		choose.target = self
		choose.action = #selector(chooseFiles)
		close.target = self
		close.action = #selector(finish)
		close.keyEquivalent = "\u{1b}"
		close.setAccessibilityIdentifier(InterfaceIdentifier.importClose)
		submit.target = self
		submit.action = #selector(importSelected)
		submit.keyEquivalent = "\r"
		submit.setAccessibilityIdentifier(InterfaceIdentifier.importSubmit)
		let buttons = NSStackView(views: [choose, NSView(), close, submit])
		buttons.spacing = 10
		return buttons
	}

	func selectionBox() -> NSView {
		let box = NSBox()
		box.boxType = .custom
		box.fillColor = .textBackgroundColor
		box.borderColor = .separatorColor
		box.cornerRadius = 12
		box.contentViewMargins = .zero
		let symbol = NSImageView()
		symbol.image = NSImage(systemSymbolName: "envelope.open", accessibilityDescription: nil)
		symbol.symbolConfiguration = .init(pointSize: 36, weight: .regular)
		symbol.contentTintColor = .controlAccentColor
		let hint = NSTextField(labelWithString: "Drop PDFs or messages from Mail here")
		hint.font = .systemFont(ofSize: 14, weight: .semibold)
		let detail = NSTextField(labelWithString: "You can also choose saved messages (.eml).")
		detail.textColor = .secondaryLabelColor
		let empty = NSStackView(views: [symbol, hint, detail])
		empty.orientation = .vertical
		empty.spacing = 6
		empty.setCustomSpacing(12, after: symbol)
		installList()
		for child in [empty, scroll] {
			child.translatesAutoresizingMaskIntoConstraints = false
			box.addSubview(child)
		}
		NSLayoutConstraint.activate([
			empty.centerXAnchor.constraint(equalTo: box.centerXAnchor),
			empty.centerYAnchor.constraint(equalTo: box.centerYAnchor),
			scroll.leadingAnchor.constraint(equalTo: box.leadingAnchor, constant: 4),
			scroll.trailingAnchor.constraint(equalTo: box.trailingAnchor, constant: -4),
			scroll.topAnchor.constraint(equalTo: box.topAnchor, constant: 6),
			scroll.bottomAnchor.constraint(equalTo: box.bottomAnchor, constant: -6),
		])
		return box
	}

	func installList() {
		list.orientation = .vertical
		list.alignment = .leading
		list.spacing = 16
		list.edgeInsets = NSEdgeInsets(top: 14, left: 14, bottom: 14, right: 14)
		list.translatesAutoresizingMaskIntoConstraints = false
		scroll.hasVerticalScroller = true
		scroll.autohidesScrollers = true
		let content = FlippedClipDocumentView()
		content.translatesAutoresizingMaskIntoConstraints = false
		content.addSubview(list)
		scroll.documentView = content
		NSLayoutConstraint.activate([
			content.widthAnchor.constraint(equalTo: scroll.contentView.widthAnchor),
			content.heightAnchor.constraint(greaterThanOrEqualTo: scroll.contentView.heightAnchor),
			list.widthAnchor.constraint(equalTo: content.widthAnchor),
			list.topAnchor.constraint(equalTo: content.topAnchor),
			list.leadingAnchor.constraint(equalTo: content.leadingAnchor),
			list.bottomAnchor.constraint(lessThanOrEqualTo: content.bottomAnchor),
		])
	}
}

private extension DocumentImportController {
	final class ImportRow {
		let document: ImportDocument
		let check = NSButton(checkboxWithTitle: "", target: nil, action: nil)
		let detail = NSTextField(labelWithString: "")
		var archived = false

		init(document: ImportDocument) {
			self.document = document
			check.state = .on
			check.setAccessibilityLabel(document.name)
		}

		func line() -> NSStackView {
			let icon = NSImageView()
			icon.image = NSImage(systemSymbolName: "doc.richtext", accessibilityDescription: nil)
			icon.contentTintColor = .controlAccentColor
			icon.symbolConfiguration = .init(pointSize: 25, weight: .regular)
			let name = NSTextField(labelWithString: document.name)
			name.font = .systemFont(ofSize: 13, weight: .medium)
			name.lineBreakMode = .byTruncatingMiddle
			name.toolTip = document.name
			detail.stringValue = ByteCountFormatter.string(
				fromByteCount: Int64(document.original.count),
				countStyle: .file
			)
			detail.textColor = .secondaryLabelColor
			detail.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
			detail.lineBreakMode = .byTruncatingTail
			let labels = NSStackView(views: [name, detail])
			labels.orientation = .vertical
			labels.alignment = .leading
			labels.spacing = 2
			let line = NSStackView(views: [check, icon, labels, NSView()])
			line.spacing = 12
			return line
		}

		func show(_ answer: DocumentSubmissionAnswer) {
			switch answer {
			case let .archived(_, alreadyHeld):
				archived = true
				check.state = .off
				detail.stringValue = alreadyHeld ? "Already archived" : "Imported"
			case let .rejected(reason):
				detail.stringValue = reason
			case .notPermitted:
				detail.stringValue = "This token cannot send to the selected archive."
			case .tokenRefused:
				detail.stringValue = "Reconnect to the archive and try again."
			case .archiveUnavailable:
				detail.stringValue = "The archive is unavailable. Try again."
			}
			detail.toolTip = detail.stringValue
			detail.textColor = archived ? .systemGreen : .systemRed
		}
	}
}
