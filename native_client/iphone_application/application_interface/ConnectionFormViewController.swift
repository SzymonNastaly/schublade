import ApplicationBindings
import LibraryPresentation
import UIKit
import UniformTypeIdentifiers

/// Connect with the archive in the system browser, or enter a token from an older archive.
/// The same form in Settings starts with the connected archive's address.
final class ConnectionFormViewController: UIViewController, UICollectionViewDelegate {
	enum Purpose: Equatable {
		/// No archive is connected yet. Once one is, the root screen shows the library.
		case firstConnection
		/// Replaces the token of the archive at this origin, or moves to another archive.
		case tokenReplacement(origin: String)
	}

	nonisolated enum FormSection: Hashable {
		case fields
		case connect
		/// The question that unfolds the steps to a token.
		case tokenGuidance
		/// The setup guide, on the first screen alone.
		case setup
	}

	nonisolated enum FormRow: Hashable {
		case address
		case token
		case connect
		case changeMethod
		case tokenQuestion
		case tokenStep(Int)
		case setupGuide
	}

	private let controller: ApplicationController
	let purpose: Purpose
	private let connected: () -> Void
	private let addressField = UITextField()
	private let tokenField = TokenField()
	private var tokenEditingHeight: CGFloat?
	private let pasteControl: UIPasteControl = {
		let configuration = UIPasteControl.Configuration()
		configuration.displayMode = .labelOnly
		configuration.cornerStyle = .capsule
		return UIPasteControl(configuration: configuration)
	}()

	private let changeMethodButton = UIButton(configuration: .plain())
	private(set) var enteringToken = false
	private let connectButton = UIButton(configuration: .filled())
	/// The sentence of the last refusal, which replaces the form's footer until the next attempt.
	var refusal: String?
	private var connecting = false
	var dataSource: UICollectionViewDiffableDataSource<FormSection, FormRow>?
	/// The material under the status bar once the first screen scrolls, which has no navigation bar
	/// of its own to carry it.
	private let statusBarBackdrop = UIVisualEffectView(effect: UIBlurEffect(style: .systemChromeMaterial))

	lazy var collectionView: UICollectionView = {
		let layout = UICollectionViewCompositionalLayout { [weak self] index, environment in
			let section = self?.dataSource?.sectionIdentifier(for: index)
			var configuration = UICollectionLayoutListConfiguration(appearance: .insetGrouped)
			configuration.headerMode = switch section {
			case .fields: self?.purpose == .firstConnection ? .supplementary : .none
			case .setup: .supplementary
			default: .none
			}
			configuration.footerMode = section == .fields || section == .setup ? .supplementary : .none
			let layoutSection = NSCollectionLayoutSection.list(using: configuration, layoutEnvironment: environment)
			if section == .connect {
				layoutSection.contentInsets.top = 8
			}
			return layoutSection
		}
		return UICollectionView(frame: .zero, collectionViewLayout: layout)
	}()

	lazy var fieldRegistration = UICollectionView
		.CellRegistration<UICollectionViewListCell, FormRow> { [weak self] cell, _, row in
			self?.configure(cell, row: row)
		}

	lazy var guidanceRegistration = UICollectionView
		.CellRegistration<UICollectionViewListCell, FormRow> { cell, _, row in
			Self.configureGuidance(cell, row: row)
		}

	let welcomeRegistration = UICollectionView.SupplementaryRegistration<WelcomeHeaderView>(
		elementKind: UICollectionView.elementKindSectionHeader
	) { _, _, _ in }

	lazy var setupHeaderRegistration = UICollectionView.SupplementaryRegistration<UICollectionViewListCell>(
		elementKind: UICollectionView.elementKindSectionHeader
	) { header, _, _ in
		var content = UIListContentConfiguration.header()
		content.text = ConnectionWording.guidance.setupQuestion
		header.contentConfiguration = content
	}

	let footerRegistration = UICollectionView.SupplementaryRegistration<UICollectionViewListCell>(
		elementKind: UICollectionView.elementKindSectionFooter
	) { _, _, _ in }

	init(controller: ApplicationController, purpose: Purpose, connected: @escaping () -> Void = {}) {
		self.controller = controller
		self.purpose = purpose
		self.connected = connected
		super.init(nibName: nil, bundle: nil)
	}

	@available(*, unavailable)
	required init?(coder _: NSCoder) {
		fatalError("The interface is built in code")
	}

