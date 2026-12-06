import * as reactStart from "@tanstack/react-start"
import { applyD1Migrations, env, reset } from "cloudflare:test"
import { expect, inject, test, vi } from "vitest"
import { createInMemorySearchIndex } from "../search/in_memory_search_index"
import type { AsyncLocalStorage } from "node:async_hooks"
import type { Caller, PermissionLevel } from "../authorization/caller_authorization"

// The TanStack Start compiler passes each handler as the client stub and as the server function.
// Vitest runs without that compiler, so the factory passes the handler as both. vi.mock would
// call AsyncLocalStorage.disable(), which workerd lacks, so the factory is spied on instead.
const createServerFn = reactStart.createServerFn
const compiled = <TBuilder extends object>(builder: TBuilder): TBuilder =>
	new Proxy(builder, {
		get: (target, property, receiver) => {
			const member: unknown = Reflect.get(target, property, receiver)
			if (typeof member !== "function") return member
			if (property === "handler") return (handler: unknown) => member.call(target, handler, handler)
			if (property === "validator") return (validator: unknown) => compiled(member.call(target, validator) as object)
			return member
		},
	})
vi.spyOn(reactStart, "createServerFn").mockImplementation((...parameters) => compiled(createServerFn(...parameters)))
const {
	closeClientRegistrationWindowRecord,
	issueApiTokenRecord,
	listAuditEventRecords,
	listAuthorizedClientRecords,
	listTrashedDocumentRecords,
	openClientRegistrationWindowRecord,
	permanentlyDeleteTrashedDocumentRecord,
	restoreTrashedDocumentRecord,
	retrieveClientRegistrationWindow,
	retrieveDocument,
	retrieveDocumentStatuses,
	retrieveFailedDocumentCount,
	retrieveFailedDocuments,
	retrieveReleaseStanding,
	revokeAuthorizedClientRecord,
	submitDocumentDeletion,
	submitDocumentIngestionRetry,
	submitDocumentRevision,
	submitReleaseMonitoring,
	submitTaxonomyDeletion,
	submitTaxonomyMerge,
	submitTaxonomyRename,
} = await import("./server_functions")

interface ServerFunction {
	__executeServer: (options: { data: unknown; method: string }) => Promise<{ result?: unknown; error?: unknown }>
}

/**
 * Runs a server function as TanStack Start runs one for a request: inside the start context,
 * with the context the Worker entry passed to the request handler, through the validator and
 * the handler.
 */
async function call(serverFunction: unknown, caller: Caller | undefined, data?: unknown) {
	const startStorage = (globalThis as unknown as Record<symbol, AsyncLocalStorage<unknown>>)[
		Symbol.for("tanstack-start:start-storage-context")
	]
	if (startStorage === undefined) throw new Error("TanStack Start did not create its start context storage")
	const outcome = await startStorage.run(
		{
			request: new Request("http://localhost/_serverFn"),
			executedRequestMiddlewares: new Set(),
			handlerType: "serverFn",
			contextAfterGlobalMiddlewares: caller === undefined ? {} : { caller },
		},
		() => (serverFunction as ServerFunction).__executeServer({ data, method: "POST" }),
	)
	return outcome.error instanceof Error ? outcome.error.message : outcome.result
}

const token = (level: PermissionLevel): Caller => ({ kind: "api_token", tokenId: `${level}-token`, scope: { level } })

const documentId = "9c1e5a37-2b4d-4f86-a0c3-7e5d9b1f2a64"
const recordId = "3b7f1d95-6e2a-4c48-8d07-1a9e5c3b7f20"

