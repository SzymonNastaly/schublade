import {
	buildDescriptionRequest,
	buildFieldExtractionRequest,
	buildPersonAssignmentRequest,
} from "../ingestion/classification_request"
import {
	descriptionResponseSchema,
	fieldExtractionResponseSchema,
	normalizeClassification,
	personAssignmentResponseSchema,
} from "../ingestion/document_classification"
import { normalizeTaxonomyName } from "../ingestion/taxonomy_resolution"
import type { ClassificationContext } from "../ingestion/classification_request"
import type { DocumentClassification } from "../ingestion/document_classification"

export interface ClassificationModels {
	/** A chat model, which writes the title, sender, and category from the first page. */
	description: string
	/** A Clairic model, which reads the amounts, numbers, and dates. */
	classification: string
	/** A Clef model, which chooses the household member the document concerns. */
	personAssignment: string
}

export interface ClassificationResult {
	classification: DocumentClassification
	descriptionInputTokens: number
	descriptionOutputTokens: number
	classificationInputTokens: number
	/** Zero when the household has no members to choose from. */
	personAssignmentInputTokens: number
}

/** Clairic and Clef bill input tokens only, the description model input and output tokens. */
export async function classifyDocument(
	runtime: Ai,
	gatewayIdentifier: string,
	models: ClassificationModels,
	context: ClassificationContext,
): Promise<ClassificationResult> {
	const run = async (modelName: string, inputs: object): Promise<unknown> =>
		runtime.run(modelName, inputs as never, { gateway: { id: gatewayIdentifier } })
	const assignPerson = async () => {
		const personAssignment = buildPersonAssignmentRequest(models.personAssignment, context)
		if (personAssignment === null) return { memberId: null, inputTokens: 0 }
		const response = personAssignmentResponseSchema.parse(await run(models.personAssignment, personAssignment.request))
		const memberId = personAssignment.memberIds.get(response.answers.person.choice)
		if (memberId === undefined) {
			throw new Error(`The person assignment chose ${response.answers.person.choice}, which it was not offered`)
		}
		return { memberId, inputTokens: response.usage.input_tokens }
	}
	const descriptionRequest = buildDescriptionRequest(context)
	const offeredCategories = new Map(
		descriptionRequest.response_format.json_schema.schema.properties.category.enum.map((name) => [
			normalizeTaxonomyName(name),
			name,
		]),
	)
	const [description, fieldExtraction, person] = await Promise.all([
		run(models.description, descriptionRequest).then((response) => descriptionResponseSchema.parse(response)),
		run(models.classification, buildFieldExtractionRequest(models.classification, context)).then((response) =>
			fieldExtractionResponseSchema.parse(response),
		),
		assignPerson(),
	])
	const rawDescription = description.choices[0].message.content
	// Enforce the offered category set locally so a model ignoring JSON-schema enum constraints cannot invent categories.
	const validatedCategory = offeredCategories.get(normalizeTaxonomyName(rawDescription.category)) ?? "Other"
	return {
		classification: normalizeClassification(
			{ ...rawDescription, category: validatedCategory },
			fieldExtraction.answers,
			person.memberId,
		),
		descriptionInputTokens: description.usage.prompt_tokens,
		descriptionOutputTokens: description.usage.completion_tokens,
		classificationInputTokens: fieldExtraction.usage.input_tokens,
		personAssignmentInputTokens: person.inputTokens,
	}
}
