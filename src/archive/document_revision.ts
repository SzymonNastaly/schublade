import { and, desc, eq, inArray, isNotNull, isNull, lte, sql } from "drizzle-orm"
import { z } from "zod"
import {
	categories,
	contents,
	documentTags,
	documents,
	extractedFields,
	pendingSearchDeletions,
	senders,
	succeedingModificationTime,
	tags,
} from "../database/schema"
import {
	MAXIMUM_TAG_COUNT,
	extractedFieldKeys,
	extractedFieldTypes,
	findStandardCategory,
	normalizeFieldValue,
} from "../ingestion/document_classification"
import { isSettledStatus } from "../ingestion/document_lifecycle"
import { documentObjectPrefix } from "../ingestion/source_file"
import { normalizeTaxonomyName } from "../ingestion/taxonomy_resolution"
import { indexDocument } from "../search/document_indexing"
import { taxonomyNameSchema } from "./taxonomy_maintenance"
import type { BatchItem } from "drizzle-orm/batch"
import type { ArchiveDatabase } from "../database/client"
import type { ExtractedFieldKey } from "../ingestion/document_classification"
import type { SearchIndex } from "../search/document_indexing"

interface ArchiveEnvironment {
	database: ArchiveDatabase
	storage: R2Bucket
	searchIndex: SearchIndex
}

/** A null value removes the field. Each value is normalized as the classifier's values are. */
const revisedFieldsSchema = z
	.partialRecord(z.enum(extractedFieldKeys), z.union([z.string(), z.number()]).nullable())
	.transform((fields, context) =>
		(Object.entries(fields) as Array<[ExtractedFieldKey, string | number | null | undefined]>).flatMap(
			([fieldKey, value]) => {
				if (value === undefined) return []
				const normalized = value === null ? null : normalizeFieldValue(fieldKey, value)
				if (value !== null && normalized === null) {
					context.addIssue({ code: "custom", path: [fieldKey], message: `${value} is no valid ${fieldKey}` })
					return []
				}
				return [{ fieldKey, value: normalized }]
			},
		),
	)

/**
 * A member's revision of an archived document. Each attribute that is present replaces the
 * stored one, and a null clears it. A sender, category, or tag name that no record has creates
 * that record.
 */
export const documentRevisionSchema = z.strictObject({
	documentId: z.uuid(),
	title: z.string().trim().min(1).nullable().optional(),
	documentDate: z.iso.date().nullable().optional(),
	senderName: taxonomyNameSchema.nullable().optional(),
	categoryName: taxonomyNameSchema.nullable().optional(),
	/** Null assigns the document to the whole household. */
	personMemberId: z.uuid().nullable().optional(),
	tagNames: z.array(taxonomyNameSchema).max(MAXIMUM_TAG_COUNT).optional(),
	fields: revisedFieldsSchema.optional(),
})

type DocumentRevision = z.output<typeof documentRevisionSchema>

/** The record a revised name denotes: the existing one, or the record that the batch inserts. */
const namedRecord = (table: typeof senders | typeof categories, normalizedName: string) =>
	sql<string>`(select ${table.id} from ${table} where ${table.normalizedName} = ${normalizedName})`

async function requireArchivedDocument(database: ArchiveDatabase, documentId: string): Promise<void> {
	const [document] = await database
		.select({ status: documents.status })
		.from(documents)
		.where(and(eq(documents.id, documentId), isNull(documents.deletedAt)))
	if (!document) throw new Error(`Document ${documentId} does not exist`)
	if (document.status !== "archived") throw new Error(`Document ${documentId} is not archived, so it cannot be revised`)
}

/**
 * Applies a member's revision in one D1 batch and uploads the document to AI Search at once.
 * A failed upload leaves the document stale, and the backfill uploads it later.
 */
