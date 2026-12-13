import LibraryPresentation
import UIKit

/// The form's list: its sections and rows, the welcome above the fields, the footers, the steps to
/// a token folded under their question, and the setup guide.
extension ConnectionFormViewController {
	func configureDataSource() {
		let fieldRegistration = fieldRegistration
		let guidanceRegistration = guidanceRegistration
		let dataSource = UICollectionViewDiffableDataSource<FormSection, FormRow>(
			collectionView: collectionView
		) { collectionView, indexPath, row in
			switch row {
			case .address, .token, .connect, .changeMethod:
				collectionView.dequeueConfiguredReusableCell(using: fieldRegistration, for: indexPath, item: row)
			case .tokenQuestion, .tokenStep, .setupGuide:
				collectionView.dequeueConfiguredReusableCell(using: guidanceRegistration, for: indexPath, item: row)
			}
		}
		dataSource.supplementaryViewProvider = { [weak self] collectionView, kind, indexPath in
			self?.supplementaryView(collectionView, kind: kind, at: indexPath)
		}
		self.dataSource = dataSource

		applyConnectionRows()
	}

	func applyConnectionRows() {
		guard let dataSource else { return }
		var sections: [FormSection] = [.fields, .connect]
		if enteringToken {
			sections.append(.tokenGuidance)
		}
		if purpose == .firstConnection {
			sections.append(.setup)
		}
		var snapshot = NSDiffableDataSourceSnapshot<FormSection, FormRow>()
		snapshot.appendSections(sections)
		snapshot.appendItems(enteringToken ? [.address, .token] : [.address], toSection: .fields)
		snapshot.appendItems([.connect, .changeMethod], toSection: .connect)
		if purpose == .firstConnection {
			snapshot.appendItems([.setupGuide], toSection: .setup)
		}
		dataSource.apply(snapshot, animatingDifferences: false)

		guard enteringToken else { return }
		// The steps hang under their question, folded until a person opens it.
		var guidance = NSDiffableDataSourceSectionSnapshot<FormRow>()
		guidance.append([.tokenQuestion])
		guidance.append(ConnectionWording.guidance.tokenSteps.indices.map(FormRow.tokenStep), to: .tokenQuestion)
		dataSource.apply(guidance, to: .tokenGuidance, animatingDifferences: false)
	}

	/// Where to issue a token, or why the archive refused the last one, in red.
	var footerContent: UIListContentConfiguration {
		var content = UIListContentConfiguration.footer()
		if let refusal {
			content.text = refusal
			content.textProperties.color = .systemRed
		} else if !enteringToken {
			content.text = ConnectionGuidance.browserNote
		} else if case .tokenReplacement = purpose {
			content.text = ConnectionWording.replacementNote
		} else {
			content.text = ConnectionWording.firstConnectionNote
		}
		return content
	}

	func show(refusal: String?) {
		self.refusal = refusal
		let footer = collectionView.supplementaryView(
			forElementKind: UICollectionView.elementKindSectionFooter,
			at: IndexPath(item: 0, section: 0)
		) as? UICollectionViewListCell
		footer?.contentConfiguration = footerContent
		collectionView.collectionViewLayout.invalidateLayout()
	}

	private func supplementaryView(
		_ collectionView: UICollectionView,
		kind: String,
		at indexPath: IndexPath
	) -> UICollectionReusableView? {
		let section = dataSource?.sectionIdentifier(for: indexPath.section)
		if kind == UICollectionView.elementKindSectionHeader {
			return section == .setup
				? collectionView.dequeueConfiguredReusableSupplementary(using: setupHeaderRegistration, for: indexPath)
				: collectionView.dequeueConfiguredReusableSupplementary(using: welcomeRegistration, for: indexPath)
		}
		let footer = collectionView.dequeueConfiguredReusableSupplementary(using: footerRegistration, for: indexPath)
		if section == .setup {
			var content = UIListContentConfiguration.footer()
			content.text = ConnectionWording.guidance.setupSentence
			footer.contentConfiguration = content
		} else {
			footer.contentConfiguration = footerContent
		}
		return footer
	}

	func collectionView(_ collectionView: UICollectionView, shouldHighlightItemAt indexPath: IndexPath) -> Bool {
		switch dataSource?.itemIdentifier(for: indexPath) {
		case .tokenQuestion, .setupGuide: true
		default: false
		}
	}

	func collectionView(_ collectionView: UICollectionView, didSelectItemAt indexPath: IndexPath) {
		collectionView.deselectItem(at: indexPath, animated: true)
		guard dataSource?.itemIdentifier(for: indexPath) == .setupGuide,
		      let guide = URL(string: ConnectionGuidance.setupGuideAddress)
		else {
			return
		}
		UIApplication.shared.open(guide)
	}

	/// The question that unfolds the steps, each step under a numbered symbol, and the setup guide,
	/// which leaves for the browser.
	static func configureGuidance(_ cell: UICollectionViewListCell, row: FormRow) {
		let guidance = ConnectionWording.guidance
		var content = UIListContentConfiguration.cell()
		cell.accessibilityLabel = nil
		cell.accessibilityTraits = []
		switch row {
		case .tokenQuestion:
			content.text = guidance.tokenQuestion
			content.image = UIImage(systemName: "questionmark.circle")
			cell.accessories = [.outlineDisclosure(options: .init(style: .header))]
		case let .tokenStep(index):
			let step = guidance.tokenSteps[index]
			content.text = step
			content.textProperties.font = .preferredFont(forTextStyle: .subheadline)
			content.image = UIImage(systemName: "\(index + 1).circle.fill")
			content.imageProperties.tintColor = .tintColor
			cell.accessibilityLabel = "\(index + 1). \(step)"
			cell.accessories = []
		case .setupGuide:
			content.text = guidance.setupLinkTitle
			content.textProperties.color = .tintColor
			content.image = UIImage(systemName: "safari")
			let arrow = UIImageView(image: UIImage(systemName: "arrow.up.forward"))
			arrow.tintColor = .tertiaryLabel
			arrow.preferredSymbolConfiguration = UIImage.SymbolConfiguration(textStyle: .footnote, scale: .default)
			cell.accessories = [.customView(configuration: .init(customView: arrow, placement: .trailing()))]
			cell.accessibilityTraits = .link
		case .address, .token, .connect, .changeMethod:
			break
		}
		cell.contentConfiguration = content
	}
}
