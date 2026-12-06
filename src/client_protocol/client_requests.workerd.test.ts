import { applyD1Migrations, createExecutionContext, env, reset } from "cloudflare:test"
import { eq } from "drizzle-orm"
import { beforeAll, expect, inject, test } from "vitest"
import authorizationFixture from "../../test_fixtures/client_protocol/authorization.json"
import changesPageFixture from "../../test_fixtures/client_protocol/changes_page.json"
import { deleteDocument } from "../archive/document_revision"
import { deleteTaxonomyRecord } from "../archive/taxonomy_maintenance"
import { issueApiToken } from "../authentication/api_tokens"
import { connectDatabase } from "../database/client"
import {
	apiTokens,
	categories,
	changeJournalIdentity,
	documentTags,
	documents,
	extractedFields,
	householdMembers,
	senders,
	tags,
} from "../database/schema"
import { contentObjectKey, submittedThumbnailObjectKey } from "../ingestion/source_file"
import { checkReleasesOnSchedule, setReleaseMonitoring } from "../release_monitoring/release_monitoring"
import { createRequestDispatcher } from "../request_dispatch"
import type { AuthorizationScope } from "../authorization/caller_authorization"

// The identifiers, names, and times of test_fixtures/client_protocol/, which the native client parses too.
const JOURNAL_IDENTIFIER = "fc26a0aaf01faa9625397c1e4322b36c"
const mira = "50617283-94a5-4fb6-90c7-18293a4b5c6d"
const stadtwerke = "3e4f5061-7283-4d94-bea5-f60718293a4b"
const formerSender = "2d3e4f50-6172-4839-a4b5-c6d7e8f90a1b"
const invoice = "0b1c2d3e-4f50-4a61-8b72-c3d4e5f60718"
const electricity = "4f506172-8394-4ea5-8fb6-0718293a4b5c"
const taxYear = "6a7b8c9d-0e1f-4a2b-8c3d-4e5f60718293"
const statement = "4d1f0c9e-2a6b-4c3e-9a51-0b7f6e2d8c11"
const statementSha256 = "a3f1c2d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90"
const note = "7c8d9e0f-1a2b-4c3d-9e4f-5a6b7c8d9e0f"
const deletedDocument = "61728394-a5b6-4c7d-8e9f-0a1b2c3d4e5f"
const lostOriginal = "8d9e0f1a-2b3c-4d4e-8f5a-6b7c8d9e0f1a"
const lostOriginalSha256 = "c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8"
const storedMail = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d"
const deletedTag = "5f607182-93a4-4b5c-8d6e-7f8091a2b3c4"
const UNKNOWN_DOCUMENT_ID = "00000000-0000-4000-8000-000000000000"

const context = createExecutionContext()
const dispatchWithAccess = createRequestDispatcher(() => new Response("archive application"), false)
const environment = {
	...env,
	ACCESS_TEAM_DOMAIN: "archive-test.cloudflareaccess.com",
	ACCESS_AUD: "4714c1358e65fe4b408ad6d432a5f878f08194bdb4752441fd56faefa9b2b6f2",
	ARCHIVE_VERSION_RECORD: "commit 164e08f3a9c2d7b1e5f04a6c8d2b9e7f1a3c5d08 release archive-4",
}
const database = connectDatabase(env.DATABASE)
const tokens = { unrestricted: "", invoicesOnly: "", fourLists: "" }

/** Issues a token and gives it the scope, as no member can yet in Settings. */
async function issueScopedToken(description: string, authorizationScope: AuthorizationScope) {
	const { token, listing } = await issueApiToken(database, { description, level: "ingest" })
	await database.update(apiTokens).set({ authorizationScope }).where(eq(apiTokens.id, listing.id))
	return token
}

/**
 * One archive for every test of the file: none of them writes a record the journal follows. The
 * journal had issued 27 numbers when the client read its last page, so the page that follows
 * holds the entries 28 to 38. The stored email arrived before that page. R2 holds no original of
 * the document in recognition, as after a lost file.
 */
