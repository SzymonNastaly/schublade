import AppKit
import ApplicationPresentation
import LibraryPresentation

/// The welcome's account of Schublade: the icon and its sentence above both columns, and beside
/// the form what Schublade does once connected and where a person without an archive begins.
extension ConnectionFormViewController {
	static func secondaryLabel(_ text: String, style: NSFont.TextStyle, width: CGFloat) -> NSTextField {
		let label = NSTextField(wrappingLabelWithString: text)
		label.font = NSFont.preferredFont(forTextStyle: style)
		label.textColor = .secondaryLabelColor
		label.preferredMaxLayoutWidth = width
		return label
	}

	static func headline(_ text: String) -> NSTextField {
		let label = NSTextField(labelWithString: text)
		label.font = NSFont.preferredFont(forTextStyle: .headline)
		return label
	}

	/// The icon, the welcome, and what Schublade is, centred above both columns.
	func makeWelcomeHeader(_ welcome: WelcomePresentation) -> NSView {
		let iconView = NSImageView(image: NSApp.applicationIconImage)
		iconView.imageScaling = .scaleProportionallyUpOrDown
		iconView.setAccessibilityElement(false)
		NSLayoutConstraint.activate([
			iconView.widthAnchor.constraint(equalToConstant: Self.iconSize),
			iconView.heightAnchor.constraint(equalToConstant: Self.iconSize),
		])
		let titleLabel = NSTextField(labelWithString: welcome.title)
		titleLabel.font = NSFont.boldSystemFont(ofSize: NSFont.preferredFont(forTextStyle: .title1).pointSize)
		let sentenceLabel = NSTextField(labelWithString: welcome.sentence)
		sentenceLabel.font = NSFont.preferredFont(forTextStyle: .title3)
		sentenceLabel.textColor = .secondaryLabelColor
		let header = NSStackView(views: [iconView, titleLabel, sentenceLabel])
		header.orientation = .vertical
		header.alignment = .centerX
		header.spacing = 6
		header.setCustomSpacing(14, after: iconView)
		return header
	}

	/// What Schublade does once connected, a row a feature, and where a person without an archive
	/// begins.
	func makeWelcomeColumn(_ welcome: WelcomePresentation) -> NSView {
		let column = NSStackView()
		column.orientation = .vertical
		column.alignment = .leading
		column.spacing = 18
		for feature in welcome.features {
			column.addArrangedSubview(makeFeatureRow(feature))
		}

		let setupLink = NSButton()
		setupLink.isBordered = false
		setupLink.attributedTitle = NSAttributedString(
			string: Self.guidance.setupLinkTitle,
			attributes: [
				.foregroundColor: NSColor.linkColor,
				.font: NSFont.preferredFont(forTextStyle: .subheadline),
			]
		)
		setupLink.image = NSImage(systemSymbolName: "arrow.up.forward", accessibilityDescription: nil)
		setupLink.symbolConfiguration = NSImage.SymbolConfiguration(textStyle: .footnote)
		setupLink.imagePosition = .imageTrailing
		setupLink.contentTintColor = .linkColor
		setupLink.target = self
		setupLink.action = #selector(openSetupGuide)
		setupLink.setAccessibilityRole(.link)
		let setup = NSStackView(views: [
			Self.headline(Self.guidance.setupQuestion),
			Self.secondaryLabel(Self.guidance.setupSentence, style: .subheadline, width: Self.welcomeColumnWidth),
			setupLink,
		])
		setup.orientation = .vertical
		setup.alignment = .leading
		setup.spacing = 3
		setup.setCustomSpacing(6, after: setup.arrangedSubviews[1])
		column.addArrangedSubview(setup)
		column.setCustomSpacing(30, after: column.arrangedSubviews[welcome.features.count - 1])
		column.widthAnchor.constraint(equalToConstant: Self.welcomeColumnWidth).isActive = true
		return column
	}

	func makeFeatureRow(_ feature: WelcomeFeature) -> NSView {
		let symbol = NSImageView()
		symbol.image = NSImage(systemSymbolName: feature.symbol, accessibilityDescription: nil)
		symbol.symbolConfiguration = NSImage.SymbolConfiguration(pointSize: 20, weight: .regular)
		symbol.contentTintColor = switch feature.color {
		case .archive: InterfacePalette.archive
		case .collector: InterfacePalette.collector
		}
		symbol.setAccessibilityElement(false)
		let textWidth = Self.welcomeColumnWidth - 44
		let text = NSStackView(views: [
			Self.headline(feature.title),
			Self.secondaryLabel(feature.detail, style: .subheadline, width: textWidth),
		])
		text.orientation = .vertical
		text.alignment = .leading
		text.spacing = 2
		let row = NSStackView(views: [symbol, text])
		row.orientation = .horizontal
		row.alignment = .top
		row.spacing = 12
		NSLayoutConstraint.activate([
			symbol.widthAnchor.constraint(equalToConstant: 32),
			text.widthAnchor.constraint(equalToConstant: textWidth),
		])
		return row
	}

	@objc private func openSetupGuide() {
		if let guide = URL(string: ConnectionGuidance.setupGuideAddress) {
			NSWorkspace.shared.open(guide)
		}
	}
}
