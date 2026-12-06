import { createServerFn } from "@tanstack/react-start"
import { env } from "cloudflare:workers"
import { z } from "zod"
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
	.handler(({ context, data }) => {
		authorizeOperation(context, "administerApiTokens")
		return issueApiToken(database, { ...data, level: data.level ?? "administer" })
	})

export const revokeApiTokenRecord = createServerFn({ method: "POST" })
	.validator(z.strictObject({ tokenId: z.uuid() }))
	.handler(({ context, data }) => {
		authorizeOperation(context, "administerApiTokens")
		return revokeApiToken(database, data.tokenId)
	})

export const listAuthorizedClientRecords = createServerFn({ method: "GET" }).handler(({ context }) => {
	authorizeOperation(context, "administerAuthorizationGrants")
	return listAuthorizedClients(database)
})

export const revokeAuthorizedClientRecord = createServerFn({ method: "POST" })
	.validator(z.strictObject({ grantId: z.uuid() }))
	.handler(({ context, data }) => {
		authorizeOperation(context, "administerAuthorizationGrants")
		return revokeAuthorizedClient(database, data.grantId)
	})

export const retrieveReleaseStanding = createServerFn({ method: "GET" }).handler(({ context }) => {
	authorizeOperation(context, "readArchive")
	return readReleaseStanding(database, env.ARCHIVE_VERSION_RECORD)
})

export const submitReleaseMonitoring = createServerFn({ method: "POST" })
	.validator(z.strictObject({ enabled: z.boolean() }))
	.handler(({ context, data }) => {
		authorizeOperation(context, "administerReleaseMonitoring")
		return setReleaseMonitoring(database, data.enabled)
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
		authorizeOperation(context, "deleteDocument")
		await deleteDocument(archiveEnvironment(), data.documentId)
	})

export const listTrashedDocumentRecords = createServerFn({ method: "GET" }).handler(({ context }) => {
	authorizeOperation(context, "deleteDocument")
	return listTrashedDocuments(database)
})

export const restoreTrashedDocumentRecord = createServerFn({ method: "POST" })
	.validator(z.strictObject({ documentId: z.uuid() }))
	.handler(async ({ context, data }) => {
		authorizeOperation(context, "deleteDocument")
		await restoreTrashedDocument(archiveEnvironment(), data.documentId)
	})

export const permanentlyDeleteTrashedDocumentRecord = createServerFn({ method: "POST" })
	.validator(z.strictObject({ documentId: z.uuid() }))
	.handler(async ({ context, data }) => {
		authorizeOperation(context, "deleteDocument")
		await permanentlyDeleteDocument(archiveEnvironment(), data.documentId)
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
	.handler(({ context, data }) => {
		authorizeOperation(context, "mergeTaxonomyRecords")
		return mergeTaxonomyRecords(database, data)
	})

export const submitTaxonomyDeletion = createServerFn({ method: "POST" })
	.validator(taxonomyRecordSchema)
	.handler(({ context, data }) => {
		authorizeOperation(context, "deleteTaxonomyRecord")
		return deleteTaxonomyRecord(database, data)
	})
