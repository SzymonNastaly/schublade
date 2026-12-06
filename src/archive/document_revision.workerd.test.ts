import { applyD1Migrations, env, reset } from "cloudflare:test"
import { asc, eq } from "drizzle-orm"
import { expect, inject, test } from "vitest"
import { connectDatabase } from "../database/client"
import { categories, contents, documentTags, documents, extractedFields, senders, tags } from "../database/schema"
import { contentObjectKey } from "../ingestion/source_file"
import { indexDocument, indexMissingDocuments } from "../search/document_indexing"
import { createInMemorySearchIndex } from "../search/in_memory_search_index"
import {
	deleteDocument,
	documentRevisionSchema,
	listTrashedDocuments,
	permanentlyDeleteDocument,
	purgeExpiredTrashedDocuments,
	restoreTrashedDocument,
	reviseDocument,
} from "./document_revision"

const receiptId = "6e2b9d41-3c7a-4f58-9b10-8a5d2e7c4f96"
const marketId = "1f8c3a5e-7d2b-4e69-a041-9b6d3c8e2f75"
const receiptCategoryId = "a4d1e7b3-2c9f-4a58-8e60-5b3f1d9c7a24"
const groceriesTagId = "d7a3c5e1-9b4f-4d26-8c13-6e0a2f8b4d59"

async function prepareReceipt() {
	await reset()
	await applyD1Migrations(env.DATABASE, inject("databaseMigrations"))
	const database = connectDatabase(env.DATABASE)
	await database.insert(senders).values({ id: marketId, name: "Frischemarkt", normalizedName: "frischemarkt" })
	await database.insert(categories).values({
		id: receiptCategoryId,
		name: "Receipt",
		normalizedName: "receipt",
		expectedFields: ["amount", "currency", "due_date", "iban", "invoice_number"],
	})
	await database.insert(tags).values({ id: groceriesTagId, name: "groceries", normalizedName: "groceries" })
	await database.insert(documents).values({
		id: receiptId,
		title: "Frischemarkt Receipt October 2026",
		documentDate: "2026-10-31",
		senderId: marketId,
		categoryId: receiptCategoryId,
		storageObjectKey: `documents/${receiptId}/original.jpg`,
		mimeType: "image/jpeg",
		byteSize: 2048,
		status: "archived",
	})
	await database.insert(documentTags).values({ documentId: receiptId, tagId: groceriesTagId })
	await database.insert(extractedFields).values({
		documentId: receiptId,
		fieldKey: "invoice_number",
		fieldType: "text",
		valueText: "4471",
		confidenceScore: 0.9,
	})
	await env.DOCUMENT_STORAGE.put(`documents/${receiptId}/original.jpg`, "jpeg")
	await env.DOCUMENT_STORAGE.put(contentObjectKey(receiptId), "# Frischemarkt\n\nSUMME EUR ?9,63")
	const index = createInMemorySearchIndex()
	await indexDocument(database, env.DOCUMENT_STORAGE, index.searchIndex, receiptId)
	index.uploadedItemNames.length = 0
	return { database, ...index }
}

test("a revision stores each field a member enters without a confidence and uploads the document at once", async () => {
	const { database, uploadedItemNames, searchIndex } = await prepareReceipt()
	const environment = { database, storage: env.DOCUMENT_STORAGE, searchIndex }

	// The server function parses its input with documentRevisionSchema, which normalizes each field.
	const revise = (revision: unknown) => reviseDocument(environment, documentRevisionSchema.parse(revision))

	await revise({ documentId: receiptId, fields: { currency: "eur" } })
	await revise({ documentId: receiptId, fields: { amount: 29.63 } })

	expect({
		fields: await database
			.select({
				fieldKey: extractedFields.fieldKey,
				valueText: extractedFields.valueText,
				valueNumber: extractedFields.valueNumber,
				confidence: extractedFields.confidenceScore,
			})
			.from(extractedFields)
			.orderBy(asc(extractedFields.fieldKey)),
		uploadedItemNames,
	}).toEqual({
		fields: [
			{ fieldKey: "amount", valueText: null, valueNumber: 29.63, confidence: null },
			{ fieldKey: "currency", valueText: "EUR", valueNumber: null, confidence: null },
			{ fieldKey: "invoice_number", valueText: "4471", valueNumber: null, confidence: 0.9 },
		],
		uploadedItemNames: [`${receiptId}.md`, `${receiptId}.md`],
	})
})

