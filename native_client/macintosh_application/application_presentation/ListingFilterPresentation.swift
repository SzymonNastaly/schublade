import ApplicationBindings
import LibraryPresentation

/// A part of a filter, in the order the Filter menu and the filter bar show the parts.
public enum ListingFilterDimension: CaseIterable, Sendable {
	case kind
	case year
	case person
	case category
	case tag
	case amount
	case deadline
}

/// One entry of a part's menu: its title, the filter choosing it gives, and whether the filter
/// holds it now.
public struct ListingFilterChoice: Equatable, Sendable {
	public let title: String
	public let filter: ListingFilter
	public let isChosen: Bool
}

/// What the menus and the bar show of one part of the filter.
public struct ListingFilterDimensionPresentation: Equatable, Sendable {
	public let dimension: ListingFilterDimension
	/// The submenu's title, such as "Kind", or a switch's own title, such as "With an Amount".
	public let title: String
	/// A switch is on or off and has one choice, which turns it over. Another part offers Any first,
	/// then its values.
	public let isSwitch: Bool
	public let choices: [ListingFilterChoice]
	/// What the bar calls the part while it is set, such as "Kind: PDF". Nil while it is not.
	public let activeTitle: String?
	/// The filter without this part.
	public let removal: ListingFilter

	/// A part with values but none to choose, such as Tag in an archive without tags.
	public var offersChoices: Bool {
		isSwitch || choices.count > 1
	}
}

/// The Filter menu and the filter bar of a list, from one table of the filter's parts. A scope that
/// fixes a part, such as a category's documents, offers no choice of it.
public struct ListingFilterPresentation: Equatable, Sendable {
	public static let anyTitle = "Any"
	public static let removalTitle = "Remove Filter"
	public static let clearingTitle = "Clear Filters"

	/// The parts the scope leaves open, in the order of `ListingFilterDimension`.
	public let dimensions: [ListingFilterDimensionPresentation]

	/// The parts that are set, which the bar shows.
	public var activeDimensions: [ListingFilterDimensionPresentation] {
		dimensions.filter { $0.activeTitle != nil }
	}

	public var isActive: Bool {
		!activeDimensions.isEmpty
	}

	public static func resolve(
		filter: ListingFilter,
		scope: LibraryScope,
		facets: LibraryFacets?
	) -> ListingFilterPresentation {
		ListingFilterPresentation(dimensions: rules.compactMap { rule in
			rule.fixedBy(scope) ? nil : rule.present(filter, facets)
		})
	}

	private static let rules: [DimensionRule] = [
		DimensionRule(.kind, "Kind", fixedBy: { _ in false }, clear: { $0.kind = nil }, values: { _, _ in
			[FilterValue("PDF") { $0.kind = .portableDocument }, FilterValue("Picture") { $0.kind = .picture }]
		}),
		DimensionRule(.year, "Year", fixedBy: { _ in false }, clear: { $0.year = nil }, values: { facets, filter in
			var years = facets?.years.map(\.year) ?? []
			if let chosen = filter.year, !years.contains(chosen) {
				years.append(chosen)
			}
			return years.map { year in FilterValue(String(year)) { $0.year = year } }
		}),
		DimensionRule(.person, "Person", fixedBy: fixesPerson, clear: { $0.person = nil }, values: { facets, _ in
			[FilterValue("Household") { $0.person = .household }] + named(facets?.members) { scope in
				guard case let .member(member) = scope else {
					return nil
				}
				return { $0.person = .member(member: member) }
			}
		}),
		DimensionRule(
			.category,
			"Category",
			fixedBy: fixesCategory,
			clear: { $0.category = nil },
			values: { facets, _ in
				named(facets?.categories) { scope in
					guard case let .category(category) = scope else {
						return nil
					}
					return { $0.category = category }
				}
			}
		),
		DimensionRule(.tag, "Tag", fixedBy: fixesTag, clear: { $0.tag = nil }, values: { facets, _ in
			named(facets?.tags) { scope in
				guard case let .tag(tag) = scope else {
					return nil
				}
				return { $0.tag = tag }
			}
		}),
		DimensionRule(switchOf: .amount, "With an Amount", setting: { $0.withAmount = $1 }),
		DimensionRule(switchOf: .deadline, "Due or Renewing Soon", setting: { $0.approachingDeadline = $1 }),
	]

