import ApplicationBindings
import ApplicationPresentation
import Foundation
import LibraryPresentation
import Testing

/// The list's empty states, its search field, its context menu, and the place the window reopens on.
struct LibraryListPresentationTests {
	@Test func anEmptyArchiveIsOnePageThatOffersAFolderOnlyToACollectingMac() throws {
		let content = WindowContent.resolve(
			situation: .running(WindowContentAndSidebarTests.makeStatuses(documents: 0)),
			navigation: LibraryNavigationState(),
			facets: nil,
			context: WindowContentAndSidebarTests.fixedContext()
		)
		guard case let .libraryWorkspace(workspace) = content else {
			Issue.record("Expected library workspace for an empty archive")
			return
		}
		#expect(workspace.detailMode == .emptyArchive(.idle(hasFolders: true)))
		let page = try #require(EmptyStatePresentation.page(workspace.detailMode))
		#expect(page.picture == .emptyDrawer)
		#expect(page.action == .addFolder)
		#expect(EmptyStatePresentation.page(.emptyArchive(.absent))?.action == nil)
	}

	@Test func anEmptyArchiveWhoseFoldersAreSurveyedSaysSoInPageAndStatusLine() throws {
		let statuses = WindowContentAndSidebarTests.makeStatuses(
			documents: 0,
			folders: [
				FolderStatus(
					folder: FolderReference(identifier: FolderIdentifier(value: 1), root: "/Users/owner/Documents"),
					admission: .surveying(filesUnderExamination: 40),
					unavailability: nil,
					rules: .none
				),
				FolderStatus(
					folder: FolderReference(identifier: FolderIdentifier(value: 2), root: "/Users/owner/Downloads"),
					admission: .surveying(filesUnderExamination: 51),
					unavailability: nil,
					rules: .none
				),
			]
		)
		let context = WindowContentAndSidebarTests.fixedContext()
		let content = WindowContent.resolve(
			situation: .running(statuses),
			navigation: LibraryNavigationState(),
			facets: nil,
			context: context
		)
		guard case let .libraryWorkspace(workspace) = content else {
			Issue.record("Expected library workspace for an empty archive")
			return
		}
		let page = try #require(EmptyStatePresentation.page(workspace.detailMode))
		#expect(page.picture == .progress)
		#expect(page.title == "Looking Through Dokumente and Downloads…")
		#expect(page.action == nil)
		#expect(StatusLinePresentation.resolve(statuses: statuses, context: context).text == "Checking 91 files…")
	}

