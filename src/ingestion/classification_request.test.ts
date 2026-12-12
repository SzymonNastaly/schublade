import { expect, test } from "vitest"
import {
	CLASSIFIED_DOCUMENT_CHARACTERS,
	DESCRIBED_PAGE_CHARACTERS,
	buildDescriptionRequest,
	buildFieldExtractionRequest,
	buildFilingRequest,
} from "./classification_request"

const context = {
	markdown: "Rechnung Nr. 4471",
	senderNames: ["Stadtwerke Talbrück GmbH"],
	categoryNames: ["Invoice", "Utility Bill"],
	members: [{ id: "member-1", displayName: "Mira Wiśniewska", addresseeNames: ["Mira Wiśniewska", "M. Wisniewska"] }],
}

test("the filing request offers the recorded categories, then the standard categories not yet recorded", () => {
	const request = buildDescriptionRequest(context)
	const filing = buildFilingRequest("@cf/cloudflare/clef-2", context)
	expect(Object.keys(filing.request?.questions.category?.criteria ?? {})).toEqual([
		"Invoice",
		"Utility Bill",
		"Receipt",
		"Contract",
		"Insurance",
		"Tax Notice",
		"Bank Statement",
		"Medical",
		"Official Identification",
		"Education",
		"Employment",
		"Travel",
		"Housing",
		"Vehicle",
		"Pensions and Benefits",
		"Investment",
		"Business Records",
		"Legal",
		"Civil Records",
		"Public Administration",
		"Event",
		"Manual and Warranty",
		"Publication",
		"Presentation",
		"Other",
	])
	expect(request.messages[0]?.content).not.toContain("Stadtwerke Talbrück GmbH")
	expect(request.messages[0]?.content).not.toContain("Utility Bill")
	expect(request.messages[1]?.content).toContain("<archive_taxonomy>")
	expect(request.messages[1]?.content).toContain('"Stadtwerke Talbrück GmbH"')
	expect(request.messages[1]?.content).not.toContain('"Utility Bill"')
	expect(request.response_format.json_schema.schema.required).toEqual(["title", "sender"])
})

test("the person assignment request chooses among the members and the household, and maps the choice to a member", () => {
	const assignment = buildFilingRequest("@cf/cloudflare/clef-2", context)
	expect({
		model: assignment.request?.model,
		choices: Object.keys(assignment.request?.questions.person?.criteria ?? {}),
		memberIds: [...assignment.memberIds],
		withoutMembers: Object.keys(
			buildFilingRequest("@cf/cloudflare/clef-2", { ...context, members: [] }).request?.questions ?? {},
		),
	}).toEqual({
		model: "clef-2",
		choices: ["Mira Wiśniewska", "household"],
		memberIds: [
			["household", null],
			["Mira Wiśniewska", "member-1"],
		],
		withoutMembers: ["category"],
	})
})

test("every request places the email that delivered a document before the document text", () => {
	const mailContext = {
		...context,
		mail: {
			senderAddress: "mira@example.com",
			subject: "Fwd: Ihre Stromrechnung Oktober",
			bodyText: "Anbei die Rechnung der Stadtwerke.",
		},
	}
	const expectedState = [
		"Email that delivered the document, sent or forwarded by a household member:",
		"From: mira@example.com",
		"Subject: Fwd: Ihre Stromrechnung Oktober",
		"<email>",
		"Anbei die Rechnung der Stadtwerke.",
		"</email>",
		"",
		"Document text:",
		"<document>",
		"Rechnung Nr. 4471",
		"</document>",
	].join("\n")
	expect([
		buildFieldExtractionRequest("@cf/cloudflare/clairic-flash", mailContext).state,
		buildFilingRequest("@cf/cloudflare/clef-2", mailContext).request?.state,
		buildDescriptionRequest(mailContext).messages[1]?.content.split("\n\n<archive_taxonomy>")[0],
	]).toEqual([expectedState, expectedState, expectedState])
})

test("Clairic reads the beginning of a long document, and the description its first page with text", () => {
	const markdown = `## Page 1\n\n## Page 2\n\nRechnung Nr. 4471 ${"x".repeat(100_000)}\n\n## Page 3\n\nAGB`
	const { state } = buildFieldExtractionRequest("@cf/cloudflare/clairic-flash", { ...context, markdown })
	const description =
		buildDescriptionRequest({ ...context, markdown }).messages[1]?.content.split("\n\n<archive_taxonomy>")[0] ?? ""
	expect({
		extraction: { length: state.length, start: state.slice(0, 9) },
		description: { length: description.length, start: description.slice(0, 17) },
	}).toEqual({
		extraction: { length: CLASSIFIED_DOCUMENT_CHARACTERS, start: "## Page 1" },
		description: { length: DESCRIBED_PAGE_CHARACTERS, start: "Rechnung Nr. 4471" },
	})
})

test("an archive above the choice limit keeps every category in the description request", () => {
	const largeArchive = { ...context, categoryNames: Array.from({ length: 256 }, (_, index) => `Subject ${index}`) }
	const filing = buildFilingRequest("@cf/cloudflare/clef-2", largeArchive)
	expect(Object.keys(filing.request?.questions ?? {})).toEqual(["person"])
	const description = buildDescriptionRequest(largeArchive, filing.descriptionCategories)
	expect(description.response_format.json_schema.schema.properties.category?.enum).toContain("Subject 255")
})