beforeAll(async () => {
	await reset()
	await applyD1Migrations(env.DATABASE, inject("databaseMigrations"))
	await database.update(changeJournalIdentity).set({ journalIdentifier: JOURNAL_IDENTIFIER })
	await database.insert(householdMembers).values({ id: mira, displayName: "Mira Wiśniewska", addresseeNames: [] })
	await database.insert(senders).values([
		{ id: stadtwerke, name: "Stadtwerke Talbrück GmbH", normalizedName: "stadtwerke talbruck gmbh" },
		{ id: formerSender, name: "Kabelnetz Talbrück", normalizedName: "kabelnetz talbruck" },
	])
	await database.insert(categories).values({
		id: invoice,
		name: "Invoice",
		normalizedName: "invoice",
		expectedFields: ["amount", "currency", "due_date", "iban", "invoice_number"],
	})
	await database.insert(tags).values([
		{ id: electricity, name: "strom", normalizedName: "strom" },
		{ id: taxYear, name: "steuer 2026", normalizedName: "steuer 2026", colorHex: "#2f6fde" },
	])
	await database.insert(documents).values([
		{
			id: deletedDocument,
			storageObjectKey: `documents/${deletedDocument}/original.pdf`,
			mimeType: "application/pdf",
			byteSize: 1024,
			status: "archived",
		},
		{
			id: storedMail,
			storageObjectKey: `documents/${storedMail}/original.eml`,
			mimeType: "message/rfc822",
			byteSize: 16,
			status: "awaiting_rendering",
		},
	])
	await env.DATABASE.prepare("UPDATE sqlite_sequence SET seq = 27 WHERE name = 'change_journal'").run()

	await database.insert(documents).values([
		{
			id: statement,
			title: "Stadtwerke Talbrück Electricity Annual Statement 2025-2026",
			documentDate: "2026-09-22",
			senderId: stadtwerke,
			categoryId: invoice,
			summary: "Annual electricity statement with an additional payment of 72.09 euros.",
			storageObjectKey: `documents/${statement}/original.pdf`,
			mimeType: "application/pdf",
			byteSize: 184233,
			originalSha256: statementSha256,
			pageCount: 1,
			status: "archived",
			createdAt: new Date("2026-09-23T08:14:02Z"),
		},
	])
	await database.insert(documentTags).values([
		{ documentId: statement, tagId: electricity },
		{ documentId: statement, tagId: taxYear },
	])
	await database.insert(extractedFields).values([
		{ documentId: statement, fieldKey: "amount", fieldType: "number", valueNumber: 72.09, confidenceScore: 0.94 },
		{ documentId: statement, fieldKey: "currency", fieldType: "text", valueText: "EUR", confidenceScore: 0.99 },
		{ documentId: statement, fieldKey: "due_date", fieldType: "date", valueText: "2026-10-06" },
	])
	await database.insert(documents).values({
		id: note,
		title: "Handwritten Note on the Bicycle Repair",
		personMemberId: mira,
		summary: "A handwritten note that lists the parts replaced on a bicycle.",
		storageObjectKey: `documents/${note}/original.jpg`,
		mimeType: "image/jpeg",
		byteSize: 2381954,
		originalSha256: "5b6c7d8e9fa0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6",
		pageCount: 1,
		status: "archived",
		createdAt: new Date("2026-10-02T17:41:30Z"),
	})
	await database.insert(documents).values({
		id: lostOriginal,
		storageObjectKey: `documents/${lostOriginal}/original.pdf`,
		mimeType: "application/pdf",
		byteSize: 912004,
		originalSha256: lostOriginalSha256,
		pageCount: 3,
		status: "recognizing_text",
		createdAt: new Date("2026-10-04T06:03:11Z"),
	})
	await database.insert(documents).values({
		id: "9e0f1a2b-3c4d-4e5f-9a6b-7c8d9e0f1a2b",
		storageObjectKey: "documents/9e0f1a2b-3c4d-4e5f-9a6b-7c8d9e0f1a2b/original.png",
		mimeType: "image/png",
		byteSize: 48213,
		status: "failed",
		failureReason: "unreadable_page",
		createdAt: new Date("2026-08-30T21:19:47Z"),
	})
	await deleteTaxonomyRecord(database, { kind: "sender", recordId: formerSender })
	await deleteDocument({ database, storage: env.DOCUMENT_STORAGE }, deletedDocument)

	await env.DOCUMENT_STORAGE.put(`documents/${statement}/original.pdf`, "%PDF-1.7 statement", {
		httpMetadata: { contentType: "application/pdf" },
	})
	await env.DOCUMENT_STORAGE.put(contentObjectKey(statement), "# Annual statement", {
		httpMetadata: { contentType: "text/markdown; charset=utf-8" },
	})
	await env.DOCUMENT_STORAGE.put(submittedThumbnailObjectKey(statement), "thumbnail", {
		httpMetadata: { contentType: "image/jpeg" },
	})
	await env.DOCUMENT_STORAGE.put(`documents/${note}/original.jpg`, "note", {
		httpMetadata: { contentType: "image/jpeg" },
	})
	await env.DOCUMENT_STORAGE.put(contentObjectKey(note), "# Note", {
		httpMetadata: { contentType: "text/markdown; charset=utf-8" },
	})
	await setReleaseMonitoring(database, true)
	await checkReleasesOnSchedule(database, new Date("2026-12-04T09:00:00Z"), () =>
		Promise.resolve(
			Response.json({
				releases: [
					{
						number: 5,
						published_at: "2026-12-03T10:15:00Z",
						changes_url: "https://github.com/SzymonNastaly/schublade/compare/archive-4...archive-5",
					},
				],
			}),
		),
	)
	tokens.unrestricted = (await issueApiToken(database, { description: "MacBook of Jonas", level: "read" })).token
	tokens.invoicesOnly = await issueScopedToken("Tax adviser", { level: "read", allowedCategories: [invoice] })
	tokens.fourLists = await issueScopedToken("Auditor", {
		level: "read",
		allowedCategories: [invoice],
		allowedTags: [taxYear, electricity, taxYear],
		deniedTags: [deletedTag],
		allowedSenders: [stadtwerke],
	})
})