test("a revision naming a new sender and tag creates those records and re-indexes the document under them", async () => {
	const { database, items, searchIndex } = await prepareReceipt()

	await reviseDocument(
		{ database, storage: env.DOCUMENT_STORAGE, searchIndex },
		documentRevisionSchema.parse({
			documentId: receiptId,
			title: "Frischemarkt Talbrück Receipt",
			senderName: "Frischemarkt Talbrück GmbH",
			tagNames: ["Groceries", "household-2026"],
			personMemberId: null,
		}),
	)

	const [sender] = await database
		.select({ id: senders.id })
		.from(senders)
		.where(eq(senders.normalizedName, "frischemarkt talbruck gmbh"))
	expect({
		senderCreated: sender !== undefined,
		tags: await database.select({ name: tags.name }).from(tags).orderBy(asc(tags.name)),
		linkedTags: (await database.select({ tagId: documentTags.tagId }).from(documentTags)).length,
		item: {
			heading: items.get(`${receiptId}.md`)?.content.split("\n").slice(0, 3),
			sender: items.get(`${receiptId}.md`)?.metadata.sender === sender?.id,
		},
	}).toEqual({
		senderCreated: true,
		tags: [{ name: "groceries" }, { name: "household-2026" }],
		linkedTags: 2,
		item: {
			heading: [
				"# Frischemarkt Talbrück Receipt",
				"Sender: Frischemarkt Talbrück GmbH",
				"Tags: groceries, household-2026",
			],
			sender: true,
		},
	})
})

test("deleteDocument moves a document to trash, restoreTrashedDocument brings it back, and purgeExpiredTrashedDocuments permanently removes it", async () => {
	const { database, searchIndex } = await prepareReceipt()
	const deletedAt = new Date("2026-06-01T00:00:00Z")

	await deleteDocument({ database, storage: env.DOCUMENT_STORAGE }, receiptId, deletedAt)
	const trashed = await listTrashedDocuments(database)
	const restored = await restoreTrashedDocument({ database, storage: env.DOCUMENT_STORAGE, searchIndex }, receiptId)
	await deleteDocument({ database, storage: env.DOCUMENT_STORAGE }, receiptId, deletedAt)
	const purgedBeforeExpiry = await purgeExpiredTrashedDocuments(
		{ database, storage: env.DOCUMENT_STORAGE },
		new Date("2026-06-15T00:00:00Z"),
	)
	const purgedAfterExpiry = await purgeExpiredTrashedDocuments(
		{ database, storage: env.DOCUMENT_STORAGE },
		new Date("2026-07-02T00:00:00Z"),
	)

	expect({
		trashedIds: trashed.map((item) => item.id),
		restored,
		purgedBeforeExpiry,
		purgedAfterExpiry,
		objects: (await env.DOCUMENT_STORAGE.list({ prefix: `documents/${receiptId}/` })).objects.length,
		documents: await database.select({ id: documents.id }).from(documents),
		fields: await database.select({ id: extractedFields.id }).from(extractedFields),
		links: await database.select().from(documentTags),
		tags: await database.select({ id: tags.id }).from(tags),
	}).toEqual({
		trashedIds: [receiptId],
		restored: "restored",
		purgedBeforeExpiry: 0,
		purgedAfterExpiry: 1,
		objects: 0,
		documents: [],
		fields: [],
		links: [],
		tags: [{ id: groceriesTagId }],
	})
})

test("permanentlyDeleteDocument removes every R2 object and the rows of a document immediately", async () => {
	const { database } = await prepareReceipt()

	await permanentlyDeleteDocument({ database, storage: env.DOCUMENT_STORAGE }, receiptId)

	expect({
		objects: (await env.DOCUMENT_STORAGE.list({ prefix: `documents/${receiptId}/` })).objects.length,
		documents: await database.select({ id: documents.id }).from(documents),
	}).toEqual({ objects: 0, documents: [] })
})

