import AppKit
import ApplicationBindings
import ApplicationPresentation

/// A collecting folder's rules in a sheet: the choices of its review, saved for the files that
/// still wait and for every later file.
final class FolderRulesSheetController: NSViewController {
	let folder: FolderIdentifier
	let editor: FolderRulesEditorView
	private let folderName: String
	private let commands: any CollectorCommands
	private let onClose: () -> Void
	private let failureLabel = PageText.body("", color: InterfacePalette.attention)
	private let saveButton = NSButton(title: "Save", target: nil, action: nil)
	private let cancelButton = NSButton(title: "Cancel", target: nil, action: nil)

	init(
		folder: FolderStatus,
		commands: any CollectorCommands,
		context: ApplicationWordingContext,
		onClose: @escaping () -> Void
	) {
		self.folder = folder.folder.identifier
		folderName = context.folderName(folder.folder.root)
		editor = FolderRulesEditorView(rules: folder.rules, context: context)
		self.commands = commands
		self.onClose = onClose
		super.init(nibName: nil, bundle: nil)
	}

	@available(*, unavailable)
	required init?(coder _: NSCoder) {
		fatalError("Interface Builder is not used")
	}

	override func loadView() {
		let heading = PageText.heading("What Uploads from \(folderName)")
		let note = PageText.secondary(
			"The files that still wait follow the new rules, and so does every later file in \(folderName)."
		)
		failureLabel.isHidden = true
		saveButton.target = self
		saveButton.action = #selector(savePressed)
		saveButton.keyEquivalent = "\r"
		cancelButton.target = self
		cancelButton.action = #selector(cancelPressed)
		cancelButton.keyEquivalent = "\u{1b}"
		let buttons = NSStackView(views: [NSView(), cancelButton, saveButton])
		buttons.spacing = 12

		let content = NSStackView(views: [heading, note, editor, failureLabel, buttons])
		content.orientation = .vertical
		content.alignment = .leading
		content.spacing = 14
		content.setCustomSpacing(6, after: heading)
		content.edgeInsets = NSEdgeInsets(top: 20, left: 20, bottom: 20, right: 20)
		for view in content.arrangedSubviews {
			view.widthAnchor.constraint(equalTo: content.widthAnchor, constant: -40).isActive = true
		}
		content.widthAnchor.constraint(equalToConstant: 520).isActive = true
		view = content
	}

	@objc private func savePressed() {
		let rules = editor.rules
		editor.editable = false
		saveButton.isEnabled = false
		failureLabel.isHidden = true
		Task {
			do throws(FolderRefusal) {
				try await commands.setFolderRules(folder, rules: rules)
				close()
			} catch {
				failureLabel.stringValue = CollectorRefusalWording.folderRefusalSentence(error)
				failureLabel.isHidden = false
				editor.editable = true
				saveButton.isEnabled = true
			}
		}
	}

	@objc private func cancelPressed() {
		close()
	}

	private func close() {
		dismiss(self)
		onClose()
	}
}
