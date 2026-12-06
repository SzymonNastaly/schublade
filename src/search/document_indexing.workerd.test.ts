import { applyD1Migrations, env, reset } from "cloudflare:test"
import { eq } from "drizzle-orm"
import { expect, inject, test, vi } from "vitest"
import { connectDatabase } from "../database/client"
import { documents, pendingSearchDeletions } from "../database/schema"
import { contentObjectKey } from "../ingestion/source_file"
import { indexDocument, indexMissingDocuments, indexMissingDocumentsOnSchedule } from "./document_indexing"
import { createInMemorySearchIndex } from "./in_memory_search_index"
import type { SearchIndex } from "./document_indexing"

const brokenDocumentId = "1c9e4a7b-2d3f-4e5a-8b6c-7d8e9f0a1b2c"
const intactDocumentId = "8f7e6d5c-4b3a-4291-8f0e-1d2c3b4a5968"

// Records uploads instead of calling the billed service, and lists the given pages of items.
function createSearchIndex(listedPages: Array<Array<Pick<AiSearchItemInfo, "key" | "status">>> = []) {
	const uploadedItemNames: Array<string> = []
	const searchIndex: SearchIndex = {
		search: () => Promise.reject(new Error("Indexing does not search")),
		items: {
			upload: (name) => {
				uploadedItemNames.push(name)
				return Promise.resolve({ id: name, key: name, status: "queued" })
			},
			list: (parameters) =>
				Promise.resolve({
					result: (listedPages[(parameters?.page ?? 1) - 1] ?? []).map((item) => ({ id: item.key, ...item })),
				}),
			delete: () => Promise.reject(new Error("Indexing does not delete")),
		},
	}
	return { uploadedItemNames, searchIndex }
}

async function archiveDocument(documentId: string, createdAt: Date, markdown?: string) {
	await connectDatabase(env.DATABASE)
		.insert(documents)
		.values({
			id: documentId,
			title: "Stromrechnung",
			storageObjectKey: `documents/${documentId}/original.pdf`,
			mimeType: "application/pdf",
			byteSize: 1024,
			status: "archived",
			createdAt,
			// The revision of the document's creation is current in the index once AI Search lists it.
			updatedAt: createdAt,
			indexedAt: createdAt,
		})
	if (markdown !== undefined) await env.DOCUMENT_STORAGE.put(contentObjectKey(documentId), markdown)
}

async function prepareArchive() {
	await reset()
	await applyD1Migrations(env.DATABASE, inject("databaseMigrations"))
	await archiveDocument(brokenDocumentId, new Date("2026-01-05T08:00:00Z"))
	await archiveDocument(intactDocumentId, new Date("2026-03-09T08:00:00Z"), "# Stromrechnung\n\nBetrag 72,09 €")
}

test("indexMissingDocuments indexes the other documents when one has no extracted Markdown", async () => {
	await prepareArchive()
	const { uploadedItemNames, searchIndex } = createSearchIndex()

	const report = await indexMissingDocuments(connectDatabase(env.DATABASE), env.DOCUMENT_STORAGE, searchIndex, {
		removeItemsOfDeletedDocuments: true,
	})

	expect({ report, uploadedItemNames }).toEqual({
		report: {
			indexedDocumentIds: [intactDocumentId],
			removedDocumentIds: [],
			failedDocuments: [
				{
					documentId: brokenDocumentId,
					reason: `Document ${brokenDocumentId} has no extracted Markdown at documents/${brokenDocumentId}/content.md`,
				},
			],
			remainingDocumentCount: 1,
		},
		uploadedItemNames: [`${intactDocumentId}.md`],
	})
})

test("indexMissingDocuments reads every page of items until an empty one", async () => {
	await prepareArchive()
	const { uploadedItemNames, searchIndex } = createSearchIndex([
		[{ key: `${brokenDocumentId}.md`, status: "completed" }],
		[{ key: `${intactDocumentId}.md`, status: "completed" }],
	])

	const report = await indexMissingDocuments(connectDatabase(env.DATABASE), env.DOCUMENT_STORAGE, searchIndex, {
		removeItemsOfDeletedDocuments: true,
	})

	expect({ report, uploadedItemNames }).toEqual({
		report: { indexedDocumentIds: [], removedDocumentIds: [], failedDocuments: [], remainingDocumentCount: 0 },
		uploadedItemNames: [],
	})
})

