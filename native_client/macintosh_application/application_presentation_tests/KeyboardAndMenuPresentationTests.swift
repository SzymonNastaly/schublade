import ApplicationBindings
import ApplicationPresentation
import Testing

/// Back and Forward, the deletion of a document, the rows a deletion conceals, and what the Go,
/// Dock, and Help menus offer.
struct KeyboardAndMenuPresentationTests {
	private static let invoice = NavigationDestination.library(
		.category(category: CategoryIdentifier(value: "c1")),
		title: "Invoice"
	)
	private static func everyPlace(_: NavigationDestination) -> Bool {
		true
	}

	@Test func backAndForwardReturnToEachPlaceWithItsSelection() {
		var navigation = LibraryNavigationState(selectedDocument: DocumentIdentifier(value: "d1"))
		navigation.visit(Self.invoice)
		navigation.visit(.uploads)

		let returnedToInvoice = navigation.step(.backward, admitting: Self.everyPlace)
		#expect(returnedToInvoice)
		#expect(navigation.destination == Self.invoice)
		#expect(navigation.selectedDocument == nil)
		let returnedToStart = navigation.step(.backward, admitting: Self.everyPlace)
		#expect(returnedToStart)
		#expect(navigation.destination == .library(.allDocuments, title: nil))
		#expect(navigation.selectedDocument == DocumentIdentifier(value: "d1"))
		let steppedBeforeStart = navigation.step(.backward, admitting: Self.everyPlace)
		#expect(!steppedBeforeStart)

		let advancedToInvoice = navigation.step(.forward, admitting: Self.everyPlace)
		#expect(advancedToInvoice)
		let advancedToUploads = navigation.step(.forward, admitting: Self.everyPlace)
		#expect(advancedToUploads)
		#expect(navigation.destination == .uploads)
		let steppedAfterUploads = navigation.step(.forward, admitting: Self.everyPlace)
		#expect(!steppedAfterUploads)

		navigation.step(.backward, admitting: Self.everyPlace)
		navigation.visit(.needsAttention)
		#expect(!navigation.history.offersStep(.forward, admitting: Self.everyPlace))
	}

	@Test func choosingTheShownPlaceAgainIsNoStep() {
		var navigation = LibraryNavigationState(selectedDocument: DocumentIdentifier(value: "d1"))
		navigation.visit(.library(.allDocuments, title: nil))
		#expect(navigation.selectedDocument == nil)
		#expect(!navigation.history.offersStep(.backward, admitting: Self.everyPlace))
	}

	@Test func aStepPassesOverAFolderThisMacNoLongerCollects() {
		let statuses = WindowContentAndSidebarTests.makeStatuses()
		var navigation = LibraryNavigationState()
		navigation.visit(.folder(FolderIdentifier(value: 2)))
		navigation.visit(.uploads)
		let reachable: (NavigationDestination) -> Bool = { $0.isReachable(in: statuses) }

		let passedOverFolder = navigation.step(.backward, admitting: reachable)
		#expect(passedOverFolder)
		#expect(navigation.destination == .library(.allDocuments, title: nil))
		#expect(NavigationDestination.folder(FolderIdentifier(value: 1)).isReachable(in: statuses))
		#expect(!NavigationDestination.uploads.isReachable(in: ApplicationStatuses()))
	}

	@Test func theHistoryKeepsTheLastFiftyPlaces() {
		var navigation = LibraryNavigationState()
		for folder in 1 ... 60 {
			navigation.visit(.folder(FolderIdentifier(value: Int64(folder))))
		}
		#expect(navigation.history.earlier.count == 50)
		#expect(navigation.history.earlier.first?.destination == .folder(FolderIdentifier(value: 10)))
	}

