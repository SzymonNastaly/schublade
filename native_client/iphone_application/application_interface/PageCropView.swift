import AVFoundation
import UIKit

/// Drag a corner on the upright photograph. The line and handles stay on the page when the
/// available space changes with the phone's orientation or text size.
final class PageCropView: UIView {
	var image: UIImage? {
		didSet { setNeedsDisplay() }
	}

	var corners = PageCorners.fullPage {
		didSet { setNeedsDisplay() }
	}

	var adjusting = false {
		didSet { setNeedsDisplay() }
	}

	private var movingCorner: Int?
	private var start = CGPoint.zero

	override init(frame: CGRect) {
		super.init(frame: frame)
		isOpaque = false
		addGestureRecognizer(UIPanGestureRecognizer(target: self, action: #selector(moveCorner(_:))))
		isAccessibilityElement = true
		accessibilityTraits = .image
		accessibilityLabel = "Document preview"
	}

	@available(*, unavailable)
	required init?(coder _: NSCoder) {
		fatalError("Interface Builder is not used")
	}

	private var imageFrame: CGRect {
		guard let image else {
			return .zero
		}
		return AVMakeRect(aspectRatio: image.size, insideRect: bounds.insetBy(dx: 14, dy: 14))
	}

	private var handles: [CGPoint] {
		let frame = imageFrame
		return corners.points.map {
			CGPoint(x: frame.minX + $0.x * frame.width, y: frame.minY + $0.y * frame.height)
		}
	}

	override func draw(_ rect: CGRect) {
		guard let image else {
			return
		}
		let frame = imageFrame
		image.draw(in: frame)
		guard adjusting else {
			return
		}
		let points = handles
		let outline = UIBezierPath()
		outline.move(to: points[0])
		points.dropFirst().forEach { outline.addLine(to: $0) }
		outline.close()
		let shade = UIBezierPath(rect: frame)
		shade.append(outline)
		shade.usesEvenOddFillRule = true
		UIColor.black.withAlphaComponent(0.48).setFill()
		shade.fill()
		tintColor.setStroke()
		outline.lineWidth = 2
		outline.stroke()
		for point in points {
			let circle = UIBezierPath(ovalIn: CGRect(x: point.x - 10, y: point.y - 10, width: 20, height: 20))
			UIColor.white.setFill()
			circle.fill()
			circle.lineWidth = 3
			circle.stroke()
		}
	}

	@objc private func moveCorner(_ gesture: UIPanGestureRecognizer) {
		guard adjusting, !imageFrame.isEmpty else {
			return
		}
		switch gesture.state {
		case .began:
			let point = gesture.location(in: self)
			let distances = handles.map { hypot($0.x - point.x, $0.y - point.y) }
			movingCorner = distances.indices.filter { distances[$0] < 48 }.min { distances[$0] < distances[$1] }
			if let movingCorner {
				start = corners.points[movingCorner]
			}
		case .changed:
			guard let movingCorner else {
				return
			}
			let translation = gesture.translation(in: self)
			var proposed = corners
			proposed.points[movingCorner] = CGPoint(
				x: min(1, max(0, start.x + translation.x / imageFrame.width)),
				y: min(1, max(0, start.y + translation.y / imageFrame.height))
			)
			if proposed.usable {
				corners = proposed
			}
		default:
			movingCorner = nil
		}
	}
}
