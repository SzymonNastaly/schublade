import { createServerFn } from "@tanstack/react-start"
import { env } from "cloudflare:workers"
import { z } from "zod"
import { auditActorFromCaller, listRecentAuditEvents, recordAuditEvent } from "../archive/audit_events"
import { queryArchiveFacets, queryDocumentListing, queryDocumentStatuses } from "../archive/document_listing"
import {
	deleteDocument,
	documentRevisionSchema,
	listTrashedDocuments,
	permanentlyDeleteDocument,
	restoreTrashedDocument,
	reviseDocument,
} from "../archive/document_revision"
import { countFailedDocuments, listFailedDocuments } from "../archive/failed_documents"
import {
	deleteTaxonomyRecord,
	mergeTaxonomyRecords,
	renameTaxonomyRecord,
	taxonomyMergeSchema,
	taxonomyRecordSchema,
	taxonomyRenameSchema,
} from "../archive/taxonomy_maintenance"
import { apiTokenIssuanceSchema, issueApiToken, listApiTokens, revokeApiToken } from "../authentication/api_tokens"
import { authorizeOperation } from "../authorization/caller_authorization"
import { database } from "../database/client"
import { retryDocumentIngestion } from "../ingestion/document_ingestion"
import { MAXIMUM_DOCUMENTS_PER_STATUS_REQUEST } from "../ingestion/document_lifecycle"
import { listAuthorizedClients, revokeAuthorizedClient } from "../model_context_protocol/authorization_grants"
import {
	closeClientRegistrationWindow,
	openClientRegistrationWindow,
	readClientRegistrationWindow,
} from "../model_context_protocol/client_registration_window"
import { readReleaseStanding, setReleaseMonitoring } from "../release_monitoring/release_monitoring"
import { searchCriteriaSchema } from "../search/search_criteria"
import { searchDocuments } from "../search/document_search"

export const retrieveDocuments = createServerFn({ method: "GET" })
	.validator(searchCriteriaSchema)
	.handler(({ context, data }) => {
		authorizeOperation(context, "readArchive")
		return searchDocuments(database, env.SEARCH_INDEX, data)
	})

export const retrieveDocument = createServerFn({ method: "GET" })
	.validator(z.strictObject({ documentId: z.uuid() }))
	.handler(async ({ context, data }) => {
		authorizeOperation(context, "readArchive")
		return (await queryDocumentListing(database, { documentIds: [data.documentId] }))[0] ?? null
	})

export const retrieveDocumentStatuses = createServerFn({ method: "GET" })
	.validator(z.strictObject({ documentIds: z.array(z.uuid()).min(1).max(MAXIMUM_DOCUMENTS_PER_STATUS_REQUEST) }))
	.handler(({ context, data }) => {
		authorizeOperation(context, "readArchive")
		return queryDocumentStatuses(database, data.documentIds)
	})

export const listArchiveFacets = createServerFn({ method: "GET" }).handler(({ context }) => {
	authorizeOperation(context, "readArchive")
	return queryArchiveFacets(database)
})

export const listApiTokenRecords = createServerFn({ method: "GET" }).handler(({ context }) => {
	authorizeOperation(context, "administerApiTokens")
	return listApiTokens(database)
})

export const issueApiTokenRecord = createServerFn({ method: "POST" })
	.validator(apiTokenIssuanceSchema)
	.handler(async ({ context, data }) => {
		const caller = authorizeOperation(context, "administerApiTokens")
		const issued = await issueApiToken(database, { ...data, level: data.level ?? "administer" })
		await recordAuditEvent(database, {
			...auditActorFromCaller(caller),
			action: "api_token_issued",
			targetIdentifier: issued.listing.id,
			detail: `${issued.listing.description} (${issued.listing.level})`,
		})
		return issued
	})

export const revokeApiTokenRecord = createServerFn({ method: "POST" })
	.validator(z.strictObject({ tokenId: z.uuid() }))
	.handler(async ({ context, data }) => {
		const caller = authorizeOperation(context, "administerApiTokens")
		await revokeApiToken(database, data.tokenId)
		await recordAuditEvent(database, {
			...auditActorFromCaller(caller),
			action: "api_token_revoked",
			targetIdentifier: data.tokenId,
		})
	})

export const listAuthorizedClientRecords = createServerFn({ method: "GET" }).handler(({ context }) => {
	authorizeOperation(context, "administerAuthorizationGrants")
	return listAuthorizedClients(database)
})

export const revokeAuthorizedClientRecord = createServerFn({ method: "POST" })
	.validator(z.strictObject({ grantId: z.uuid() }))
	.handler(async ({ context, data }) => {
		const caller = authorizeOperation(context, "administerAuthorizationGrants")
		await revokeAuthorizedClient(database, data.grantId)
		await recordAuditEvent(database, {
			...auditActorFromCaller(caller),
			action: "authorization_grant_revoked",
			targetIdentifier: data.grantId,
		})
	})

export const retrieveClientRegistrationWindow = createServerFn({ method: "GET" }).handler(({ context }) => {
	authorizeOperation(context, "administerAuthorizationGrants")
	return readClientRegistrationWindow(database)
})

export const openClientRegistrationWindowRecord = createServerFn({ method: "POST" }).handler(async ({ context }) => {
	const caller = authorizeOperation(context, "administerAuthorizationGrants")
	const window = await openClientRegistrationWindow(database)
	await recordAuditEvent(database, {
		...auditActorFromCaller(caller),
		action: "client_registration_window_opened",
		detail: window.openUntil?.toISOString() ?? null,
	})
	return window
})