	/// The members, categories, or tags of the sidebar as values, each under its name.
	private static func named(
		_ counts: [ScopeCount]?,
		setting: (LibraryScope) -> FilterValue.Setting?
	) -> [FilterValue] {
		(counts ?? []).compactMap { count in
			setting(count.scope.scope).map { FilterValue(count.scope.name, set: $0) }
		}
	}

	private static func fixesPerson(_ scope: LibraryScope) -> Bool {
		switch scope {
		case .household, .member: true
		case .allDocuments, .recentlyAdded, .inIngestion, .failed, .category, .tag, .sender: false
		}
	}

	private static func fixesCategory(_ scope: LibraryScope) -> Bool {
		if case .category = scope {
			return true
		}
		return false
	}

	private static func fixesTag(_ scope: LibraryScope) -> Bool {
		if case .tag = scope {
			return true
		}
		return false
	}
}

/// A value of a part: its title, and how choosing it sets the filter.
private struct FilterValue: Sendable {
	typealias Setting = @Sendable (inout ListingFilter) -> Void

	let title: String
	let set: Setting

	init(_ title: String, set: @escaping Setting) {
		self.title = title
		self.set = set
	}
}

/// One row of the table: how a part is called, which scopes fix it, and how its values set it.
private struct DimensionRule: Sendable {
	typealias Values = @Sendable (LibraryFacets?, ListingFilter) -> [FilterValue]

	let dimension: ListingFilterDimension
	let title: String
	let isSwitch: Bool
	let fixedBy: @Sendable (LibraryScope) -> Bool
	let clear: FilterValue.Setting
	let values: Values

	init(
		_ dimension: ListingFilterDimension,
		_ title: String,
		fixedBy: @escaping @Sendable (LibraryScope) -> Bool,
		clear: @escaping FilterValue.Setting,
		values: @escaping Values
	) {
		self.dimension = dimension
		self.title = title
		isSwitch = false
		self.fixedBy = fixedBy
		self.clear = clear
		self.values = values
	}

	init(
		switchOf dimension: ListingFilterDimension,
		_ title: String,
		setting: @escaping @Sendable (inout ListingFilter, Bool) -> Void
	) {
		let turnedOn = FilterValue(title) { setting(&$0, true) }
		self.dimension = dimension
		self.title = title
		isSwitch = true
		fixedBy = { _ in false }
		clear = { setting(&$0, false) }
		values = { _, _ in [turnedOn] }
	}

	func present(_ filter: ListingFilter, _ facets: LibraryFacets?) -> ListingFilterDimensionPresentation {
		let removal = applied(clear, to: filter)
		let isSet = removal != filter
		let valueChoices = values(facets, filter).map { value in
			let chosen = applied(value.set, to: removal)
			return ListingFilterChoice(
				title: value.title,
				filter: isSwitch && isSet ? removal : chosen,
				isChosen: isSet && chosen == filter
			)
		}
		let chosenTitle = valueChoices.first(where: \.isChosen)?.title
		let activeTitle: String? = switch (isSet, isSwitch) {
		case (false, _): nil
		case (true, true): title
		case (true, false): "\(title): \(chosenTitle ?? "Unknown")"
		}
		let anyChoice = ListingFilterChoice(
			title: ListingFilterPresentation.anyTitle,
			filter: removal,
			isChosen: !isSet
		)
		return ListingFilterDimensionPresentation(
			dimension: dimension,
			title: title,
			isSwitch: isSwitch,
			choices: isSwitch ? valueChoices : [anyChoice] + valueChoices,
			activeTitle: activeTitle,
			removal: removal
		)
	}

	private func applied(_ setting: FilterValue.Setting, to filter: ListingFilter) -> ListingFilter {
		var result = filter
		setting(&result)
		return result
	}
}
