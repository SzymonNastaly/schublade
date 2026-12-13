import type { PermissionLevel } from "../authorization/caller_authorization"
import type { ReceptionRoute } from "../ingestion/document_reception"

/**
 * The prefix of every route a bearer token reaches. Cloudflare Access bypasses it, and the Worker
 * admits only the exact routes below. Shared with the provisioning script.
 */
export const CLIENT_PATH_PREFIX = "/api/v1"

/** This one POST authenticates the authorization code and proof key instead of a bearer token. */
export const APPLICATION_TOKEN_PATH = `${CLIENT_PATH_PREFIX}/application_token`

const DIGEST = "[0-9a-f]{64}"
const DOCUMENT_IDENTIFIER = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"

export type DocumentRepresentationName = "original" | "text" | "thumbnail"

/** The request a client makes, with the parameters its path carries. */
type ClientRoute =
	| { kind: "authorization" }
	| { kind: "changes" }
	| { kind: "document_representation"; documentId: string; representation: DocumentRepresentationName }
	| { kind: "content_lookup" }
	| { kind: "document_reception"; reception: ReceptionRoute; sha256: string }
	| { kind: "document_status"; documentId: string }
	| { kind: "category_review"; documentId: string }
	| { kind: "document_deletion"; documentId: string }

type ClientMethod = "GET" | "POST" | "PUT" | "DELETE"

/** The levels a route can require, each with the refusal of a token below it. */
export const levelRefusals = {
	modify: "The API token does not permit changing categories",
	administer: "The API token does not permit deleting documents",
	read: "The API token does not permit reading the archive",
	ingest: "The API token does not permit ingesting documents",
} as const satisfies Partial<Record<PermissionLevel, string>>

/** The refusal of a token whose scope holds a list, for each kind of route that cannot apply a scope. */
export const restrictedScopeRefusals = {
	collector: "This API token is restricted to a part of the archive. A collector needs an unrestricted token.",
	submission: "This API token is restricted to a part of the archive. Adding documents needs an unrestricted token.",
	categoryReview: "Reviewing categories needs an unrestricted token.",
	deletion: "This API token is restricted to a part of the archive. Deleting documents needs an unrestricted token.",
} as const

interface MatchedRoute {
	method: ClientMethod
	level: keyof typeof levelRefusals
	/**
	 * What a token whose scope holds a list gets. A route that applies the scope answers only what
	 * the scope admits. A collector must see every content, or it would archive one a second time,
	 * and an upload answers the document that holds its bytes whether or not the scope admits it,
	 * so those routes cannot apply a scope and refuse such a token with their sentence. A deletion
	 * refuses such a token as well.
	 */
	restrictedScope: "applied" | keyof typeof restrictedScopeRefusals
	route: ClientRoute
}

interface RouteDefinition extends Omit<MatchedRoute, "route"> {
	/**
	 * Anchored at both ends. request_dispatch.ts admits a path without Access only on a match. Two
	 * routes may share a pattern with different methods.
	 */
	pattern: RegExp
	route: (match: RegExpExecArray) => ClientRoute
}

export const clientRouteDefinitions: ReadonlyArray<RouteDefinition> = [
	// The lowest level, so every token can ask what it may do.
	{
		method: "GET",
		level: "ingest",
		restrictedScope: "applied",
		pattern: new RegExp(`^${CLIENT_PATH_PREFIX}/authorization$`),
		route: () => ({ kind: "authorization" }),
	},
	{
		method: "GET",
		level: "read",
		restrictedScope: "applied",
		pattern: new RegExp(`^${CLIENT_PATH_PREFIX}/changes$`),
		route: () => ({ kind: "changes" }),
	},
	{
		method: "GET",
		level: "read",
		restrictedScope: "applied",
		pattern: new RegExp(`^${CLIENT_PATH_PREFIX}/documents/(${DOCUMENT_IDENTIFIER})/(original|text|thumbnail)$`),
		route: ([, documentId = "", representation]) => ({
			kind: "document_representation",
			documentId,
			representation: representation as DocumentRepresentationName,
		}),
	},
	{
		method: "POST",
		level: "ingest",
		restrictedScope: "collector",
		pattern: new RegExp(`^${CLIENT_PATH_PREFIX}/contents/lookup$`),
		route: () => ({ kind: "content_lookup" }),
	},
	{
		method: "PUT",
		level: "ingest",
		restrictedScope: "submission",
		pattern: new RegExp(`^${CLIENT_PATH_PREFIX}/submitted_documents/(${DIGEST})$`),
		route: ([, sha256 = ""]) => ({ kind: "document_reception", reception: "submitted_documents", sha256 }),
	},
	{
		method: "PUT",
		level: "ingest",
		restrictedScope: "collector",
		pattern: new RegExp(`^${CLIENT_PATH_PREFIX}/collected_documents/(${DIGEST})$`),
		route: ([, sha256 = ""]) => ({ kind: "document_reception", reception: "collected_documents", sha256 }),
	},
	{
		method: "GET",
		level: "ingest",
		restrictedScope: "collector",
		pattern: new RegExp(`^${CLIENT_PATH_PREFIX}/documents/(${DOCUMENT_IDENTIFIER})$`),
		route: ([, documentId = ""]) => ({ kind: "document_status", documentId }),
	},
	{
		method: "POST",
		level: "modify",
		restrictedScope: "categoryReview",
		pattern: new RegExp(`^${CLIENT_PATH_PREFIX}/documents/(${DOCUMENT_IDENTIFIER})/category_review$`),
		route: ([, documentId = ""]) => ({ kind: "category_review", documentId }),
	},
	// The level of the web's deletion, deleteDocument in caller_authorization.ts.
	{
		method: "DELETE",
		level: "administer",
		restrictedScope: "deletion",
		pattern: new RegExp(`^${CLIENT_PATH_PREFIX}/documents/(${DOCUMENT_IDENTIFIER})$`),
		route: ([, documentId = ""]) => ({ kind: "document_deletion", documentId }),
	},
]

/** A path of the table, with the route of the request's method, or else the methods its routes take. */
export type ClientRouteMatch =
	| { kind: "application_token" }
	| { kind: "route"; matchedRoute: MatchedRoute }
	| { kind: "method_not_allowed"; allowedMethods: ReadonlyArray<ClientMethod> }

export function matchClientRoute(method: string, pathname: string): ClientRouteMatch | undefined {
	if (pathname === APPLICATION_TOKEN_PATH) {
		return method === "POST" ? { kind: "application_token" } : { kind: "method_not_allowed", allowedMethods: ["POST"] }
	}
	const allowedMethods: Array<ClientMethod> = []
	for (const { pattern, route, ...requirements } of clientRouteDefinitions) {
		const match = pattern.exec(pathname)
		if (!match) continue
		if (requirements.method === method) return { kind: "route", matchedRoute: { ...requirements, route: route(match) } }
		allowedMethods.push(requirements.method)
	}
	return allowedMethods.length === 0 ? undefined : { kind: "method_not_allowed", allowedMethods }
}

export function documentStatusPath(documentId: string): string {
	return `${CLIENT_PATH_PREFIX}/documents/${documentId}`
}