export async function reviseDocument(
	{ database, storage, searchIndex }: ArchiveEnvironment,
	revision: DocumentRevision,
): Promise<void> {
	const { documentId, senderName, categoryName, tagNames, fields = [] } = revision
	await requireArchivedDocument(database, documentId)
	const senderKey = senderName == null ? senderName : normalizeTaxonomyName(senderName)
	const categoryKey = categoryName == null ? categoryName : normalizeTaxonomyName(categoryName)

	const statements: Array<BatchItem<"sqlite">> = [
		...(senderName == null || senderKey == null
			? []
			: [
					database
						.insert(senders)
						.values({ name: senderName, normalizedName: senderKey })
						.onConflictDoNothing({ target: senders.normalizedName }),
				]),
		...(categoryName == null || categoryKey == null
			? []
			: [
					database
						.insert(categories)
						.values({
							name: categoryName,
							normalizedName: categoryKey,
							expectedFields: [...(findStandardCategory(categoryKey)?.expectedFields ?? [])],
						})
						.onConflictDoNothing({ target: categories.normalizedName }),
				]),
		...(tagNames ?? []).map((name) =>
			database
				.insert(tags)
				.values({ name, normalizedName: normalizeTaxonomyName(name) })
				.onConflictDoNothing({ target: tags.normalizedName }),
		),
		database
			.update(documents)
			.set({
				...(revision.title !== undefined && { title: revision.title }),
				...(revision.documentDate !== undefined && { documentDate: revision.documentDate }),
				...(senderKey !== undefined && { senderId: senderKey === null ? null : namedRecord(senders, senderKey) }),
				...(categoryKey !== undefined && {
					categoryId: categoryKey === null ? null : namedRecord(categories, categoryKey),
				}),
				...(revision.personMemberId !== undefined && { personMemberId: revision.personMemberId }),
				// A revision of only tags or fields changes no column of the row, yet makes the document stale.
				updatedAt: succeedingModificationTime(),
			})
			.where(eq(documents.id, documentId)),
		...(tagNames === undefined
			? []
			: [
					database.delete(documentTags).where(eq(documentTags.documentId, documentId)),
					...(tagNames.length === 0
						? []
						: [
								database
									.insert(documentTags)
									.select(
										database
											.select({ documentId: sql<string>`${documentId}`.as("document_id"), tagId: tags.id })
											.from(tags)
											.where(inArray(tags.normalizedName, tagNames.map(normalizeTaxonomyName))),
									)
									.onConflictDoNothing(),
							]),
				]),
		...fields.map(({ fieldKey, value }) => {
			if (value === null) {
				return database
					.delete(extractedFields)
					.where(and(eq(extractedFields.documentId, documentId), eq(extractedFields.fieldKey, fieldKey)))
			}
			const stored = {
				fieldType: extractedFieldTypes[fieldKey],
				valueText: typeof value === "number" ? null : value,
				valueNumber: typeof value === "number" ? value : null,
				confidenceScore: null,
			}
			return database
				.insert(extractedFields)
				.values({ documentId, fieldKey, ...stored })
				.onConflictDoUpdate({ target: [extractedFields.documentId, extractedFields.fieldKey], set: stored })
		}),
	]
	const [firstStatement, ...laterStatements] = statements
	if (firstStatement) await database.batch([firstStatement, ...laterStatements])

	try {
		await indexDocument(database, storage, searchIndex, documentId)
	} catch (error) {
		console.error(
			`Document ${documentId} awaits the backfill: ${error instanceof Error ? error.message : String(error)}`,
		)
	}
}

/** The refusal of deleteDocument while a workflow still moves the document. */
export class DocumentIngestionInProgress extends Error {}

/** Deleted documents wait in trash for 30 days before scheduled cleanup permanently purges them. */
const TRASH_RETENTION_DAYS = 30
const TRASH_RETENTION_MILLISECONDS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000
const MAXIMUM_PURGES_PER_RUN = 50

export interface TrashedDocument {
	id: string
	title: string | null
	documentDate: string | null
	deletedAt: Date
	purgeAt: Date
}

function nextActiveContentHolder(documentId: string) {
	return sql`(SELECT ${documents.id} FROM ${documents} WHERE ${documents.originalSha256} = ${contents.sha256} AND ${documents.id} <> ${documentId} AND ${documents.deletedAt} IS NULL ORDER BY ${documents.createdAt}, ${documents.id} LIMIT 1)`
}

/**
 * Moves a settled document into the 30-day trash quarantine. Its R2 objects stay intact for
 * recovery while D1, search, and client sync immediately hide it, its content claim passes to any
 * remaining active copy (or marks the digest deleted for collectors), and its AI Search item is
 * queued for deletion in pending_search_deletions.
 */
export async function deleteDocument(
	{ database }: Pick<ArchiveEnvironment, "database" | "storage">,
	documentId: string,
	now: Date = new Date(),
): Promise<"deleted" | "absent"> {
	const [document] = await database
		.select({
			status: documents.status,
			deletedAt: documents.deletedAt,
			searchIndexItemId: documents.searchIndexItemId,
		})
		.from(documents)
		.where(eq(documents.id, documentId))
	if (!document || document.deletedAt !== null) return "absent"
	if (!isSettledStatus(document.status)) {
		throw new DocumentIngestionInProgress(`Document ${documentId} is still being ingested, so it cannot be deleted yet`)
	}
	await database.batch([
		database
			.update(contents)
			.set({ documentId: nextActiveContentHolder(documentId) })
			.where(eq(contents.documentId, documentId)),
		database
			.update(documents)
			.set({ deletedAt: now, indexedAt: null, updatedAt: succeedingModificationTime() })
			.where(and(eq(documents.id, documentId), isNull(documents.deletedAt))),
		database
			.insert(pendingSearchDeletions)
			.values({ documentId, itemId: document.searchIndexItemId, deletedAt: now })
			.onConflictDoUpdate({
				target: pendingSearchDeletions.documentId,
				set: {
					itemId: sql`coalesce(${document.searchIndexItemId}, ${pendingSearchDeletions.itemId})`,
					deletedAt: now,
				},
			}),
	])
	return "deleted"
}

