import { applyD1Migrations, createExecutionContext, env, reset } from "cloudflare:test"
import { beforeEach, expect, inject, test } from "vitest"
import { listRecentAuditEvents } from "../archive/audit_events"
import { connectDatabase } from "../database/client"
import { applicationAuthorizationCodes } from "../database/schema"
import { createRequestDispatcher } from "../request_dispatch"
import { listApiTokens, revokeApiToken } from "./api_tokens"
import { pruneApplicationAuthorizationCodes } from "./application_authorization"

const origin = "https://archive.test"
const iphone = "org.schublade.iphone"
const mac = "org.schublade.application"
// RFC 7636, Appendix B.
const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
const challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
const state = "S".repeat(43)
const consentPath = "/connect/application"
const tokenPath = "/api/v1/application_token"
const signedIn = createRequestDispatcher(() => new Response("archive"), true)
const production = createRequestDispatcher(() => new Response("archive"), false)
const environment = { ...env, ACCESS_TEAM_DOMAIN: "archive-test.cloudflareaccess.com", ACCESS_AUD: "test" }
const database = connectDatabase(env.DATABASE)

beforeEach(async () => {
	await reset()
	await applyD1Migrations(env.DATABASE, inject("databaseMigrations"))
})

function authorization(clientId: string, changes: Record<string, string> = {}) {
	const query = new URLSearchParams({
		response_type: "code",
		client_id: clientId,
		redirect_uri: `${clientId}:/authorization`,
		code_challenge: challenge,
		code_challenge_method: "S256",
		state,
		...changes,
	})
	return new Request(`${origin}${consentPath}?${query}`)
}

async function consent(clientId: string) {
	const page = await signedIn(authorization(clientId), environment, createExecutionContext())
	const text = await page.text()
	expect(page.headers.get("Cache-Control")).toBe("no-store")
	expect(text).toContain(clientId === iphone ? "Connect this iPhone?" : "Connect this Mac?")
	const permission = /<input [^>]*name="level"[^>]*>/.exec(text)?.[0]
	expect(permission).toContain('checked=""')
	expect(permission).toContain('value="administer"')
	const handle = /name="handle" value="([^"]+)"/.exec(text)?.[1]
	const cookie = page.headers.get("Set-Cookie")?.split(";")[0]
	if (!handle || !cookie) throw new Error("Missing browser consent")
	return (decision = "approve", level = "administer", browserCookie = cookie) =>
		signedIn(
			new Request(origin + consentPath, {
				method: "POST",
				headers: { Cookie: browserCookie, Origin: origin },
				body: new URLSearchParams({
					handle,
					decision,
					description: "My device",
					...(level === "read" ? {} : { level }),
					expiration: "never",
				}),
			}),
			environment,
			createExecutionContext(),
		)
}

function exchange(code: string, clientId = iphone, proof = verifier, archive = origin) {
	return production(
		new Request(archive + tokenPath, {
			method: "POST",
			body: new URLSearchParams({
				grant_type: "authorization_code",
				client_id: clientId,
				redirect_uri: `${clientId}:/authorization`,
				code,
				code_verifier: proof,
			}),
		}),
		environment,
		createExecutionContext(),
	)
}

test("a member connects one iPhone, the code is bound to the archive, app and proof key, and Settings can revoke it", async () => {
	const decide = await consent(iphone)
	expect((await decide("approve", "read", "")).status).toBe(400)
	const granted = await decide("approve", "read")
	expect(granted.status).toBe(303)
	const location = new URL(granted.headers.get("Location") ?? "about:blank")
	const code = location.searchParams.get("code") ?? ""
	expect(code).toMatch(/^[a-zA-Z0-9_-]{43}$/)
	expect(location.href).toBe(
		`org.schublade.iphone:/authorization?code=${code}&state=${state}&iss=https%3A%2F%2Farchive.test`,
	)
	expect((await decide()).status).toBe(400)
	for (const attempt of [
		await exchange(code, mac),
		await exchange(code, iphone, "Z".repeat(43)),
		await exchange(code, iphone, verifier, "https://other.test"),
	]) {
		expect(attempt.status).toBe(400)
		expect(await attempt.json()).toEqual({ error: "invalid_grant" })
	}
	expect(await listApiTokens(database)).toEqual([])
	const answers = await Promise.all([exchange(code), exchange(code)])
	expect(answers.map((answer) => answer.status).sort()).toEqual([200, 400])
	const accepted = answers.find((answer) => answer.ok)
	expect(accepted?.headers.get("Cache-Control")).toBe("no-store")
	const credential = await accepted?.json<{ access_token: string }>()
	expect(credential).toEqual({
		access_token: expect.stringMatching(/^schublade_/),
		token_type: "Bearer",
		scope: "read",
	})
	const read = () =>
		production(
			new Request(origin + "/api/v1/authorization", {
				headers: { Authorization: `Bearer ${credential?.access_token}` },
			}),
			environment,
			createExecutionContext(),
		)
	expect((await read()).status).toBe(200)
	const tokens = await listApiTokens(database)
	expect(tokens).toMatchObject([{ description: "My device", level: "read", expiresAt: null }])
	const id = tokens[0]?.id ?? ""
	expect(await listRecentAuditEvents(database)).toMatchObject([
		{ action: "api_token_issued", actorKind: "member_session", targetIdentifier: id },
	])
	await revokeApiToken(database, id)
	expect((await read()).status).toBe(401)
})

test("a Mac can be declined or approved with deletion permission and an expired code cannot be redeemed", async () => {
	const denied = await (await consent(mac))("deny")
	const location = new URL(denied.headers.get("Location") ?? "about:blank")
	expect(location.protocol).toBe("org.schublade.application:")
	expect(location.searchParams.get("error")).toBe("access_denied")
	expect(location.searchParams.has("code")).toBe(false)
	const approve = async () => {
		const response = await (await consent(mac))()
		return new URL(response.headers.get("Location") ?? "about:blank").searchParams.get("code") ?? ""
	}
	const expired = await approve()
	await database.update(applicationAuthorizationCodes).set({ expiresAt: new Date(0) })
	expect((await exchange(expired, mac)).status).toBe(400)
	await pruneApplicationAuthorizationCodes(database, new Date())
	expect(await database.select().from(applicationAuthorizationCodes)).toEqual([])
	const answer = await exchange(await approve(), mac)
	expect(answer.status).toBe(200)
	expect(await listApiTokens(database)).toMatchObject([{ level: "administer" }])
})

test("only fixed callbacks and S256 reach a member's consent page, and only the exact exchange path accepts codes", async () => {
	for (const request of [
		authorization(iphone, { code_challenge_method: "plain" }),
		authorization(iphone, { redirect_uri: "https://other.test" }),
		authorization("unknown"),
	]) {
		const response = await signedIn(request, environment, createExecutionContext())
		expect(response.status).toBe(400)
		expect(response.headers.has("Location")).toBe(false)
	}
	for (const request of [
		authorization(mac),
		new Request(origin + consentPath, { method: "POST" }),
		new Request(origin + tokenPath + "/", { method: "POST" }),
	]) {
		expect((await production(request, environment, createExecutionContext())).status).toBe(403)
	}
	expect((await production(new Request(origin + tokenPath), environment, createExecutionContext())).status).toBe(405)
	expect(
		(
			await production(
				new Request(origin + tokenPath, { method: "POST" }),
				{ ...environment, ACCESS_AUD: "" },
				createExecutionContext(),
			)
		).status,
	).toBe(403)
})