test("indexMissingDocuments still drains queued D1 deletions and stale uploads when the AI Search listing exceeds 100 pages", async () => {
	await prepareArchive()
	const database = connectDatabase(env.DATABASE)
	const deletedDocumentId = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d"
	await database.insert(pendingSearchDeletions).values({
		documentId: deletedDocumentId,
		itemId: `${deletedDocumentId}.md`,
	})
	await database.update(documents).set({ indexedAt: null }).where(eq(documents.id, intactDocumentId))
	const deletedItemIds: Array<string> = []
	const { uploadedItemNames, searchIndex: baseIndex } = createSearchIndex(
		Array.from({ length: 101 }, () => [{ key: `${brokenDocumentId}.md`, status: "completed" as const }]),
	)
	const baseItems = await baseIndex.items
	const searchIndex: SearchIndex = {
		...baseIndex,
		items: {
			...baseItems,
			delete: (itemId) => {
				deletedItemIds.push(itemId)
				return Promise.resolve()
			},
		},
	}

	const report = await indexMissingDocuments(database, env.DOCUMENT_STORAGE, searchIndex, {
		removeItemsOfDeletedDocuments: true,
	})

	expect({
		report,
		deletedItemIds,
		uploadedItemNames,
		remainingOutbox: await database.select().from(pendingSearchDeletions),
	}).toEqual({
		report: {
			indexedDocumentIds: [intactDocumentId],
			removedDocumentIds: [deletedDocumentId],
			failedDocuments: [],
			remainingDocumentCount: 0,
		},
		deletedItemIds: [`${deletedDocumentId}.md`],
		uploadedItemNames: [`${intactDocumentId}.md`],
		remainingOutbox: [],
	})
})

test("indexMissingDocuments keeps the item of a document archived while it lists the items", async () => {
	await reset()
	await applyD1Migrations(env.DATABASE, inject("databaseMigrations"))
	const database = connectDatabase(env.DATABASE)
	const archivedDuringListingId = "4c1d8e2a-6b9f-4a37-8e05-3f7b2d9c1a64"
	const index = createInMemorySearchIndex()
	const searchItems = await index.searchIndex.items
	let archivedDuringListing = false
	const searchIndex: SearchIndex = {
		...index.searchIndex,
		items: {
			...searchItems,
			list: async (parameters) => {
				if (!archivedDuringListing) {
					archivedDuringListing = true
					await archiveDocument(archivedDuringListingId, new Date(), "Betrag 18,40 €")
					await indexDocument(database, env.DOCUMENT_STORAGE, index.searchIndex, archivedDuringListingId)
				}
				return searchItems.list(parameters)
			},
		},
	}

	const report = await indexMissingDocuments(database, env.DOCUMENT_STORAGE, searchIndex, {
		removeItemsOfDeletedDocuments: true,
	})

	expect({ removedDocumentIds: report.removedDocumentIds, items: [...index.items.keys()] }).toEqual({
		removedDocumentIds: [],
		items: [`${archivedDuringListingId}.md`],
	})
})

test("indexMissingDocumentsOnSchedule indexes a batch and logs one summary line", async () => {
	await prepareArchive()
	const { uploadedItemNames, searchIndex } = createSearchIndex()
	const log = vi.spyOn(console, "log").mockImplementation(() => undefined)

	await indexMissingDocumentsOnSchedule({ ...env, SEARCH_INDEX: searchIndex })

	expect({ uploadedItemNames, logLines: log.mock.calls }).toEqual({
		uploadedItemNames: [`${intactDocumentId}.md`],
		logLines: [
			[
				`Scheduled search indexing: 1 indexed, 0 removed, 1 failed, 1 remaining. ${brokenDocumentId}: Document ${brokenDocumentId} has no extracted Markdown at documents/${brokenDocumentId}/content.md`,
			],
		],
	})
	log.mockRestore()
})

