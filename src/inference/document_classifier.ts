import {
	buildDescriptionRequest,
	buildFieldExtractionRequest,
	buildFilingRequest,
} from "../ingestion/classification_request"
import {
	descriptionResponseSchema,
	fieldExtractionResponseSchema,
	filingResponseSchema,
	normalizeClassification,
} from "../ingestion/document_classification"
import { normalizeTaxonomyName } from "../ingestion/taxonomy_resolution"
import type { ClassificationContext } from "../ingestion/classification_request"
import type { DocumentClassification } from "../ingestion/document_classification"

export interface ClassificationModels {
	/** A chat model that writes the title and sender from the first page. */
	description: string
	/** A Clairic model, which reads the amounts, numbers, and dates. */
	classification: string
	/** The existing person assignment setting selects the model for both filing decisions. */
	personAssignment: string
}

export interface ClassificationResult {
	classification: DocumentClassification
	descriptionInputTokens: number
	descriptionOutputTokens: number
	classificationInputTokens: number
	/** Input for both filing decisions, reported under the original workflow field. */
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
	const filing = buildFilingRequest(models.personAssignment, context)
	const descriptionRequest = buildDescriptionRequest(context, filing.descriptionCategories)
	const [description, fieldExtraction, decisions] = await Promise.all([
		run(models.description, descriptionRequest).then((response) => descriptionResponseSchema.parse(response)),
		run(models.classification, buildFieldExtractionRequest(models.classification, context)).then((response) =>
			fieldExtractionResponseSchema.parse(response),
		),
		filing.request === null
			? null
			: run(models.personAssignment, filing.request).then((response) => filingResponseSchema.parse(response)),
	])
	const rawDescription = description.choices[0].message.content
	const choice = filing.descriptionCategories ? rawDescription.category : decisions?.answers.category?.choice
	if (choice === undefined) throw new Error("The classification omitted the document category")
	const offeredCategories = new Map(filing.categoryNames.map((name) => [normalizeTaxonomyName(name), name]))
	const category = offeredCategories.get(normalizeTaxonomyName(choice)) ?? "Other"
	let memberId: string | null = null
	if (filing.request?.questions.person) {
		const person = decisions?.answers.person?.choice
		if (person === undefined || !filing.memberIds.has(person)) {
			throw new Error("The assignment did not choose an offered household member or the household")
		}
		memberId = filing.memberIds.get(person) ?? null
	}
	return {
		classification: normalizeClassification({ ...rawDescription, category }, fieldExtraction.answers, memberId),
		descriptionInputTokens: description.usage.prompt_tokens,
		descriptionOutputTokens: description.usage.completion_tokens,
		classificationInputTokens: fieldExtraction.usage.input_tokens,
		personAssignmentInputTokens: decisions?.usage.input_tokens ?? 0,
	}
}
