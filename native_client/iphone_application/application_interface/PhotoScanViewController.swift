import PhotosUI
import SubmissionQueue
import UIKit

/// Reviews the selected pages in order. Only Save PDF hands them to the normal scanner submission.
final class PhotoScanViewController: UIViewController {
	private let providers: [NSItemProvider]
	private let save: ([UIImage]) -> Void
	private let preview = PageCropView()
	private let guidance = UILabel()
	private let activity = UIActivityIndicatorView(style: .large)
	private let controls = UIStackView()
	private var pages: [UIImage] = []
	private var original: CGImage?
	private var detected = PageCorners.fullPage
	private var enhance = true
	private var busy = true
	private var cancelled = false

	init(providers: [NSItemProvider], save: @escaping ([UIImage]) -> Void) {
		self.providers = providers
		self.save = save
		super.init(nibName: nil, bundle: nil)
	}

	@available(*, unavailable)
	required init?(coder _: NSCoder) {
		fatalError("Interface Builder is not used")
	}

	override func viewDidLoad() {
		super.viewDidLoad()
		view.backgroundColor = .secondarySystemBackground
		navigationItem.leftBarButtonItem = UIBarButtonItem(
			systemItem: .cancel,
			primaryAction: UIAction { [weak self] _ in
				self?.cancelled = true
				self?.dismiss(animated: true)
			}
		)
		guidance.font = .preferredFont(forTextStyle: .subheadline)
		guidance.adjustsFontForContentSizeCategory = true
		guidance.numberOfLines = 0
		guidance.textColor = .secondaryLabel
		guidance.textAlignment = .center
		controls.distribution = .fillEqually
		let column = UIStackView(arrangedSubviews: [preview, guidance, controls])
		column.axis = .vertical
		column.spacing = 12
		for child in [column, activity] {
			child.translatesAutoresizingMaskIntoConstraints = false
			view.addSubview(child)
		}
		let guide = view.safeAreaLayoutGuide
		NSLayoutConstraint.activate([
			column.leadingAnchor.constraint(equalTo: guide.leadingAnchor, constant: 12),
			column.trailingAnchor.constraint(equalTo: guide.trailingAnchor, constant: -12),
			column.topAnchor.constraint(equalTo: guide.topAnchor, constant: 6),
			column.bottomAnchor.constraint(equalTo: guide.bottomAnchor, constant: -12),
			activity.centerXAnchor.constraint(equalTo: preview.centerXAnchor),
			activity.centerYAnchor.constraint(equalTo: preview.centerYAnchor),
		])
		loadPage()
	}

	private func loadPage() {
		title = providers.count == 1 ? "Scan from Photos" : "Page \(pages.count + 1) of \(providers.count)"
		preview.image = nil
		guidance.text = "Finding the page edges…"
		setBusy(true)
		let provider = providers[pages.count]
		Task {
			let result = await Self.read(provider)
			guard !cancelled else {
				return
			}
			guard let (picture, corners) = result else {
				showFailure()
				return
			}
			original = picture
			detected = corners
			preview.corners = corners
			showPage()
		}
	}

	private static func read(_ provider: NSItemProvider) async -> (CGImage, PageCorners)? {
		await withCheckedContinuation { continuation in
			_ = provider.loadFileRepresentation(for: .image, openInPlace: false) { file, _, _ in
				guard let file, let image = PictureFile.decoded(from: file, longerSide: 3508) else {
					continuation.resume(returning: nil)
					return
				}
				continuation.resume(returning: (image, PhotoScan.detect(in: image)))
			}
		}
	}

	private func setBusy(_ value: Bool) {
		busy = value
		preview.isUserInteractionEnabled = !value
		controls.isUserInteractionEnabled = !value
		navigationItem.rightBarButtonItem?.isEnabled = !value
		if value {
			activity.startAnimating()
		} else {
			activity.stopAnimating()
		}
	}

