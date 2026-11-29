import AppKit
import ApplicationBindings
import ApplicationPresentation

extension FolderPageViewController {
	/// A collecting folder's rules in one line, and the button that opens them in a sheet.
	func rulesSection(_ folder: FolderStatus, context: ApplicationWordingContext) -> NSView {
		let section = PageSectionView(
			title: "What uploads",
			symbolName: "line.3.horizontal.decrease.circle",
			symbolColor: InterfacePalette.collector
		)
		let summary = PageText.body(FolderRulesWording.summary(folder.rules, context: context))
		summary.setContentHuggingPriority(.defaultLow, for: .horizontal)
		summary.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
		let change = NSButton(title: "Change Rules…", target: self, action: #selector(changeRulesPressed))
		change.bezelStyle = .push
		change.isEnabled = !commandPending
		change.setContentHuggingPriority(.required, for: .horizontal)
		let row = NSStackView(views: [summary, change])
		row.distribution = .fill
		row.alignment = .firstBaseline
		row.spacing = 12
		section.append(row)
		return section
	}

	@objc func changeRulesPressed() {
		guard let folder, let context, rulesSheet == nil else {
			return
		}
		let sheet = FolderRulesSheetController(folder: folder, commands: commands, context: context) { [weak self] in
			self?.rulesSheet = nil
			self?.followFiles()
		}
		rulesSheet = sheet
		presentAsSheet(sheet)
		followFiles()
	}

	func recentUploads(context: ApplicationWordingContext) -> NSView {
		let group = PageRowGroupView(heading: "Recently Uploaded from This Mac")
		for receipt in receipts.prefix(8) {
			group.appendRow(receiptRow(receipt, context: context))
		}
		return group
	}

	/// The outcome's mark, the file's name, and at the trailing edge the outcome where the mark
	/// does not say it, and the time.
	func receiptRow(_ receipt: Receipt, context: ApplicationWordingContext) -> NSView {
		let outcome = CollectorWording.receiptOutcome(receipt.outcome)
		let mark = PageText.mark(outcome.mark, tone: outcome.tone, description: outcome.label)
		mark.widthAnchor.constraint(equalToConstant: 18).isActive = true
		let name = NSButton(title: receipt.fileName, target: self, action: #selector(receiptPressed(_:)))
		name.isBordered = false
		name.alignment = .left
		name.font = NSFont.preferredFont(forTextStyle: .body)
		name.contentTintColor = .labelColor
		name.lineBreakMode = .byTruncatingMiddle
		name.identifier = NSUserInterfaceItemIdentifier(receipt.documentIdentifier)
		name.setContentHuggingPriority(.defaultLow, for: .horizontal)
		name.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
		var views: [NSView] = [mark, name]
		if outcome.showsLabel {
			views.append(PageText.figure(outcome.label, color: PageText.color(of: outcome.tone)))
		}
		views.append(PageText.figure(CollectorWording.receiptTime(receipt.receivedAt, context: context)))
		let row = NSStackView(views: views)
		row.distribution = .fill
		row.spacing = 8
		return row
	}

	@objc func receiptPressed(_ sender: NSButton) {
		guard let identifier = sender.identifier?.rawValue else {
			return
		}
		onSelectDocument(DocumentIdentifier(value: identifier))
	}
}
