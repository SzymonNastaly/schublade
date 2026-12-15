import UIKit

/// A one-page PDF that exercises the same text and thumbnail reading as an imported letter.
enum TestLetter {
	static func write(
		_ text: String,
		to file: URL = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).pdf")
	) throws -> URL {
		let renderer = UIGraphicsPDFRenderer(bounds: CGRect(x: 0, y: 0, width: 595, height: 842))
		try renderer.writePDF(to: file) { context in
			context.beginPage()
			NSAttributedString(string: text, attributes: [.font: UIFont.systemFont(ofSize: 16)])
				.draw(in: CGRect(x: 40, y: 40, width: 515, height: 762))
		}
		return file
	}
}