	@Test func deletingAsksOnlyWhenTheTokenDeletes() {
		func archive(deletes: Bool) -> ArchiveConnection {
			.configured(
				origin: "https://archive.example.org",
				host: "archive.example.org",
				condition: .connected,
				permission: .readAndCollect,
				restricted: false,
				deletes: deletes
			)
		}
		let document = DocumentIdentifier(value: "d1")
		#expect(DocumentDeletionStep.resolve(selection: [], archive: archive(deletes: true)) == nil)
		#expect(DocumentDeletionStep
			.resolve(selection: [document], archive: archive(deletes: true)) == .confirm([document]))
		#expect(DocumentDeletionStep.resolve(selection: [document], archive: archive(deletes: false))
			== .explainTokenCannotDelete)
		#expect(DocumentDeletionStep
			.resolve(selection: [document], archive: .notConfigured) == .explainTokenCannotDelete)
	}

	@Test func theConfirmationNamesTheDocumentAndWhatStays() {
		let confirmation = DocumentDeletionWording.confirmation(title: "Rechnung März")
		#expect(confirmation.message == "Delete “Rechnung März”?")
		#expect(confirmation.information.contains("stays in place and won’t upload again"))
		#expect(confirmation.information.contains("This cannot be undone."))
		#expect(DocumentDeletionWording.confirmation(count: 12).message == "Delete 12 documents?")
		#expect(confirmation.deleteTitle == "Delete")
		#expect(confirmation.cancelTitle == "Cancel")
	}

	@Test func aPartialDeletionReportsEachReasonAndTheUnattemptedCount() throws {
		var result = DocumentDeletionResult(count: 5)
		result.recordDeletion()
		result.recordRefusal(.StillIngesting, title: "Invoice")
		result.recordRefusal(.TokenRefused, title: "Ticket")
		let notice = try #require(result.notice)
		#expect(notice.message == "Deleted 1 of 5 Documents")
		#expect(notice.information.contains("still reading “Invoice”"))
		#expect(notice.information.contains("Stopped at “Ticket”"))
		#expect(notice.information.contains("remaining 2"))
		#expect(notice.offersTokenReplacement)
	}

	@Test func eachRefusalHasItsOwnSentence() {
		let refusals: [DeletionRefusal] = [
			.NotPermitted, .StillIngesting, .ArchiveOutdated, .TokenRefused, .ArchiveUnreachable, .ArchiveFailed,
			.NotConnected, .Application(fault: .Stopped),
		]
		let notices = refusals.map(DocumentDeletionWording.refusal)
		#expect(Set(notices.map(\.information)).count == refusals.count)
		#expect(notices[0] == DocumentDeletionWording.tokenCannotDelete)
		#expect(DocumentDeletionWording.tokenCannotDelete.message == "This Token Cannot Delete Documents")
		#expect(notices[1].message == "Could Not Delete Document")
		#expect(notices[1].information
			== "The archive is still reading this document. You can delete it once it is archived or failed.")
		#expect(notices.map(\.offersTokenReplacement) == [true, false, false, true, false, false, true, false])
	}

	@Test func concealedRowsLeaveTheTableAndKeepTheListingPositions() {
		let one = ConcealedListingRows(positions: [3])
		#expect(one.shownRow(ofListingPosition: 2) == 2)
		#expect(one.shownRow(ofListingPosition: 3) == nil)
		#expect(one.shownRow(ofListingPosition: 4) == 3)
		#expect(one.listingPosition(ofShownRow: 3) == 4)
		let two = ConcealedListingRows(positions: [3, 2])
		#expect(two.positions == [2, 3])
		#expect(two.listingPosition(ofShownRow: 2) == 4)
		#expect(two.shownRow(ofListingPosition: 5) == 3)
	}

	@Test func theSelectionMovesToTheNextDocumentElseTheOneAbove() {
		// Shown rows after the removal: a heading, a document, a heading, a document.
		let documents: Set = [1, 3]
		#expect(ConcealedListingRows.selectionSuccessor(ofRemovedRow: 2, rowCount: 4) { documents.contains($0) } == 3)
		#expect(ConcealedListingRows.selectionSuccessor(ofRemovedRow: 4, rowCount: 4) { documents.contains($0) } == 3)
		#expect(ConcealedListingRows.selectionSuccessor(ofRemovedRow: 0, rowCount: 1) { _ in false } == nil)
	}

	@Test func theGoMenuOffersThePlacesThatApply() {
		let context = WindowContentAndSidebarTests.fixedContext()
		let places = ApplicationMenuPresentation.goPlaces(
			statuses: WindowContentAndSidebarTests.makeStatuses(),
			context: context
		)
		#expect(places.library.map(\.title) == ["All Documents", "Recently Added", "Needs Attention", "Uploads"])
		#expect(places.library.map(\.isAvailable) == [true, true, false, true])
		#expect(places.folders.map(\.title) == ["Dokumente"])
		#expect(places.folders.map(\.destination) == [.folder(FolderIdentifier(value: 1))])

		let starting = ApplicationMenuPresentation.goPlaces(statuses: nil, context: context)
		#expect(starting.library.map(\.isAvailable) == [false, false, false, false])
		#expect(starting.folders.isEmpty)
	}

	@Test func theDockMenuControlsUploadsWhileThisMacCollects() {
		let commands = ApplicationMenuPresentation.dockCommands(statuses: WindowContentAndSidebarTests.makeStatuses())
		#expect(commands == [.controlUploads(.pause), .addFolder])
		#expect(commands.map(\.title) == ["Pause Uploads", "Add Folder…"])
		#expect(ApplicationMenuPresentation.dockCommands(statuses: ApplicationStatuses()).isEmpty)
	}

	@Test func helpOpensTheSupportPageInTheSystemLanguage() {
		#expect(ApplicationMenuPresentation
			.supportPageAddress(languageCode: "de") == "https://schublade.org/de/support/")
		#expect(ApplicationMenuPresentation.supportPageAddress(languageCode: "en") == "https://schublade.org/support/")
		#expect(ApplicationMenuPresentation.supportPageAddress(languageCode: nil) == "https://schublade.org/support/")
	}
}
