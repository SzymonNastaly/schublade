import { z } from "zod"
import { standardCategories } from "./document_classification"
import { firstPageText } from "./document_text"
import { normalizeTaxonomyName } from "./taxonomy_resolution"

/** The email that delivered a document, as context for its classification. */
export const mailContextSchema = z.strictObject({
	senderAddress: z.string(),
	subject: z.string(),
	bodyText: z.string(),
})

export type MailContext = z.infer<typeof mailContextSchema>

export interface ClassificationContext {
	markdown: string
	mail?: MailContext
	senderNames: ReadonlyArray<string>
	categoryNames: ReadonlyArray<string>
	tagNames: ReadonlyArray<string>
	members: ReadonlyArray<{ id: string; displayName: string; addresseeNames: ReadonlyArray<string> }>
}

const currencyCodes = ["EUR", "USD", "GBP", "CHF", "PLN", "CZK", "DKK", "SEK", "NOK"]

/**
 * Clairic reads the whole state once per generated field, and once more for all typed fields
 * together, so every generated value sits in one object: two reads per document. Without
 * `nullable: false`, the object came back null for a document without money fields.
 */
export function buildFieldExtractionRequest(modelName: string, context: ClassificationContext) {
	return {
		model: modelSelector(modelName),
		state: composeClassificationState(context.mail, context.markdown.slice(0, CLASSIFIED_DOCUMENT_CHARACTERS)),
		fields: {
			document: {
				type: "object",
				nullable: false,
				properties: {
					amount: { type: "number", instructions: "Final total to pay, paid, or refunded" },
					currency: {
						type: "enum",
						enum: currencyCodes,
						instructions: "Currency of the amount. The character � marks an unreadable character, most often €",
					},
					iban: { type: "text" },
					invoice_number: { type: "text", instructions: "Invoice, receipt, or transaction number" },
					policy_number: { type: "text", instructions: "Contract or insurance policy number" },
				},
			},
			// Typed fields without source_only: with it, Clairic refused 05.10.2026 as an invalid printed date.
			document_date: { type: "date", instructions: "Date the document was issued" },
			due_date: { type: "date", instructions: "Date by which the amount must be paid" },
			renewal_date: { type: "date", instructions: "Date the contract or policy next renews or ends" },
			cancellation_period: {
				type: "duration",
				unit: "months",
				integer: true,
				instructions: "Notice period (Kündigungsfrist)",
			},
		},
	}
}

/**
 * The description of a document is written by a chat model from its first page, where a letter
 * names its issuer and subject and a publication its title. Clairic, an extraction model, answered
 * a paper's title with null or with its category, and it read the whole text twice for it.
 */
export const DESCRIBED_PAGE_CHARACTERS = 6_000
const MAXIMUM_DESCRIPTION_TAG_COUNT = 3

export function buildDescriptionRequest(context: ClassificationContext) {
	const categoryNames = mergeCategoryNames(context.categoryNames)
	const definitions = new Map(standardCategories.map((category) => [category.name, category.definition]))
	const system = [
		"You file one document of a household archive. Read the first page of its text and answer in JSON.",
		"title: a specific English title that lets a person recognize this document in a list.",
		"- A publication such as a paper, book, article, brochure, or manual keeps the title printed on it, in its own language, such as Revisiting DAgger in the Era of LLM-Agents or Die Uhrmacherin von Talbrück.",
		"- Any other document is titled <issuer> <document type> <period or subject>, all in English: the issuer's short name without its legal form (GmbH, AG, Ltd., e.V.) or a logo abbreviation, the document type translated into English (Kontoauszug is Account Statement, Mietvertrag is Rental Contract, Versicherungsschein is Insurance Policy, Meldebescheinigung is Registration Certificate), then the month and year or the period it covers, or its subject when it covers no period. Examples: Vodafone Kabel Deutschland Invoice October 2026, Stadtwerke Talbrück Electricity Annual Statement 2025-2026, Talbrücker Wohnungsbau Rental Contract Am Lindenhang 7.",
		"- Never use a placeholder such as Unknown, and never an invoice, customer, or contract number.",
		withKnownNames(
			"sender: the legal name of the organization, authority, or person that issued the document, as printed in its imprint, footer, bank details, or signature, with its legal form such as GmbH or AG when printed there, in normal capitalization, without a logo abbreviation. For a publication, its publisher, or its authors when no publisher is printed",
			"When one of these denotes the same issuer, return it exactly",
			context.senderNames,
		),
		"category: the one category below that fits the document's subject, chosen by subject before form, so a bill from a doctor or dentist is Medical and a policy from an insurer is Insurance:",
		...categoryNames.map((name) => {
			const definition = definitions.get(name)
			return definition === undefined ? `- ${name}` : `- ${name}: ${definition}`
		}),
		withKnownNames(
			"tags: zero to three lowercase labels that cut across categories, such as tax-2026 for a document the household needs for its 2026 tax return. Most documents need none, and a tag never repeats the category, the sender, or the document type",
			"Prefer these",
			context.tagNames,
		),
	].join("\n")
	const page = firstPageText(context.markdown).slice(0, DESCRIBED_PAGE_CHARACTERS)
	return {
		messages: [
			{ role: "system", content: system },
			{ role: "user", content: composeClassificationState(context.mail, page) },
		],
		// The answer is about 60 tokens; the limit only stops a model that repeats itself.
		max_completion_tokens: 400,
		temperature: 0,
		// Thinking cost four to six times as much on the test documents, ran out of tokens on five
		// of seventeen, and chose no better.
		chat_template_kwargs: { enable_thinking: false },
		response_format: {
			type: "json_schema",
			json_schema: {
				name: "document_description",
				strict: true,
				schema: {
					type: "object",
					properties: {
						title: { type: "string" },
						sender: { type: ["string", "null"] },
						category: { type: "string", enum: categoryNames },
						tags: { type: "array", items: { type: "string" }, maxItems: MAXIMUM_DESCRIPTION_TAG_COUNT },
					},
					required: ["title", "sender", "category", "tags"],
					additionalProperties: false,
				},
			},
		},
	}
}

