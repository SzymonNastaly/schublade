import { announceArchiveChange } from "../archive/archive_changes"
import { auditActorFromCaller, recordAuditEvent } from "../archive/audit_events"
import { DocumentIngestionInProgress, deleteDocument } from "../archive/document_revision"
import { documentNotFound, problem } from "./problem_details"
import type { Caller } from "../authorization/caller_authorization"
import type { ArchiveDatabase } from "../database/client"
import type { UploadEnvironment } from "../ingestion/document_upload"

/** DELETE /api/v1/documents/{id}: 204 once the document is trashed, then open browsers read again. */
export async function serveDocumentDeletion(
	environment: UploadEnvironment,
	database: ArchiveDatabase,
	documentId: string,
	caller: Caller,
): Promise<Response> {
	try {
		const deletion = await deleteDocument({ database, storage: environment.DOCUMENT_STORAGE }, documentId)
		if (deletion === "absent") return documentNotFound(documentId)
	} catch (error) {
		if (error instanceof DocumentIngestionInProgress) return problem(409, error.message)
		throw error
	}
	await recordAuditEvent(database, {
		...auditActorFromCaller(caller),
		action: "document_trashed",
		targetIdentifier: documentId,
	})
	await announceArchiveChange(environment)
	return new Response(null, { status: 204 })
}