export async function listTrashedDocuments(database: ArchiveDatabase): Promise<Array<TrashedDocument>> {
	const rows = await database
		.select({
			id: documents.id,
			title: documents.title,
			documentDate: documents.documentDate,
			deletedAt: documents.deletedAt,
		})
		.from(documents)
		.where(isNotNull(documents.deletedAt))
		.orderBy(desc(documents.deletedAt))
	return rows.flatMap((row) =>
		row.deletedAt === null
			? []
			: [
					{
						id: row.id,
						title: row.title,
						documentDate: row.documentDate,
						deletedAt: row.deletedAt,
						purgeAt: new Date(row.deletedAt.getTime() + TRASH_RETENTION_MILLISECONDS),
					},
				],
	)
}

/** Restores a trashed document back into the active archive and triggers immediate re-indexing if archived. */
export async function restoreTrashedDocument(
	{ database, storage, searchIndex }: ArchiveEnvironment,
	documentId: string,
): Promise<"restored" | "absent"> {
	const [document] = await database
		.select({
			status: documents.status,
			originalSha256: documents.originalSha256,
			deletedAt: documents.deletedAt,
		})
		.from(documents)
		.where(and(eq(documents.id, documentId), isNotNull(documents.deletedAt)))
	if (!document) return "absent"
	const statements: Array<BatchItem<"sqlite">> = [
		database
			.update(documents)
			.set({ deletedAt: null, indexedAt: null, updatedAt: succeedingModificationTime() })
			.where(and(eq(documents.id, documentId), isNotNull(documents.deletedAt))),
		database.delete(pendingSearchDeletions).where(eq(pendingSearchDeletions.documentId, documentId)),
		...(document.originalSha256 === null
			? []
			: [
					database
						.update(contents)
						.set({ documentId })
						.where(and(eq(contents.sha256, document.originalSha256), isNull(contents.documentId))),
				]),
	]
	const [firstStatement, ...laterStatements] = statements
	if (firstStatement) await database.batch([firstStatement, ...laterStatements])
	if (document.status === "archived") {
		try {
			await indexDocument(database, storage, searchIndex, documentId)
		} catch (error) {
			console.error(
				`Restored document ${documentId} awaits the backfill: ${error instanceof Error ? error.message : String(error)}`,
			)
		}
	}
	return "restored"
}

/**
 * Permanently removes a document's R2 objects and D1 row (cascading tags and fields).
 * Used for explicit permanent deletion from trash and scheduled 30-day trash expiration.
 */
export async function permanentlyDeleteDocument(
	{ database, storage }: Pick<ArchiveEnvironment, "database" | "storage">,
	documentId: string,
): Promise<"deleted" | "absent"> {
	const [document] = await database
		.select({ status: documents.status, searchIndexItemId: documents.searchIndexItemId })
		.from(documents)
		.where(eq(documents.id, documentId))
	if (document && !isSettledStatus(document.status)) {
		throw new DocumentIngestionInProgress(`Document ${documentId} is still being ingested, so it cannot be deleted yet`)
	}
	const prefix = documentObjectPrefix(documentId)
	let cursor: string | undefined
	for (;;) {
		const listed = await storage.list({ prefix, cursor })
		if (listed.objects.length > 0) await storage.delete(listed.objects.map((object) => object.key))
		if (!listed.truncated) break
		cursor = listed.cursor
	}
	await database.batch([
		database
			.update(contents)
			.set({ documentId: nextActiveContentHolder(documentId) })
			.where(eq(contents.documentId, documentId)),
		...(document
			? [
					database
						.insert(pendingSearchDeletions)
						.values({ documentId, itemId: document.searchIndexItemId })
						.onConflictDoNothing(),
				]
			: []),
		database.delete(documents).where(eq(documents.id, documentId)),
	])
	return document ? "deleted" : "absent"
}

/** Permanently purges documents that have remained in trash beyond TRASH_RETENTION_DAYS. */
export async function purgeExpiredTrashedDocuments(
	environment: Pick<ArchiveEnvironment, "database" | "storage">,
	now: Date = new Date(),
): Promise<number> {
	const cutoff = new Date(now.getTime() - TRASH_RETENTION_MILLISECONDS)
	const expired = await environment.database
		.select({ id: documents.id })
		.from(documents)
		.where(and(isNotNull(documents.deletedAt), lte(documents.deletedAt, cutoff)))
		.limit(MAXIMUM_PURGES_PER_RUN)
	let purged = 0
	for (const { id } of expired) {
		const result = await permanentlyDeleteDocument(environment, id)
		if (result === "deleted") purged += 1
	}
	return purged
}
