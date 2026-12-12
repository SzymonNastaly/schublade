import { z } from "zod"
import { normalizeTaxonomyName } from "./taxonomy_resolution"

type ExtractedFieldType = "number" | "text" | "date"

export const extractedFieldTypes = {
	amount: "number",
	currency: "text",
	due_date: "date",
	iban: "text",
	invoice_number: "text",
	policy_number: "text",
	renewal_date: "date",
	cancellation_period: "text",
} as const satisfies Record<string, ExtractedFieldType>

export type ExtractedFieldKey = keyof typeof extractedFieldTypes

export const extractedFieldKeys = Object.keys(extractedFieldTypes) as Array<ExtractedFieldKey>

const invoiceFields: ReadonlyArray<ExtractedFieldKey> = ["amount", "currency", "due_date", "iban", "invoice_number"]
const contractFields: ReadonlyArray<ExtractedFieldKey> = ["policy_number", "renewal_date", "cancellation_period"]

/**
 * The standard categories that the classification requests offer, each with the definition the
 * decision request states and the fields the classifier extracts for it.
 */
export const standardCategories: ReadonlyArray<{
	name: string
	definition: string
	expectedFields: ReadonlyArray<ExtractedFieldKey>
}> = [
	{
		name: "Invoice",
		definition: "a bill or annual statement that asks for or confirms a payment for goods, services, or utilities",
		expectedFields: invoiceFields,
	},
	{
		name: "Receipt",
		definition: "proof of a purchase already paid at a till or online",
		expectedFields: invoiceFields,
	},
	{
		name: "Contract",
		definition: "an agreement or its terms, such as a rental contract or general terms and conditions",
		expectedFields: contractFields,
	},
	{
		name: "Insurance",
		definition: "a policy, a premium notice, or a claim from an insurer",
		expectedFields: contractFields,
	},
	{ name: "Tax Notice", definition: "an assessment or letter from a tax office", expectedFields: [] },
	{ name: "Bank Statement", definition: "an account statement from a bank", expectedFields: [] },
	{
		name: "Medical",
		definition: "a document from a doctor, dentist, hospital, or health insurer about a person's health or treatment",
		expectedFields: [],
	},
	{
		name: "Official Identification",
		definition:
			"a passport, identity card, driving licence, residence permit or municipal residence registration certificate",
		expectedFields: [],
	},
	{
		name: "Education",
		definition:
			"school and university records, report cards, transcripts, enrollment, study plans, diplomas, exams, exercise sheets, course notes and lecture slides (Zeugnis, Leistungsüberblick, Immatrikulation, Klausur)",
		expectedFields: [],
	},
	{
		name: "Employment",
		definition:
			"job applications, offers, employment agreements, staff questionnaires, payslips, references and termination letters (Personalfragebogen, Lohnabrechnung, Arbeitszeugnis)",
		expectedFields: ["amount", "currency"],
	},
	{
		name: "Travel",
		definition:
			"journey itineraries, transport tickets, boarding passes, seat reservations, hotel and rental car bookings, even when they include a fare (Reiseübersicht, Fahrkarte)",
		expectedFields: ["amount", "currency"],
	},
	{
		name: "Housing",
		definition:
			"property records, handover reports, rental deposits, rent changes, building repairs and correspondence with a landlord. File leases under Contract and utility bills under Invoice",
		expectedFields: ["amount", "currency", "due_date"],
	},
	{
		name: "Vehicle",
		definition:
			"vehicle registration, inspection, service history, roadworthiness certificates and parking permits for a vehicle",
		expectedFields: [],
	},
	{
		name: "Pensions and Benefits",
		definition:
			"pension entitlements, retirement projections, social security, unemployment, parental or child benefit decisions",
		expectedFields: ["amount", "currency"],
	},
	{
		name: "Investment",
		definition: "securities trades, portfolio statements, dividends and investment reports for an investor",
		expectedFields: ["amount", "currency"],
	},
	{
		name: "Business Records",
		definition:
			"company formation, commercial register filings, company accounts, balance sheets, valuations, shareholder resolutions and meeting minutes",
		expectedFields: [],
	},
	{
		name: "Legal",
		definition:
			"court filings, legal proceedings, correspondence with a lawyer, powers of attorney, wills and notarial deeds",
		expectedFields: [],
	},
	{
		name: "Civil Records",
		definition: "birth, marriage, partnership, adoption, divorce and death certificates, and family register extracts",
		expectedFields: [],
	},
	{
		name: "Public Administration",
		definition:
			"government applications, permits, official decisions, fines and notices outside a more specific category",
		expectedFields: ["due_date"],
	},
	{
		name: "Event",
		definition:
			"event admission tickets, registrations and invitations for concerts, conferences, sports or cultural events",
		expectedFields: ["amount", "currency"],
	},
	{
		name: "Manual and Warranty",
		definition:
			"product instructions, installation guides, service manuals, warranty certificates and product guarantees",
		expectedFields: [],
	},
	{
		name: "Publication",
		definition: "standalone research papers, journal articles, books, reports and brochures for general readers",
		expectedFields: [],
	},
	{
		name: "Presentation",
		definition:
			"standalone slide decks from webinars, conferences or talks, including medical talks. File course lectures under Education",
		expectedFields: [],
	},
	{ name: "Other", definition: "a document that no other category fits", expectedFields: [] },
]

