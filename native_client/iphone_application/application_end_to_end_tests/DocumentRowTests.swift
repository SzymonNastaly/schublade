import LibraryPresentation
import UIKit
import XCTest
@testable import ApplicationInterface

final class DocumentRowTests: XCTestCase {
	/// In a search result the date includes the year. At the largest text size it fills two
	/// lines, which used to leave only the first digits of the amount visible.
	@MainActor
	func testTheFullDateLeavesRoomForTheAmountAtTheLargestTextSize() throws {
		let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
		let host = UIWindow(windowScene: scene)
		host.traitOverrides.preferredContentSizeCategory = .accessibilityExtraExtraExtraLarge
		let content = DocumentRowContent(
			identity: "invoice",
			row: DocumentRowPresentation(
				title: "Invoice",
				sender: "Stadtwerke",
				dateText: "22 Sep 2026",
				amountText: "72.09 EUR",
				thirdLineText: "Annual electricity statement",
				thirdLineTone: .secondary,
				contentKnown: true
			),
			picture: nil,
			trailing: .absent,
			spokenValue: nil,
			updatesFrequently: false
		)
		host.traitCollection.performAsCurrent {
			let row = content.makeContentView()
			host.addSubview(row)
			row.translatesAutoresizingMaskIntoConstraints = false
			NSLayoutConstraint.activate([
				row.topAnchor.constraint(equalTo: host.safeAreaLayoutGuide.topAnchor),
				row.leadingAnchor.constraint(equalTo: host.leadingAnchor),
				row.widthAnchor.constraint(equalToConstant: 375),
			])
			host.layoutIfNeeded()
		}

		let labels = Self.labels(in: host)
		let amount = try XCTUnwrap(labels.first { $0.text?.contains("72.09") == true })
		XCTAssertEqual(amount.traitCollection.preferredContentSizeCategory, .accessibilityExtraExtraExtraLarge)
		XCTAssertFalse(amount.isHidden)
		XCTAssertTrue(labels.contains { !$0.isHidden && $0.text?.contains("22 Sep 2026") == true })
		let fullText = UILabel()
		fullText.font = amount.font
		fullText.attributedText = amount.attributedText
		fullText.numberOfLines = 0
		let needed = fullText.sizeThatFits(CGSize(width: amount.bounds.width, height: .greatestFiniteMagnitude))
		XCTAssertGreaterThanOrEqual(amount.bounds.height, needed.height)
	}

	@MainActor
	private static func labels(in view: UIView) -> [UILabel] {
		if let label = view as? UILabel {
			return [label]
		}
		return view.subviews.flatMap { labels(in: $0) }
	}
}
