import Foundation

/// Writes a copy of a cached original where a person puts it, by Export or by dragging it out. The
/// cache keeps its originals read-only. Prepare a writable file beside the destination so a
/// failed copy leaves the previous file intact and a directory can never be removed.
enum OriginalFileCopy {
	nonisolated static func write(from source: URL, to destination: URL) throws {
		let files = FileManager.default
		let temporary = destination.deletingLastPathComponent().appending(path: ".\(UUID().uuidString)")
		let path = temporary.path(percentEncoded: false)
		defer { unlink(path) }
		try files.copyItem(at: source, to: temporary)
		try files.setAttributes([.posixPermissions: 0o644], ofItemAtPath: path)
		guard rename(path, destination.path(percentEncoded: false)) == 0 else {
			throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO)
		}
	}
}
