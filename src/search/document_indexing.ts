import { and, asc, eq, gt, isNull, ne, or, sql } from "drizzle-orm"
import { connectDatabase } from "../database/client"
import {
	documentTags,
	documents,
	pendingSearchDeletions,
	senders,
	succeedingModificationTime,
	tags,
} from "../database/schema"
import { contentObjectKey } from "../ingestion/source_file"
import {
	composeSearchIndexContent,
	documentIdOfItemName,
	searchIndexItemName,
	searchIndexMetadata,
} from "./search_index_item"
import type { ArchiveDatabase } from "../database/client"
import type { IndexedDocument } from "./search_index_item"

type SearchIndexItems = Pick<AiSearchInstance["items"], "upload" | "list" | "delete">

/** The part of the AI Search binding that Schublade calls, so tests can replace it. */
export interface SearchIndex {
	search: AiSearchInstance["search"]
	// A dev server reaches the remote binding over RPC, where `items` is a promise that rejects
	// a method call until it is awaited. A deployed Worker returns the object itself.
	items: SearchIndexItems | Promise<SearchIndexItems>
}

// Each upload costs one R2 read and one AI Search upload, and each removal one AI Search call, so
// one request uploads and removes a bounded number of each and stays far below the subrequest
// limit of a Worker invocation.
const INDEXING_BATCH_SIZE = 100

// AI Search lists at most 50 items per page.
const ITEM_LISTING_PAGE_SIZE = 50

// Each page is one subrequest. 100 pages hold 5,000 items, and a listing that does not end
// stops here instead of at the subrequest limit of the Worker invocation.
const MAXIMUM_LISTING_PAGES = 100

async function readIndexedDocument(
	database: ArchiveDatabase,
	storage: R2Bucket,
	documentId: string,
): Promise<IndexedDocument & { updatedAt: Date }> {
	// The row comes first, so its updated_at names a revision no older than the tags and text read after it.
	const [document] = await database
		.select({
			id: documents.id,
			updatedAt: documents.updatedAt,
			title: documents.title,
			documentDate: documents.documentDate,
			senderId: documents.senderId,
			senderName: senders.name,
			categoryId: documents.categoryId,
			personMemberId: documents.personMemberId,
			summary: documents.summary,
		})
		.from(documents)
		.leftJoin(senders, eq(documents.senderId, senders.id))
		.where(and(eq(documents.id, documentId), eq(documents.status, "archived"), isNull(documents.deletedAt)))
	if (!document) throw new Error(`Document ${documentId} is not archived, so it has nothing to index`)
	const [tagRows, content] = await Promise.all([
		database
			.select({ name: tags.name })
			.from(documentTags)
			.innerJoin(tags, eq(documentTags.tagId, tags.id))
			.where(eq(documentTags.documentId, documentId))
			.orderBy(asc(tags.name)),
		storage.get(contentObjectKey(documentId)),
	])
	if (!content) throw new Error(`Document ${documentId} has no extracted Markdown at ${contentObjectKey(documentId)}`)
	return { ...document, tagNames: tagRows.map((tag) => tag.name), markdown: await content.text() }
}

/**
 * Uploads the archived document to AI Search as `<documentId>.md` and records the revision it
 * uploaded in indexed_at. An upload under an existing name replaces that item, so a repeated
 * call converges on the current D1 record.
 *
 * Two uploads of one document can overlap, and AI Search keeps whichever it accepts last, which
 * D1 cannot observe. An upload therefore records its revision only while updated_at still holds
 * it. Otherwise the revision changed during the upload, and the document is marked stale with a
 * succeeding updated_at, so no overlapping upload can record its own revision either, and the
 * backfill uploads the document again. An upload that ends after the document was deleted
 * leaves its item to the backfill, which removes the items of deleted documents.
 */
