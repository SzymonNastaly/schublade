import AppKit
import ApplicationBindings
import ApplicationPresentation
import LibraryPresentation

/// Uploads: every file of this Mac's folders that waits to upload, or that a person skipped, in a
/// table that sorts by each of its columns. The list is read again when the collector's status
/// changes, at most once a second, and keeps the person's sort and selection.
final class UploadsPageViewController: NSViewController {
	/// A busy collector changes its status many times a second, so the list is read at most this often.
	private static let reloadInterval = Duration.seconds(1)

	let commands: any CollectorCommands
	let renderMode: InterfaceRenderMode
	private let onControlUploads: () -> Void
	private let headingLabel = NSTextField(labelWithString: "")
	private let pauseButton = NSButton(title: "", target: nil, action: nil)
	private let filterControl = NSSegmentedControl()
	private let searchField = NSSearchField()
	let tableView = UploadsTableView()
	private let scrollView = NSScrollView()
	private let emptyLabel = PageText.body("", color: .secondaryLabelColor)
	let arrangementButtons = NSStackView()
	let fileButtons = NSStackView()

	private var uploads: [WaitingUpload] = []
	private var collector: CollectorStatus?
	private var context: ApplicationWordingContext?
	private(set) var filter = UploadsFilter.waiting
	/// The shown rows, in the table's order.
	private(set) var rows: [UploadRowPresentation] = []
	private var hasLoaded = false
	private var loadFailure: String?
	/// The list may differ from what the collector holds: its status changed, the page came into
	/// view, or a person arranged the selection.
	private var stale = true
	private var shownRevision: UInt64?
	private var reloadTask: Task<Void, Never>?
	private var lastReload: ContinuousClock.Instant?

	init(commands: any CollectorCommands, renderMode: InterfaceRenderMode, onControlUploads: @escaping () -> Void) {
		self.commands = commands
		self.renderMode = renderMode
		self.onControlUploads = onControlUploads
		super.init(nibName: nil, bundle: nil)
	}

	@available(*, unavailable)
	required init?(coder _: NSCoder) {
		fatalError("Interface Builder is not used")
	}

	override func loadView() {
		view = NSView()
		configureControls()
		configureTable()
		configureLayout()
		configureCommandButtons()
	}

	func render(collector: CollectorStatus?, context: ApplicationWordingContext) {
		if collector?.revision != shownRevision {
			shownRevision = collector?.revision
			stale = true
		}
		// The rows name the folders, and change otherwise only with the list a reload reads.
		let foldersChanged = collector?.folders.map(\.folder) != self.collector?.folders.map(\.folder)
		self.collector = collector
		self.context = context
		let command = UploadPauseCommand.offered(by: collector)
		pauseButton.isHidden = command == nil
		pauseButton.title = command?.title ?? ""
		pauseButton.image = command.flatMap { NSImage(systemSymbolName: $0.symbolName, accessibilityDescription: nil) }
		if collector == nil {
			uploads = []
			hasLoaded = true
		}
		if foldersChanged || collector == nil || rows.isEmpty {
			present()
		}
		scheduleReload()
	}

	/// What the page showed before may be old: page counts arrive without a new status.
	func pageShown() {
		stale = true
		scheduleReload()
	}

	/// Reads the list once `stale` holds and a second has passed since the last read.
	private func scheduleReload() {
		guard stale, reloadTask == nil, collector != nil else {
			return
		}
		let wait = lastReload.map { Self.reloadInterval - (ContinuousClock.now - $0) } ?? .zero
		reloadTask = Task { [weak self] in
			if wait > .zero {
				try? await Task.sleep(for: wait)
			}
			await self?.reload()
		}
	}

	private func reload() async {
		stale = false
		lastReload = .now
		do throws(ApplicationFault) {
			uploads = try await commands.waitingUploads()
			loadFailure = nil
		} catch {
			loadFailure = "Schublade could not list the uploads. \(LibraryFailureWording.faultSentence(error))"
		}
		hasLoaded = true
		reloadTask = nil
		present()
		scheduleReload()
	}

	/// Shows the rows of the filter, the search, and the sort, and selects again the contents that
	/// were selected.
	func present() {
		guard let context, isViewLoaded else {
			return
		}
		let presentation = UploadsPagePresentation.resolve(
			uploads: uploads,
			folders: collector?.folders.map(\.folder) ?? [],
			query: UploadsQuery(filter: filter, searchText: searchField.stringValue, order: sortOrder),
			context: context
		)
		if presentation.rows != rows {
			let selected = Set(selectedRows.map(\.id))
			rows = presentation.rows
			tableView.usesAlternatingRowBackgroundColors = !rows.isEmpty
			tableView.reloadData()
			tableView.selectRowIndexes(
				IndexSet(rows.indices.filter { selected.contains(rows[$0].id) }),
				byExtendingSelection: false
			)
		}
		headingLabel.stringValue = hasLoaded ? presentation.heading : ""
		let emptyText = loadFailure ?? (hasLoaded ? presentation.emptyText : nil)
		emptyLabel.stringValue = emptyText ?? ""
		emptyLabel.isHidden = emptyText == nil
		updateCommandButtons()
	}

