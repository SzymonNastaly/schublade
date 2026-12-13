import { sql } from "drizzle-orm"
import { check, index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { createInsertSchema } from "drizzle-zod"
import { z } from "zod"
import { authorizationScopeSchema } from "../authorization/caller_authorization"
import type { AuthorizationScope } from "../authorization/caller_authorization"

const identifier = () =>
	text("id")
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID())

const creationTime = () =>
	integer("created_at", { mode: "timestamp" })
		.notNull()
		.default(sql`(unixepoch())`)

// An email without a usable attachment is stored as awaiting_rendering until its workflow renders it.
const documentStatuses = [
	"awaiting_rendering",
	"processing",
	"extracting",
	"recognizing_text",
	"classifying",
	"archived",
	"failed",
] as const

/**
 * The updated_at of a document's next revision. It exceeds the previous value even within one
 * second, so an AI Search upload of an earlier revision never counts as current.
 */
export const succeedingModificationTime = () => sql`max(unixepoch(), updated_at + 1)`

const documentFailureReasons = ["unreadable_file", "unreadable_page", "processing_error"] as const

export type QuarterTurns = 0 | 1 | 2 | 3

const extractedFieldTypes = ["text", "number", "date"] as const

export const householdMembers = sqliteTable("household_members", {
	id: identifier(),
	displayName: text("display_name").notNull(),
	// Spellings of the member's name as printed on letters, such as "M. Wisniewska".
	addresseeNames: text("addressee_names_json", { mode: "json" }).$type<Array<string>>().notNull(),
	createdAt: creationTime(),
})

export const senders = sqliteTable(
	"senders",
	{
		id: identifier(),
		name: text("name").notNull(),
		normalizedName: text("normalized_name").notNull(),
		createdAt: creationTime(),
	},
	(table) => [uniqueIndex("senders_normalized_name_index").on(table.normalizedName)],
)

export const categories = sqliteTable(
	"categories",
	{
		id: identifier(),
		name: text("name").notNull(),
		normalizedName: text("normalized_name").notNull(),
		// Field keys the classifier extracts for this category, such as "amount" and "iban".
		expectedFields: text("expected_fields_json", { mode: "json" }).$type<Array<string>>().notNull(),
		createdAt: creationTime(),
	},
	(table) => [uniqueIndex("categories_normalized_name_index").on(table.normalizedName)],
)

export const tags = sqliteTable(
	"tags",
	{
		id: identifier(),
		name: text("name").notNull(),
		normalizedName: text("normalized_name").notNull(),
		colorHex: text("color_hex"),
		createdAt: creationTime(),
	},
	(table) => [uniqueIndex("tags_normalized_name_index").on(table.normalizedName)],
)

export const documents = sqliteTable(
	"documents",
	{
		id: identifier(),
		title: text("title"),
		// ISO 8601 calendar date printed on the document, not the ingestion time.
		documentDate: text("document_date"),
		senderId: text("sender_id").references(() => senders.id),
		categoryId: text("category_id").references(() => categories.id),
		// Null assigns the document to the whole household.
		personMemberId: text("person_member_id").references(() => householdMembers.id),
		summary: text("summary"),
		storageObjectKey: text("storage_object_key").notNull(),
		mimeType: text("mime_type").notNull(),
		byteSize: integer("byte_size").notNull(),
		// Null for a document archived before digests were recorded, until the scheduled backfill fills it.
		originalSha256: text("original_sha256"),
		pageCount: integer("page_count"),
		status: text("status", { enum: documentStatuses }).notNull().default("processing"),
		// Null unless the status is failed.
		failureReason: text("failure_reason", { enum: documentFailureReasons }),
		recognitionQuarterTurns: integer("recognition_quarter_turns").$type<QuarterTurns>().notNull().default(0),
		createdAt: creationTime(),
		updatedAt: integer("updated_at", { mode: "timestamp" })
			.notNull()
			.default(sql`(unixepoch())`)
			.$onUpdateFn(succeedingModificationTime),
		// The updated_at of the revision that AI Search holds, null until the index step uploads
		// the document. A document whose updated_at is later awaits a new upload.
		indexedAt: integer("indexed_at", { mode: "timestamp" }),
		// The AI Search item identifier returned by upload, so deletion needs no full index scan.
		searchIndexItemId: text("search_index_item_id"),
		// Non-null while a deleted document waits in trash before permanent removal.
		deletedAt: integer("deleted_at", { mode: "timestamp" }),
	},
	(table) => [
		uniqueIndex("documents_storage_object_key_index").on(table.storageObjectKey),
		index("documents_document_date_index").on(table.documentDate),
		index("documents_sender_id_index").on(table.senderId),
		index("documents_category_id_index").on(table.categoryId),
		index("documents_person_member_id_index").on(table.personMemberId),
		index("documents_status_index").on(table.status),
		index("documents_original_sha256_index").on(table.originalSha256),
		index("documents_deleted_at_index").on(table.deletedAt),
	],
)

