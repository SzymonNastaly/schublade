import AppKit
import ApplicationBindings
import ApplicationPresentation
import LibraryPresentation

/// The welcome, which says what Schublade is beside the form that connects the first archive, and
/// the replace form, the same form alone for a new token of the connected archive.
public final class ConnectionFormViewController: NSViewController, NSTextFieldDelegate {
	static let formWidth: CGFloat = 400
	static let labelColumnWidth: CGFloat = 64
	/// The fields' column, which the notes and the steps under them wrap to.
	static let fieldColumnWidth: CGFloat = formWidth - labelColumnWidth - 8
	static let welcomeColumnWidth: CGFloat = 320
	static let iconSize: CGFloat = 80
	static let guidance = ConnectionFormPurpose.guidance

	private let commands: any ApplicationCommands
	let purpose: ConnectionFormPurpose
	private let onConnected: () -> Void
	private let onCancel: () -> Void

	let addressField = NSTextField()
	let tokenField = NSSecureTextField()
	let submitButton = NSButton()
	let changeMethodButton = NSButton()
	var manualRows: [NSGridRow] = []
	private var enteringToken = false
	let cancelButton = NSButton()
	let progressIndicator = NSProgressIndicator()
	let noteLabel = NSTextField(wrappingLabelWithString: ConnectionFormPurpose.guidance.tokenNote)
	let refusalSymbol = NSImageView()
	let refusalLabel = NSTextField(wrappingLabelWithString: "")
	lazy var refusalRow = NSStackView(views: [refusalSymbol, refusalLabel])
	let guidanceTriangle = NSButton()
	let guidanceQuestion = NSButton()
	lazy var guidanceSteps = makeGuidanceSteps()
	var guidanceRow: NSGridRow?
	private var isConnecting = false
	private var hasConnected = false
	private var columnTop: NSLayoutConstraint?

	public init(
		commands: any ApplicationCommands,
		purpose: ConnectionFormPurpose,
		onConnected: @escaping () -> Void = {},
		onCancel: @escaping () -> Void = {}
	) {
		self.commands = commands
		self.purpose = purpose
		self.onConnected = onConnected
		self.onCancel = onCancel
		super.init(nibName: nil, bundle: nil)
	}

	@available(*, unavailable)
	required init?(coder _: NSCoder) {
		fatalError("Interface Builder is not used")
	}

	override public func loadView() {
		view = NSView(frame: NSRect(x: 0, y: 0, width: 640, height: 480))
	}

	override public func viewDidLoad() {
		super.viewDidLoad()
		configureControls()
		configureLayout()
	}

	/// The column hangs from a top placed once, from its height with the steps folded away, so the
	/// steps and a refusal longer than the note grow it downward and nothing above them moves.
	override public func viewDidLayout() {
		super.viewDidLayout()
		guard let columnTop, columnTop.constant == 0, let column = columnTop.firstItem as? NSView else {
			return
		}
		let room = view.bounds.height
		let height = column.frame.height
		columnTop.constant = -min((height / 2).rounded() + 16, (room / 2).rounded() - 24)
	}

	override public func viewDidAppear() {
		super.viewDidAppear()
		view.window?.makeFirstResponder(addressField)
	}

	/// Shows a refusal without connecting, for the offscreen renderer.
	public func exhibitRefusal(address: String, refusal: ConnectionRefusal) {
		loadViewIfNeeded()
		selectMethod(enteringToken: true)
		addressField.stringValue = address
		tokenField.stringValue = "exhibited-token"
		showRefusal(ApplicationFailureWording.connectionRefusalSentence(refusal))
	}

	/// Unfolds the steps to a token, for the offscreen renderer.
	public func exhibitTokenGuidance() {
		loadViewIfNeeded()
		selectMethod(enteringToken: true)
		guidanceTriangle.state = .on
		showGuidance(true)
	}

	public func controlTextDidChange(_: Notification) {
		showRefusal(nil)
	}

	/// A page of the archive pasted from the browser, or a host typed alone, becomes the archive's
	/// address as the field is left, so a person sees what Schublade will connect to.
	public func controlTextDidEndEditing(_ notification: Notification) {
		guard (notification.object as? NSTextField) === addressField, !addressField.stringValue.isEmpty else {
			return
		}
		addressField.stringValue = ConnectionGuidance.archiveAddress(entered: addressField.stringValue)
	}

