import { AuthorizationError, OAuthAuthorizationServer } from "@cloudflare/workers-oauth-provider"
import { and, eq, gt, isNull, lt } from "drizzle-orm"
import { base64url } from "jose"
import { z } from "zod"
import { APPLICATION_TOKEN_PATH, CLIENT_PATH_PREFIX } from "../client_protocol/client_paths"
import { connectDatabase } from "../database/client"
import { applicationAuthorizationCodeInsertSchema, applicationAuthorizationCodes } from "../database/schema"
import { credentialDigest, issueApplicationToken } from "./api_tokens"
import { renderApplicationConsent } from "./application_consent_page"
import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider"
import type { Caller } from "../authorization/caller_authorization"
import type { ArchiveDatabase } from "../database/client"

export const APPLICATION_CONSENT_PATH = "/connect/application"

// These public clients have exactly one callback each. A dynamically registered MCP client
// can never choose a callback or request a credential here.
const applications = {
	"org.schublade.iphone": "iPhone",
	"org.schublade.application": "Mac",
} as const
const clientIdentifier = z.enum(["org.schublade.iphone", "org.schublade.application"])
const randomValue = z.string().regex(/^[A-Za-z0-9_-]{43}$/)
const authorizationRequest = z.strictObject({
	response_type: z.literal("code"),
	client_id: clientIdentifier,
	redirect_uri: z.string(),
	state: randomValue,
	code_challenge: randomValue,
	code_challenge_method: z.literal("S256"),
})
const tokenRequest = z.strictObject({
	grant_type: z.literal("authorization_code"),
	client_id: clientIdentifier,
	redirect_uri: z.string(),
	code: randomValue,
	code_verifier: z.string().regex(/^[a-zA-Z0-9._~-]{43,128}$/),
})
const approvalForm = z.strictObject({
	handle: randomValue,
	decision: z.enum(["approve", "deny"]),
	description: z.string(),
	level: z.enum(["read", "administer"]).default("read"),
	expiration: z.enum(["never", "30", "90", "365"]),
})
const callback = (clientId: string) => `${clientId}:/authorization`
const invalidConsent = () =>
	new Response("This request is invalid or has expired. Start again in Schublade.", { status: 400 })

/** Reject repeated parameters, including two redirects or two different permission levels. */
function parameters(values: URLSearchParams) {
	if (new Set(values.keys()).size !== values.size) return undefined
	return Object.fromEntries(values)
}

async function submittedParameters(request: Request) {
	if (request.headers.get("Content-Type")?.split(";")[0]?.trim() !== "application/x-www-form-urlencoded")
		return undefined
	// Both native clients and the browser submit short, fixed-length forms.
	if (!request.body) return undefined
	const reader = request.body.getReader()
	const decoder = new TextDecoder()
	let text = ""
	for (;;) {
		const { done, value } = await reader.read()
		if (done) return parameters(new URLSearchParams(text + decoder.decode()))
		if (text.length + value.byteLength > 4096) {
			await reader.cancel()
			return undefined
		}
		text += decoder.decode(value, { stream: true })
	}
}

async function showConsent(oauth: OAuthHelpers, address: URL) {
	const parsed = authorizationRequest.safeParse(parameters(address.searchParams))
	if (!parsed.success || parsed.data.redirect_uri !== callback(parsed.data.client_id)) return invalidConsent()
	const request = parsed.data
	const { handle, headers } = await oauth.beginConsent({
		responseType: "code",
		clientId: request.client_id,
		redirectUri: request.redirect_uri,
		state: request.state,
		codeChallenge: request.code_challenge,
		codeChallengeMethod: "S256",
		issuer: address.origin,
		resource: address.origin + CLIENT_PATH_PREFIX,
		scope: ["read"],
	})
	headers.set("Content-Type", "text/html; charset=utf-8")
	headers.set(
		"Content-Security-Policy",
		`default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; form-action 'self' ${request.client_id}:; base-uri 'none'; frame-ancestors 'none'`,
	)
	return new Response(renderApplicationConsent(address.host, applications[request.client_id], handle), { headers })
}

