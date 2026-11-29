import ApplicationBindings
import ApplicationPresentation
import Foundation
import Testing

struct ListingFilterPresentationTests {
	private static let jonas = MemberIdentifier(value: "m1")
	private static let invoices = CategoryIdentifier(value: "c1")

	@Test func aFilterNarrowsTheRequestAndLeavingThePlaceClearsIt() {
		let pdfsOf2025 = ListingFilter(kind: .portableDocument, year: 2025)
		var navigation = LibraryNavigationState(destination: .library(.allDocuments, title: nil))
		navigation.filter = pdfsOf2025
		#expect(navigation.activeListingRequest == .browse(
			scope: .allDocuments,
			order: .documentDate,
			filter: pdfsOf2025
		))
		navigation.searchText = "zahnarzt"
		#expect(navigation.activeListingRequest == .search(scope: .allDocuments, text: "zahnarzt", filter: pdfsOf2025))

		navigation.visit(.library(.allDocuments, title: nil))
		#expect(navigation.filter == pdfsOf2025)
		navigation.visit(.library(.category(category: Self.invoices), title: "Invoice"))
		#expect(navigation.filter == ListingFilter())

		navigation.filter = pdfsOf2025
		navigation.step(.backward) { _ in true }
		#expect(navigation.destination == .library(.allDocuments, title: nil))
		#expect(navigation.filter == ListingFilter())
	}

	@Test func theMenuLeavesOutThePartTheScopeFixesAndTheBarNamesThePartsThatAreSet() {
		var facets = WindowContentAndSidebarTests.makeFacets()
		facets.years = [YearCount(year: 2026, documents: 900), YearCount(year: 2025, documents: 608)]
		let filter = ListingFilter(year: 2025, person: .member(member: Self.jonas), withAmount: true)

		let inCategory = ListingFilterPresentation.resolve(
			filter: filter,
			scope: .category(category: Self.invoices),
			facets: facets
		)
		#expect(inCategory.dimensions.map(\.title) == [
			"Kind", "Year", "Person", "Tag", "With an Amount", "Due or Renewing Soon",
		])
		#expect(inCategory.activeDimensions.compactMap(\.activeTitle) == [
			"Year: 2025", "Person: Jonas Becker", "With an Amount",
		])
		let year = inCategory.dimensions[1]
		#expect(year.choices.map(\.title) == ["Any", "2026", "2025"])
		#expect(year.choices.map(\.isChosen) == [false, false, true])
		#expect(year.choices[1].filter == ListingFilter(
			year: 2026,
			person: .member(member: Self.jonas),
			withAmount: true
		))
		#expect(year.removal == ListingFilter(person: .member(member: Self.jonas), withAmount: true))
		let amount = inCategory.dimensions[4]
		#expect(amount.choices.map(\.filter) == [ListingFilter(year: 2025, person: .member(member: Self.jonas))])

		let ofMember = ListingFilterPresentation.resolve(
			filter: ListingFilter(),
			scope: .member(member: Self.jonas),
			facets: facets
		)
		#expect(ofMember.dimensions.map(\.dimension) == [.kind, .year, .category, .tag, .amount, .deadline])
		#expect(!ofMember.isActive)
	}

	@Test func aListThatTheFilterEmptiedOffersToClearTheFilter() {
		var navigation = LibraryNavigationState(destination: .library(.allDocuments, title: nil))
		navigation.filter = ListingFilter(approachingDeadline: true)
		let empty = EmptyStatePresentation.list(
			navigation: navigation,
			libraryStatus: WindowContentAndSidebarTests.makeStatuses().library,
			libraryFault: nil,
			listingFault: nil,
			hasCollector: true
		)
		#expect(empty == EmptyStatePresentation(
			picture: .symbol("line.3.horizontal.decrease.circle"),
			title: "No Matching Documents",
			detail: "No document here matches the filters.",
			action: .clearFilters
		))
		#expect(empty.action?.title == "Clear Filters")
	}
}