function send(path: string, init: { token?: string; method?: string; headers?: Record<string, string> } = {}) {
	const authorization: Record<string, string> =
		init.token === undefined ? {} : { Authorization: `Bearer ${init.token}` }
	return dispatchWithAccess(
		new Request(`https://archive.test${path}`, {
			method: init.method ?? "GET",
			headers: { ...authorization, ...init.headers },
		}),
		environment,
		context,
	)
}

async function answer(response: Response) {
	const body = new TextDecoder().decode(await response.arrayBuffer())
	return { status: response.status, contentType: response.headers.get("Content-Type"), body }
}

/** The protocol promises no order of the entries, so a page is compared as a map keyed by record. */
function keyedByRecord({ changes, ...page }: { changes: Array<{ record: string; id: string }> }) {
	return { ...page, changes: Object.fromEntries(changes.map((change) => [`${change.record} ${change.id}`, change])) }
}

test("the authorization and a page of changes equal the wire fixtures that the native client parses", async () => {
	const authorization = await send("/api/v1/authorization", { token: tokens.unrestricted })
	const changes = await send(`/api/v1/changes?after=${JOURNAL_IDENTIFIER}.27`, { token: tokens.unrestricted })

	expect({
		authorization: await authorization.json(),
		changes: keyedByRecord(await changes.json<Parameters<typeof keyedByRecord>[0]>()),
	}).toEqual({
		authorization: authorizationFixture,
		changes: keyedByRecord(changesPageFixture),
	})
})

