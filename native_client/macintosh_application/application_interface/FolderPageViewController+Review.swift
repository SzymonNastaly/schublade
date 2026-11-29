import AppKit
import ApplicationBindings
import ApplicationPresentation

extension FolderPageViewController {
	/// Why the review's upload failed: its rules, or the decision after them.
	private enum ReviewRefusal: Error {
		case rules(FolderRefusal)
		case decision(DecisionRefusal)
	}

	/// The reassurance first, then what happens to the files Schublade holds or skips, then the
	/// choices of what uploads with their sentence, then the decision, with the upload as the
	/// default button.
	func review(
		_ wording: BacklogConfirmationWording,
		folder: FolderStatus,
		context: ApplicationWordingContext
	) -> [NSView] {
		let heading = PageText.heading(wording.heading)
		let reassurance = PageText.body(Self.collectionNote)
		let question = NSStackView(views: [heading, reassurance])
		question.orientation = .vertical
		question.alignment = .leading
		question.spacing = 6
		for view in [heading, reassurance] {
			view.widthAnchor.constraint(equalTo: question.widthAnchor).isActive = true
		}
		var views: [NSView] = [question]

		if !wording.existingFiles.isEmpty || wording.skippedSummary != nil || wording.examinationNote != nil {
			let existing = PageSectionView(title: wording.existingFilesHeading, symbolName: "doc.on.doc")
			for sentence in wording.existingFiles {
				existing.append(PageText.body(sentence))
			}
			if let summary = wording.skippedSummary {
				existing.append(PageText.body(summary))
				existing.append(skippedGrid(wording.skippedGroups))
			}
			if let note = wording.examinationNote {
				existing.append(PageText.secondary(note))
			}
			views.append(existing)
		}

		let choices = PageSectionView(
			title: wording.rulesHeading,
			symbolName: "line.3.horizontal.decrease.circle",
			symbolColor: InterfacePalette.collector
		)
		choices.append(reviewEditor(for: folder, context: context))
		choices.append(PageText.secondary(wording.rulesNote))
		views.append(choices)

		let remove = NSButton(title: wording.removeLabel, target: self, action: #selector(removePressed))
		remove.setAccessibilityIdentifier(InterfaceIdentifier.folderPageRemoveButton)
		let upload = NSButton(title: "", target: self, action: #selector(uploadPressed))
		upload.keyEquivalent = "\r"
		upload.setAccessibilityIdentifier(InterfaceIdentifier.folderPageUploadButton)
		for button in [remove, upload] {
			button.bezelStyle = .push
			button.controlSize = .large
		}
		remove.isEnabled = !commandPending
		uploadButton = upload
		updateUploadButton()
		let buttons = NSStackView(views: [NSView(), remove, upload])
		buttons.spacing = 12
		return views + [buttons]
	}

	/// The review's choices, made once for the folder and kept while the page is drawn again.
	private func reviewEditor(for folder: FolderStatus, context: ApplicationWordingContext) -> FolderRulesEditorView {
		if let review, reviewFolder == folder.folder.identifier {
			review.editable = !commandPending
			return review
		}
		let editor = FolderRulesEditorView(rules: folder.rules, context: context)
		editor.onChange = { [weak self] in
			self?.updateUploadButton()
		}
		review = editor
		reviewFolder = folder.folder.identifier
		// A new review reads the files for itself.
		fileReader?.stop()
		fileReader = nil
		return editor
	}

	/// Names how many files the choices upload, and waits for the files to be read.
	func updateUploadButton() {
		guard let uploadButton, let review else {
			return
		}
		review.editable = !commandPending
		uploadButton.title = review.tally.map(FolderRulesWording.uploadLabel) ?? "Upload Files"
		uploadButton.isEnabled = !commandPending && (review.files != nil || review.readFailed)
	}

	/// Reads the folder's files while its review or its rules' sheet shows, following the status.
	func followFiles() {
		let wanted: FolderIdentifier? = if let rulesSheet {
			rulesSheet.folder
		} else if review != nil, awaitsDecision {
			folder?.folder.identifier
		} else {
			nil
		}
		if fileReader?.folder != wanted {
			fileReader?.stop()
			fileReader = wanted.map { folder in
				FolderFileReader(folder: folder, commands: commands) { [weak self] result in
					self?.filesRead(result)
				}
			}
		}
		fileReader?.follow(revision: revision)
	}

	private func filesRead(_ result: Result<[FolderFile], FolderRefusal>) {
		guard let editor = rulesSheet?.editor ?? review else {
			return
		}
		switch result {
		case let .success(files):
			editor.show(files: files)
		case let .failure(refusal):
			editor.showReadFailure(CollectorRefusalWording.folderRefusalSentence(refusal))
		}
	}

	@objc func uploadPressed() {
		guard let folder, let context, let review else {
			return
		}
		let identifier = folder.folder.identifier
		let rules = review.rules
		perform { commands throws(ReviewRefusal) in
			do throws(FolderRefusal) {
				try await commands.setFolderRules(identifier, rules: rules)
			} catch {
				throw .rules(error)
			}
			do throws(DecisionRefusal) {
				try await commands.decideBacklog(identifier)
			} catch {
				throw .decision(error)
			}
		} describing: { refusal in
			switch refusal {
			case let .rules(refusal): CollectorRefusalWording.folderRefusalSentence(refusal)
			case let .decision(refusal): CollectorRefusalWording.decisionRefusalSentence(refusal, context: context)
			}
		}
	}

	func skippedGrid(_ groups: [SkippedGroup]) -> NSView {
		let grid = NSGridView(views: groups.map { group in
			[PageText.secondary(group.reason), PageText.figure(group.count)]
		})
		grid.columnSpacing = 24
		grid.rowSpacing = 3
		grid.column(at: 1).xPlacement = .trailing
		return grid
	}
}