	private func showPage() {
		guard let original else {
			return
		}
		setBusy(true)
		Task { [self] in
			let rendered = await PhotoScan.render(original, corners: preview.corners, enhance: enhance)
			guard !cancelled else {
				return
			}
			guard let rendered else {
				preview.corners = .fullPage
				showCrop()
				guidance.text = "Try a wider crop or use the full photo."
				return
			}
			preview.adjusting = false
			preview.image = UIImage(cgImage: rendered)
			guidance.text = preview.corners == .fullPage
				? "Showing the full photo. Tap Crop to set the page edges."
				: "Check the page edges before saving."
			resetControls(action: pages.count + 1 == providers.count ? "Save PDF" : "Next") { [weak self] in
				self?.acceptPage(rendered)
			}
			addControl("Crop", symbol: "crop") { [weak self] in self?.showCrop() }
			addControl("Rotate", symbol: "rotate.right") { [weak self] in self?.rotate() }
			addControl("Enhance", symbol: "wand.and.stars", selected: enhance) { [weak self] in
				self?.enhance.toggle()
				self?.showPage()
			}
		}
	}

	private func showCrop() {
		guard let original else {
			return
		}
		preview.adjusting = true
		preview.image = UIImage(cgImage: original)
		guidance.text = "Drag the corners to the edges of the page."
		resetControls(action: "Preview") { [weak self] in self?.showPage() }
		addControl("Full Photo", symbol: "arrow.up.left.and.arrow.down.right") { [weak self] in
			self?.preview.corners = .fullPage
		}
		if detected != .fullPage {
			addControl("Auto Crop", symbol: "viewfinder") { [weak self] in
				guard let self else {
					return
				}
				preview.corners = detected
			}
		}
	}

	private func rotate() {
		guard let original else {
			return
		}
		setBusy(true)
		Task {
			guard let rotated = await PhotoScan.rotate(original) else {
				setBusy(false)
				return
			}
			self.original = rotated
			detected = detected.rotated()
			preview.corners = preview.corners.rotated()
			showPage()
		}
	}

	private func acceptPage(_ page: CGImage) {
		guard !busy else {
			return
		}
		setBusy(true)
		Task {
			guard let compressed = await PhotoScan.compressed(page) else {
				showFailure()
				return
			}
			guard !cancelled else {
				return
			}
			pages.append(compressed)
			original = nil
			navigationItem.rightBarButtonItem = nil
			if pages.count < providers.count {
				loadPage()
			} else {
				dismiss(animated: true) { [save, pages] in save(pages) }
			}
		}
	}

	private func resetControls(action: String, perform: @escaping () -> Void) {
		setBusy(false)
		controls.arrangedSubviews.forEach { $0.removeFromSuperview() }
		navigationItem.rightBarButtonItem = UIBarButtonItem(
			title: action,
			primaryAction: UIAction { _ in perform() }
		)
		navigationItem.rightBarButtonItem?.style = .done
	}

	private func addControl(_ title: String, symbol: String, selected: Bool = false, perform: @escaping () -> Void) {
		var style = selected ? UIButton.Configuration.tinted() : .plain()
		style.title = title
		style.image = UIImage(systemName: symbol)
		style.imagePlacement = .top
		style.imagePadding = 5
		style.cornerStyle = .large
		let button = UIButton(configuration: style, primaryAction: UIAction { _ in perform() })
		if selected {
			button.accessibilityTraits.insert(.selected)
		}
		controls.addArrangedSubview(button)
	}

	private func showFailure() {
		let alert = UIAlertController(
			title: "This Photo Could Not Be Read",
			message: "Try again or cancel the scan. No pages have been sent.",
			preferredStyle: .alert
		)
		alert.addAction(UIAlertAction(title: "Try Again", style: .default) { [weak self] _ in self?.loadPage() })
		alert
			.addAction(UIAlertAction(title: "Cancel Scan", style: .cancel) { [weak self] _ in
				self?.dismiss(animated: true)
			})
		present(alert, animated: true)
	}
}