test("deleting the holder of bytes that another document shares passes the content to it, and deleting the last one marks it deleted", async () => {
	const { database } = await prepareReceipt()
	const copyId = "2a9e4c6b-8d1f-4e3a-b572-0c4d6e8f1a3b"
	const receiptSha256 = "5f2c8e1a9b4d7c3e6f0a2b5d8e1c4f7a0b3d6e9c2f5a8b1d4e7c0f3a6b9d2e5c"
	await database.update(documents).set({ originalSha256: receiptSha256 }).where(eq(documents.id, receiptId))
	await database.insert(documents).values({
		id: copyId,
		storageObjectKey: `documents/${copyId}/original.jpg`,
		mimeType: "image/jpeg",
		byteSize: 2048,
		originalSha256: receiptSha256,
		status: "archived",
	})
	await database.insert(contents).values({ sha256: receiptSha256, documentId: receiptId })
	const holder = () => database.select({ sha256: contents.sha256, documentId: contents.documentId }).from(contents)

	await deleteDocument({ database, storage: env.DOCUMENT_STORAGE }, receiptId)
	const afterHolderDeletion = await holder()
	await deleteDocument({ database, storage: env.DOCUMENT_STORAGE }, copyId)

	expect({ afterHolderDeletion, afterLastDeletion: await holder() }).toEqual({
		afterHolderDeletion: [{ sha256: receiptSha256, documentId: copyId }],
		afterLastDeletion: [{ sha256: receiptSha256, documentId: null }],
	})
})

// deleteDocument takes no search index, so a timeout of AI Search cannot fail a deletion.
test("deleteDocument queues AI Search removal in D1, and the backfill removes the item", async () => {
	const { database, items, searchIndex } = await prepareReceipt()

	await deleteDocument({ database, storage: env.DOCUMENT_STORAGE }, receiptId)
	const trashedAfterDeletion = await listTrashedDocuments(database)
	const report = await indexMissingDocuments(database, env.DOCUMENT_STORAGE, searchIndex, {
		removeItemsOfDeletedDocuments: true,
	})

	expect({
		trashedIds: trashedAfterDeletion.map((item) => item.id),
		report,
		itemsAfterBackfill: [...items.keys()],
	}).toEqual({
		trashedIds: [receiptId],
		report: { indexedDocumentIds: [], removedDocumentIds: [receiptId], failedDocuments: [], remainingDocumentCount: 0 },
		itemsAfterBackfill: [],
	})
})

test("a revision naming an existing sender, category, and tag refers to them and creates no other record", async () => {
	const { database, searchIndex } = await prepareReceipt()
	const workshopId = "3d9f1b62-8e4a-4c07-b5d1-7a2e6c9f0b38"
	const cashReceiptId = "e8b4c2a6-1f7d-4b39-9a05-4d6e8f2c1a73"
	await database.insert(senders).values({ id: workshopId, name: "Werkhof", normalizedName: "werkhof" })
	await database
		.insert(categories)
		.values({ id: cashReceiptId, name: "Kassenbon", normalizedName: "kassenbon", expectedFields: [] })

	await reviseDocument(
		{ database, storage: env.DOCUMENT_STORAGE, searchIndex },
		documentRevisionSchema.parse({
			documentId: receiptId,
			senderName: "WERKHOF",
			categoryName: "Kassenbon",
			tagNames: ["groceries"],
		}),
	)

	expect({
		documents: await database
			.select({ senderId: documents.senderId, categoryId: documents.categoryId })
			.from(documents),
		senders: await database.select({ name: senders.name }).from(senders).orderBy(asc(senders.name)),
		categories: await database.select({ name: categories.name }).from(categories).orderBy(asc(categories.name)),
		links: await database.select({ tagId: documentTags.tagId }).from(documentTags),
	}).toEqual({
		documents: [{ senderId: workshopId, categoryId: cashReceiptId }],
		senders: [{ name: "Frischemarkt" }, { name: "Werkhof" }],
		categories: [{ name: "Kassenbon" }, { name: "Receipt" }],
		links: [{ tagId: groceriesTagId }],
	})
})