test("a restricted token reads only what its scope admits through the changes and the representations, and no changes once a tag it excludes is gone", async () => {
	const changes = await send("/api/v1/changes", { token: tokens.invoicesOnly })
	const page = await changes.json<{ changes: Array<{ record: string; id: string; change: string }> }>()
	const representations = ["original", "text", "thumbnail"]
	const outsideScope = await Promise.all(
		representations.map((name) => send(`/api/v1/documents/${note}/${name}`, { token: tokens.invoicesOnly })),
	)
	const insideScope = await send(`/api/v1/documents/${statement}/text`, { token: tokens.invoicesOnly })
	const authorization = await send("/api/v1/authorization", { token: tokens.fourLists })
	const excludedTagGone = await send("/api/v1/changes", { token: tokens.fourLists })

	expect({
		upserts: page.changes.flatMap(({ record, id, change }) => (change === "upsert" ? [`${record} ${id}`] : [])).sort(),
		outsideScope: await Promise.all(outsideScope.map(answer)),
		insideScope: await answer(insideScope),
		authorization: (await authorization.json<{ token: unknown }>()).token,
		excludedTagGone: await answer(excludedTagGone),
	}).toEqual({
		upserts: [
			`category ${invoice}`,
			`document ${statement}`,
			`sender ${stadtwerke}`,
			`tag ${electricity}`,
			`tag ${taxYear}`,
		],
		outsideScope: representations.map(() => ({
			status: 404,
			contentType: "application/problem+json",
			body: `{"type":"about:blank","title":"Not Found","status":404,"detail":"No document has the identifier ${note}"}`,
		})),
		insideScope: { status: 200, contentType: "text/markdown; charset=utf-8", body: "# Annual statement" },
		// The SHA-256 of the four lists as JSON, each deduplicated and sorted, which differs from the
		// digest 6cd8cec7… that authorization.json holds for a token without a list.
		authorization: {
			description: "Auditor",
			permission_level: "read",
			restricted: true,
			scope_digest: "33044b764227ec4dbd26a8acbef3c7e39de8ef0e6e55ffa09452f39c0edc64c5",
		},
		excludedTagGone: {
			status: 403,
			contentType: "application/problem+json",
			body: '{"type":"about:blank","title":"Forbidden","status":403,"detail":"A tag this token excludes no longer exists. Issue a new token."}',
		},
	})
})

