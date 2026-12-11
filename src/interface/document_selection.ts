import { MAXIMUM_DOCUMENT_BYTES, identifyUpload } from "../ingestion/source_file"

const MAXIMUM_FILE_COUNT = 20
const MAXIMUM_SELECTION_BYTES = 50_000_000

/** Parse saved messages in this browser. Only the original PDF parts leave this function. */
async function selectedPdfs(file: File): Promise<Array<File>> {
	if (identifyUpload(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) return [file]
	if (!file.name.toLowerCase().endsWith(".eml")) return []
	const { parseMailWithinLimits } = await import("../ingestion/mail_message")
	const message = await parseMailWithinLimits(new Uint8Array(await file.arrayBuffer()))
	const documents: Array<File> = []
	for (const { filename, content } of message?.attachments ?? []) {
		if (typeof content === "string") continue
		const bytes = new Uint8Array(content)
		if (!identifyUpload(bytes)) continue
		const name = filename?.split(/[/\\]/).pop()?.trim() || `Attachment ${documents.length + 1}.pdf`
		documents.push(new File([bytes], name, { type: "application/pdf" }))
	}
	return documents
}

export function exceedsSelectionLimit(files: Array<File>) {
	return (
		files.length > MAXIMUM_FILE_COUNT || files.reduce((total, file) => total + file.size, 0) > MAXIMUM_SELECTION_BYTES
	)
}

export async function reviewDocumentSelection(files: Array<File>) {
	const documents: Array<File> = []
	const warnings: Array<string> = []
	if (exceedsSelectionLimit(files)) {
		return { documents, warnings: ["Choose up to 20 files and 50 MB in total."] }
	}
	for (const file of files) {
		if (file.size > MAXIMUM_DOCUMENT_BYTES) {
			warnings.push(`${file.name} exceeds 25 MB.`)
			continue
		}
		try {
			const parts = await selectedPdfs(file)
			if (parts.length === 0) warnings.push(`No PDF found in ${file.name}.`)
			documents.push(...parts)
		} catch {
			warnings.push(`${file.name} could not be read.`)
		}
	}
	return { documents, warnings }
}
