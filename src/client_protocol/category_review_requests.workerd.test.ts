import { applyD1Migrations, createExecutionContext, env, reset } from "cloudflare:test"
import { eq } from "drizzle-orm"
import { expect, inject, test } from "vitest"
import { issueApiToken } from "../authentication/api_tokens"
import { connectDatabase } from "../database/client"
import { apiTokens, categories, documents } from "../database/schema"
import { contentObjectKey } from "../ingestion/source_file"
import { createRequestDispatcher } from "../request_dispatch"
import { createInMemorySearchIndex } from "../search/in_memory_search_index"

const documentId = "4d1f0c9e-2a6b-4c3e-9a51-0b7f6e2d8c11"
const other = "0b1c2d3e-4f50-4a61-8b72-c3d4e5f60718"
const suggest = { action: "suggest", only_other: true }

async function prepareReview() {
	await reset()
	await applyD1Migrations(env.DATABASE, inject("databaseMigrations"))
	const database = connectDatabase(env.DATABASE)
	await database.insert(categories).values({ id: other, name: "Other", normalizedName: "other", expectedFields: [] })
	await database.insert(documents).values({
		id: documentId,
		storageObjectKey: "original.pdf",
		mimeType: "application/pdf",
		byteSize: 200,
		status: "archived",
		title: "Midterm 2025",
		categoryId: other,
		updatedAt: new Date(1800000000000),
	})
	const token = (await issueApiToken(database, { description: "App", level: "administer" })).token
	const dispatch = createRequestDispatcher(() => new Response("Access"), false)
	const calls: Array<unknown> = []
	const index = createInMemorySearchIndex()
	const environment = {
		...env,
		ACCESS_TEAM_DOMAIN: "archive-test.cloudflareaccess.com",
		ACCESS_AUD: "test",
		PERSON_ASSIGNMENT_MODEL: "@cf/cloudflare/clef-2",
		AI_RUNTIME: {
			run: (model: string, input: { questions: object }) => {
				calls.push([model, Object.keys(input.questions)])
				return Promise.resolve({ answers: { category: { choice: "Education" } }, usage: { input_tokens: 235 } })
			},
		} as unknown as Ai,
		SEARCH_INDEX: index.searchIndex as AiSearchInstance,
	}
	const send = (body: unknown, credential = token) =>
		dispatch(
			new Request(`https://archive.test/api/v1/documents/${documentId}/category_review`, {
				method: "POST",
				headers: { Authorization: `Bearer ${credential}` },
				body: JSON.stringify(body),
			}),
			environment,
			createExecutionContext(),
		)
	return { database, send, calls, index }
}

test("review asks only about category, changes nothing before approval, and applies the approved suggestion once", async () => {
	const { database, send, calls, index } = await prepareReview()
	await env.DOCUMENT_STORAGE.put(
		contentObjectKey(documentId),
		"Privacy Enhancing Technologies, examination for the fall semester 2025",
	)
	expect(await (await send(suggest)).json()).toEqual({
		result: "suggestion",
		revision: 1800000000,
		current: "Other",
		proposed: "Education",
		title: "Midterm 2025",
	})
	const names = () => database.select({ name: categories.name }).from(categories)
	expect(await names()).toEqual([{ name: "Other" }])
	const approval = { action: "apply", revision: 1800000000, current: "Other", proposed: "Education" }
	expect(await (await send(approval)).json()).toEqual({ result: "applied" })
	expect(await (await send(approval)).json()).toEqual({ result: "skipped" })
	expect(await (await send(suggest)).json()).toEqual({ result: "skipped" })
	expect(await (await send({ ...suggest, only_other: false })).json()).toEqual({ result: "unchanged" })
	expect(
		await database
			.select({ title: documents.title, category: categories.name })
			.from(documents)
			.innerJoin(categories, eq(categories.id, documents.categoryId)),
	).toEqual([{ title: "Midterm 2025", category: "Education" }])
	expect(calls).toEqual([
		["@cf/cloudflare/clef-2", ["category"]],
		["@cf/cloudflare/clef-2", ["category"]],
	])
	expect(index.uploadedItemNames).toHaveLength(1)
})

test("a concurrent edit prevents an approval from changing the document or creating a category", async () => {
	const { database, send, index } = await prepareReview()
	await database.update(documents).set({ title: "Edited" })
	expect(
		await (await send({ action: "apply", revision: 1800000000, current: "Other", proposed: "Education" })).json(),
	).toEqual({ result: "skipped" })
	expect(await database.select({ name: categories.name }).from(categories)).toEqual([{ name: "Other" }])
	expect(index.uploadedItemNames).toEqual([])
})

test("restricted tokens, read tokens and absent text never reach inference", async () => {
	const { database, send, calls } = await prepareReview()
	const read = await issueApiToken(database, { description: "Read", level: "read" })
	const restricted = await issueApiToken(database, { description: "Restricted", level: "administer" })
	await database
		.update(apiTokens)
		.set({ authorizationScope: { level: "administer", metadataOnly: true } })
		.where(eq(apiTokens.id, restricted.listing.id))
	expect((await send(suggest, read.token)).status).toBe(403)
	expect((await send(suggest, restricted.token)).status).toBe(403)
	expect(await (await send(suggest)).json()).toEqual({ result: "skipped" })
	expect(calls).toEqual([])
})
