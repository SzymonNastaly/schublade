/**
 * The request bodies and decisions of `pnpm run provision` that depend only on its parameters,
 * kept apart from scripts/provision_environment.ts so they can be tested without Cloudflare.
 */

import { CLIENT_PATH_PREFIX } from "../src/client_protocol/client_paths.ts"
import { ACCESS_BYPASS_DESTINATIONS } from "../src/model_context_protocol/authorization_server_paths.ts"

export const ACCESS_SESSION_DURATION = "24h"
export const AI_GATEWAY_RATE_LIMIT_INTERVAL_SECONDS = 60
export const AI_GATEWAY_RATE_LIMIT_REQUESTS = 120

const durationUnitSeconds: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86_400 }

/** Parses a Go-style duration string such as "24h", "30m", or "1h30m" into seconds. */
export function parseDurationSeconds(duration: string | undefined): number | undefined {
	if (duration === undefined || duration === "") return undefined
	const matches = [...duration.matchAll(/(\d+)([smhd])/g)]
	if (matches.length === 0 || matches.map((match) => match[0]).join("") !== duration) return undefined
	return matches.reduce((total, match) => total + Number(match[1]) * (durationUnitSeconds[match[2] ?? ""] ?? 0), 0)
}

/** Keeps an operator-shortened session duration instead of stretching it back to the default. */
export function effectiveAccessSessionDuration(existingDuration: string | undefined): string {
	const existingSeconds = parseDurationSeconds(existingDuration)
	const defaultSeconds = parseDurationSeconds(ACCESS_SESSION_DURATION)
	if (
		existingSeconds !== undefined &&
		defaultSeconds !== undefined &&
		existingSeconds > 0 &&
		existingSeconds <= defaultSeconds
	) {
		return existingDuration as string
	}
	return ACCESS_SESSION_DURATION
}

/** Merges Schublade's managed policy into any additional policies an operator attached to the application. */
export function mergedAccessApplicationPolicies(
	existingPolicyIdentifiers: Array<string>,
	managedPolicyIdentifier: string,
): Array<string> {
	return [...new Set([managedPolicyIdentifier, ...existingPolicyIdentifiers])]
}

/** The zones that could hold a hostname, the most specific first: a.b.example.org, b.example.org, example.org. */
export function zoneNameCandidates(hostname: string): Array<string> {
	const labels = hostname.toLowerCase().split(".")
	return labels.slice(0, -1).map((_, index) => labels.slice(index).join("."))
}

/**
 * The hostnames the household Access application must cover. The workers.dev hostname stays
 * covered while the Worker still serves it, so moving to a custom hostname never leaves a
 * reachable hostname outside Access.
 */
export function accessProtectedHostnames(hostnames: {
	workerHostname: string
	customHostname: string | undefined
	workersDevEnabled: boolean
}): Array<string> {
	const { workerHostname, customHostname, workersDevEnabled } = hostnames
	if (customHostname === undefined) return [workerHostname]
	return workersDevEnabled ? [customHostname, workerHostname] : [customHostname]
}

export function accessApplicationBody(
	name: string,
	destinationUris: Array<string>,
	policyIdentifiers: Array<string>,
	sessionDuration: string = ACCESS_SESSION_DURATION,
) {
	return {
		type: "self_hosted",
		name,
		destinations: destinationUris.map((uri) => ({ type: "public", uri })),
		policies: policyIdentifiers,
		session_duration: sessionDuration,
	}
}

export interface ManagedRateLimitingRule {
	description: string
	expression: string
	action: "block"
	ratelimit: {
		characteristics: Array<string>
		period: number
		requests_per_period: number
		mitigation_timeout: number
	}
}

/**
 * Zone-level WAF rate-limiting rules for Access-bypassed public paths. Uses Cloudflare Free-plan
 * compatible parameters (10-second period and 10-second mitigation timeout, keyed by IP address).
 */
