import { applyD1Migrations, createExecutionContext, env, reset } from "cloudflare:test"
import { eq, isNull } from "drizzle-orm"
import { expect, inject, test, vi } from "vitest"
import { connectToArchiveChanges } from "../archive/archive_changes"
import { issueApiToken } from "../authentication/api_tokens"
import { connectDatabase } from "../database/client"
import { apiTokens, documents } from "../database/schema"
import { createRequestDispatcher } from "../request_dispatch"

const archivedDocument = "4d1f0c9e-2a6b-4c3e-9a51-0b7f6e2d8c11"
const ingestingDocument = "7c8d9e0f-1a2b-4c3d-9e4f-5a6b7c8d9e0f"
const UNKNOWN_DOCUMENT_ID = "00000000-0000-4000-8000-000000000000"

const context = createExecutionContext()
const dispatchWithAccess = createRequestDispatcher(() => new Response("archive application"), false)
const environment = {
	...env,
	ACCESS_TEAM_DOMAIN: "archive-test.cloudflareaccess.com",
	ACCESS_AUD: "4714c1358e65fe4b408ad6d432a5f878f08194bdb4752441fd56faefa9b2b6f2",
}

function send(method: string, path: string, token: string) {
	return dispatchWithAccess(
		new Request(`https://archive.test${path}`, { method, headers: { Authorization: `Bearer ${token}` } }),
		environment,
		context,
	)
}

async function problemOf(response: Response) {
	const { status, detail } = await response.json<{ status: number; detail: string }>()
	return { status, detail }
}

async function openBrowserSocket() {
	const response = await connectToArchiveChanges(
		env,
		new Request("https://archive.test/api/archive_changes", { headers: { Upgrade: "websocket" } }),
	)
	const socket = response.webSocket
	if (socket === null) throw new Error(`The coordinator answered ${response.status} instead of a WebSocket`)
	socket.accept()
	const messages: Array<unknown> = []
	socket.addEventListener("message", (event) => {
		messages.push(event.data)
	})
	return { socket, messages }
}

test("an app token deletes a settled document, which the status route and the journal then report gone and open browsers hear of, while a lower, a restricted, an unknown, and an ingesting request delete nothing", async () => {
	await reset()
	await applyD1Migrations(env.DATABASE, inject("databaseMigrations"))
	const database = connectDatabase(env.DATABASE)
	await database.insert(documents).values([
		{
			id: archivedDocument,
			storageObjectKey: `documents/${archivedDocument}/original.pdf`,
			mimeType: "application/pdf",
			byteSize: 18,
			status: "archived",
		},
		{
			id: ingestingDocument,
			storageObjectKey: `documents/${ingestingDocument}/original.pdf`,
			mimeType: "application/pdf",
			byteSize: 18,
			status: "processing",
		},
	])
	await env.DOCUMENT_STORAGE.put(`documents/${archivedDocument}/original.pdf`, "%PDF-1.7 statement")
	const appToken = (await issueApiToken(database, { description: "Schublade app", level: "administer" })).token
	const readToken = (await issueApiToken(database, { description: "Older app", level: "read" })).token
	const restricted = await issueApiToken(database, { description: "Tax adviser", level: "administer" })
	await database
		.update(apiTokens)
		.set({ authorizationScope: { level: "administer", allowedCategories: [] } })
		.where(eq(apiTokens.id, restricted.listing.id))
	const browser = await openBrowserSocket()
	const documentPath = `/api/v1/documents/${archivedDocument}`

	const belowLevel = await problemOf(await send("DELETE", documentPath, readToken))
	const restrictedScope = await problemOf(await send("DELETE", documentPath, restricted.token))
	const unknown = await problemOf(await send("DELETE", `/api/v1/documents/${UNKNOWN_DOCUMENT_ID}`, appToken))
	const ingesting = await problemOf(await send("DELETE", `/api/v1/documents/${ingestingDocument}`, appToken))
	const deletion = await send("DELETE", documentPath, appToken)
	const deletionAnswer = { status: deletion.status, body: await deletion.text() }
	const status = await problemOf(await send("GET", documentPath, appToken))
	const page = await (
		await send("GET", "/api/v1/changes", appToken)
	).json<{
		changes: Array<{ record: string; id: string; change: string }>
	}>()

	expect({
		belowLevel,
		restrictedScope,
		unknown,
		ingesting,
		deletion: deletionAnswer,
		status,
		journal: page.changes.filter(({ id }) => id === archivedDocument),
		storedObjects: (await env.DOCUMENT_STORAGE.list({ prefix: `documents/${archivedDocument}/` })).objects.length,
		remainingDocuments: (
			await database.select({ id: documents.id }).from(documents).where(isNull(documents.deletedAt))
		).map(({ id }) => id),
	}).toEqual({
		belowLevel: { status: 403, detail: "The API token does not permit deleting documents" },
		restrictedScope: {
			status: 403,
			detail: "This API token is restricted to a part of the archive. Deleting documents needs an unrestricted token.",
		},
		unknown: { status: 404, detail: `No document has the identifier ${UNKNOWN_DOCUMENT_ID}` },
		ingesting: {
			status: 409,
			detail: `Document ${ingestingDocument} is still being ingested, so it cannot be deleted yet`,
		},
		deletion: { status: 204, body: "" },
		status: { status: 404, detail: `No document has the identifier ${archivedDocument}` },
		journal: [{ record: "document", id: archivedDocument, change: "removal" }],
		storedObjects: 1,
		remainingDocuments: [ingestingDocument],
	})
	await vi.waitFor(() => expect(browser.messages).toEqual(["archive_changed"]))
	browser.socket.close()
})