// The row outlives its document, so a file whose document was deleted stays known and no collector sends it again.
export const contents = sqliteTable(
	"contents",
	{
		sha256: text("sha256").primaryKey(),
		documentId: text("document_id").references(() => documents.id, { onDelete: "set null" }),
		createdAt: creationTime(),
	},
	(table) => [index("contents_document_id_index").on(table.documentId)],
)

export const documentTags = sqliteTable(
	"document_tags",
	{
		documentId: text("document_id")
			.notNull()
			.references(() => documents.id, { onDelete: "cascade" }),
		tagId: text("tag_id")
			.notNull()
			.references(() => tags.id, { onDelete: "cascade" }),
	},
	(table) => [
		primaryKey({ columns: [table.documentId, table.tagId] }),
		index("document_tags_tag_id_index").on(table.tagId),
	],
)

export const extractedFields = sqliteTable(
	"extracted_fields",
	{
		id: identifier(),
		documentId: text("document_id")
			.notNull()
			.references(() => documents.id, { onDelete: "cascade" }),
		fieldKey: text("field_key").notNull(),
		// Number fields fill value_number. Text and date fields fill value_text, dates as ISO 8601.
		fieldType: text("field_type", { enum: extractedFieldTypes }).notNull(),
		valueText: text("value_text"),
		valueNumber: real("value_number"),
		confidenceScore: real("confidence_score"),
	},
	(table) => [uniqueIndex("extracted_fields_document_field_index").on(table.documentId, table.fieldKey)],
)

export const apiTokens = sqliteTable(
	"api_tokens",
	{
		id: identifier(),
		description: text("description").notNull(),
		tokenSha256: text("token_sha256").notNull(),
		authorizationScope: text("authorization_scope_json", { mode: "json" }).$type<AuthorizationScope>().notNull(),
		expiresAt: integer("expires_at", { mode: "timestamp" }),
		lastUsedAt: integer("last_used_at", { mode: "timestamp" }),
		createdAt: creationTime(),
	},
	(table) => [uniqueIndex("api_tokens_token_sha256_index").on(table.tokenSha256)],
)

const applicationPermissions = ["read", "administer"] as const

/** A member's approval lasts one minute. Keep the consumed row beyond the browser consent's
 * lifetime so that even concurrent approvals of the same form can issue only one credential. */
export const applicationAuthorizationCodes = sqliteTable(
	"application_authorization_codes",
	{
		id: identifier(),
		consentSha256: text("consent_sha256").notNull(),
		codeSha256: text("code_sha256").notNull(),
		codeChallenge: text("code_challenge").notNull(),
		archiveOrigin: text("archive_origin").notNull(),
		clientId: text("client_id").notNull(),
		description: text("description").notNull(),
		level: text("level", { enum: applicationPermissions }).notNull(),
		tokenLifetimeDays: integer("token_lifetime_days"),
		memberEmail: text("member_email"),
		createdAt: creationTime(),
		expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
		redeemedAt: integer("redeemed_at", { mode: "timestamp" }),
	},
	(table) => [
		uniqueIndex("application_authorization_codes_consent_sha256_index").on(table.consentSha256),
		uniqueIndex("application_authorization_codes_code_sha256_index").on(table.codeSha256),
	],
)

export const authorizationGrants = sqliteTable(
	"authorization_grants",
	{
		id: identifier(),
		clientId: text("client_id").notNull(),
		clientName: text("client_name").notNull(),
		authorizationScope: text("authorization_scope_json", { mode: "json" }).$type<AuthorizationScope>().notNull(),
		createdAt: creationTime(),
		revokedAt: integer("revoked_at", { mode: "timestamp" }),
	},
	(table) => [index("authorization_grants_client_id_index").on(table.clientId)],
)

