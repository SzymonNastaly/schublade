import AppKit

/// What Settings > General turns on and off of the menu bar item; `NSStatusItem` keeps its own
/// visibility under its autosave name.
public protocol StatusItemVisibility: AnyObject {
	var isVisible: Bool { get set }
}

extension NSStatusItem: StatusItemVisibility {}

/// What Settings > General turns on and off of the documents in Spotlight.
public protocol SpotlightIndexingSetting: AnyObject {
	var isEnabled: Bool { get set }
}

/// Settings > General: Open at Login, read from the system each time the tab appears, Show in
/// Menu Bar, and Show Documents in Spotlight.
public final class GeneralSettingsViewController: NSViewController {
	private let loginItem: LoginItem
	private let statusItem: any StatusItemVisibility
	private let spotlight: any SpotlightIndexingSetting
	private let openAtLogin = NSButton(checkboxWithTitle: "Open Schublade at login", target: nil, action: nil)
	private let showInMenuBar = NSButton(checkboxWithTitle: "Show Schublade in the menu bar", target: nil, action: nil)
	private let showInSpotlight = NSButton(checkboxWithTitle: "Show documents in Spotlight", target: nil, action: nil)

	public init(
		loginItem: LoginItem,
		statusItem: any StatusItemVisibility,
		spotlight: any SpotlightIndexingSetting
	) {
		self.loginItem = loginItem
		self.statusItem = statusItem
		self.spotlight = spotlight
		super.init(nibName: nil, bundle: nil)
		title = "General"
	}

	@available(*, unavailable)
	required init?(coder _: NSCoder) {
		fatalError("Interface Builder is not used")
	}

	override public func loadView() {
		openAtLogin.target = self
		openAtLogin.action = #selector(openAtLoginChanged)
		showInMenuBar.target = self
		showInMenuBar.action = #selector(showInMenuBarChanged)
		showInSpotlight.target = self
		showInSpotlight.action = #selector(showInSpotlightChanged)
		let collectingNote = Self.note(
			"Schublade collects the folders on this Mac while it is open, also with its window closed."
		)
		let spotlightNote = Self.note(
			"Spotlight then shows the titles and text of your documents to anyone who uses this Mac account."
		)
		view = SettingsPaneLayout.pane([
			.init(label: "Startup:", content: openAtLogin),
			.init(label: nil, content: collectingNote),
			.init(label: "Menu bar:", content: showInMenuBar, spacingAbove: 8),
			.init(label: "Spotlight:", content: showInSpotlight, spacingAbove: 8),
			.init(label: nil, content: spotlightNote),
		])
		// A Settings window takes the size of its tab's content.
		preferredContentSize = view.fittingSize
	}

	override public func viewWillAppear() {
		super.viewWillAppear()
		openAtLogin.state = loginItem.isEnabled ? .on : .off
		showInMenuBar.state = statusItem.isVisible ? .on : .off
		showInSpotlight.state = spotlight.isEnabled ? .on : .off
	}

	private static func note(_ text: String) -> NSTextField {
		let note = NSTextField(wrappingLabelWithString: text)
		note.font = NSFont.preferredFont(forTextStyle: .subheadline)
		note.textColor = .secondaryLabelColor
		return note
	}

	@objc private func openAtLoginChanged() {
		loginItem.setEnabled(openAtLogin.state == .on)
		openAtLogin.state = loginItem.isEnabled ? .on : .off
	}

	@objc private func showInMenuBarChanged() {
		statusItem.isVisible = showInMenuBar.state == .on
	}

	@objc private func showInSpotlightChanged() {
		spotlight.isEnabled = showInSpotlight.state == .on
	}
}
