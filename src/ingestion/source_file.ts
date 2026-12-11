import type { RecognizableImageType } from "../inference/text_recognizer"

// A Worker isolate has 128 MB of memory. Text extraction holds an original twice at once, in the
// R2 read and the Blob for Markdown conversion, so 25 MB per file keeps that step near 50 MB.
export const MAXIMUM_DOCUMENT_BYTES = 25_000_000

export type SourceFile =
	| { kind: "pdf"; mediaType: "application/pdf"; extension: "pdf" }
	| { kind: "image"; mediaType: RecognizableImageType; extension: "jpg" | "png" | "webp" }

const storedSourceFiles: ReadonlyArray<SourceFile> = [
	{ kind: "pdf", mediaType: "application/pdf", extension: "pdf" },
	{ kind: "image", mediaType: "image/jpeg", extension: "jpg" },
	{ kind: "image", mediaType: "image/png", extension: "png" },
	{ kind: "image", mediaType: "image/webp", extension: "webp" },
]

/** A stored email awaiting its rendering. It is not an accepted upload. */
export const MAIL_MEDIA_TYPE = "message/rfc822"

export const UNACCEPTED_FILE_KIND = "Only PDF files can be archived."

/** Pictures already in the archive remain readable. Only a PDF may enter it. */
export function identifyUpload(content: Uint8Array) {
	const sourceFile = identifySourceFile(content)
	return sourceFile?.kind === "pdf" ? sourceFile : undefined
}

export function parseSourceFile(mediaType: string): SourceFile | undefined {
	return storedSourceFiles.find((sourceFile) => sourceFile.mediaType === mediaType)
}

// Browsers report no type for some PDFs, so an upload is
// identified by its leading bytes rather than by the type the browser reports.
const fileSignatures: Record<SourceFile["mediaType"], ReadonlyArray<{ offset: number; bytes: Array<number> }>> = {
	"application/pdf": [{ offset: 0, bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] }],
	"image/jpeg": [{ offset: 0, bytes: [0xff, 0xd8, 0xff] }],
	"image/png": [{ offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] }],
	"image/webp": [
		{ offset: 0, bytes: [0x52, 0x49, 0x46, 0x46] },
		{ offset: 8, bytes: [0x57, 0x45, 0x42, 0x50] },
	],
}

export function identifySourceFile(content: Uint8Array): SourceFile | undefined {
	return storedSourceFiles.find((sourceFile) =>
		fileSignatures[sourceFile.mediaType].every(({ offset, bytes }) =>
			bytes.every((byte, index) => content[offset + index] === byte),
		),
	)
}

/**
 * Every R2 object of a document lies under this prefix: its original, its Markdown, its message,
 * and the text and thumbnail its client submitted.
 */
export function documentObjectPrefix(documentId: string): string {
	return `documents/${documentId}/`
}

export function originalObjectKey(documentId: string, sourceFile: SourceFile): string {
	return `${documentObjectPrefix(documentId)}original.${sourceFile.extension}`
}

export function contentObjectKey(documentId: string): string {
	return `${documentObjectPrefix(documentId)}content.md`
}

/** The Markdown a client read from the original, which the Workflow may take as the document's text. */
export function submittedTextObjectKey(documentId: string): string {
	return `${documentObjectPrefix(documentId)}submitted_text.md`
}

/** The JPEG of the first page that a client, or Browser Run for a printed email, drew. */
export function submittedThumbnailObjectKey(documentId: string): string {
	return `${documentObjectPrefix(documentId)}thumbnail.jpg`
}