/** The kinds of record a client keeps a copy of, each spelled as the singular of its table. */
const journaledRecordKinds = ["document", "household_member", "sender", "category", "tag"] as const

export type JournaledRecordKind = (typeof journaledRecordKinds)[number]

/**
 * One entry per record that ever existed, numbered by its latest change. The triggers of
 * migration 0009 move the entry to a new highest number inside the statement that writes the
 * record, so no writer can leave a change out, and the entry of a deleted record stays as the
 * record of its deletion. Nothing in the Worker writes this table.
 *
 * AUTOINCREMENT is required. Without it SQLite issues the number of a moved newest entry a second
 * time, and a client whose cursor is that number never reads the change.
 */
export const changeJournal = sqliteTable(
	"change_journal",
	{
		sequenceNumber: integer("sequence_number").primaryKey({ autoIncrement: true }),
		recordKind: text("record_kind", { enum: journaledRecordKinds }).notNull(),
		recordIdentifier: text("record_identifier").notNull(),
	},
	(table) => [uniqueIndex("change_journal_record_index").on(table.recordKind, table.recordIdentifier)],
)

/**
 * The one row names this journal. A cursor that names another journal is refused, and its client
 * reads the archive from the start. After a restore of the database, which takes the newest
 * numbers back, `UPDATE change_journal_identity SET journal_identifier = lower(hex(randomblob(16)))`
 * makes every client do so.
 */
export const changeJournalIdentity = sqliteTable(
	"change_journal_identity",
	{
		singleRow: integer("single_row").primaryKey(),
		journalIdentifier: text("journal_identifier").notNull(),
	},
	(table) => [check("change_journal_identity_single_row_check", sql`${table.singleRow} = 1`)],
)

/**
 * The one row holds the daily check for new archive releases: whether it runs, which release
 * https://schublade.org/archive/releases.json named newest at its last answer, and when the check
 * last asked. Without the row the check is off, because it names the archive's domain to
 * schublade.org. Turning the check off clears what it knew.
 */
export const releaseMonitoring = sqliteTable(
	"release_monitoring",
	{
		singleRow: integer("single_row").primaryKey(),
		monitoringEnabled: integer("monitoring_enabled", { mode: "boolean" }).notNull(),
		// The three newest release columns are null together, until a list answers.
		newestReleaseNumber: integer("newest_release_number"),
		newestReleasePublishedAt: integer("newest_release_published_at", { mode: "timestamp" }),
		newestReleaseChangesUrl: text("newest_release_changes_url"),
		// The scheduled time of the last request, answered or not, so a failed check waits a day too.
		checkedAt: integer("checked_at", { mode: "timestamp" }),
	},
	(table) => [check("release_monitoring_single_row_check", sql`${table.singleRow} = 1`)],
)

/**
 * Documents removed from the archive whose AI Search item still awaits deletion. Storing the
 * deletion outbox in D1 keeps search cleanup working even when AI Search exceeds its listing cap.
 */
export const pendingSearchDeletions = sqliteTable("pending_search_deletions", {
	documentId: text("document_id").primaryKey(),
	itemId: text("item_id"),
	deletedAt: integer("deleted_at", { mode: "timestamp" })
		.notNull()
		.default(sql`(unixepoch())`),
})

const auditActorKinds = ["member_session", "api_token", "system"] as const

export type AuditActorKind = (typeof auditActorKinds)[number]

/** High-signal security and administrative events shown in Settings and pruned on schedule. */
export const auditEvents = sqliteTable(
	"audit_events",
	{
		id: identifier(),
		actorKind: text("actor_kind", { enum: auditActorKinds }).notNull(),
		actorIdentifier: text("actor_identifier"),
		action: text("action").notNull(),
		targetIdentifier: text("target_identifier"),
		detail: text("detail"),
		createdAt: creationTime(),
	},
	(table) => [index("audit_events_created_at_index").on(table.createdAt)],
)

/**
 * The one row holds when unauthenticated OAuth dynamic client registration is open. Without a row
 * or after open_until passes, POST /oauth/register is refused without writing OAUTH_KV.
 */
export const clientRegistrationWindow = sqliteTable(
	"client_registration_window",
	{
		singleRow: integer("single_row").primaryKey(),
		openUntil: integer("open_until", { mode: "timestamp" }),
	},
	(table) => [check("client_registration_window_single_row_check", sql`${table.singleRow} = 1`)],
)