test("indexMissingDocuments re-uploads a document changed since its item was uploaded, once", async () => {
	await prepareArchive()
	const database = connectDatabase(env.DATABASE)
	const revisedDocumentId = "5a0e3c9d-7b21-4f64-9c8e-2d4f6a1b3c75"
	// Archived, indexed, and revised within one second, as a member edits a document just archived.
	await archiveDocument(revisedDocumentId, new Date(), "# Wasserrechnung\n\nBetrag 41,30 €")
	const listedItems = [intactDocumentId, revisedDocumentId].map((documentId) => ({
		key: `${documentId}.md`,
		status: "completed" as const,
	}))
	const { uploadedItemNames, searchIndex } = createSearchIndex([listedItems])
	await indexDocument(database, env.DOCUMENT_STORAGE, searchIndex, intactDocumentId)
	await indexDocument(database, env.DOCUMENT_STORAGE, searchIndex, revisedDocumentId)
	await database.update(documents).set({ title: "Wasserrechnung 2026" }).where(eq(documents.id, revisedDocumentId))
	uploadedItemNames.length = 0

	const reports = [
		await indexMissingDocuments(database, env.DOCUMENT_STORAGE, searchIndex, { removeItemsOfDeletedDocuments: true }),
		await indexMissingDocuments(database, env.DOCUMENT_STORAGE, searchIndex, { removeItemsOfDeletedDocuments: true }),
	]

	expect({ reports, uploadedItemNames }).toEqual({
		reports: [
			{
				indexedDocumentIds: [revisedDocumentId],
				removedDocumentIds: [],
				failedDocuments: [
					{
						documentId: brokenDocumentId,
						reason: `Document ${brokenDocumentId} has no extracted Markdown at documents/${brokenDocumentId}/content.md`,
					},
				],
				remainingDocumentCount: 1,
			},
			{
				indexedDocumentIds: [],
				removedDocumentIds: [],
				failedDocuments: [
					{
						documentId: brokenDocumentId,
						reason: `Document ${brokenDocumentId} has no extracted Markdown at documents/${brokenDocumentId}/content.md`,
					},
				],
				remainingDocumentCount: 1,
			},
		],
		uploadedItemNames: [`${revisedDocumentId}.md`],
	})
})

test("an upload of an earlier revision that AI Search accepts last leaves the document stale until the backfill uploads it again", async () => {
	await reset()
	await applyD1Migrations(env.DATABASE, inject("databaseMigrations"))
	const database = connectDatabase(env.DATABASE)
	const lateRecordingId = "3e8a1c5f-9b2d-4e70-a6c4-8d1f5b3e7a92"
	const earlyRecordingId = "7b4d2f9e-1a6c-4c38-9e05-2f7a8c1d6b43"
	await archiveDocument(lateRecordingId, new Date("2026-03-09T08:00:00Z"), "Betrag 72,09 €")
	await archiveDocument(earlyRecordingId, new Date("2026-03-09T08:00:00Z"), "Betrag 41,30 €")
	const index = createInMemorySearchIndex()
	const heading = (documentId: string) => index.items.get(`${documentId}.md`)?.content.split("\n")[0]
	const revise = (documentId: string) =>
		database.update(documents).set({ title: "Stromrechnung 2026" }).where(eq(documents.id, documentId))

	index.holdUploads(true)
	// The earlier revision's upload is accepted last, and it records its revision after the later one.
	const earlierUpload = indexDocument(database, env.DOCUMENT_STORAGE, index.searchIndex, lateRecordingId)
	const earlier = await index.nextHeldUpload()
	await revise(lateRecordingId)
	const laterUpload = indexDocument(database, env.DOCUMENT_STORAGE, index.searchIndex, lateRecordingId)
	const later = await index.nextHeldUpload()
	later.accept()
	later.release()
	await laterUpload
	earlier.accept()
	earlier.release()
	await earlierUpload
	// The earlier revision's upload is accepted last, but it records its revision before the later one.
	const earlyUpload = indexDocument(database, env.DOCUMENT_STORAGE, index.searchIndex, earlyRecordingId)
	const early = await index.nextHeldUpload()
	await revise(earlyRecordingId)
	const lateUpload = indexDocument(database, env.DOCUMENT_STORAGE, index.searchIndex, earlyRecordingId)
	const late = await index.nextHeldUpload()
	late.accept()
	early.accept()
	early.release()
	await earlyUpload
	late.release()
	await lateUpload
	index.holdUploads(false)
	const headingsBeforeBackfill = [heading(lateRecordingId), heading(earlyRecordingId)]

	const reports = [
		await indexMissingDocuments(database, env.DOCUMENT_STORAGE, index.searchIndex, {
			removeItemsOfDeletedDocuments: true,
		}),
		await indexMissingDocuments(database, env.DOCUMENT_STORAGE, index.searchIndex, {
			removeItemsOfDeletedDocuments: true,
		}),
	]

	expect({
		headingsBeforeBackfill,
		indexedDocumentIds: reports.map((report) => report.indexedDocumentIds),
		headingsAfterBackfill: [heading(lateRecordingId), heading(earlyRecordingId)],
	}).toEqual({
		headingsBeforeBackfill: ["# Stromrechnung", "# Stromrechnung"],
		indexedDocumentIds: [[lateRecordingId, earlyRecordingId], []],
		headingsAfterBackfill: ["# Stromrechnung 2026", "# Stromrechnung 2026"],
	})
})
