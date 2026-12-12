import { and, eq, isNull, sql } from "drizzle-orm"
import { z } from "zod"
import { announceArchiveChange } from "../archive/archive_changes"
import { auditActorFromCaller, recordAuditEvent } from "../archive/audit_events"
import { taxonomyNameSchema } from "../archive/taxonomy_maintenance"
import { categories, documents, succeedingModificationTime } from "../database/schema"
import { buildFilingRequest } from "../ingestion/classification_request"
import { filingResponseSchema, findStandardCategory } from "../ingestion/document_classification"
import { holdsUsableText } from "../ingestion/document_text"
import { limitRequestBody } from "../ingestion/document_upload"
import { contentObjectKey } from "../ingestion/source_file"
import { normalizeTaxonomyName } from "../ingestion/taxonomy_resolution"
import { indexDocument } from "../search/document_indexing"
import { problem } from "./problem_details"
import type { Caller } from "../authorization/caller_authorization"
import type { ArchiveDatabase } from "../database/client"

type ReviewEnvironment = Pick<
	Env,
	| "DOCUMENT_STORAGE"
	| "AI_RUNTIME"
	| "AI_GATEWAY_IDENTIFIER"
	| "PERSON_ASSIGNMENT_MODEL"
	| "ARCHIVE_COORDINATOR"
	| "SEARCH_INDEX"
>

const reviewRequest = z.discriminatedUnion("action", [
	z.strictObject({ action: z.literal("suggest"), only_other: z.boolean() }),
	z.strictObject({
		action: z.literal("apply"),
		revision: z.int().nonnegative(),
		current: taxonomyNameSchema.nullable(),
		proposed: taxonomyNameSchema,
	}),
])

const eligibleDocument = (documentId: string) =>
	and(eq(documents.id, documentId), isNull(documents.deletedAt), eq(documents.status, "archived"))

/** A preview reads only existing text. It never writes a taxonomy row or starts ingestion. */
async function suggestCategory(
	environment: ReviewEnvironment,
	database: ArchiveDatabase,
	documentId: string,
	onlyOther: boolean,
): Promise<Response> {
	const [record] = await database
		.select({ title: documents.title, current: categories.name, revision: documents.updatedAt })
		.from(documents)
		.leftJoin(categories, eq(categories.id, documents.categoryId))
		.where(eligibleDocument(documentId))
	if (!record || (onlyOther && normalizeTaxonomyName(record.current ?? "") !== "other")) {
		return Response.json({ result: "skipped" })
	}
	const markdown = await (await environment.DOCUMENT_STORAGE.get(contentObjectKey(documentId)))?.text()
	if (!markdown || !holdsUsableText(markdown)) return Response.json({ result: "skipped" })
	const categoryNames = await database.select({ name: categories.name }).from(categories).orderBy(categories.name)
	const model = environment.PERSON_ASSIGNMENT_MODEL
	const filing = buildFilingRequest(model, {
		markdown,
		categoryNames: categoryNames.map(({ name }) => name),
		senderNames: [],
		members: [],
	})
	if (!filing.request) return problem(422, "The category list exceeds the model's choice limit")
	const response = await environment.AI_RUNTIME.run(model, filing.request as never, {
		gateway: { id: environment.AI_GATEWAY_IDENTIFIER },
	})
	const choice = filingResponseSchema.parse(response).answers.category?.choice
	const proposed =
		choice && filing.categoryNames.find((name) => normalizeTaxonomyName(name) === normalizeTaxonomyName(choice))
	if (!proposed) return problem(500, "The classifier did not choose an offered category")
	if (proposed === record.current) return Response.json({ result: "unchanged" })
	return Response.json({
		result: "suggestion",
		title: record.title,
		current: record.current,
		proposed,
		revision: record.revision.getTime() / 1000,
	})
}

/** Both statements require the same revision. A stale suggestion cannot even create an empty category. */
async function applyCategory(
	environment: ReviewEnvironment,
	database: ArchiveDatabase,
	documentId: string,
	caller: Caller,
	change: Extract<z.infer<typeof reviewRequest>, { action: "apply" }>,
): Promise<Response> {
	const key = normalizeTaxonomyName(change.proposed)
	const standard = findStandardCategory(key)
	const current =
		change.current === null
			? isNull(documents.categoryId)
			: eq(documents.categoryId, sql`(select id from categories where name = ${change.current})`)
	const matches = and(eligibleDocument(documentId), eq(documents.updatedAt, new Date(change.revision * 1000)), current)
	const target = sql<string>`(select id from categories where name = ${change.proposed})`
	const update = database
		.update(documents)
		.set({ categoryId: target, updatedAt: succeedingModificationTime() })
		.where(and(matches, sql`${target} is not null`, sql`${documents.categoryId} is not ${target}`))
		.returning({ id: documents.id })
	// A custom category must still exist under the same name. Only a built-in can be created here.
	const changed =
		standard?.name === change.proposed
			? (
					await database.batch([
						database.insert(categories).select(sql`
				select ${crypto.randomUUID()}, ${standard.name}, ${key}, ${JSON.stringify(standard.expectedFields)}, unixepoch()
				from ${documents} where ${matches} on conflict do nothing`),
						update,
					])
				)[1]
			: await update
	if (changed.length === 0) return Response.json({ result: "skipped" })
	await recordAuditEvent(database, {
		...auditActorFromCaller(caller),
		action: "document_category_changed",
		targetIdentifier: documentId,
	})
	await announceArchiveChange(environment)
	try {
		await indexDocument(database, environment.DOCUMENT_STORAGE, environment.SEARCH_INDEX, documentId)
	} catch {
		console.error(`Category change for document ${documentId} awaits the search indexing backfill`)
	}
	return Response.json({ result: "applied" })
}

export async function serveCategoryReview(
	environment: ReviewEnvironment,
	database: ArchiveDatabase,
	request: Request,
	documentId: string,
	caller: Caller,
): Promise<Response> {
	const limited = limitRequestBody(request, 16384)
	const body: unknown = await new Response(limited.body).json().catch(() => undefined)
	if (limited.exceeded()) return problem(413, "The category review request is too large")
	const parsed = reviewRequest.safeParse(body)
	if (!parsed.success) return problem(400, "Send a category suggestion request or a reviewed category change")
	return parsed.data.action === "suggest"
		? suggestCategory(environment, database, documentId, parsed.data.only_other)
		: applyCategory(environment, database, documentId, caller, parsed.data)
}