/**
 * The tables whose rows a client copies, each with the kind of record a row belongs to. A tag link
 * and an extracted field belong to their document. `change_journal.workerd.test.ts` fails when a
 * table of the database is in neither this list nor the next one, or when a journaled table lacks
 * a trigger, which a migration that rebuilds a table drops without a word.
 */
export const journaledTables = {
	documents: "document",
	document_tags: "document",
	extracted_fields: "document",
	household_members: "household_member",
	senders: "sender",
	categories: "category",
	tags: "tag",
} as const satisfies Record<string, JournaledRecordKind>

/**
 * The tables no client copies: what the archive keeps about contents, credentials, the journal
 * itself, the release check, search deletion work, audit events, and client registration windows.
 */
export const tablesNotReplicated = [
	"contents",
	"api_tokens",
	"application_authorization_codes",
	"authorization_grants",
	"change_journal",
	"change_journal_identity",
	"release_monitoring",
	"pending_search_deletions",
	"audit_events",
	"client_registration_window",
] as const

// Insert schemas parse input that crosses a boundary. Each omits the identifier and the
// timestamps that the database or the Worker assigns.
const managedColumns = { id: true, createdAt: true } as const
const names = z.array(z.string().trim().min(1)).min(1)

export const householdMemberInsertSchema = createInsertSchema(householdMembers, {
	displayName: (schema) => schema.trim().min(1),
	addresseeNames: names,
}).omit(managedColumns)

export const senderInsertSchema = createInsertSchema(senders, {
	name: (schema) => schema.trim().min(1),
}).omit(managedColumns)

export const categoryInsertSchema = createInsertSchema(categories, {
	name: (schema) => schema.trim().min(1),
	expectedFields: z.array(z.string().min(1)),
}).omit(managedColumns)

export const tagInsertSchema = createInsertSchema(tags, {
	name: (schema) => schema.trim().min(1),
	colorHex: (schema) => schema.regex(/^#[0-9a-f]{6}$/),
}).omit(managedColumns)

export const sha256Pattern = /^[0-9a-f]{64}$/

export const documentInsertSchema = createInsertSchema(documents, {
	documentDate: z.iso.date(),
	byteSize: (schema) => schema.int().nonnegative(),
	originalSha256: (schema) => schema.regex(sha256Pattern),
	pageCount: (schema) => schema.int().positive(),
}).omit({
	...managedColumns,
	updatedAt: true,
	indexedAt: true,
	searchIndexItemId: true,
	deletedAt: true,
	recognitionQuarterTurns: true,
})

export const contentInsertSchema = createInsertSchema(contents, {
	sha256: (schema) => schema.regex(sha256Pattern),
}).omit({ createdAt: true })

export const documentTagInsertSchema = createInsertSchema(documentTags)

export const extractedFieldInsertSchema = createInsertSchema(extractedFields, {
	confidenceScore: (schema) => schema.min(0).max(1),
}).omit({ id: true })

export const apiTokenInsertSchema = createInsertSchema(apiTokens, {
	tokenSha256: (schema) => schema.regex(/^[0-9a-f]{64}$/),
	authorizationScope: authorizationScopeSchema,
}).omit({ ...managedColumns, lastUsedAt: true })

export const applicationAuthorizationCodeInsertSchema = createInsertSchema(applicationAuthorizationCodes, {
	description: (schema) => schema.trim().min(1).max(200),
	codeSha256: (schema) => schema.regex(sha256Pattern),
	consentSha256: (schema) => schema.regex(sha256Pattern),
	codeChallenge: (schema) => schema.regex(/^[A-Za-z0-9_-]{43}$/),
	tokenLifetimeDays: (schema) => schema.min(1).max(3650),
}).omit({ ...managedColumns, redeemedAt: true })

export const authorizationGrantInsertSchema = createInsertSchema(authorizationGrants, {
	authorizationScope: authorizationScopeSchema,
}).omit({ ...managedColumns, revokedAt: true })

export const pendingSearchDeletionInsertSchema = createInsertSchema(pendingSearchDeletions).omit({ deletedAt: true })

export const auditEventInsertSchema = createInsertSchema(auditEvents, {
	action: (schema) => schema.trim().min(1),
}).omit(managedColumns)

export const clientRegistrationWindowInsertSchema = createInsertSchema(clientRegistrationWindow)