	var selectedRows: [UploadRowPresentation] {
		tableView.selectedRowIndexes.compactMap { rows.indices.contains($0) ? rows[$0] : nil }
	}

	private var sortOrder: UploadsSortOrder? {
		guard let descriptor = tableView.sortDescriptors.first,
		      let column = descriptor.key.flatMap(UploadsColumn.init(rawValue:))
		else {
			return nil
		}
		return UploadsSortOrder(column: column, ascending: descriptor.ascending)
	}

	/// Skips, restores, or sends next, then reads the list at once.
	func arrange(_ arrangement: UploadArrangement, _ contents: [String], failureTitle: String) {
		Task {
			do throws(ApplicationFault) {
				try await commands.arrangeUploads(arrangement, contents: contents)
			} catch {
				presentFailure(title: failureTitle, fault: error)
			}
			stale = true
			lastReload = nil
			scheduleReload()
		}
	}

	private func presentFailure(title: String, fault: ApplicationFault) {
		guard renderMode == .interactive, let window = view.window else {
			return
		}
		let alert = NSAlert()
		alert.messageText = title
		alert.informativeText = LibraryFailureWording.faultSentence(fault)
		alert.beginSheetModal(for: window)
	}

	@objc private func pausePressed() {
		onControlUploads()
	}

	@objc private func filterChanged() {
		filter = UploadsFilter(rawValue: filterControl.selectedSegment) ?? .waiting
		tableView.deselectAll(nil)
		configureCommandButtons()
		present()
	}

	@objc private func searchChanged() {
		present()
	}
}

private extension UploadsPageViewController {
	func configureControls() {
		headingLabel.font = NSFont.systemFont(
			ofSize: NSFont.preferredFont(forTextStyle: .title2).pointSize,
			weight: .bold
		)
		headingLabel.lineBreakMode = .byTruncatingTail
		headingLabel.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
		pauseButton.bezelStyle = .push
		pauseButton.imagePosition = .imageLeading
		pauseButton.target = self
		pauseButton.action = #selector(pausePressed)
		pauseButton.setContentHuggingPriority(.required, for: .horizontal)

		filterControl.segmentCount = UploadsFilter.allCases.count
		for filter in UploadsFilter.allCases {
			filterControl.setLabel(filter.title, forSegment: filter.rawValue)
		}
		filterControl.trackingMode = .selectOne
		filterControl.selectedSegment = filter.rawValue
		filterControl.target = self
		filterControl.action = #selector(filterChanged)

		searchField.placeholderString = "Filter by Name or Folder"
		searchField.target = self
		searchField.action = #selector(searchChanged)

		emptyLabel.alignment = .center
		emptyLabel.isHidden = true
	}

	func configureLayout() {
		let header = NSStackView(views: [headingLabel, pauseButton])
		header.alignment = .centerY
		header.distribution = .fill
		let controls = NSStackView(views: [filterControl, NSView(), searchField])
		controls.alignment = .centerY
		controls.distribution = .fill
		let commandBar = NSStackView(views: [arrangementButtons, NSView(), fileButtons])
		commandBar.alignment = .centerY
		commandBar.distribution = .fill
		scrollView.documentView = tableView
		scrollView.hasVerticalScroller = true
		scrollView.borderType = .noBorder
		for part in [header, controls, scrollView, commandBar, emptyLabel] as [NSView] {
			part.translatesAutoresizingMaskIntoConstraints = false
			view.addSubview(part)
		}
		// Below the window's own size, which holds at 500, so the page never resizes the window.
		let searchWidth = searchField.widthAnchor.constraint(equalToConstant: 240)
		searchWidth.priority = NSLayoutConstraint.Priority(490)
		let margin: CGFloat = 20
		NSLayoutConstraint.activate([
			header.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 18),
			header.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: margin),
			header.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -margin),
			controls.topAnchor.constraint(equalTo: header.bottomAnchor, constant: 14),
			controls.leadingAnchor.constraint(equalTo: header.leadingAnchor),
			controls.trailingAnchor.constraint(equalTo: header.trailingAnchor),
			searchWidth,
			searchField.widthAnchor.constraint(greaterThanOrEqualToConstant: 120),
			scrollView.topAnchor.constraint(equalTo: controls.bottomAnchor, constant: 12),
			scrollView.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: margin - 8),
			scrollView.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -(margin - 8)),
			commandBar.topAnchor.constraint(equalTo: scrollView.bottomAnchor, constant: 12),
			commandBar.leadingAnchor.constraint(equalTo: header.leadingAnchor),
			commandBar.trailingAnchor.constraint(equalTo: header.trailingAnchor),
			commandBar.bottomAnchor.constraint(equalTo: view.bottomAnchor, constant: -16),
			emptyLabel.centerXAnchor.constraint(equalTo: scrollView.centerXAnchor),
			emptyLabel.centerYAnchor.constraint(equalTo: scrollView.centerYAnchor),
			emptyLabel.widthAnchor.constraint(lessThanOrEqualTo: scrollView.widthAnchor, constant: -40),
		])
	}
}