export function publicRouteRateLimitingRules(workerName: string, hostname: string): Array<ManagedRateLimitingRule> {
	const prefix = `schublade ${workerName}: `
	const escapedHost = hostname.toLowerCase()
	return [
		{
			description: `${prefix}rate limit public client and oauth endpoints`,
			expression: `(http.host eq "${escapedHost}" and (starts_with(http.request.uri.path, "${CLIENT_PATH_PREFIX}") or http.request.uri.path eq "/mcp" or http.request.uri.path eq "/oauth/token" or http.request.uri.path eq "/oauth/register"))`,
			action: "block",
			ratelimit: {
				characteristics: ["ip.src"],
				period: 10,
				requests_per_period: 60,
				mitigation_timeout: 10,
			},
		},
	]
}

export function mergeManagedRateLimitingRules<TRule extends { description?: string }>(
	existingRules: Array<TRule>,
	managedPrefix: string,
	desiredRules: Array<ManagedRateLimitingRule>,
): Array<TRule | ManagedRateLimitingRule> {
	const operatorRules = existingRules.filter((rule) => !(rule.description ?? "").startsWith(managedPrefix))
	return [...operatorRules, ...desiredRules]
}

/** Bypass lets requests to these paths reach the Worker, which checks their bearer tokens. */
export function bypassPolicyBody(name: string) {
	return { name, decision: "bypass", include: [{ everyone: {} }] }
}

/**
 * The paths that bearer tokens reach without an Access session. Access applies an application to
 * the subpaths of a destination as well, so one destination covers every client route, and the
 * Worker admits only the exact routes it knows.
 */
export function tokenIngestionDestinations(hostname: string): Array<string> {
	return [`${hostname}${CLIENT_PATH_PREFIX}`]
}

export function modelContextProtocolDestinations(hostname: string): Array<string> {
	return ACCESS_BYPASS_DESTINATIONS.map((path) => `${hostname}${path}`)
}

interface EmailRoutingRule {
	enabled: boolean
	matchers: Array<{ type: string; field?: string | undefined; value?: string | undefined }>
	actions: Array<{ type: string; value?: Array<string> | undefined }>
}

/** True when an enabled rule sends exactly this address to this Worker. */
export function routesAddressToWorker(rule: EmailRoutingRule, address: string, workerName: string): boolean {
	return (
		rule.enabled &&
		rule.matchers.some(
			(matcher) =>
				matcher.type === "literal" && matcher.field === "to" && matcher.value?.toLowerCase() === address.toLowerCase(),
		) &&
		rule.actions.some((action) => action.type === "worker" && action.value?.includes(workerName) === true)
	)
}

// The MX hosts that Email Routing adds to the apex of a zone when it is enabled.
const EMAIL_ROUTING_MAIL_EXCHANGERS = new Set([
	"route1.mx.cloudflare.net",
	"route2.mx.cloudflare.net",
	"route3.mx.cloudflare.net",
])

interface MailExchangeRecord {
	name: string
	content: string
	priority?: number | undefined
}

/**
 * The MX records that stop `pnpm run provision` from enabling Email Routing: those at the apex of
 * the zone that point anywhere but Email Routing. Enabling Email Routing rewrites the apex MX and
 * SPF records, so the mail those records deliver would arrive at Cloudflare instead, unless the
 * operator allowed replacing them.
 */
export function mailRecordsBlockingEmailRouting(
	zoneName: string,
	records: Array<MailExchangeRecord>,
	{ replaceMailRecords }: { replaceMailRecords: boolean },
): Array<MailExchangeRecord> {
	if (replaceMailRecords) return []
	return records.filter(
		(record) =>
			record.name.toLowerCase() === zoneName.toLowerCase() &&
			!EMAIL_ROUTING_MAIL_EXCHANGERS.has(record.content.toLowerCase().replace(/\.$/, "")),
	)
}
