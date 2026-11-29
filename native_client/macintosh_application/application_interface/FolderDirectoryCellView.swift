import AppKit
import ApplicationPresentation
import LibraryPresentation

/// One subfolder of the review: a checkbox with its name, mixed when part of it is left out, and at
/// the trailing edge how many new files it holds with its subfolders.
final class FolderDirectoryCellView: NSTableCellView {
	static let identifier = NSUserInterfaceItemIdentifier("folderDirectory")

	let checkbox = NSButton(checkboxWithTitle: "", target: nil, action: nil)
	private let countLabel = PageText.figure("")

	init(target: AnyObject, action: Selector) {
		super.init(frame: .zero)
		identifier = Self.identifier
		checkbox.target = target
		checkbox.action = action
		checkbox.allowsMixedState = true
		checkbox.lineBreakMode = .byTruncatingMiddle
		checkbox.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
		let row = NSStackView(views: [checkbox, NSView(), countLabel])
		row.distribution = .fill
		row.spacing = 8
		row.translatesAutoresizingMaskIntoConstraints = false
		addSubview(row)
		NSLayoutConstraint.activate([
			row.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 2),
			row.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -6),
			row.centerYAnchor.constraint(equalTo: centerYAnchor),
		])
	}

	@available(*, unavailable)
	required init?(coder _: NSCoder) {
		fatalError("Interface Builder is not used")
	}

	func show(_ directory: FolderDirectory, inclusion: DirectoryInclusion, editable: Bool) {
		checkbox.title = directory.name
		checkbox.state = switch inclusion {
		case .included: .on
		case .partlyExcluded: .mixed
		case .excluded, .excludedWithParent: .off
		}
		checkbox.isEnabled = editable && inclusion != .excludedWithParent
		let count = UInt64(directory.contents)
		countLabel.stringValue = DocumentFormatting.groupedNumber(count)
		countLabel.setAccessibilityLabel(DocumentFormatting.countText(count, singular: "new file"))
	}
}