	override func viewDidLoad() {
		super.viewDidLoad()
		if case .tokenReplacement = purpose {
			title = "Reconnect Archive"
			navigationItem.largeTitleDisplayMode = .never
		}
		view.backgroundColor = .systemGroupedBackground
		configureFields()
		showPasteControl()
		for name in [UIApplication.didBecomeActiveNotification, UIPasteboard.changedNotification] {
			NotificationCenter.default.addObserver(self, selector: #selector(showPasteControl), name: name, object: nil)
		}
		changeMethodButton.configuration?.title = ConnectionGuidance.useToken
		changeMethodButton.configuration?.buttonSize = .large
		changeMethodButton.configuration?.contentInsets = .init(top: 14, leading: 8, bottom: 10, trailing: 8)
		changeMethodButton.accessibilityIdentifier = "welcome.changeMethod"
		changeMethodButton.addAction(UIAction { [weak self] _ in self?.changeMethod() }, for: .primaryActionTriggered)
		connectButton.configuration?.title = "Connect"
		connectButton.configuration?.cornerStyle = .large
		connectButton.configuration?.buttonSize = .large
		connectButton.accessibilityIdentifier = "welcome.connect"
		connectButton.addAction(UIAction { [weak self] _ in self?.connect() }, for: .primaryActionTriggered)

		// A registration made during the first dequeue fails an assertion.
		_ = fieldRegistration
		_ = guidanceRegistration
		_ = setupHeaderRegistration
		configureDataSource()
		collectionView.delegate = self
		collectionView.keyboardDismissMode = .interactive
		collectionView.translatesAutoresizingMaskIntoConstraints = false
		view.addSubview(collectionView)
		// The form ends above the keyboard, so Connect can scroll into view under the token.
		view.keyboardLayoutGuide.usesBottomSafeArea = false
		statusBarBackdrop.alpha = 0
		statusBarBackdrop.translatesAutoresizingMaskIntoConstraints = false
		view.addSubview(statusBarBackdrop)
		NSLayoutConstraint.activate([
			collectionView.topAnchor.constraint(equalTo: view.topAnchor),
			collectionView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
			collectionView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
			collectionView.bottomAnchor.constraint(equalTo: view.keyboardLayoutGuide.topAnchor),
			statusBarBackdrop.topAnchor.constraint(equalTo: view.topAnchor),
			statusBarBackdrop.leadingAnchor.constraint(equalTo: view.leadingAnchor),
			statusBarBackdrop.trailingAnchor.constraint(equalTo: view.trailingAnchor),
			statusBarBackdrop.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
		])
		registerForTraitChanges([UITraitPreferredContentSizeCategory.self]) { (form: Self, _) in
			form.requestTokenPosition()
		}
	}

	/// The backdrop fades in over the first points the content travels under the status bar.
	func scrollViewDidScroll(_ scrollView: UIScrollView) {
		guard purpose == .firstConnection else {
			return
		}
		let travelled = scrollView.contentOffset.y + scrollView.adjustedContentInset.top
		let alpha = min(1, max(0, travelled / 12))
		if statusBarBackdrop.alpha != alpha {
			statusBarBackdrop.alpha = alpha
		}
	}

	/// Paste shows while the pasteboard holds text, which a person copied in the browser and brings
	/// back by returning to Schublade. Asking whether it holds text does not read it.
	@objc private func showPasteControl() {
		let hidden = !UIPasteboard.general.hasStrings
		if pasteControl.isHidden != hidden {
			pasteControl.isHidden = hidden
		}
	}

	override func viewDidLayoutSubviews() {
		super.viewDidLayoutSubviews()
		placeFirstScreen()
		if tokenField.isFirstResponder {
			revealToken()
		}
	}

	/// Focus or a change in text size can move the field without changing the keyboard height.
	private func requestTokenPosition() {
		tokenEditingHeight = nil
		view.setNeedsLayout()
	}

	/// Position the field on focus and as the keyboard changes the available height. Leave a
	/// person's own scroll alone. Include Connect only when both rows fit above the keyboard.
	private func revealToken() {
		let height = collectionView.bounds.inset(by: collectionView.adjustedContentInset).height
		guard height != tokenEditingHeight, !collectionView.isDragging else {
			return
		}
		// After a text size change the header and footer still have their estimated heights.
		collectionView.layoutIfNeeded()
		guard let tokenPath = dataSource?.indexPath(for: .token),
		      let token = collectionView.layoutAttributesForItem(at: tokenPath)?.frame,
		      let buttonPath = dataSource?.indexPath(for: .connect),
		      let button = collectionView.layoutAttributesForItem(at: buttonPath)?.frame
		else {
			return
		}
		tokenEditingHeight = height
		let both = token.union(button)
		collectionView.scrollRectToVisible(both.height <= height ? both : token, animated: true)
	}

	/// The first screen's content sits a little above the middle of the space while it fits, as a
	/// welcome does, and moves to the top when the keyboard leaves it less room.
	private func placeFirstScreen() {
		guard purpose == .firstConnection else {
			return
		}
		let insets = collectionView.safeAreaInsets
		let room = collectionView.bounds.height - insets.top - insets.bottom
		let content = collectionView.collectionViewLayout.collectionViewContentSize.height
		let top = max(0, ((room - content) * 0.4).rounded(.down))
		if collectionView.contentInset.top != top {
			collectionView.contentInset.top = top
		}
	}

	func changeMethod() {
		guard !connecting else {
			return
		}
		view.endEditing(true)
		enteringToken.toggle()
		if !enteringToken {
			tokenField.text = nil
		}
		changeMethodButton.configuration?.title = enteringToken ? ConnectionGuidance.useBrowser : ConnectionGuidance
			.useToken
		addressField.returnKeyType = enteringToken ? .next : .go
		applyConnectionRows()
		show(refusal: nil)
	}
}

private extension ConnectionFormViewController {
	func configureFields() {
		for field in [addressField, tokenField] as [UITextField] {
			field.autocapitalizationType = .none
			field.autocorrectionType = .no
			field.spellCheckingType = .no
			field.font = .preferredFont(forTextStyle: .body)
			field.adjustsFontForContentSizeCategory = true
			field.clearButtonMode = .whileEditing
			field.delegate = self
		}
		addressField.placeholder = ConnectionGuidance.domainExample
		addressField.keyboardType = .URL
		addressField.textContentType = .URL
		addressField.returnKeyType = .go
		addressField.accessibilityLabel = "Address"
		addressField.accessibilityIdentifier = "welcome.address"
		if case let .tokenReplacement(origin) = purpose {
			addressField.text = origin
		}
		tokenField.placeholder = "Required"
		tokenField.isSecureTextEntry = true
		// No content type, so the system does not offer to keep the token as a password.
		tokenField.textContentType = nil
		tokenField.returnKeyType = .go
		tokenField.accessibilityLabel = "Token"
		tokenField.accessibilityIdentifier = "welcome.token"
		tokenField.pasteConfiguration = UIPasteConfiguration(acceptableTypeIdentifiers: [UTType.plainText.identifier])
		pasteControl.target = tokenField
		pasteControl.accessibilityIdentifier = "welcome.paste"
	}

