import DocumentReading
import PhotosUI
import ScanRequest
import SubmissionQueue
import UIKit
import UniformTypeIdentifiers
import VisionKit

/// Scans paper or selected photos into a PDF, or imports PDFs from Files.
final class DocumentCapture: NSObject {
	/// "Scan 2026-11-22 21.30": sortable, and free of the colon that Files shows as a slash.
	private static let scanNameFormatter: DateFormatter = {
		let formatter = DateFormatter()
		formatter.locale = Locale(identifier: "en_US_POSIX")
		formatter.dateFormat = "yyyy-MM-dd HH.mm"
		return formatter
	}()

	/// The archive takes at most 20 files per upload, and the pickers offer as many at once.
	private static let selectionLimit = 20

	private weak var presenter: UIViewController?
	private let submissions: SubmissionCoordinator

	init(presenter: UIViewController, submissions: SubmissionCoordinator) {
		self.presenter = presenter
		self.submissions = submissions
	}

	func scan(animated: Bool) {
		guard VNDocumentCameraViewController.isSupported else {
			alert("Scanning Is Not Available", "This device has no camera that can scan documents.")
			return
		}
		let camera = VNDocumentCameraViewController()
		camera.delegate = self
		presentOnTop(camera, animated: animated)
	}

	/// Over whatever shows already, such as the search, which the library presents.
	private func presentOnTop(_ controller: UIViewController, animated: Bool) {
		guard var top = presenter else {
			return
		}
		while let presented = top.presentedViewController, !presented.isBeingDismissed {
			top = presented
		}
		top.present(controller, animated: animated)
	}

	/// Answers a pending scan request from outside the application: the camera, unless it shows
	/// already, or for a restricted token an alert that says why this iPhone cannot send.
	func answerScanRequest(in navigation: UINavigationController, sendingPermitted: Bool, animated: Bool) {
		guard navigation.viewIfLoaded?.window != nil, ScanRequestCenter.shared.take(),
		      !(navigation.presentedViewController is VNDocumentCameraViewController)
		else {
			return
		}
		navigation.popToRootViewController(animated: false)
		let answer = { [weak self] in
			if sendingPermitted {
				self?.scan(animated: animated)
			} else {
				let alert = UIAlertController(
					title: "This iPhone Cannot Send",
					message: ConnectedArchive.restrictionSentence,
					preferredStyle: .alert
				)
				alert.addAction(UIAlertAction(title: "OK", style: .default))
				self?.presentOnTop(alert, animated: true)
			}
		}
		guard let presented = presenter?.presentedViewController ?? navigation.presentedViewController else {
			answer()
			return
		}
		presented.dismiss(animated: true, completion: answer)
	}

	func chooseFiles() {
		let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.pdf], asCopy: true)
		picker.allowsMultipleSelection = true
		picker.delegate = self
		presentOnTop(picker, animated: true)
	}
}

/// The document camera.
extension DocumentCapture: VNDocumentCameraViewControllerDelegate {
	func documentCameraViewController(
		_ camera: VNDocumentCameraViewController,
		didFinishWith scan: VNDocumentCameraScan
	) {
		let pages = (0 ..< scan.pageCount).map { scan.imageOfPage(at: $0) }
		camera.dismiss(animated: true)
		saveScan(pages)
	}

	private func saveScan(_ pages: [UIImage]) {
		let savedAt = Date.now
		let name = "Scan \(Self.scanNameFormatter.string(from: savedAt))"
		Task {
			// The row appears during the dismissal with the first page as its picture, before the PDF
			// is written.
			let firstPage = await Self.reducedFirstPage(of: pages)
			let identifier = submissions.prepare(
				origin: .scan,
				pageCount: pages.count,
				firstPage: firstPage,
				startedAt: savedAt
			)
			do {
				// Vision reads the pages the camera holds while the PDF is written from them.
				async let contents = Self.readScan(pages)
				let file = try await Self.writeScan(pages)
				try await submissions.submit(
					document: file,
					fileName: "\(name).pdf",
					kind: .pdf,
					origin: .scan,
					pageCount: pages.count,
					contents: contents,
					preparedAs: identifier
				)
			} catch ScanDocumentWriter.WriteFailure.tooLarge {
				if submissions.abandon(identifier) {
					alert(
						"This Scan Is Too Large",
						"The archive accepts up to 25 MB. Scan the letter in two parts."
					)
				}
			} catch {
				if submissions.abandon(identifier) {
					alert("The Scan Could Not Be Saved", error.localizedDescription)
				}
			}
		}
	}