const HOUSEHOLD_CHOICE = "household"

/**
 * A Clef question that chooses the member a document concerns. Each choice is a member's
 * display name, so `memberIds` maps the answer back to a member, and `household` to null.
 * Without members, every document concerns the household and no request is needed.
 */
export function buildPersonAssignmentRequest(modelName: string, context: ClassificationContext) {
	if (context.members.length === 0) return null
	const memberIds = new Map<string, string | null>([[HOUSEHOLD_CHOICE, null]])
	const criteria: Record<string, string> = {}
	for (const member of context.members) {
		let choice = member.displayName
		for (let ordinal = 2; memberIds.has(choice); ordinal++) choice = `${member.displayName} ${ordinal}`
		memberIds.set(choice, member.id)
		criteria[choice] =
			`${member.displayName}, printed as ${member.addresseeNames.join(" or ")}, alone: the addressee of a personal letter, the patient, the account holder, or the taxpayer`
	}
	criteria[HOUSEHOLD_CHOICE] =
		"Several members or no particular member, even when addressed to one, such as a joint contract, a policy that insures others, or a shop receipt"
	return {
		memberIds,
		request: {
			model: modelSelector(modelName),
			state: composeClassificationState(context.mail, context.markdown.slice(0, CLASSIFIED_DOCUMENT_CHARACTERS)),
			questions: { person: { type: "choice", instructions: "Whom does the document concern?", criteria } },
		},
	}
}

/** Both models take the short model name, such as clairic-flash, in the body. */
function modelSelector(modelName: string): string {
	return modelName.slice(modelName.lastIndexOf("/") + 1)
}

function withKnownNames(instructions: string, introduction: string, names: ReadonlyArray<string>): string {
	return names.length === 0 ? instructions : `${instructions}. ${introduction}: ${names.join("; ")}`
}

/** Existing names first, then each standard name that no existing name already denotes. */
function mergeCategoryNames(existingNames: ReadonlyArray<string>): Array<string> {
	const existingKeys = new Set(existingNames.map(normalizeTaxonomyName))
	const standardNames = standardCategories
		.map((category) => category.name)
		.filter((name) => !existingKeys.has(normalizeTaxonomyName(name)))
	return [...existingNames, ...standardNames]
}

/**
 * Clairic rejects a request above about 65,000 input tokens and bills the whole text once per read,
 * so the models read the beginning of a long document, where its sender, date, and amounts stand.
 * 24,000 characters hold about eight pages of German paperwork.
 */
export const CLASSIFIED_DOCUMENT_CHARACTERS = 24_000
const CLASSIFIED_MAIL_CHARACTERS = 4_000

/** The document text, preceded by the email that delivered it, if any. */
function composeClassificationState(mail: MailContext | undefined, documentText: string): string {
	if (mail === undefined) return documentText
	return [
		"Email that delivered the document, sent or forwarded by a household member:",
		`From: ${mail.senderAddress}`,
		`Subject: ${mail.subject}`,
		"<email>",
		mail.bodyText.slice(0, CLASSIFIED_MAIL_CHARACTERS),
		"</email>",
		"",
		"Document text:",
		"<document>",
		documentText,
		"</document>",
	].join("\n")
}
