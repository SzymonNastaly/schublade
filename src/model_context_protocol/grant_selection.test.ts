import { expect, test } from "vitest"
import { renderConsentPage } from "./consent_page"
import { describeAuthorizationScope, grantedAuthorizationScope } from "./grant_selection"
import type { ConsentDescription } from "@cloudflare/workers-oauth-provider"

const formOf = (...entries: Array<[string, string]>) => {
	const form = new FormData()
	for (const [name, value] of entries) form.append(name, value)
	return form
}

test("grantedAuthorizationScope reads the consent form and refuses a form that selects nothing usable", () => {
	expect(grantedAuthorizationScope(formOf(["access", "everything"], ["allowedTags", "ignored"]))).toEqual({
		level: "read",
	})
	expect(
		grantedAuthorizationScope(formOf(["access", "everything"], ["metadataOnly", "true"], ["allowedTags", "ignored"])),
	).toEqual({
		level: "read",
		metadataOnly: true,
	})
	expect(
		grantedAuthorizationScope(
			formOf(
				["access", "selected"],
				["allowedHouseholdMembers", "jonas"],
				["allowedHouseholdMembers", "household"],
				["allowedCategories", "invoice"],
				["allowedCategories", "invoice"],
				["deniedTags", "private"],
				["metadataOnly", "true"],
			),
		),
	).toEqual({
		level: "read",
		allowedHouseholdMembers: ["jonas", "household"],
		allowedCategories: ["invoice"],
		deniedTags: ["private"],
		metadataOnly: true,
	})
	expect(grantedAuthorizationScope(formOf(["access", "selected"], ["metadataOnly", "true"]))).toBeUndefined()
	expect(grantedAuthorizationScope(formOf(["access", "selected"]))).toBeUndefined()
	expect(grantedAuthorizationScope(formOf(["allowedCategories", "invoice"]))).toBeUndefined()
})

const facets = {
	members: [{ id: "jonas", name: "Jonas Becker", documentCount: 2 }],
	householdDocumentCount: 1,
	senders: [{ id: "werkhof", name: "Werkhof", documentCount: 1 }],
	categories: [{ id: "invoice", name: "<Invoice>", documentCount: 2, expectedFields: [] }],
	tags: [{ id: "private", name: "private", documentCount: 3 }],
}

test("describeAuthorizationScope names what a grant admits", () => {
	expect(describeAuthorizationScope({ level: "read" }, facets)).toBe("All documents")
	expect(describeAuthorizationScope({ level: "read", metadataOnly: true }, facets)).toBe(
		"All documents (metadata only, no full text)",
	)
	expect(
		describeAuthorizationScope(
			{
				level: "read",
				allowedHouseholdMembers: ["household", "jonas"],
				allowedSenders: ["werkhof"],
				deniedTags: ["private", "gone"],
				metadataOnly: true,
			},
			facets,
		),
	).toBe(
		"People: Whole household, Jonas Becker. Senders: Werkhof. Excluding tags: private, Unknown (metadata only, no full text)",
	)
})

const consent: ConsentDescription = {
	clientId: "client",
	clientName: '<script>alert("name")</script>',
	redirectUri: "http://127.0.0.1:9000/callback",
	redirectHost: "127.0.0.1",
	redirectIsLoopback: true,
	scope: [],
}

test("the consent page escapes the name a client chose and warns about a local program", () => {
	const page = renderConsentPage({ consent, handle: "handle-value", facets })

	expect(page).not.toContain("<script>alert")
	expect(page).toContain("&lt;script&gt;alert")
	expect(page).toContain("&lt;Invoice&gt; (2)")
	expect(page).toContain("Whole household (1)")
	expect(page).toContain("Jonas Becker (2)")
	expect(page).toContain('name="metadataOnly"')
	expect(page).toContain("Access goes to a program on this computer")
	expect(page).toContain('value="handle-value"')
})
