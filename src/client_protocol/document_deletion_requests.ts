import { announceArchiveChange } from "../archive/archive_changes"
import { DocumentIngestionInProgress, deleteDocument } from "../archive/document_revision"
import { documentNotFound, problem } from "./problem_details"
import type { ArchiveDatabase } from "../database/client"
import type { UploadEnvironment } from "../ingestion/document_upload"

/** DELETE /api/v1/documents/{id}: 204 once the document is gone, then open browsers read again. */
export async function serveDocumentDeletion(
	environment: UploadEnvironment,
	database: ArchiveDatabase,
	documentId: string,
): Promise<Response> {
	try {
		const deletion = await deleteDocument({ database, storage: environment.DOCUMENT_STORAGE }, documentId)
		if (deletion === "absent") return documentNotFound(documentId)
	} catch (error) {
		if (error instanceof DocumentIngestionInProgress) return problem(409, error.message)
		throw error
	}
	await announceArchiveChange(environment)
	return new Response(null, { status: 204 })
}