	func configure(_ cell: UICollectionViewListCell, row: FormRow) {
		cell.backgroundConfiguration = (row == .connect || row == .changeMethod) ? .clear() : cell
			.defaultBackgroundConfiguration()
		switch row {
		case .address:
			cell.host(FormFieldView(label: "Address", field: addressField, accessory: nil))
		case .token:
			cell.host(FormFieldView(label: "Token", field: tokenField, accessory: pasteControl))
		case .connect:
			cell.host(connectButton, fillingCell: true)
		case .changeMethod:
			cell.host(changeMethodButton, fillingCell: true)
		case .tokenQuestion, .tokenStep, .setupGuide:
			break
		}
	}
}

/// Connecting: the check of both fields, the archive's answer, and a refusal in the footer.
private extension ConnectionFormViewController {
	func connect() {
		guard !connecting else {
			return
		}
		let address = ConnectionGuidance.archiveAddress(entered: addressField.text ?? "")
		let token = (tokenField.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
		guard !address.isEmpty, !enteringToken || !token.isEmpty else {
			refuse(address.isEmpty ? "Enter your archive's address." : "Enter the token.")
			return
		}
		view.endEditing(true)
		addressField.text = address
		show(refusal: nil)
		setConnecting(true)
		Task {
			defer { setConnecting(false) }
			let origin: String
			let credential: String
			if enteringToken {
				origin = address
				credential = token
			} else {
				guard let window = view.window else { return }
				do {
					origin = try await controller.gateway.authorizationOrigin(address: address)
					credential = try await ApplicationAuthorization(anchor: window).token(for: origin)
				} catch let failure as ConnectionRefusal {
					refuse(ConnectionWording.refusalSentence(failure))
					return
				} catch {
					if let sentence = ApplicationAuthorizationFailure.sentence(for: error) {
						refuse(sentence)
					}
					return
				}
			}
			let refusal = await controller.connect(address: origin, token: credential)
			if let refusal {
				refuse(refusal)
			} else {
				// A secure field that leaves the screen holding text makes the system offer to save it as
				// a password, and the Keychain item of the core already keeps the token.
				tokenField.text = nil
				connected()
			}
		}
	}

	func setConnecting(_ connecting: Bool) {
		self.connecting = connecting
		connectButton.configuration?.showsActivityIndicator = connecting
		connectButton.isUserInteractionEnabled = !connecting
		addressField.isEnabled = !connecting
		tokenField.isEnabled = !connecting
		pasteControl.isEnabled = !connecting
		changeMethodButton.isEnabled = !connecting
	}

	func refuse(_ sentence: String) {
		show(refusal: sentence)
		Haptics.connectionRefused()
		UIAccessibility.post(notification: .announcement, argument: sentence)
	}
}

extension ConnectionFormViewController: UITextFieldDelegate {
	func textFieldDidBeginEditing(_ textField: UITextField) {
		if textField === tokenField {
			requestTokenPosition()
		}
	}

	/// A page of the archive pasted from the browser, or a host typed alone, becomes the archive's
	/// address as the field is left, so a person sees what Schublade will connect to.
	func textFieldDidEndEditing(_ textField: UITextField) {
		guard textField === addressField, let text = textField.text, !text.isEmpty else {
			return
		}
		textField.text = ConnectionGuidance.archiveAddress(entered: text)
	}

	func textFieldShouldReturn(_ textField: UITextField) -> Bool {
		if textField === addressField, enteringToken {
			tokenField.becomeFirstResponder()
		} else {
			connect()
		}
		return true
	}
}
