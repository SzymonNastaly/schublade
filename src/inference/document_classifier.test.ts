import { expect, test } from "vitest"
import recording from "../../test_fixtures/inference_recordings/electricity_invoice_scanned.json"
import { classifyDocument } from "./document_classifier"

const models = {
	description: "@cf/google/gemma-4-26b-a4b-it",
	classification: "@cf/cloudflare/clairic-flash",
	personAssignment: "@cf/cloudflare/clef-2",
}

test("Clef chooses the category even without household members and supersedes any category in the description", async () => {
	const responses: Record<string, unknown> = {
		[models.description]: recording.descriptionResponse,
		[models.classification]: recording.classificationResponse,
		[models.personAssignment]: { answers: { category: { choice: "utility bill" } }, usage: { input_tokens: 246 } },
	}
	const runtime = { run: (model: string) => Promise.resolve(responses[model]) } as unknown as Ai
	const result = await classifyDocument(runtime, "archive", models, {
		markdown: "Electricity bill",
		senderNames: [],
		categoryNames: ["Utility Bill"],
		members: [],
	})
	expect(result.classification.categoryName).toBe("Utility Bill")
	expect(result.classification.personMemberId).toBeNull()
	expect(result.personAssignmentInputTokens).toBe(246)
})