	@concurrent
	private static func reducedFirstPage(of pages: [UIImage]) async -> CGImage? {
		guard let first = pages.first else {
			return nil
		}
		let scale = CGFloat(RowPicture.pixelLimit) / max(first.size.width, first.size.height, 1)
		let fitted = CGSize(width: first.size.width * scale, height: first.size.height * scale)
		return await first.byPreparingThumbnail(ofSize: fitted)?.cgImage
	}

	func documentCameraViewControllerDidCancel(_ camera: VNDocumentCameraViewController) {
		camera.dismiss(animated: true)
	}

	func documentCameraViewController(_ camera: VNDocumentCameraViewController, didFailWithError error: any Error) {
		camera.dismiss(animated: true)
		alert("The Camera Stopped", error.localizedDescription)
	}

	/// What Vision recognizes on each page and the first page as the archive lists it.
	@concurrent
	private static func readScan(_ pages: [UIImage]) async -> DocumentContents {
		DocumentContents.read(pages: pages.lazy.compactMap(uprightPicture))
	}

	/// A page as Vision reads it: its own pixels when the camera stored it upright, else drawn upright.
	nonisolated static func uprightPicture(_ page: UIImage) -> CGImage? {
		if page.imageOrientation == .up, let picture = page.cgImage {
			return picture
		}
		let format = UIGraphicsImageRendererFormat()
		format.scale = page.scale
		format.opaque = true
		return UIGraphicsImageRenderer(size: page.size, format: format).image { _ in
			page.draw(at: .zero)
		}.cgImage
	}

	@concurrent
	private static func writeScan(_ pages: [UIImage]) async throws -> URL {
		let file = try DocumentImport.workingDirectory().appending(path: "scan.pdf")
		_ = try ScanDocumentWriter.write(pages: pages, to: file)
		return file
	}
}

extension DocumentCapture: UIDocumentPickerDelegate {
	func documentPicker(_: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
		guard urls.count <= Self.selectionLimit else {
			alert("Too Many PDFs", "Choose up to 20 PDFs at a time.")
			return
		}
		let identifiers = prepare(urls.map(\.lastPathComponent))
		Task {
			for (url, identifier) in zip(urls, identifiers) {
				do {
					guard let type = try url.resourceValues(forKeys: [.contentTypeKey]).contentType else {
						throw DocumentImport.ImportFailure.unacceptedKind(url.lastPathComponent)
					}
					let imported = try DocumentImport.prepare(file: url, type: type, suggestedName: nil)
					try await submissions.submit(
						document: imported.file,
						fileName: imported.fileName,
						kind: imported.kind,
						origin: .importedFile,
						contents: Self.read(imported),
						preparedAs: identifier
					)
				} catch {
					if submissions.abandon(identifier) {
						alert("\(url.lastPathComponent) Could Not Be Added", error.localizedDescription)
					}
				}
			}
		}
	}

	private func prepare(_ fileNames: [String]) -> [UUID] {
		let chosenAt = Date.now
		return fileNames.enumerated().map { index, fileName in
			submissions.prepare(
				origin: .importedFile,
				fileName: fileName,
				startedAt: chosenAt.addingTimeInterval(-Double(index) / 1000)
			)
		}
	}

	@concurrent
	private static func read(_ imported: DocumentImport.ImportedDocument) async -> DocumentContents? {
		imported.kind.contents(of: imported.file, recognizing: true)
	}

	private func alert(_ title: String, _ message: String) {
		let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
		alert.addAction(UIAlertAction(title: "OK", style: .default))
		presentOnTop(alert, animated: true)
	}
}

extension DocumentCapture: PHPickerViewControllerDelegate {
	func scanPhotos() {
		var configuration = PHPickerConfiguration()
		configuration.filter = .images
		configuration.selection = .ordered
		configuration.selectionLimit = Self.selectionLimit
		let picker = PHPickerViewController(configuration: configuration)
		picker.delegate = self
		presentOnTop(picker, animated: true)
	}

	func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
		picker.dismiss(animated: true) { [weak self] in
			guard let self, !results.isEmpty else {
				return
			}
			let review = PhotoScanViewController(providers: results.map(\.itemProvider)) { [weak self] pages in
				self?.saveScan(pages)
			}
			let navigation = UINavigationController(rootViewController: review)
			navigation.modalPresentationStyle = .fullScreen
			presentOnTop(navigation, animated: true)
		}
	}
}
