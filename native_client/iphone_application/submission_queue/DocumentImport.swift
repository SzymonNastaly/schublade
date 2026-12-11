import Foundation
import UniformTypeIdentifiers

/// A PDF a person chose in Files or shared from another application.
public enum DocumentImport {
	public struct ImportedDocument: Sendable {
		public let file: URL
		public let fileName: String
		public let kind: SubmissionFileKind
	}

	public enum ImportFailure: Error, Equatable {
		case unacceptedKind(String)
		case unreadable(String)
	}

	/// A provider may offer a preview alongside the actual PDF.
	public static func preferredType(among offered: [UTType]) -> UTType? {
		offered.first { $0.conforms(to: .pdf) }
	}

	/// A shared copy may have no extension. Check its bytes even if a provider calls it a PDF.
	public static func prepare(
		file: URL,
		type: UTType,
		suggestedName: String?
	) throws(ImportFailure) -> ImportedDocument {
		guard type.conforms(to: .pdf), hasPDFSignature(file) else {
			throw .unacceptedKind(file.lastPathComponent)
		}
		let name = nameWithoutRecognizedExtension(suggestedName ?? file.lastPathComponent)
		return ImportedDocument(file: file, fileName: "\(name).pdf", kind: .pdf)
	}

	static func hasPDFSignature(_ file: URL) -> Bool {
		guard let handle = try? FileHandle(forReadingFrom: file) else {
			return false
		}
		defer { try? handle.close() }
		return (try? handle.read(upToCount: 5)) == Data("%PDF-".utf8)
	}

	/// A name without the extension it may carry, as Safari's suggested names do, because the
	/// extension of the kind sent follows it. Only an extension that names a type goes, so
	/// "Invoice 10.2026" keeps its ".2026".
	public static func nameWithoutRecognizedExtension(_ name: String) -> String {
		let named = URL(filePath: name.replacingOccurrences(of: "/", with: "-"))
		guard let namedType = UTType(filenameExtension: named.pathExtension), !namedType.isDynamic else {
			return named.lastPathComponent
		}
		return named.deletingPathExtension().lastPathComponent
	}

	/// A new directory of the temporary directory, for a copy the process owns.
	public static func workingDirectory() throws(ImportFailure) -> URL {
		let directory = URL.temporaryDirectory.appending(
			path: "imports/\(UUID().uuidString)",
			directoryHint: .isDirectory
		)
		do {
			try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
		} catch {
			throw .unreadable(error.localizedDescription)
		}
		return directory
	}
}