async function decideConsent(
	database: ArchiveDatabase,
	oauth: OAuthHelpers,
	request: Request,
	origin: string,
	memberEmail?: string,
) {
	const form = approvalForm.safeParse(await submittedParameters(request))
	if (!form.success) return invalidConsent()
	const { handle, decision, description, level, expiration } = form.data
	const result =
		decision === "deny"
			? await oauth.denyConsent(request, handle)
			: await oauth.approveConsent(request, handle, { scope: [level] })
	const { request: approved, headers } = result
	const client = clientIdentifier.safeParse(approved.clientId)
	if (
		!client.success ||
		approved.issuer !== origin ||
		approved.resource !== origin + CLIENT_PATH_PREFIX ||
		approved.redirectUri !== callback(client.data) ||
		approved.codeChallengeMethod !== "S256"
	)
		return invalidConsent()
	if (decision === "deny") return new Response(null, { status: 303, headers })

	const code = base64url.encode(crypto.getRandomValues(new Uint8Array(32)))
	const record = applicationAuthorizationCodeInsertSchema.safeParse({
		codeSha256: await credentialDigest(code),
		consentSha256: await credentialDigest(handle),
		codeChallenge: approved.codeChallenge,
		archiveOrigin: origin,
		clientId: client.data,
		level,
		description: description.trim() || `Schublade on ${applications[client.data]}`,
		tokenLifetimeDays: expiration === "never" ? null : Number(expiration),
		memberEmail,
		expiresAt: new Date(Date.now() + 60_000),
	})
	if (!record.success) return invalidConsent()
	const [created] = await database
		.insert(applicationAuthorizationCodes)
		.values(record.data)
		.onConflictDoNothing()
		.returning({ id: applicationAuthorizationCodes.id })
	if (!created) return invalidConsent()
	const destination = new URL(approved.redirectUri)
	destination.search = new URLSearchParams({ code, state: approved.state, iss: origin }).toString()
	headers.set("Location", destination.href)
	return new Response(null, { status: 303, headers })
}

/** Only an Access member can approve. The provider binds the form to this browser, with
 * separate cookies from MCP. The archive owns the fixed client registrations and token store. */
export async function serveApplicationConsent(
	environment: Pick<Env, "OAUTH_KV" | "DATABASE">,
	request: Request,
	caller: Caller,
): Promise<Response> {
	if (caller.kind !== "member_session") return new Response("Sign in to your archive.", { status: 403 })
	const address = new URL(request.url)
	if (address.protocol !== "https:") return invalidConsent()
	const oauth = new OAuthAuthorizationServer<typeof environment>({
		issuer: address.origin,
		authorizeEndpoint: APPLICATION_CONSENT_PATH,
		tokenEndpoint: APPLICATION_TOKEN_PATH,
		resources: [address.origin + CLIENT_PATH_PREFIX],
		scopesSupported: ["read", "administer"],
		cookiePrefix: "__Host-schublade-app-",
		allowPrivateUseRedirectUris: true,
	}).getOAuthApi(environment)
	try {
		if (request.method === "GET") return await showConsent(oauth, address)
		if (request.method === "POST")
			return await decideConsent(
				connectDatabase(environment.DATABASE),
				oauth,
				request,
				address.origin,
				caller.memberEmail,
			)
		return new Response(null, { status: 405, headers: { Allow: "GET, POST" } })
	} catch (error) {
		if (error instanceof AuthorizationError) return invalidConsent()
		throw error
	}
}

/** The anonymous endpoint accepts only a code and its S256 verifier. One conditional D1 write
 * claims a valid code even when two exchanges arrive at different locations at the same time. */
export async function exchangeApplicationCode(database: ArchiveDatabase, request: Request): Promise<Response> {
	const address = new URL(request.url)
	const parsed = tokenRequest.safeParse(await submittedParameters(request))
	if (
		address.protocol !== "https:" ||
		address.search ||
		!parsed.success ||
		parsed.data.redirect_uri !== callback(parsed.data.client_id)
	) {
		return Response.json({ error: "invalid_request" }, { status: 400 })
	}
	const { code, client_id: clientId, code_verifier: verifier } = parsed.data
	const challenge = base64url.encode(
		new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))),
	)
	const codes = applicationAuthorizationCodes
	const now = new Date()
	const [approval] = await database
		.update(codes)
		.set({ redeemedAt: now })
		.where(
			and(
				eq(codes.codeSha256, await credentialDigest(code)),
				eq(codes.archiveOrigin, address.origin),
				eq(codes.clientId, clientId),
				eq(codes.codeChallenge, challenge),
				gt(codes.expiresAt, now),
				isNull(codes.redeemedAt),
			),
		)
		.returning()
	if (!approval) return Response.json({ error: "invalid_grant" }, { status: 400 })
	const { token } = await issueApplicationToken(
		database,
		{ kind: "member_session", memberEmail: approval.memberEmail ?? undefined },
		{ description: approval.description, level: approval.level, expiresInDays: approval.tokenLifetimeDays },
	)
	return Response.json(
		{
			token_type: "Bearer",
			access_token: token,
			scope: approval.level,
			...(approval.tokenLifetimeDays !== null && { expires_in: approval.tokenLifetimeDays * 86400 }),
		},
		{ headers: { Pragma: "no-cache" } },
	)
}

export async function pruneApplicationAuthorizationCodes(database: ArchiveDatabase, now: Date) {
	await database
		.delete(applicationAuthorizationCodes)
		.where(lt(applicationAuthorizationCodes.expiresAt, new Date(now.getTime() - 600_000)))
}