export async function indexDocument(
	database: ArchiveDatabase,
	storage: R2Bucket,
	searchIndex: SearchIndex,
	documentId: string,
): Promise<void> {
	const document = await readIndexedDocument(database, storage, documentId)
	const revision = document.updatedAt
	const items = await searchIndex.items
	const uploaded = await items.upload(searchIndexItemName(documentId), composeSearchIndexContent(document), {
		metadata: searchIndexMetadata(document),
	})
	await database.batch([
		database
			.update(documents)
			// Recording the upload is no revision of the document, so updated_at keeps its value.
			.set({ indexedAt: revision, searchIndexItemId: uploaded.id, updatedAt: sql`${documents.updatedAt}` })
			.where(and(eq(documents.id, documentId), eq(documents.updatedAt, revision), isNull(documents.deletedAt))),
		database
			.update(documents)
			.set({ indexedAt: null, searchIndexItemId: uploaded.id, updatedAt: succeedingModificationTime() })
			.where(and(eq(documents.id, documentId), ne(documents.updatedAt, revision), isNull(documents.deletedAt))),
	])
}

/**
 * Lists every item Schublade uploaded, or returns undefined when AI Search exceeds
 * MAXIMUM_LISTING_PAGES so callers still process D1-tracked deletions and stale uploads instead
 * of deadlocking once the archive grows past 4,950 items.
 */
async function listIndexedItems(
	searchIndex: SearchIndex,
): Promise<Array<AiSearchItemInfo & { documentId: string }> | undefined> {
	const items = await searchIndex.items
	const listed: Array<AiSearchItemInfo & { documentId: string }> = []
	for (let page = 1; page <= MAXIMUM_LISTING_PAGES; page++) {
		const { result } = await items.list({ source: "builtin", page, per_page: ITEM_LISTING_PAGE_SIZE })
		if (result.length === 0) return listed
		for (const item of result) {
			const documentId = documentIdOfItemName(item.key)
			if (documentId !== undefined) listed.push({ ...item, documentId })
		}
	}
	console.warn(
		`AI Search listed more than ${MAXIMUM_LISTING_PAGES} pages of items; processing D1-tracked deletions and stale documents without full-index reconciliation`,
	)
	return undefined
}

interface IndexingFailure {
	documentId: string
	reason: string
}

export interface IndexingReport {
	indexedDocumentIds: Array<string>
	/** Deleted documents whose item this call removed from the index. */
	removedDocumentIds: Array<string>
	/** Documents of this call whose item could not be uploaded or removed. The next call attempts them again. */
	failedDocuments: Array<IndexingFailure>
	/** Archived documents still absent from the index or stale in it after this call, failed uploads included. */
	remainingDocumentCount: number
}

function failureReason(error: unknown): string {
	return error instanceof Error ? error.message : String(error)
}

interface IndexingOptions {
	/**
	 * Whether items whose document has no D1 row are removed. Every local mode shares one remote
	 * index while each clone keeps its own local database, so a dev server would remove the items
	 * of other clones' documents.
	 */
	removeItemsOfDeletedDocuments: boolean
}

/**
 * Removes the items of deleted documents, then uploads every archived document that has no item
 * in AI Search, whose item failed to index, or whose item is stale because the document changed
 * after its upload, such as the documents of a merged sender. A repeated call removes and uploads
 * only what is still left. A document that cannot be removed or uploaded is reported and does not
 * stop the others.
 */
