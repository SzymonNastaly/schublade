import CoreImage.CIFilterBuiltins
import UIKit
import Vision

/// Corners in clockwise order from the top left, in the unit square of the upright photograph.
/// UIKit's origin is at the top left. Vision and Core Image measure up from the bottom.
nonisolated struct PageCorners: Equatable, Sendable {
	var points: [CGPoint]

	static let fullPage = PageCorners(points: [
		.zero, CGPoint(x: 1, y: 0), CGPoint(x: 1, y: 1), CGPoint(x: 0, y: 1),
	])

	/// Keep every turn clockwise. A folded, reversed, or very narrow crop cannot make a page.
	var usable: Bool {
		guard points.count == 4 else {
			return false
		}
		return points.indices.allSatisfy { index in
			let first = points[index]
			let next = points[(index + 1) % 4]
			let last = points[(index + 2) % 4]
			return (next.x - first.x) * (last.y - first.y) - (next.y - first.y) * (last.x - first.x) > 0.01
		}
	}

	func rotated() -> PageCorners {
		PageCorners(points: [3, 0, 1, 2].map { CGPoint(x: 1 - points[$0].y, y: points[$0].x) })
	}
}

/// One selected photograph at a time. Decode the provider's file while the callback owns it.
/// Keep only the compressed, corrected page when the person moves on to the next photograph.
nonisolated enum PhotoScan {
	private static let context = CIContext(options: [.cacheIntermediates: false])

	static func detect(in original: CGImage) -> PageCorners {
		let request = VNDetectDocumentSegmentationRequest()
		let handler = VNImageRequestHandler(cgImage: original)
		let observation = (try? handler.perform([request])).flatMap { request.results?.first }
		if let observation, observation.boundingBox.width * observation.boundingBox.height < 0.94 {
			return corners(of: observation)
		}

		// Segmentation can return the entire photograph. Look for an inset sheet with straight edges.
		let outlines = VNDetectRectanglesRequest()
		outlines.minimumAspectRatio = 0.1
		outlines.minimumSize = 0.18
		outlines.maximumObservations = 8
		outlines.minimumConfidence = 0.6
		guard (try? handler.perform([outlines])) != nil, let page = outlines.results?.first(where: {
			(0.20 ... 0.94).contains($0.boundingBox.width * $0.boundingBox.height)
		}) else {
			return .fullPage
		}
		return corners(of: page)
	}

	private static func corners(of page: VNRectangleObservation) -> PageCorners {
		let corners = PageCorners(points: [page.topLeft, page.topRight, page.bottomRight, page.bottomLeft].map {
			CGPoint(x: min(1, max(0, $0.x)), y: min(1, max(0, 1 - $0.y)))
		})
		return corners.usable ? corners : .fullPage
	}

	@concurrent
	static func render(_ original: CGImage, corners: PageCorners, enhance: Bool) async -> CGImage? {
		guard corners.usable else {
			return nil
		}
		let input = CIImage(cgImage: original)
		let points = corners.points.map {
			CGPoint(x: $0.x * input.extent.width, y: (1 - $0.y) * input.extent.height)
		}
		let correction = CIFilter.perspectiveCorrection()
		correction.inputImage = input
		correction.topLeft = points[0]
		correction.topRight = points[1]
		correction.bottomRight = points[2]
		correction.bottomLeft = points[3]
		guard let page = correction.outputImage else {
			return nil
		}
		let bounds = page.extent
		guard !bounds.isEmpty, !bounds.isInfinite, max(bounds.width, bounds.height) < 12000 else {
			return nil
		}
		let scale = min(1, 3508 / max(bounds.width, bounds.height))
		let fitted = page.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
		let filter = CIFilter.documentEnhancer()
		filter.inputImage = fitted
		filter.amount = 0.7
		let output = enhance ? filter.outputImage ?? fitted : fitted
		return context.createCGImage(output, from: fitted.extent)
	}

	@concurrent
	static func rotate(_ original: CGImage) async -> CGImage? {
		let rotated = CIImage(cgImage: original).oriented(.right)
		return context.createCGImage(rotated, from: rotated.extent)
	}

	@concurrent
	static func compressed(_ page: CGImage) async -> UIImage? {
		guard let data = UIImage(cgImage: page).jpegData(compressionQuality: 0.93) else {
			return nil
		}
		return UIImage(data: data)
	}
}