	public func control(
		_: NSControl,
		textView _: NSTextView,
		doCommandBy commandSelector: Selector
	) -> Bool {
		if commandSelector == #selector(NSResponder.insertNewline(_:)) {
			submitConnection()
			return true
		}
		return false
	}

	private func configureLayout() {
		let block = NSStackView()
		block.orientation = .vertical
		block.alignment = .centerX
		block.spacing = 0

		let formColumn = makeFormColumn()
		if let welcome = purpose.welcome {
			let header = makeWelcomeHeader(welcome)
			block.addArrangedSubview(header)
			block.setCustomSpacing(36, after: header)
			let body = NSStackView(views: [makeWelcomeColumn(welcome), formColumn])
			body.orientation = .horizontal
			body.alignment = .top
			body.spacing = 56
			// The taller account of Schublade would otherwise stretch the form's grid between its rows,
			// so the form is pulled to its own height.
			for view in [formColumn] + formColumn.arrangedSubviews {
				let shortest = view.heightAnchor.constraint(equalToConstant: 0)
				shortest.priority = NSLayoutConstraint.Priority(260)
				shortest.isActive = true
			}
			block.addArrangedSubview(body)
		} else {
			block.addArrangedSubview(formColumn)
		}
		block.translatesAutoresizingMaskIntoConstraints = false
		view.addSubview(block)

		let top = block.topAnchor.constraint(equalTo: view.centerYAnchor)
		columnTop = top
		NSLayoutConstraint.activate([
			block.centerXAnchor.constraint(equalTo: view.centerXAnchor),
			top,
		])
	}

	@objc private func cancelConnection() {
		guard !isConnecting, !hasConnected else {
			return
		}
		onCancel()
	}

	@objc private func submitConnection() {
		guard !isConnecting, !hasConnected else {
			return
		}

		let address = ConnectionGuidance.archiveAddress(entered: addressField.stringValue)
		let token = tokenField.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)

		if address.isEmpty {
			showRefusal("Enter the address of your Schublade archive, such as \(ConnectionGuidance.addressExample).")
			return
		}
		if enteringToken, token.isEmpty {
			showRefusal("Paste a token from your archive's Settings.")
			return
		}

		addressField.stringValue = address
		isConnecting = true
		updateControlsForConnectionState()

		Task {
			await performConnect(address: address, token: token)
		}
	}

	@objc private func changeMethod() {
		selectMethod(enteringToken: !enteringToken)
		view.window?.makeFirstResponder(enteringToken && !addressField.stringValue.isEmpty ? tokenField : addressField)
	}

	func selectMethod(enteringToken: Bool) {
		self.enteringToken = enteringToken
		showRefusal(nil)
		for row in manualRows {
			row.isHidden = !enteringToken
		}
		guidanceTriangle.state = .off
		showGuidance(false)
		tokenField.stringValue = ""
		noteLabel.stringValue = enteringToken ? Self.guidance.tokenNote : ConnectionGuidance.browserNote
		changeMethodButton.title = enteringToken ? ConnectionGuidance.useBrowser : ConnectionGuidance.useToken
	}

	@objc private func toggleGuidance(_ sender: NSButton) {
		if sender === guidanceQuestion {
			guidanceTriangle.state = guidanceTriangle.state == .on ? .off : .on
		}
		showGuidance(guidanceTriangle.state == .on)
	}

	/// The steps are a row of the form's grid of their own, which the grid leaves out while hidden.
	func showGuidance(_ shown: Bool) {
		guidanceRow?.isHidden = !shown
	}

	private func performConnect(address: String, token: String) async {
		do {
			if enteringToken {
				_ = try await commands.connectArchive(address: address, token: token)
			} else {
				guard let window = view.window else { throw ApplicationAuthorizationFailure.unavailable }
				let origin = try await commands.authorizationOrigin(address: address)
				let credential = try await ApplicationAuthorization(anchor: window).token(for: origin)
				_ = try await commands.connectArchive(address: origin, token: credential)
			}
			hasConnected = true
			tokenField.stringValue = ""
		} catch let failure as ConnectionRefusal {
			showRefusal(ApplicationFailureWording.connectionRefusalSentence(failure))
		} catch {
			showRefusal(ApplicationAuthorizationFailure.sentence(for: error))
		}
		isConnecting = false
		updateControlsForConnectionState()
		if hasConnected {
			onConnected()
		}
	}

	private func updateControlsForConnectionState() {
		let controlsEnabled = !isConnecting && !hasConnected
		addressField.isEnabled = controlsEnabled
		tokenField.isEnabled = controlsEnabled
		submitButton.isEnabled = controlsEnabled
		changeMethodButton.isEnabled = controlsEnabled
		cancelButton.isEnabled = controlsEnabled
		if isConnecting {
			showRefusal(nil)
			progressIndicator.startAnimation(nil)
		} else {
			progressIndicator.stopAnimation(nil)
		}
	}

	/// A refusal takes the place of the note under the token field, and VoiceOver reads it out.
	private func showRefusal(_ sentence: String?) {
		let refused = sentence != nil
		guard refused || !refusalLabel.isHidden else {
			return
		}
		refusalLabel.stringValue = sentence ?? ""
		refusalLabel.isHidden = !refused
		refusalRow.isHidden = !refused
		noteLabel.isHidden = refused
		if let sentence {
			NSAccessibility.post(
				element: refusalLabel,
				notification: .announcementRequested,
				userInfo: [
					.announcement: sentence,
					.priority: NSAccessibilityPriorityLevel.high.rawValue,
				]
			)
		}
	}
}