/** Existing names take precedence, including a household's spelling of a standard name. */
export function offeredCategoryNames(existingNames: ReadonlyArray<string>): Array<string> {
	const existingKeys = new Set(existingNames.map(normalizeTaxonomyName))
	const standardNames = standardCategories
		.map((category) => category.name)
		.filter((name) => !existingKeys.has(normalizeTaxonomyName(name)))
	return [...existingNames, ...standardNames]
}

/** The standard category that a category name denotes, if any. */
export function findStandardCategory(normalizedName: string) {
	return standardCategories.find((category) => normalizeTaxonomyName(category.name) === normalizedName)
}

const typedAnswerSchema = z.object({ value: z.union([z.string(), z.number()]).nullable(), confidence: z.number() })

/** The answers of a Clairic request built by buildFieldExtractionRequest. */
export const fieldExtractionResponseSchema = z.object({
	answers: z.object({
		document: z.object({
			value: z.object({
				amount: z.number().nullable(),
				currency: z.string().nullable(),
				iban: z.string().nullable(),
				invoice_number: z.string().nullable(),
				policy_number: z.string().nullable(),
			}),
		}),
		document_date: typedAnswerSchema,
		due_date: typedAnswerSchema,
		renewal_date: typedAnswerSchema,
		cancellation_period: typedAnswerSchema,
	}),
	usage: z.object({ input_tokens: z.number() }),
})

type FieldExtractionAnswers = z.infer<typeof fieldExtractionResponseSchema>["answers"]

const documentDescriptionSchema = z.object({
	title: z.string(),
	sender: z.string().nullable(),
	category: z.string().optional(),
})

type DocumentDescription = z.infer<typeof documentDescriptionSchema> & { category: string }

/**
 * The chat completion of a request built by buildDescriptionRequest, with its JSON content parsed.
 * A completion cut off at its token limit holds no whole answer, so it fails the parse.
 */
export const descriptionResponseSchema = z.object({
	choices: z.tuple([
		z.object({
			message: z.object({
				content: z
					.string()
					.transform((content, context): unknown => {
						try {
							return JSON.parse(content)
						} catch {
							context.addIssue({ code: "custom", message: "The description is no JSON document" })
							return z.NEVER
						}
					})
					.pipe(documentDescriptionSchema),
			}),
			finish_reason: z.literal("stop"),
		}),
	]),
	usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }),
})

/** The caller requires the answer to every question it asked. */
const decisionSchema = z.object({ choice: z.string() })
export const filingResponseSchema = z.object({
	answers: z.object({ person: decisionSchema.optional(), category: decisionSchema.optional() }),
	usage: z.object({ input_tokens: z.number() }),
})

type ExtractedField =
	| { fieldKey: ExtractedFieldKey; fieldType: "number"; value: number; confidence: number | null }
	| { fieldKey: ExtractedFieldKey; fieldType: "text" | "date"; value: string; confidence: number | null }

export interface DocumentClassification {
	title: string | null
	documentDate: string | null
	senderName: string | null
	categoryName: string | null
	/** Null assigns the document to the whole household. */
	personMemberId: string | null
	extractedFields: Array<ExtractedField>
}

export const MAXIMUM_TAG_COUNT = 5

const currencySymbols: Record<string, string> = { "€": "EUR", $: "USD", "£": "GBP" }

function normalizeText(value: string): string | null {
	const text = value.replace(/\s+/g, " ").trim()
	return text === "" ? null : text
}

/** Accepts an ISO 8601 calendar date or a German `DD.MM.YYYY` date and returns ISO 8601. */
function normalizeCalendarDate(value: string): string | null {
	const text = value.trim()
	const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
	const germanMatch = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text)
	const [year, month, day] = isoMatch
		? [isoMatch[1], isoMatch[2], isoMatch[3]].map(Number)
		: germanMatch
			? [germanMatch[3], germanMatch[2], germanMatch[1]].map(Number)
			: []
	if (year === undefined || month === undefined || day === undefined) return null
	const date = new Date(Date.UTC(year, month - 1, day))
	if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
	return date.toISOString().slice(0, 10)
}