export const closeClientRegistrationWindowRecord = createServerFn({ method: "POST" }).handler(async ({ context }) => {
	const caller = authorizeOperation(context, "administerAuthorizationGrants")
	const window = await closeClientRegistrationWindow(database)
	await recordAuditEvent(database, {
		...auditActorFromCaller(caller),
		action: "client_registration_window_closed",
	})
	return window
})

export const listAuditEventRecords = createServerFn({ method: "GET" }).handler(({ context }) => {
	authorizeOperation(context, "readAuditEvents")
	return listRecentAuditEvents(database)
})

export const retrieveReleaseStanding = createServerFn({ method: "GET" }).handler(({ context }) => {
	authorizeOperation(context, "readArchive")
	return readReleaseStanding(database, env.ARCHIVE_VERSION_RECORD)
})

export const submitReleaseMonitoring = createServerFn({ method: "POST" })
	.validator(z.strictObject({ enabled: z.boolean() }))
	.handler(async ({ context, data }) => {
		const caller = authorizeOperation(context, "administerReleaseMonitoring")
		await setReleaseMonitoring(database, data.enabled)
		await recordAuditEvent(database, {
			...auditActorFromCaller(caller),
			action: "release_monitoring_updated",
			detail: data.enabled ? "enabled" : "disabled",
		})
	})

export const retrieveFailedDocuments = createServerFn({ method: "GET" }).handler(({ context }) => {
	authorizeOperation(context, "readArchive")
	return listFailedDocuments(database)
})

export const retrieveFailedDocumentCount = createServerFn({ method: "GET" }).handler(({ context }) => {
	authorizeOperation(context, "readArchive")
	return countFailedDocuments(database)
})

const archiveEnvironment = () => ({ database, storage: env.DOCUMENT_STORAGE, searchIndex: env.SEARCH_INDEX })

export const submitDocumentRevision = createServerFn({ method: "POST" })
	.validator(documentRevisionSchema)
	.handler(({ context, data }) => {
		authorizeOperation(context, "reviseDocument")
		return reviseDocument(archiveEnvironment(), data)
	})

export const submitDocumentDeletion = createServerFn({ method: "POST" })
	.validator(z.strictObject({ documentId: z.uuid() }))
	.handler(async ({ context, data }) => {
		const caller = authorizeOperation(context, "deleteDocument")
		const outcome = await deleteDocument(archiveEnvironment(), data.documentId)
		if (outcome === "deleted") {
			await recordAuditEvent(database, {
				...auditActorFromCaller(caller),
				action: "document_trashed",
				targetIdentifier: data.documentId,
			})
		}
	})

export const listTrashedDocumentRecords = createServerFn({ method: "GET" }).handler(({ context }) => {
	authorizeOperation(context, "deleteDocument")
	return listTrashedDocuments(database)
})

export const restoreTrashedDocumentRecord = createServerFn({ method: "POST" })
	.validator(z.strictObject({ documentId: z.uuid() }))
	.handler(async ({ context, data }) => {
		const caller = authorizeOperation(context, "deleteDocument")
		const outcome = await restoreTrashedDocument(archiveEnvironment(), data.documentId)
		if (outcome === "restored") {
			await recordAuditEvent(database, {
				...auditActorFromCaller(caller),
				action: "document_restored",
				targetIdentifier: data.documentId,
			})
		}
	})

export const permanentlyDeleteTrashedDocumentRecord = createServerFn({ method: "POST" })
	.validator(z.strictObject({ documentId: z.uuid() }))
	.handler(async ({ context, data }) => {
		const caller = authorizeOperation(context, "deleteDocument")
		const outcome = await permanentlyDeleteDocument(archiveEnvironment(), data.documentId)
		if (outcome === "deleted") {
			await recordAuditEvent(database, {
				...auditActorFromCaller(caller),
				action: "document_permanently_deleted",
				targetIdentifier: data.documentId,
			})
		}
	})

export const submitDocumentIngestionRetry = createServerFn({ method: "POST" })
	.validator(z.strictObject({ documentId: z.uuid() }))
	.handler(({ context, data }) => {
		authorizeOperation(context, "retryDocumentIngestion")
		return retryDocumentIngestion(env, data.documentId)
	})

export const submitTaxonomyRename = createServerFn({ method: "POST" })
	.validator(taxonomyRenameSchema)
	.handler(({ context, data }) => {
		authorizeOperation(context, "renameTaxonomyRecord")
		return renameTaxonomyRecord(database, data)
	})

export const submitTaxonomyMerge = createServerFn({ method: "POST" })
	.validator(taxonomyMergeSchema)
	.handler(async ({ context, data }) => {
		const caller = authorizeOperation(context, "mergeTaxonomyRecords")
		const result = await mergeTaxonomyRecords(database, data)
		await recordAuditEvent(database, {
			...auditActorFromCaller(caller),
			action: "taxonomy_merged",
			targetIdentifier: data.targetRecordId,
			detail: `${data.kind}:${data.sourceRecordId}`,
		})
		return result
	})

export const submitTaxonomyDeletion = createServerFn({ method: "POST" })
	.validator(taxonomyRecordSchema)
	.handler(async ({ context, data }) => {
		const caller = authorizeOperation(context, "deleteTaxonomyRecord")
		await deleteTaxonomyRecord(database, data)
		await recordAuditEvent(database, {
			...auditActorFromCaller(caller),
			action: "taxonomy_deleted",
			targetIdentifier: data.recordId,
			detail: data.kind,
		})
	})
