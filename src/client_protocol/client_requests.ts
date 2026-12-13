import { exchangeApplicationCode } from "../authentication/application_authorization"
import { authenticateApiToken } from "../authentication/api_tokens"
import { isRestrictedScope, permits } from "../authorization/caller_authorization"
import { connectDatabase } from "../database/client"
import { receiveDocument } from "../ingestion/document_reception"
import { serveCategoryReview } from "./category_review_requests"
import { levelRefusals, restrictedScopeRefusals } from "./client_paths"
import { documentStatusResponse, serveContentLookup } from "./collection_requests"
import { serveDocumentDeletion } from "./document_deletion_requests"
import { serveAuthorization, serveChanges } from "./journal_requests"
import { problem } from "./problem_details"
import { serveDocumentRepresentationRequest } from "./representation_requests"
import type { UploadEnvironment } from "../ingestion/document_upload"
import type { ClientRouteMatch } from "./client_paths"

/**
 * Answers a request on a matched route: the method, then the token, then the route's level, then
 * a restricted scope on a route that cannot apply one, then the route. No handler reads the
 * Authorization header or checks a level. A missing token and an unknown one get the same answer,
 * so the answer reveals no token. Every answer but a route's success is a problem details
 * document, and no answer may be stored, because each one is for the token that asked.
 */
type ClientRequestEnvironment = UploadEnvironment &
	Pick<
		Env,
		"ARCHIVE_VERSION_RECORD" | "AI_RUNTIME" | "AI_GATEWAY_IDENTIFIER" | "PERSON_ASSIGNMENT_MODEL" | "SEARCH_INDEX"
	>

export async function serveClientRequest(
	environment: ClientRequestEnvironment,
	request: Request,
	match: ClientRouteMatch,
): Promise<Response> {
	const response = await answerClientRequest(environment, request, match)
	response.headers.set("Cache-Control", "no-store")
	return response
}

async function answerClientRequest(
	environment: ClientRequestEnvironment,
	request: Request,
	match: ClientRouteMatch,
): Promise<Response> {
	if (match.kind === "method_not_allowed") {
		const { allowedMethods } = match
		return problem(405, `Send this request with ${allowedMethods.join(" or ")}`, { Allow: allowedMethods.join(", ") })
	}
	const database = connectDatabase(environment.DATABASE)
	if (match.kind === "application_token") return exchangeApplicationCode(database, request)
	const { level, restrictedScope, route } = match.matchedRoute
	const caller = await authenticateApiToken(database, request.headers.get("Authorization"))
	if (caller === undefined) {
		return problem(401, "Send a valid API token in the Authorization header", { "WWW-Authenticate": "Bearer" })
	}
	if (!permits(caller, level)) return problem(403, levelRefusals[level])
	if (restrictedScope !== "applied" && isRestrictedScope(caller.scope)) {
		return problem(403, restrictedScopeRefusals[restrictedScope])
	}
	try {
		switch (route.kind) {
			case "authorization":
				return await serveAuthorization(database, request, caller, environment.ARCHIVE_VERSION_RECORD)
			case "changes":
				return await serveChanges(database, request, caller)
			case "document_representation":
				return await serveDocumentRepresentationRequest(
					environment.DOCUMENT_STORAGE,
					database,
					request,
					caller.scope,
					route.documentId,
					route.representation,
				)
			case "content_lookup":
				return await serveContentLookup(database, request)
			case "document_reception":
				return await receiveDocument(environment, request, { route: route.reception, sha256: route.sha256 })
			case "document_status":
				return await documentStatusResponse(database, route.documentId)
			case "category_review":
				return await serveCategoryReview(environment, database, request, route.documentId, caller)
			case "document_deletion":
				return await serveDocumentDeletion(environment, database, route.documentId, caller)
		}
	} catch (error) {
		console.error(`The client request ${request.method} ${new URL(request.url).pathname} failed`, error)
		return problem(500, "The archive could not complete the request. Send it again.")
	}
}
