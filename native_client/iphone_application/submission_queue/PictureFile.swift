import CoreGraphics
import Foundation
import ImageIO

/// A picture read from a file. Every decode is bounded, because a photograph of
/// 48 megapixels decoded whole takes about 190 MB, and the share extension is ended above about
/// 120 MB.
public enum PictureFile {
	/// The first picture of a file at most `longerSide` pixels on its longer side, upright: only a
	/// thumbnail applies the EXIF orientation. `cachedImmediately` decodes it now rather than when it
	/// is first drawn. Nil when ImageIO cannot read the file.
	public static func decoded(
		from file: URL,
		longerSide: Int,
		cachedImmediately: Bool = false
	) -> CGImage? {
		let decoding = [
			kCGImageSourceCreateThumbnailFromImageAlways: true,
			kCGImageSourceCreateThumbnailWithTransform: true,
			kCGImageSourceThumbnailMaxPixelSize: longerSide,
			kCGImageSourceShouldCacheImmediately: cachedImmediately,
		] as CFDictionary
		guard let source = CGImageSourceCreateWithURL(file as CFURL, nil) else {
			return nil
		}
		return CGImageSourceCreateThumbnailAtIndex(source, 0, decoding)
	}
}