	@Test func anEmptyArchiveWithAFolderAwaitingDecisionOpensThatFolder() throws {
		let backlog = BacklogSummary(
			filesNew: 14,
			newContents: 12,
			filesAlreadyArchived: 0,
			filesDeletedFromArchive: 0,
			filesRefusedByArchive: 0,
			skipped: [],
			filesUnderExamination: 0
		)
		let statuses = WindowContentAndSidebarTests.makeStatuses(
			documents: 0,
			folders: [
				FolderStatus(
					folder: FolderReference(identifier: FolderIdentifier(value: 2), root: "/Users/owner/Downloads"),
					admission: .awaitingDecision(backlog: backlog),
					unavailability: nil,
					rules: .none
				),
			]
		)
		let page = try #require(EmptyStatePresentation.page(.emptyArchive(FirstCollection.resolve(
			statuses.collector,
			context: WindowContentAndSidebarTests.fixedContext()
		))))
		#expect(page.detail == "Schublade found 12 new documents in Downloads. "
			+ "Review them to choose what goes into the archive.")
		#expect(page.action == .reviewFolder(FolderIdentifier(value: 2)))
	}

	@Test func aSearchWithoutResultOffersAllDocumentsOutsideAllDocuments() {
		let navigation = LibraryNavigationState(
			destination: .library(.category(category: CategoryIdentifier(value: "c1")), title: "Invoice"),
			searchText: "Nordbank"
		)
		let noResult = EmptyStatePresentation.list(
			navigation: navigation,
			libraryStatus: WindowContentAndSidebarTests.makeStatuses().library,
			libraryFault: nil,
			listingFault: nil,
			hasCollector: true
		)
		#expect(noResult.picture == .symbol("magnifyingglass"))
		#expect(noResult.action == .searchAllDocuments)
	}

	@Test func theSearchFieldNamesTheScopeItSearches() {
		let invoice = WindowContent.resolve(
			situation: .running(WindowContentAndSidebarTests.makeStatuses()),
			navigation: LibraryNavigationState(
				destination: .library(.category(category: CategoryIdentifier(value: "c1")), title: "Invoice")
			),
			facets: WindowContentAndSidebarTests.makeFacets(),
			context: WindowContentAndSidebarTests.fixedContext()
		)
		let folder = WindowContent.resolve(
			situation: .running(WindowContentAndSidebarTests.makeStatuses()),
			navigation: LibraryNavigationState(destination: .folder(FolderIdentifier(value: 1))),
			facets: WindowContentAndSidebarTests.makeFacets(),
			context: WindowContentAndSidebarTests.fixedContext()
		)
		guard case let .libraryWorkspace(invoiceWorkspace) = invoice,
		      case let .libraryWorkspace(folderWorkspace) = folder
		else {
			Issue.record("Expected library workspaces")
			return
		}
		#expect(invoiceWorkspace.searchPlaceholder == "Search Invoice")
		#expect(folderWorkspace.searchPlaceholder == "Search All Documents")
	}

	@Test func theRememberedPlaceSurvivesItsStoredValuesAndReturnsOnlyAsTheSidebarListsIt() throws {
		let invoice = CategoryIdentifier(value: "c1")
		let reading = LibraryNavigationState(
			destination: .library(.category(category: invoice), title: "Invoices Before Renaming"),
			selectedDocument: DocumentIdentifier(value: "d7")
		)
		let place = try #require(RememberedLibraryPlace(reading))
		let restored = try #require(RememberedLibraryPlace(storedValues: place.storedValues))
		var navigation = LibraryNavigationState()
		restored.restore(into: &navigation)
		#expect(navigation.destination == .library(.category(category: invoice), title: "Invoices Before Renaming"))
		#expect(navigation.selectedDocument == DocumentIdentifier(value: "d7"))

		func sidebar(inIngestion: UInt64) -> SidebarPresentation {
			SidebarPresentation.resolve(
				statuses: WindowContentAndSidebarTests.makeStatuses(),
				facets: WindowContentAndSidebarTests.makeFacets(inIngestion: inIngestion),
				context: WindowContentAndSidebarTests.fixedContext()
			)
		}
		func rememberedPlace(_ scope: LibraryScope) -> RememberedLibraryPlace {
			RememberedLibraryPlace(scope: scope, scopeName: nil, document: nil)
		}
		#expect(restored.listedDestination(in: sidebar(inIngestion: 0))
			== .library(.category(category: invoice), title: "Invoice"))
		let removedCategory = rememberedPlace(.category(category: CategoryIdentifier(value: "gone")))
		#expect(removedCategory.listedDestination(in: sidebar(inIngestion: 0)) == nil)
		let arriving = rememberedPlace(.inIngestion)
		#expect(arriving.listedDestination(in: sidebar(inIngestion: 0)) == nil)
		#expect(arriving.listedDestination(in: sidebar(inIngestion: 2)) == .library(.inIngestion, title: nil))
		#expect(rememberedPlace(.failed).listedDestination(in: sidebar(inIngestion: 2)) == nil)

		let sender = LibraryNavigationState(
			destination: .library(.sender(sender: SenderIdentifier(value: "s1")), title: "Nordbank AG"),
			selectedDocument: DocumentIdentifier(value: "d7")
		)
		#expect(RememberedLibraryPlace(sender)?.scope == .allDocuments)
		#expect(RememberedLibraryPlace(LibraryNavigationState(destination: .needsAttention)) == nil)
	}

	@Test func aRowOffersOnlyTheCommandsThatApplyToIt() {
		func row(_ condition: DocumentCondition, contentKnown: Bool, sender: String?) -> DocumentRow {
			DocumentRow(
				document: DocumentIdentifier(value: "d1"),
				condition: condition,
				title: nil,
				senderName: sender,
				documentDate: nil,
				arrivedAt: Date(timeIntervalSince1970: 1_790_000_000),
				amount: nil,
				passage: nil,
				contentKnown: contentKnown,
				suggestedFileName: "document.pdf"
			)
		}
		let invoice = row(.archived, contentKnown: false, sender: "Nordbank AG")
		#expect(DocumentRowCommand.groups(for: invoice) == [
			[.openOriginal, .quickLook],
			[.share, .copy, .exportOriginal],
			[.moreFromSender(name: "Nordbank AG")],
			[.openInBrowser],
			[.reclassify([invoice.document])],
			[.delete([invoice.document])],
		])
		#expect(DocumentRowCommand.groups(for: row(
			.inIngestion(stage: .awaitingRendering),
			contentKnown: false,
			sender: nil
		)) == [[.openInBrowser], [.delete([invoice.document])]])
		let selection = [invoice.document, DocumentIdentifier(value: "another")]
		#expect(DocumentRowCommand.groups(for: invoice, selection: selection) == [
			[.reclassify(selection)],
			[.delete(selection)],
		])
		let others = [DocumentIdentifier(value: "third"), DocumentIdentifier(value: "fourth")]
		#expect(DocumentRowCommand.groups(for: invoice, selection: others).last == [.delete([invoice.document])])
	}
}