test("an original answers 304 to its SHA-256 only while R2 holds the file, the text answers 304 to R2's entity tag, no other precondition empties an answer, and an email not yet printed answers 409", async () => {
	const reader = { token: tokens.unrestricted }
	const original = await send(`/api/v1/documents/${statement}/original`, reader)
	const revalidated = await send(`/api/v1/documents/${statement}/original`, {
		...reader,
		headers: { "If-None-Match": `"${statementSha256}"` },
	})
	const anyTag = await send(`/api/v1/documents/${statement}/original`, { ...reader, headers: { "If-None-Match": "*" } })
	const text = await send(`/api/v1/documents/${statement}/text`, reader)
	const textTag = text.headers.get("ETag") ?? ""
	const textRevalidated = await send(`/api/v1/documents/${statement}/text`, {
		...reader,
		headers: { "If-None-Match": textTag },
	})
	const failedPrecondition = await send(`/api/v1/documents/${statement}/text`, {
		...reader,
		headers: { "If-Match": '"another"' },
	})
	const lostFile = await Promise.all(
		[`"${lostOriginalSha256}"`, "*"].map((named) =>
			send(`/api/v1/documents/${lostOriginal}/original`, { ...reader, headers: { "If-None-Match": named } }),
		),
	)
	const unknown = await send(`/api/v1/documents/${UNKNOWN_DOCUMENT_ID}/original`, reader)
	const unprintedMail = await send(`/api/v1/documents/${storedMail}/original`, reader)

	const lostFileAnswer = {
		status: 404,
		contentType: "application/problem+json",
		body: '{"type":"about:blank","title":"Not Found","status":404,"detail":"The original of this document is not stored"}',
	}
	expect({
		original: { ...(await answer(original)), headers: Object.fromEntries(original.headers) },
		revalidated: { ...(await answer(revalidated)), etag: revalidated.headers.get("ETag") },
		anyTag: await answer(anyTag),
		textTagIsR2s: textTag.startsWith('"') && textTag !== `"${statementSha256}"`,
		textRevalidated: { ...(await answer(textRevalidated)), etag: textRevalidated.headers.get("ETag") },
		failedPrecondition: await answer(failedPrecondition),
		lostFile: await Promise.all(lostFile.map(answer)),
		unknown: (await answer(unknown)).status,
		unprintedMail: await answer(unprintedMail),
	}).toEqual({
		original: {
			status: 200,
			contentType: "application/pdf",
			body: "%PDF-1.7 statement",
			headers: {
				"cache-control": "no-store",
				"content-disposition": "inline",
				"content-length": "18",
				"content-security-policy": "sandbox",
				"content-type": "application/pdf",
				"cross-origin-opener-policy": "same-origin",
				"cross-origin-resource-policy": "same-origin",
				etag: `"${statementSha256}"`,
				"referrer-policy": "no-referrer",
				"strict-transport-security": "max-age=31536000; includeSubDomains",
				"x-content-type-options": "nosniff",
				"x-frame-options": "DENY",
			},
		},
		revalidated: { status: 304, contentType: null, body: "", etag: `"${statementSha256}"` },
		anyTag: { status: 200, contentType: "application/pdf", body: "%PDF-1.7 statement" },
		textTagIsR2s: true,
		textRevalidated: { status: 304, contentType: null, body: "", etag: textTag },
		failedPrecondition: { status: 200, contentType: "text/markdown; charset=utf-8", body: "# Annual statement" },
		lostFile: [lostFileAnswer, lostFileAnswer],
		unknown: 404,
		unprintedMail: {
			status: 409,
			contentType: "application/problem+json",
			body: '{"type":"about:blank","title":"Conflict","status":409,"detail":"The archive has not printed this email as a PDF yet. Request the original again later."}',
		},
	})
})

test("a cursor that does not parse and an undefined parameter answer 400, and a cursor of another journal or beyond the end answers 410", async () => {
	const changes = (query: string) => send(`/api/v1/changes?${query}`, { token: tokens.unrestricted })
	const problemOf = async (response: Response) => {
		const { status, detail } = await response.json<{ status: number; detail: string }>()
		return { status, detail }
	}

	expect({
		unparsable: await problemOf(await changes(`after=${JOURNAL_IDENTIFIER}.027`)),
		repeated: await problemOf(await changes(`after=${JOURNAL_IDENTIFIER}.27&after=${JOURNAL_IDENTIFIER}.28`)),
		undefinedParameter: await problemOf(await changes(`after=${JOURNAL_IDENTIFIER}.27&limit=10`)),
		anotherJournal: await problemOf(await changes("after=0123456789abcdef0123456789abcdef.27")),
		beyondTheEnd: await problemOf(await changes(`after=${JOURNAL_IDENTIFIER}.39`)),
	}).toEqual({
		unparsable: {
			status: 400,
			detail: "The cursor is not one this archive answered. Send the cursor of the last page as it came.",
		},
		repeated: {
			status: 400,
			detail: "The cursor is not one this archive answered. Send the cursor of the last page as it came.",
		},
		undefinedParameter: { status: 400, detail: "The journal takes only the parameter after, not limit" },
		anotherJournal: { status: 410, detail: "This archive holds no such position. Read the journal from the start." },
		beyondTheEnd: { status: 410, detail: "This archive holds no such position. Read the journal from the start." },
	})
})
