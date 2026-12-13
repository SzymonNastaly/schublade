import { ARCHIVE_CHANGES_PATH, connectToArchiveChanges } from "./archive/archive_changes"
import { isAccessConfigured, requireAccess } from "./authentication/access_verification"
import { APPLICATION_CONSENT_PATH, serveApplicationConsent } from "./authentication/application_authorization"
import { crossSiteRequestRejection } from "./authentication/cross_site_requests"
import { matchClientRoute } from "./client_protocol/client_paths"
import { serveClientRequest } from "./client_protocol/client_requests"
import { problem } from "./client_protocol/problem_details"
import { MEMBER_RECEPTION_PATTERN, receiveDocument } from "./ingestion/document_reception"
import { serveAuthorizationServer } from "./model_context_protocol/authorization_server"
import { ACCESS_BYPASSING_PATHS, CONSENT_PATH } from "./model_context_protocol/authorization_server_paths"
import { serveGrantConsent } from "./model_context_protocol/grant_consent"
import type { Caller } from "./authorization/caller_authorization"

type ApplicationHandler = (request: Request, caller: Caller) => Response | Promise<Response>

type DispatchEnvironment = Pick<
	Env,
	| "ACCESS_TEAM_DOMAIN"
	| "ACCESS_AUD"
	| "AI_RUNTIME"
	| "AI_GATEWAY_IDENTIFIER"
	| "PERSON_ASSIGNMENT_MODEL"
	| "ARCHIVE_COORDINATOR"
	| "ARCHIVE_VERSION_RECORD"
	| "DATABASE"
	| "DOCUMENT_STORAGE"
	| "DOCUMENT_INGESTION_WORKFLOW"
	| "OAUTH_KV"
	| "SEARCH_INDEX"
>

const accessBypassingPaths = new Set(ACCESS_BYPASSING_PATHS)

const DEFAULT_CONTENT_SECURITY_POLICY = [
	"default-src 'self'",
	"script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
	"style-src 'self' 'unsafe-inline'",
	"img-src 'self' data: blob:",
	"font-src 'self' data:",
	"connect-src 'self' ws: wss:",
	"worker-src 'self' blob:",
	"object-src 'none'",
	"base-uri 'none'",
	"form-action 'self'",
	"frame-ancestors 'none'",
].join("; ")

/** Applies baseline browser isolation, framing, transport, and cache defaults without overriding stricter route policies. */
function applySecurityHeaders(response: Response): Response {
	if (response.status === 101) return response
	const headers = new Headers(response.headers)
	headers.set("X-Content-Type-Options", "nosniff")
	headers.set("Referrer-Policy", "no-referrer")
	headers.set("Cross-Origin-Opener-Policy", "same-origin")
	headers.set("Cross-Origin-Resource-Policy", "same-origin")
	headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
	if (!headers.has("X-Frame-Options")) headers.set("X-Frame-Options", "DENY")
	if (!headers.has("Content-Security-Policy")) {
		headers.set("Content-Security-Policy", DEFAULT_CONTENT_SECURITY_POLICY)
	}
	if (!headers.has("Cache-Control")) headers.set("Cache-Control", "private, no-store")
	return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

/**
 * Routes every request of the Worker entry. Cross-site writes and WebSocket upgrades are refused
 * first, and a production Worker without Access configuration rejects every request before public
 * protocol routes run. Exactly the client routes and the paths of OAuth clients authenticate a
 * bearer token, or need no credential, instead of an Access assertion. Every other path, including
 * their subpaths, the archive changes socket, the consent page, and the path at which a member's
 * browser sends a document, stays behind Access.
 */
export function createRequestDispatcher(serveApplication: ApplicationHandler, developmentExemption: boolean) {
	return async (request: Request, environment: DispatchEnvironment, context: ExecutionContext): Promise<Response> => {
		const rejection = crossSiteRequestRejection(request)
		if (rejection) return applySecurityHeaders(rejection)
		if (!developmentExemption && !isAccessConfigured(environment)) {
			return applySecurityHeaders(new Response("Access denied: access_unconfigured", { status: 403 }))
		}
		const { pathname } = new URL(request.url)
		const clientRoute = matchClientRoute(request.method, pathname)
		if (clientRoute) return applySecurityHeaders(await serveClientRequest(environment, request, clientRoute))
		if (accessBypassingPaths.has(pathname)) {
			return applySecurityHeaders(await serveAuthorizationServer(request, environment, context))
		}
		const serveMember: ApplicationHandler = (memberRequest, caller) => {
			if (pathname === ARCHIVE_CHANGES_PATH) return connectToArchiveChanges(environment, memberRequest)
			if (pathname === APPLICATION_CONSENT_PATH) return serveApplicationConsent(environment, memberRequest, caller)
			if (pathname === CONSENT_PATH) return serveGrantConsent(environment, memberRequest, caller)
			// Matched here so that the body reaches the reception as the stream workerd made.
			const memberReception = MEMBER_RECEPTION_PATTERN.exec(pathname)
			if (memberReception) {
				if (memberRequest.method !== "PUT") {
					return problem(405, "Send this request with PUT", { Allow: "PUT" })
				}
				return receiveDocument(environment, memberRequest, {
					route: "submitted_documents",
					sha256: memberReception[1] ?? "",
				})
			}
			return serveApplication(memberRequest, caller)
		}
		const response = developmentExemption
			? await serveMember(request, { kind: "member_session" })
			: await requireAccess(serveMember)(request, environment)
		return applySecurityHeaders(response)
	}
}