function normalizeCurrencyCode(value: string): string | null {
	const text = value.trim()
	const code = currencySymbols[text] ?? text.toUpperCase()
	return /^[A-Z]{3}$/.test(code) ? code : null
}

/** The archive value of a field, or null when the value does not fit the field's type. */
export function normalizeFieldValue(fieldKey: ExtractedFieldKey, value: string | number): string | number | null {
	if (extractedFieldTypes[fieldKey] === "number") {
		return typeof value === "number" && Number.isFinite(value) ? Math.round(value * 100) / 100 : null
	}
	const text = String(value)
	switch (fieldKey) {
		case "currency":
			return normalizeCurrencyCode(text)
		case "iban":
			return normalizeText(text.replace(/\s+/g, "").toUpperCase())
		default:
			return extractedFieldTypes[fieldKey] === "date" ? normalizeCalendarDate(text) : normalizeText(text)
	}
}

// Below this confidence, Clairic's typed dates on the test documents were invented, never read.
const MINIMUM_TYPED_CONFIDENCE = 0.2

type TypedAnswer = z.infer<typeof typedAnswerSchema>

function typedValue(answer: TypedAnswer) {
	return answer.value === null || answer.confidence < MINIMUM_TYPED_CONFIDENCE ? null : answer.value
}

/**
 * Clairic reports one confidence for the generated object, the probability of the whole
 * sequence, which says nothing about one field, so generated fields carry none.
 */
function normalizeExtractedFields(answers: FieldExtractionAnswers): Array<ExtractedField> {
	const generated = answers.document.value
	const typed = (answer: TypedAnswer) => ({ value: typedValue(answer), confidence: answer.confidence })
	const cancellationMonths = typedValue(answers.cancellation_period)
	const rawValues: Record<ExtractedFieldKey, { value: string | number | null; confidence: number | null }> = {
		amount: { value: generated.amount, confidence: null },
		currency: { value: generated.currency, confidence: null },
		due_date: typed(answers.due_date),
		iban: { value: generated.iban, confidence: null },
		invoice_number: { value: generated.invoice_number, confidence: null },
		policy_number: { value: generated.policy_number, confidence: null },
		renewal_date: typed(answers.renewal_date),
		cancellation_period: {
			value: cancellationMonths === null ? null : `P${cancellationMonths}M`,
			confidence: answers.cancellation_period.confidence,
		},
	}
	const extractedFields: Array<ExtractedField> = []
	for (const fieldKey of extractedFieldKeys) {
		const { value: rawValue, confidence } = rawValues[fieldKey]
		if (rawValue === null) continue
		const value = normalizeFieldValue(fieldKey, rawValue)
		const fieldConfidence = confidence === null ? null : Math.min(1, Math.max(0, confidence))
		if (typeof value === "number") {
			extractedFields.push({ fieldKey, fieldType: "number", value, confidence: fieldConfidence })
		} else if (typeof value === "string") {
			const fieldType = extractedFieldTypes[fieldKey] === "date" ? "date" : "text"
			extractedFields.push({ fieldKey, fieldType, value, confidence: fieldConfidence })
		}
	}
	return extractedFields
}

const MAXIMUM_TAXONOMY_LABEL_CHARACTERS = 160

/** A name without a letter or digit cannot identify a sender, category, or tag. */
function normalizeTaxonomyLabel(value: string): string | null {
	const text = normalizeText(value)?.slice(0, MAXIMUM_TAXONOMY_LABEL_CHARACTERS).trim() ?? null
	return text === null || normalizeTaxonomyName(text) === "" ? null : text
}

/**
 * The title and sender, the filing decisions and Clairic's extracted fields. A null member
 * denotes the household.
 */
export function normalizeClassification(
	description: DocumentDescription,
	answers: FieldExtractionAnswers,
	personMemberId: string | null,
): DocumentClassification {
	const documentDate = typedValue(answers.document_date)
	return {
		title: normalizeText(description.title),
		documentDate: documentDate === null ? null : normalizeCalendarDate(String(documentDate)),
		senderName: description.sender === null ? null : normalizeTaxonomyLabel(description.sender),
		categoryName: normalizeTaxonomyLabel(description.category),
		personMemberId,
		extractedFields: normalizeExtractedFields(answers),
	}
}
