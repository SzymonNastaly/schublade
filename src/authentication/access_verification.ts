import { createRemoteJWKSet, errors, jwtVerify } from "jose"
import type { JWTVerifyGetKey } from "jose"
import type { Caller } from "../authorization/caller_authorization"

interface AccessEnvironment {
	ACCESS_TEAM_DOMAIN: string
	ACCESS_AUD: string
}

type AccessDenialReason =
	| "access_unconfigured"
	| "assertion_missing"
	| "assertion_expired"
	| "audience_mismatch"
	| "issuer_mismatch"
	| "service_token_unaccepted"
	| "assertion_invalid"

type KeySetResolver = (issuer: string) => JWTVerifyGetKey

type MemberSessionHandler = (
	request: Request,
	caller: Extract<Caller, { kind: "member_session" }>,
) => Response | Promise<Response>

const ASSERTION_HEADER = "Cf-Access-Jwt-Assertion"

// A key set fetches and caches the signing keys of one Access team for the life of the isolate.
const remoteKeySets = new Map<string, JWTVerifyGetKey>()

function resolveRemoteKeySet(issuer: string): JWTVerifyGetKey {
	let keySet = remoteKeySets.get(issuer)
	if (!keySet) {
		keySet = createRemoteJWKSet(new URL("/cdn-cgi/access/certs", issuer))
		remoteKeySets.set(issuer, keySet)
	}
	return keySet
}

function denialReasonOf(error: unknown): AccessDenialReason {
	if (error instanceof errors.JWTExpired) return "assertion_expired"
	if (error instanceof errors.JWTClaimValidationFailed && error.claim === "aud") return "audience_mismatch"
	if (error instanceof errors.JWTClaimValidationFailed && error.claim === "iss") return "issuer_mismatch"
	if (error instanceof errors.JOSEError) return "assertion_invalid"
	throw error
}

/** Whether both Access configuration variables are non-empty. */
export function isAccessConfigured(environment: AccessEnvironment): boolean {
	return environment.ACCESS_TEAM_DOMAIN.trim() !== "" && environment.ACCESS_AUD.trim() !== ""
}

type AccessVerification = { kind: "admitted"; memberEmail?: string } | { kind: "denied"; reason: AccessDenialReason }

async function verifyAccessAssertion(
	request: Request,
	environment: AccessEnvironment,
	resolveKeySet: KeySetResolver,
): Promise<AccessVerification> {
	if (!isAccessConfigured(environment)) return { kind: "denied", reason: "access_unconfigured" }
	const teamDomain = environment.ACCESS_TEAM_DOMAIN.trim()
	const audience = environment.ACCESS_AUD.trim()
	const assertion = request.headers.get(ASSERTION_HEADER)
	if (!assertion) return { kind: "denied", reason: "assertion_missing" }
	const issuer = `https://${teamDomain}`
	try {
		const { payload } = await jwtVerify(assertion, resolveKeySet(issuer), {
			issuer,
			audience,
			algorithms: ["RS256"],
		})
		const email = typeof payload.email === "string" && payload.email.trim() !== "" ? payload.email.trim() : undefined
		// Cloudflare Access service tokens carry common_name without a member email and must not obtain admin sessions.
		if (typeof payload.common_name === "string" && email === undefined) {
			return { kind: "denied", reason: "service_token_unaccepted" }
		}
		return email === undefined ? { kind: "admitted" } : { kind: "admitted", memberEmail: email }
	} catch (error) {
		return { kind: "denied", reason: denialReasonOf(error) }
	}
}

// Every browser request needs a Cloudflare Access assertion for the configured application.
// Blank Access variables deny every request instead of admitting it.
export function requireAccess(handler: MemberSessionHandler, resolveKeySet: KeySetResolver = resolveRemoteKeySet) {
	return async (request: Request, environment: AccessEnvironment): Promise<Response> => {
		const verification = await verifyAccessAssertion(request, environment, resolveKeySet)
		if (verification.kind === "denied") return new Response(`Access denied: ${verification.reason}`, { status: 403 })
		return handler(
			request,
			verification.memberEmail === undefined
				? { kind: "member_session" }
				: { kind: "member_session", memberEmail: verification.memberEmail },
		)
	}
}