export async function indexMissingDocuments(
	database: ArchiveDatabase,
	storage: R2Bucket,
	searchIndex: SearchIndex,
	{ removeItemsOfDeletedDocuments }: IndexingOptions,
): Promise<IndexingReport> {
	const indexedItems = await listIndexedItems(searchIndex)
	// D1 is read after the listing, so a listed item whose document has no active row belongs to a
	// deleted document, never to one created after the read.
	const [knownDocuments, queuedDeletions] = await Promise.all([
		database
			.select({
				id: documents.id,
				status: documents.status,
				stale: sql<boolean>`${or(isNull(documents.indexedAt), gt(documents.updatedAt, documents.indexedAt))}`.mapWith(
					Boolean,
				),
			})
			.from(documents)
			.where(isNull(documents.deletedAt))
			.orderBy(asc(documents.createdAt), asc(documents.id)),
		removeItemsOfDeletedDocuments
			? database
					.select({ documentId: pendingSearchDeletions.documentId, itemId: pendingSearchDeletions.itemId })
					.from(pendingSearchDeletions)
					.orderBy(asc(pendingSearchDeletions.deletedAt))
					.limit(INDEXING_BATCH_SIZE)
			: Promise.resolve([]),
	])
	const knownDocumentIds = new Set(knownDocuments.map((document) => document.id))
	const listedItemsByDocument = new Map((indexedItems ?? []).map((item) => [item.documentId, item]))
	const pendingDocumentIds = knownDocuments
		.filter(
			(document) =>
				document.status === "archived" &&
				(document.stale ||
					(indexedItems !== undefined &&
						[undefined, "error"].includes(listedItemsByDocument.get(document.id)?.status))),
		)
		.map((document) => document.id)
	const removedDocumentIds: Array<string> = []
	const indexedDocumentIds: Array<string> = []
	const failedDocuments: Array<IndexingFailure> = []
	const items = await searchIndex.items
	const handledDeletions = new Set<string>()
	if (removeItemsOfDeletedDocuments) {
		for (const deletion of queuedDeletions) {
			handledDeletions.add(deletion.documentId)
			const itemId =
				deletion.itemId ??
				listedItemsByDocument.get(deletion.documentId)?.id ??
				searchIndexItemName(deletion.documentId)
			try {
				await items.delete(itemId)
				await database.delete(pendingSearchDeletions).where(eq(pendingSearchDeletions.documentId, deletion.documentId))
				removedDocumentIds.push(deletion.documentId)
			} catch (error) {
				failedDocuments.push({ documentId: deletion.documentId, reason: failureReason(error) })
			}
		}
		const remainingRemovalBudget = Math.max(0, INDEXING_BATCH_SIZE - queuedDeletions.length)
		if (indexedItems !== undefined && remainingRemovalBudget > 0) {
			const orphanedItems = indexedItems.filter(
				(item) => !knownDocumentIds.has(item.documentId) && !handledDeletions.has(item.documentId),
			)
			for (const item of orphanedItems.slice(0, remainingRemovalBudget)) {
				try {
					await items.delete(item.id)
					removedDocumentIds.push(item.documentId)
				} catch (error) {
					failedDocuments.push({ documentId: item.documentId, reason: failureReason(error) })
				}
			}
		}
	}
	for (const documentId of pendingDocumentIds.slice(0, INDEXING_BATCH_SIZE)) {
		try {
			await indexDocument(database, storage, searchIndex, documentId)
			indexedDocumentIds.push(documentId)
		} catch (error) {
			failedDocuments.push({ documentId, reason: failureReason(error) })
		}
	}
	return {
		indexedDocumentIds,
		removedDocumentIds,
		failedDocuments,
		remainingDocumentCount: pendingDocumentIds.length - indexedDocumentIds.length,
	}
}

type IndexingEnvironment = Pick<Env, "DATABASE" | "DOCUMENT_STORAGE"> & { SEARCH_INDEX: SearchIndex }

/** Answers POST /api/search_index. src/server.ts refuses cross-site writes before this runs. */
export async function receiveIndexingRequest(environment: IndexingEnvironment): Promise<Response> {
	return Response.json(
		await indexMissingDocuments(
			connectDatabase(environment.DATABASE),
			environment.DOCUMENT_STORAGE,
			environment.SEARCH_INDEX,
			{ removeItemsOfDeletedDocuments: !import.meta.env.DEV },
		),
	)
}

/**
 * The scheduled run of the backfill, which removes the items of deleted documents and uploads
 * documents that AI Search lacks, failed to index, or holds a stale revision of without a
 * signed-in request, and logs one line per run.
 */
export async function indexMissingDocumentsOnSchedule(environment: IndexingEnvironment): Promise<void> {
	const report = await indexMissingDocuments(
		connectDatabase(environment.DATABASE),
		environment.DOCUMENT_STORAGE,
		environment.SEARCH_INDEX,
		{ removeItemsOfDeletedDocuments: !import.meta.env.DEV },
	)
	const failures = report.failedDocuments.map(({ documentId, reason }) => `${documentId}: ${reason}`)
	console.log(
		`Scheduled search indexing: ${report.indexedDocumentIds.length} indexed, ` +
			`${report.removedDocumentIds.length} removed, ${failures.length} failed, ` +
			`${report.remainingDocumentCount} remaining${failures.length > 0 ? `. ${failures.join("; ")}` : ""}`,
	)
}