test("each server function of the failed documents and the document page refuses a caller below its level and admits one at it", async () => {
	await reset()
	await applyD1Migrations(env.DATABASE, inject("databaseMigrations"))
	Object.assign(env, { SEARCH_INDEX: createInMemorySearchIndex().searchIndex })
	const record = { kind: "sender", recordId }
	const cases = {
		retrieveFailedDocuments: [retrieveFailedDocuments, token("ingest"), token("read"), undefined],
		retrieveFailedDocumentCount: [retrieveFailedDocumentCount, token("ingest"), token("read"), undefined],
		retrieveDocument: [retrieveDocument, token("ingest"), token("read"), { documentId }],
		retrieveDocumentStatuses: [retrieveDocumentStatuses, token("ingest"), token("read"), { documentIds: [documentId] }],
		retrieveReleaseStanding: [retrieveReleaseStanding, token("ingest"), token("read"), undefined],
		submitDocumentRevision: [submitDocumentRevision, token("read"), token("modify"), { documentId }],
		submitDocumentIngestionRetry: [submitDocumentIngestionRetry, token("read"), token("modify"), { documentId }],
		submitTaxonomyRename: [submitTaxonomyRename, token("read"), token("modify"), { ...record, name: "Werkhof" }],
		submitTaxonomyMerge: [
			submitTaxonomyMerge,
			token("modify"),
			token("administer"),
			{ kind: "sender", sourceRecordId: documentId, targetRecordId: recordId },
		],
		submitDocumentDeletion: [submitDocumentDeletion, token("modify"), token("administer"), { documentId }],
		listTrashedDocumentRecords: [listTrashedDocumentRecords, token("modify"), token("administer"), undefined],
		restoreTrashedDocumentRecord: [restoreTrashedDocumentRecord, token("modify"), token("administer"), { documentId }],
		permanentlyDeleteTrashedDocumentRecord: [
			permanentlyDeleteTrashedDocumentRecord,
			token("modify"),
			token("administer"),
			{ documentId },
		],
		submitTaxonomyDeletion: [submitTaxonomyDeletion, token("modify"), { kind: "member_session" }, record],
		listAuthorizedClientRecords: [listAuthorizedClientRecords, token("modify"), { kind: "member_session" }, undefined],
		revokeAuthorizedClientRecord: [
			revokeAuthorizedClientRecord,
			token("modify"),
			{ kind: "member_session" },
			{ grantId: recordId },
		],
		retrieveClientRegistrationWindow: [
			retrieveClientRegistrationWindow,
			token("modify"),
			{ kind: "member_session" },
			undefined,
		],
		openClientRegistrationWindowRecord: [
			openClientRegistrationWindowRecord,
			token("modify"),
			{ kind: "member_session" },
			undefined,
		],
		closeClientRegistrationWindowRecord: [
			closeClientRegistrationWindowRecord,
			token("modify"),
			{ kind: "member_session" },
			undefined,
		],
		listAuditEventRecords: [listAuditEventRecords, token("modify"), { kind: "member_session" }, undefined],
		submitReleaseMonitoring: [submitReleaseMonitoring, token("modify"), { kind: "member_session" }, { enabled: false }],
	} as const

	const outcomes: Record<string, { below: unknown; at: unknown }> = {}
	for (const [name, [serverFunction, belowLevel, atLevel, data]] of Object.entries(cases)) {
		outcomes[name] = {
			below: await call(serverFunction, belowLevel, data),
			at: await call(serverFunction, atLevel, data),
		}
	}

	expect(outcomes).toEqual({
		retrieveFailedDocuments: { below: "This action requires the read permission", at: [] },
		retrieveFailedDocumentCount: { below: "This action requires the read permission", at: 0 },
		retrieveDocument: { below: "This action requires the read permission", at: null },
		retrieveDocumentStatuses: { below: "This action requires the read permission", at: [] },
		retrieveReleaseStanding: {
			below: "This action requires the read permission",
			at: {
				running: undefined,
				monitoring: { kind: "disabled" },
				available: undefined,
			},
		},
		submitDocumentRevision: {
			below: "This action requires the modify permission",
			at: `Document ${documentId} does not exist`,
		},
		submitDocumentIngestionRetry: {
			below: "This action requires the modify permission",
			at: `Document ${documentId} has not failed, so it cannot be retried`,
		},
		submitTaxonomyRename: {
			below: "This action requires the modify permission",
			at: `The sender ${recordId} does not exist`,
		},
		submitTaxonomyMerge: {
			below: "This action requires the administer permission",
			at: `The sender ${recordId} to merge into does not exist`,
		},
		submitDocumentDeletion: { below: "This action requires the administer permission", at: undefined },
		listTrashedDocumentRecords: { below: "This action requires the administer permission", at: [] },
		restoreTrashedDocumentRecord: { below: "This action requires the administer permission", at: undefined },
		permanentlyDeleteTrashedDocumentRecord: { below: "This action requires the administer permission", at: undefined },
		submitTaxonomyDeletion: { below: "This action requires the administer permission", at: undefined },
		listAuthorizedClientRecords: { below: "This action requires the administer permission", at: [] },
		revokeAuthorizedClientRecord: { below: "This action requires the administer permission", at: undefined },
		retrieveClientRegistrationWindow: {
			below: "This action requires the administer permission",
			at: { open: false, openUntil: null },
		},
		openClientRegistrationWindowRecord: {
			below: "This action requires the administer permission",
			at: { open: true, openUntil: expect.any(Date) },
		},
		closeClientRegistrationWindowRecord: {
			below: "This action requires the administer permission",
			at: { open: false, openUntil: null },
		},
		listAuditEventRecords: {
			below: "This action requires the administer permission",
			at: expect.arrayContaining([
				expect.objectContaining({ action: "client_registration_window_closed" }),
				expect.objectContaining({ action: "client_registration_window_opened" }),
			]),
		},
		submitReleaseMonitoring: { below: "This action requires the administer permission", at: undefined },
	})
})

test("Settings issues read or administer app tokens with optional expiry, and nothing that only adds", async () => {
	await reset()
	await applyD1Migrations(env.DATABASE, inject("databaseMigrations"))
	const member: Caller = { kind: "member_session" }

	const administerIssued = (await call(issueApiTokenRecord, member, { description: "Schublade on Jonas's Mac" })) as {
		listing: { description: string; level: PermissionLevel; expiresAt: Date | null }
	}
	const readIssued = (await call(issueApiTokenRecord, member, {
		description: "Schublade on Jonas's iPhone",
		level: "read",
		expiresInDays: 90,
	})) as {
		listing: { description: string; level: PermissionLevel; expiresAt: Date | null }
	}
	const refused = await call(issueApiTokenRecord, member, { description: "Network scanner", level: "ingest" })

	expect(administerIssued.listing).toMatchObject({
		description: "Schublade on Jonas's Mac",
		level: "administer",
		expiresAt: null,
	})
	expect(readIssued.listing).toMatchObject({
		description: "Schublade on Jonas's iPhone",
		level: "read",
	})
	expect(readIssued.listing.expiresAt).toBeInstanceOf(Date)
	expect(refused).toContain("Invalid option")
})