private extension ConnectionFormViewController {
	func configureControls() {
		addressField.placeholderString = ConnectionGuidance.domainExample
		addressField.stringValue = purpose.address ?? ""
		addressField.delegate = self
		addressField.contentType = .URL
		addressField.setAccessibilityIdentifier(InterfaceIdentifier.connectionAddressField)
		addressField.setAccessibilityHelp(Self.guidance.addressNote)

		tokenField.placeholderString = "Required"
		tokenField.delegate = self
		// `.oneTimeCode` keeps AutoFill from offering to save the token as a password.
		tokenField.contentType = .oneTimeCode
		tokenField.setAccessibilityIdentifier(InterfaceIdentifier.connectionTokenField)
		tokenField.setAccessibilityHelp(Self.guidance.tokenNote)

		changeMethodButton.bezelStyle = .inline
		changeMethodButton.isBordered = false
		changeMethodButton.contentTintColor = .linkColor
		changeMethodButton.target = self
		changeMethodButton.action = #selector(changeMethod)
		changeMethodButton.setAccessibilityIdentifier(InterfaceIdentifier.connectionChangeMethod)

		submitButton.title = "Connect"
		submitButton.bezelStyle = .push
		submitButton.controlSize = .large
		submitButton.keyEquivalent = "\r"
		submitButton.target = self
		submitButton.action = #selector(submitConnection)
		submitButton.setAccessibilityIdentifier(InterfaceIdentifier.connectionSubmitButton)

		cancelButton.title = "Cancel"
		cancelButton.bezelStyle = .push
		cancelButton.controlSize = .large
		cancelButton.keyEquivalent = "\u{1b}"
		cancelButton.target = self
		cancelButton.action = #selector(cancelConnection)
		cancelButton.setAccessibilityIdentifier(InterfaceIdentifier.connectionCancelButton)

		progressIndicator.style = .spinning
		progressIndicator.controlSize = .small
		progressIndicator.isDisplayedWhenStopped = false
		configureNotesAndGuidance()

		addressField.nextKeyView = tokenField
		tokenField.nextKeyView = guidanceTriangle
		guidanceTriangle.nextKeyView = purpose.cancellable ? cancelButton : submitButton
		cancelButton.nextKeyView = submitButton
	}

	func configureNotesAndGuidance() {
		let noteFont = NSFont.preferredFont(forTextStyle: .subheadline)
		noteLabel.font = noteFont
		noteLabel.textColor = .secondaryLabelColor
		noteLabel.preferredMaxLayoutWidth = Self.fieldColumnWidth

		// The system's red measures 3.55:1 as text on white, so only the symbol carries it.
		refusalSymbol.image = NSImage(systemSymbolName: "exclamationmark.circle.fill", accessibilityDescription: nil)
		refusalSymbol.symbolConfiguration = NSImage.SymbolConfiguration(textStyle: .subheadline)
		refusalSymbol.contentTintColor = .systemRed
		refusalSymbol.setContentHuggingPriority(.required, for: .horizontal)
		refusalLabel.font = noteFont
		refusalLabel.textColor = .labelColor
		refusalLabel.isSelectable = true
		refusalLabel.preferredMaxLayoutWidth = Self.fieldColumnWidth - 22
		refusalLabel.setAccessibilityIdentifier(InterfaceIdentifier.connectionRefusalLabel)
		showRefusal(nil)

		// The triangle is the one control VoiceOver meets, with its question and whether it is open;
		// the question beside it is a larger place to click.
		guidanceTriangle.bezelStyle = .disclosure
		guidanceTriangle.setButtonType(.pushOnPushOff)
		guidanceTriangle.title = ""
		guidanceTriangle.state = .off
		guidanceTriangle.target = self
		guidanceTriangle.action = #selector(toggleGuidance)
		guidanceTriangle.setAccessibilityLabel(Self.guidance.tokenQuestion)
		guidanceQuestion.title = Self.guidance.tokenQuestion
		guidanceQuestion.isBordered = false
		guidanceQuestion.font = noteFont
		guidanceQuestion.refusesFirstResponder = true
		guidanceQuestion.target = self
		guidanceQuestion.action = #selector(toggleGuidance)
		guidanceQuestion.setAccessibilityElement(false)
	}
}
