/**
 * `pnpm run provision` creates or reuses the Cloudflare resources of one Schublade environment,
 * records the household members, and deploys the Worker behind Cloudflare Access. It writes the
 * answers and the identifiers to schublade.deploy.json, which cloudflare.config.ts reads. Every step
 * converges, so a rerun reports each resource as already present.
 *
 *   pnpm run provision --worker-name schublade-staging --access-email person@example.com \
 *     --household-member "Mira Wiśniewska" --household-member "Jonas Becker" \
 *     --hostname staging.schublade.org --email-address documents@schublade.org
 *
 * Without flags in a terminal, a clone that names no Worker yet asks for the answers instead. A rerun
 * without flags reuses the saved answers. Every refusal of the deployment, such as a modified working
 * tree, comes before the first resource is created. --hostname moves the Worker from workers.dev to a
 * Workers custom domain in a zone on the account. --email-address enables Email Routing on the
 * address's zone, and the deployment then routes that address to the Worker. Enabling Email Routing
 * rewrites the zone's MX and SPF records, so it stops while the zone has MX records of its own,
 * unless --replace-mail-records allows replacing them. That flag is not saved.
 */
import { createHash } from "node:crypto"
import { parseArgs } from "node:util"
import { z } from "zod"
import { parameterBindingValues, resourceNamesFor } from "../cloudflare.config.ts"
import { searchIndexMetadataFields } from "../src/search/search_index_item.ts"
import { CLIENT_PATH_PREFIX } from "../src/client_protocol/client_paths.ts"
import { MODEL_CONTEXT_PROTOCOL_PATH } from "../src/model_context_protocol/authorization_server_paths.ts"
import { findCloudflareResource, listCloudflareResources, queryCloudflare, runCloudflare } from "./command_execution.ts"
import {
	deploymentAdmissionSchema,
	emailAddressSchema,
	hostnameSchema,
	householdMemberNameSchema,
	readDeploymentParameters,
	releaseCheckSchema,
	workerNameSchema,
	workerNameToProvision,
	writeDeploymentParameters,
} from "./deployment_parameters.ts"
import { describeVersionRecord } from "./deployment_record.ts"
import { askProvisioningQuestions } from "./provisioning_questionnaire.ts"
import {
	AI_GATEWAY_RATE_LIMIT_INTERVAL_SECONDS,
	AI_GATEWAY_RATE_LIMIT_REQUESTS,
	accessApplicationBody,
	accessProtectedHostnames,
	bypassPolicyBody,
	effectiveAccessSessionDuration,
	mailRecordsBlockingEmailRouting,
	mergeManagedRateLimitingRules,
	mergedAccessApplicationPolicies,
	modelContextProtocolDestinations,
	publicRouteRateLimitingRules,
	routesAddressToWorker,
	tokenIngestionDestinations,
	zoneNameCandidates,
} from "./provisioning_requests.ts"
import {
	CommandRefused,
	admitDeployment,
	applyPendingMigrations,
	deployWorkerVersion,
	describeLiveDeployment,
} from "./worker_version_deployment.ts"
import type { DeploymentParameters, ReleaseCheck } from "./deployment_parameters.ts"
import type { ProvisioningAnswers, QuestionnaireOutcome } from "./provisioning_questionnaire.ts"

const MIGRATIONS_DIRECTORY = "drizzle"
const USAGE =
	"Usage: pnpm run provision [--worker-name <name>] [--access-email <address>]... [--household-member <name>]... [--hostname <name>] [--email-address <address>] [--release-check enabled|disabled] [--admit main-branch-commits|releases-only] [--replace-mail-records]"
const RERUN = "then run `pnpm run provision` again"

const workersDevHostnamePattern = /https:\/\/([a-z0-9-]+\.[a-z0-9-]+\.workers\.dev)\b/

type StepOutcome =
	"admitted" | "created" | "updated" | "applied" | "enabled" | "deployed" | "already present" | "skipped"

interface StepReport {
	outcome: StepOutcome
	detail?: string
}

function describeCause(cause: unknown): string {
	if (cause instanceof z.ZodError) return z.prettifyError(cause)
	return cause instanceof Error ? cause.message : String(cause)
}

class StepFailure extends Error {
	readonly step: string
	readonly remedy: string

	constructor(step: string, remedy: string, cause: unknown) {
		super(describeCause(cause), { cause })
		this.step = step
		this.remedy = remedy
	}
}

async function attempt<TResult>(
	step: string,
	remedy: string,
	action: () => TResult | Promise<TResult>,
): Promise<TResult> {
	try {
		return await action()
	} catch (error) {
		throw new StepFailure(step, error instanceof CommandRefused ? error.remedy : remedy, error)
	}
}

async function performStep<TReport extends StepReport>(
	step: string,
	remedy: string,
	action: () => Promise<TReport>,
): Promise<TReport> {
	const report = await attempt(step, remedy, action)
	console.log(`  ${step}: ${report.outcome}${report.detail === undefined ? "" : ` (${report.detail})`}`)
	return report
}

function parseCommandLine(commandArguments: Array<string>) {
	const { values } = parseArgs({
		args: commandArguments,
		options: {
			"worker-name": { type: "string" },
			"access-email": { type: "string", multiple: true },
			"household-member": { type: "string", multiple: true },
			hostname: { type: "string" },
			"email-address": { type: "string" },
			admit: { type: "string" },
			"release-check": { type: "string" },
			"replace-mail-records": { type: "boolean", default: false },
		},
	})
	return {
		workerName: workerNameSchema.optional().parse(values["worker-name"]),
		accessEmails: z.array(emailAddressSchema).optional().parse(values["access-email"]),
		householdMembers: z.array(householdMemberNameSchema).optional().parse(values["household-member"]),
		customHostname: hostnameSchema.optional().parse(values.hostname),
		ingestionEmailAddress: emailAddressSchema.optional().parse(values["email-address"]),
		deploymentAdmission: deploymentAdmissionSchema.optional().parse(values.admit?.replaceAll("-", "_")),
		releaseCheck: releaseCheckSchema.optional().parse(values["release-check"]),
		replaceMailRecords: values["replace-mail-records"],
	}
}

type CommandLine = ReturnType<typeof parseCommandLine>

function answersFromCommandLine(commandLine: CommandLine, saved: DeploymentParameters): ProvisioningAnswers {
	const workerNaming = workerNameToProvision(commandLine.workerName, saved.workerName)
	if (workerNaming.kind === "refused") {
		throw new StepFailure(
			"Command line",
			"Run `pnpm run provision` without --worker-name to provision this clone's environment again.",
			workerNaming.reason,
		)
	}
	const [firstEmail, ...otherEmails] = commandLine.accessEmails ?? saved.accessEmails ?? []
	if (firstEmail === undefined) {
		throw new StepFailure(
			"Command line",
			`Pass --access-email once for every person who may sign in. ${USAGE}`,
			"No access email address was given, and schublade.deploy.json saves none.",
		)
	}
	return {
		workerName: workerNaming.workerName,
		accessEmails: [firstEmail, ...otherEmails],
		householdMembers: commandLine.householdMembers ?? saved.householdMembers ?? [],
		customHostname: commandLine.customHostname ?? saved.customHostname,
		deploymentAdmission: commandLine.deploymentAdmission ?? saved.deploymentAdmission ?? "main_branch_commits",
		releaseCheck: commandLine.releaseCheck,
	}
}

async function obtainAnswers(
	commandArguments: Array<string>,
	commandLine: CommandLine,
	saved: DeploymentParameters,
): Promise<QuestionnaireOutcome> {
	const freshClone = saved.workerName === undefined
	const inTerminal = process.stdin.isTTY && process.stdout.isTTY
	if (commandArguments.length === 0 && freshClone && inTerminal) {
		return attempt("Questions", `Answer every question, or pass the answers as flags. ${USAGE}`, () =>
			askProvisioningQuestions(process.stdin, process.stdout),
		)
	}
	return { kind: "confirmed", answers: answersFromCommandLine(commandLine, saved) }
}

// Derived from the display name, so a rerun finds the member it recorded before instead of adding a duplicate.
function householdMemberIdentifier(displayName: string): string {
	const bytes = createHash("sha256")
		.update(`household_member\n${displayName.normalize("NFC").toLowerCase()}`)
		.digest()
		.subarray(0, 16)
	// UUID version 8 (custom) with the RFC 9562 variant.
	bytes.writeUInt8((bytes.readUInt8(6) & 0x0f) | 0x80, 6)
	bytes.writeUInt8((bytes.readUInt8(8) & 0x3f) | 0x80, 8)
	const hexadecimal = bytes.toString("hex")
	return [
		hexadecimal.slice(0, 8),
		hexadecimal.slice(8, 12),
		hexadecimal.slice(12, 16),
		hexadecimal.slice(16, 20),
		hexadecimal.slice(20),
	].join("-")
}

function containSameElements(left: ReadonlyArray<unknown>, right: ReadonlyArray<unknown>): boolean {
	const canonical = (values: ReadonlyArray<unknown>) =>
		JSON.stringify(values.map((value) => JSON.stringify(value)).sort())
	return canonical(left) === canonical(right)
}

const accountSchema = z.object({ id: z.string(), name: z.string() })

async function resolveAccount(): Promise<z.infer<typeof accountSchema>> {
	const accounts = await listCloudflareResources(accountSchema, ["accounts", "list"])
	const requestedIdentifier = process.env.CLOUDFLARE_ACCOUNT_ID
	if (requestedIdentifier !== undefined) {
		const requested = accounts.find((account) => account.id === requestedIdentifier)
		if (requested === undefined)
			throw new Error(`CLOUDFLARE_ACCOUNT_ID ${requestedIdentifier} is not a signed-in account.`)
		return requested
	}
	const [onlyAccount, ...otherAccounts] = accounts
	if (onlyAccount === undefined || otherAccounts.length > 0) {
		throw new Error(`The login reaches ${accounts.length} accounts and CLOUDFLARE_ACCOUNT_ID is not set.`)
	}
	return onlyAccount
}

const databaseSchema = z.object({ uuid: z.uuid(), name: z.string() })

async function ensureDatabase(databaseName: string): Promise<StepReport & { databaseIdentifier: string }> {
	const databases = await listCloudflareResources(databaseSchema, ["d1", "list", "--name", databaseName])
	const existing = databases.find((database) => database.name === databaseName)
	if (existing !== undefined) {
		return { outcome: "already present", detail: existing.uuid, databaseIdentifier: existing.uuid }
	}
	const created = await queryCloudflare(databaseSchema, ["d1", "create", "--name", databaseName])
	return { outcome: "created", detail: created.uuid, databaseIdentifier: created.uuid }
}

async function ensureBucket(bucketName: string): Promise<StepReport> {
	if (await findCloudflareResource(z.object({ name: z.string() }), ["r2", "buckets", "get", bucketName])) {
		return { outcome: "already present" }
	}
	await runCloudflare(["r2", "buckets", "create-by-name", bucketName])
	return { outcome: "created" }
}

const keyValueNamespaceSchema = z.object({ id: z.string(), title: z.string() })

async function ensureKeyValueNamespace(title: string): Promise<StepReport & { namespaceIdentifier: string }> {
	const namespaces = await listCloudflareResources(keyValueNamespaceSchema, ["kv", "namespaces", "list"])
	const existing = namespaces.find((namespace) => namespace.title === title)
	if (existing) return { outcome: "already present", namespaceIdentifier: existing.id }
	const created = await queryCloudflare(keyValueNamespaceSchema, ["kv", "namespaces", "create", "--title", title])
	return { outcome: "created", namespaceIdentifier: created.id }
}

const aiGatewaySchema = z.object({
	id: z.string(),
	collect_logs: z.boolean().optional(),
	rate_limiting_interval: z.number().nullable().optional(),
	rate_limiting_limit: z.number().nullable().optional(),
})

async function ensureGateway(gatewayIdentifier: string): Promise<StepReport> {
	const existing = await findCloudflareResource(aiGatewaySchema, ["ai-gateway", "gateways", "get", gatewayIdentifier])
	const securityFlags = [
		"--authentication",
		"--collect-logs=false",
		"--cache-invalidate-on-update",
		"--cache-ttl",
		"0",
		"--rate-limiting-interval",
		String(AI_GATEWAY_RATE_LIMIT_INTERVAL_SECONDS),
		"--rate-limiting-limit",
		String(AI_GATEWAY_RATE_LIMIT_REQUESTS),
		"--rate-limiting-technique",
		"sliding",
	]
	if (existing === undefined) {
		await runCloudflare(["ai-gateway", "gateways", "create", "--id", gatewayIdentifier, ...securityFlags])
		return { outcome: "created" }
	}
	const hasLoggingDisabled = existing.collect_logs === false
	const hasRateLimit =
		typeof existing.rate_limiting_limit === "number" &&
		existing.rate_limiting_limit > 0 &&
		typeof existing.rate_limiting_interval === "number" &&
		existing.rate_limiting_interval > 0
	if (hasLoggingDisabled && hasRateLimit) return { outcome: "already present" }
	await runCloudflare(["ai-gateway", "gateways", "update", gatewayIdentifier, ...securityFlags])
	return { outcome: "updated", detail: "disabled log collection and set rate limits" }
}

const searchInstanceSchema = z.object({
	ai_gateway_id: z.string().nullable(),
	custom_metadata: z.array(z.object({ field_name: z.string(), data_type: z.string() })).nullable(),
})

async function ensureSearchInstance(instanceIdentifier: string, gatewayIdentifier: string): Promise<StepReport> {
	const configuration = [
		"--ai-gateway-id",
		gatewayIdentifier,
		"--custom-metadata",
		JSON.stringify(searchIndexMetadataFields),
	]
	const existing = await findCloudflareResource(searchInstanceSchema, ["ai-search", "get", instanceIdentifier])
	if (existing === undefined) {
		await runCloudflare(["ai-search", "create", instanceIdentifier, ...configuration])
		return { outcome: "created" }
	}
	const differences = [
		containSameElements(existing.custom_metadata ?? [], searchIndexMetadataFields)
			? undefined
			: `custom_metadata was ${JSON.stringify(existing.custom_metadata)}`,
		existing.ai_gateway_id === gatewayIdentifier ? undefined : `ai_gateway_id was ${existing.ai_gateway_id}`,
	].filter((difference) => difference !== undefined)
	if (differences.length === 0) return { outcome: "already present" }
	await runCloudflare(["ai-search", "update", instanceIdentifier, ...configuration])
	return { outcome: "updated", detail: differences.join("; ") }
}

async function applyMigrations(databaseIdentifier: string): Promise<StepReport> {
	const { pending } = await applyPendingMigrations(databaseIdentifier, { dryRun: false })
	if (pending === 0) return { outcome: "already present" }
	return { outcome: "applied", detail: `${pending} migration${pending === 1 ? "" : "s"}` }
}

const queryResultSchema = z.array(z.object({ results: z.array(z.unknown()) }))

// Inserts only: a rerun leaves members that already exist, and any later edits to them, unchanged.
async function ensureHouseholdMember(databaseIdentifier: string, displayName: string): Promise<StepReport> {
	const statement = {
		sql: "INSERT INTO household_members (id, display_name, addressee_names_json) VALUES (?1, ?2, ?3) ON CONFLICT (id) DO NOTHING RETURNING id",
		params: [householdMemberIdentifier(displayName), displayName, JSON.stringify([displayName])],
	}
	const results = await queryCloudflare(queryResultSchema, [
		"d1",
		"query",
		databaseIdentifier,
		"--body",
		JSON.stringify(statement),
	])
	const inserted = results.some((result) => result.results.length > 0)
	return { outcome: inserted ? "created" : "already present", detail: statement.params[0] }
}

// Written only in a run that was given an answer, so a rerun never undoes what Settings changed.
// Turning the check off clears what it knew, as Settings does.
async function applyReleaseCheck(databaseIdentifier: string, releaseCheck: ReleaseCheck): Promise<StepReport> {
	const sql =
		releaseCheck === "enabled"
			? "INSERT INTO release_monitoring (single_row, monitoring_enabled) VALUES (1, 1) ON CONFLICT (single_row) DO UPDATE SET monitoring_enabled = 1"
			: "INSERT INTO release_monitoring (single_row, monitoring_enabled) VALUES (1, 0) ON CONFLICT (single_row) DO UPDATE SET monitoring_enabled = 0, newest_release_number = NULL, newest_release_published_at = NULL, newest_release_changes_url = NULL, checked_at = NULL"
	await queryCloudflare(queryResultSchema, ["d1", "query", databaseIdentifier, "--body", JSON.stringify({ sql })])
	return { outcome: "updated", detail: releaseCheck === "enabled" ? "once a day" : "off" }
}

async function deployWorker(parameters: DeploymentParameters): Promise<string> {
	writeDeploymentParameters(parameters)
	const { commandOutput } = await deployWorkerVersion({ dryRun: false, output: "captured" })
	return commandOutput
}

async function ensureLockedDeployment(
	parameters: DeploymentParameters,
): Promise<StepReport & { workerHostname: string }> {
	if (parameters.workerHostname !== undefined) {
		return { outcome: "already present", detail: parameters.workerHostname, workerHostname: parameters.workerHostname }
	}
	// Blank Access values make the Worker reject every request until Access protects its hostname.
	// The first deployment stays on workers.dev and receives no mail.
	const output = await deployWorker({
		...parameters,
		accessTeamDomain: undefined,
		accessAudience: undefined,
		customHostname: undefined,
		ingestionEmailAddress: undefined,
	})
	const workerHostname = workersDevHostnamePattern.exec(output)?.[1]
	if (workerHostname === undefined) throw new Error(`cf deploy printed no workers.dev address:\n${output}`)
	return { outcome: "deployed", detail: workerHostname, workerHostname }
}

const organizationSchema = z.object({ auth_domain: z.hostname() })

async function findAccessOrganization(): Promise<StepReport & { teamDomain: string }> {
	const organization = await findCloudflareResource(organizationSchema, ["zero-trust", "organization", "get"])
	if (organization === undefined) throw new Error("The account has no Zero Trust organization.")
	return { outcome: "already present", detail: organization.auth_domain, teamDomain: organization.auth_domain }
}

// An organization that already signs people in keeps its own identity providers.
async function ensureIdentityProvider(): Promise<StepReport> {
	const providers = await queryCloudflare(z.array(z.object({ type: z.string() })), [
		"zero-trust",
		"identity-providers",
		"list",
	])
	if (providers.length > 0) return { outcome: "already present", detail: `${providers.length} left unchanged` }
	await runCloudflare([
		"zero-trust",
		"identity-providers",
		"create",
		"--body",
		JSON.stringify({ name: "One-time PIN", type: "onetimepin", config: {} }),
	])
	return { outcome: "created", detail: "One-time PIN" }
}

const accessPolicySchema = z.object({
	id: z.string(),
	name: z.string(),
	decision: z.string(),
	include: z.array(z.object({ email: z.object({ email: z.string() }).optional(), everyone: z.object({}).optional() })),
	exclude: z.array(z.unknown()),
	require: z.array(z.unknown()),
})

async function ensureAccessPolicy(
	policyName: string,
	emails: Array<string>,
): Promise<StepReport & { policyIdentifier: string }> {
	const include = emails.map((email) => ({ email: { email } }))
	const policies = await listCloudflareResources(accessPolicySchema, ["zero-trust", "access", "policies", "list"])
	const existing = policies.find((policy) => policy.name === policyName)
	if (existing === undefined) {
		const body = JSON.stringify({ name: policyName, decision: "allow", include })
		const created = await queryCloudflare(accessPolicySchema, [
			"zero-trust",
			"access",
			"policies",
			"create",
			"--body",
			body,
		])
		return { outcome: "created", detail: emails.join(", "), policyIdentifier: created.id }
	}
	const matches =
		existing.decision === "allow" &&
		containSameElements(
			existing.include.map((rule) => rule.email?.email),
			emails,
		)
	if (matches) return { outcome: "already present", detail: emails.join(", "), policyIdentifier: existing.id }
	// Preserve any operator-added exclude or require rules (such as MFA, WebAuthn, or device posture).
	const body = JSON.stringify({
		name: policyName,
		decision: "allow",
		include,
		...(existing.exclude.length > 0 && { exclude: existing.exclude }),
		...(existing.require.length > 0 && { require: existing.require }),
	})
	await runCloudflare(["zero-trust", "access", "policies", "update", existing.id, "--body", body])
	return { outcome: "updated", detail: emails.join(", "), policyIdentifier: existing.id }
}

async function ensureBypassPolicy(policyName: string): Promise<StepReport & { policyIdentifier: string }> {
	const body = JSON.stringify(bypassPolicyBody(policyName))
	const policies = await listCloudflareResources(accessPolicySchema, ["zero-trust", "access", "policies", "list"])
	const existing = policies.find((policy) => policy.name === policyName)
	if (existing === undefined) {
		const created = await queryCloudflare(accessPolicySchema, [
			"zero-trust",
			"access",
			"policies",
			"create",
			"--body",
			body,
		])
		return { outcome: "created", detail: "bypass for everyone", policyIdentifier: created.id }
	}
	// Keep any existing bypass policy, including one narrowed by the operator with IP, country, or posture rules.
	if (existing.decision === "bypass" && existing.include.length > 0) {
		return { outcome: "already present", detail: "bypass policy preserved", policyIdentifier: existing.id }
	}
	await runCloudflare(["zero-trust", "access", "policies", "update", existing.id, "--body", body])
	return { outcome: "updated", detail: "bypass for everyone", policyIdentifier: existing.id }
}

const accessApplicationSchema = z.object({
	id: z.string(),
	name: z.string(),
	aud: z.string().min(1),
	type: z.string(),
	destinations: z.array(z.object({ type: z.string(), uri: z.string().optional() })).default([]),
	policies: z.array(z.object({ id: z.string() })).default([]),
	session_duration: z.string().optional(),
})

/**
 * With keepCurrentDestinations, the application keeps every hostname it covers now and adds the
 * requested ones, because the Worker may still serve an old hostname until the next deployment.
 */
async function ensureAccessApplication(
	applicationName: string,
	requestedUris: Array<string>,
	policyIdentifier: string,
	{ keepCurrentDestinations }: { keepCurrentDestinations: boolean } = { keepCurrentDestinations: false },
): Promise<StepReport & { audience: string }> {
	const applications = await listCloudflareResources(accessApplicationSchema, [
		"zero-trust",
		"access",
		"applications",
		"list",
		"--name",
		applicationName,
		"--exact",
	])
	const existing = applications.find((application) => application.name === applicationName)
	const currentUris = existing?.destinations.flatMap((destination) => destination.uri ?? []) ?? []
	const destinationUris = keepCurrentDestinations ? [...new Set([...requestedUris, ...currentUris])] : requestedUris
	const existingPolicyIdentifiers = existing?.policies.map((policy) => policy.id) ?? []
	const policyIdentifiers = mergedAccessApplicationPolicies(existingPolicyIdentifiers, policyIdentifier)
	const sessionDuration = effectiveAccessSessionDuration(existing?.session_duration)
	const request = accessApplicationBody(applicationName, destinationUris, policyIdentifiers, sessionDuration)
	const { destinations } = request
	const body = JSON.stringify(request)
	if (existing === undefined) {
		const created = await queryCloudflare(accessApplicationSchema, [
			"zero-trust",
			"access",
			"applications",
			"create",
			"--body",
			body,
		])
		return { outcome: "created", detail: destinationUris.join(", "), audience: created.aud }
	}
	const matches =
		existing.type === "self_hosted" &&
		existing.session_duration === sessionDuration &&
		containSameElements(existing.destinations, destinations) &&
		containSameElements(existingPolicyIdentifiers, policyIdentifiers)
	if (matches) return { outcome: "already present", detail: destinationUris.join(", "), audience: existing.aud }
	const updated = await queryCloudflare(accessApplicationSchema, [
		"zero-trust",
		"access",
		"applications",
		"update",
		existing.id,
		"--body",
		body,
	])
	return { outcome: "updated", detail: destinationUris.join(", "), audience: updated.aud }
}

const zoneSchema = z.object({ id: z.string(), name: z.string(), status: z.string() })

/** The active zone on the account that holds the hostname, such as schublade.org for staging.schublade.org. */
async function findZone(hostname: string): Promise<StepReport & { zoneIdentifier: string; zoneName: string }> {
	for (const candidate of zoneNameCandidates(hostname)) {
		const zones = await listCloudflareResources(zoneSchema, ["zones", "list", "--name", candidate])
		const zone = zones.find((listed) => listed.name === candidate)
		if (zone === undefined) continue
		if (zone.status !== "active") throw new Error(`The zone ${zone.name} is ${zone.status}, not active.`)
		return { outcome: "already present", detail: zone.name, zoneIdentifier: zone.id, zoneName: zone.name }
	}
	throw new Error(`No zone on the account holds ${hostname}.`)
}

const mailExchangeRecordSchema = z.object({ name: z.string(), content: z.string(), priority: z.number().optional() })

// Enabling Email Routing adds and locks the MX and SPF records it needs and rewrites the apex MX
// and SPF records the zone had, so it waits for consent while the zone receives mail elsewhere.
async function ensureEmailRouting(
	zone: { zoneIdentifier: string; zoneName: string },
	{ replaceMailRecords }: { replaceMailRecords: boolean },
): Promise<StepReport> {
	const settings = await queryCloudflare(z.object({ enabled: z.boolean() }), [
		"email-routing",
		"settings",
		"get",
		"--zone",
		zone.zoneIdentifier,
	])
	if (settings.enabled) return { outcome: "already present" }
	const mailExchangeRecords = await listCloudflareResources(mailExchangeRecordSchema, [
		"dns",
		"records",
		"list",
		"--zone",
		zone.zoneIdentifier,
		"--type",
		"MX",
	])
	const blockingRecords = mailRecordsBlockingEmailRouting(zone.zoneName, mailExchangeRecords, { replaceMailRecords })
	if (blockingRecords.length > 0) {
		const listing = blockingRecords.map((record) => `${record.content} (priority ${record.priority ?? "unset"})`)
		throw new Error(
			`${zone.zoneName} receives mail through MX records that Email Routing did not create: ${listing.join(", ")}. ` +
				"Enabling Email Routing replaces them, and mail to every address of the zone then reaches Cloudflare instead.",
		)
	}
	await runCloudflare(["email-routing", "enable", "--zone", zone.zoneIdentifier])
	return { outcome: "enabled" }
}

const zoneRulesetSchema = z.object({
	id: z.string(),
	rules: z.array(z.record(z.string(), z.unknown()).and(z.object({ description: z.string().optional() }))).default([]),
})

async function ensureZoneRateLimiting(
	zoneIdentifier: string,
	hostname: string,
	workerName: string,
): Promise<StepReport> {
	const desiredRules = publicRouteRateLimitingRules(workerName, hostname)
	const managedPrefix = `schublade ${workerName}: `
	try {
		const existing = await findCloudflareResource(zoneRulesetSchema, [
			"rulesets",
			"entrypoint",
			"get",
			"http_ratelimit",
			"--zone",
			zoneIdentifier,
		])
		const mergedRules = mergeManagedRateLimitingRules(existing?.rules ?? [], managedPrefix, desiredRules)
		const existingManaged = (existing?.rules ?? []).filter((rule) => (rule.description ?? "").startsWith(managedPrefix))
		if (existing !== undefined && containSameElements(existingManaged, desiredRules)) {
			return { outcome: "already present", detail: "public route rate limit" }
		}
		await runCloudflare([
			"rulesets",
			"entrypoint",
			"update",
			"http_ratelimit",
			"--zone",
			zoneIdentifier,
			"--body",
			JSON.stringify({
				...(existing !== undefined && { id: existing.id }),
				name: "default",
				rules: mergedRules,
			}),
		])
		return { outcome: existing === undefined ? "created" : "updated", detail: "public route rate limit" }
	} catch (error) {
		const message = describeCause(error)
		if (message.includes("403 Forbidden") || message.includes("[10000]")) {
			return {
				outcome: "skipped",
				detail: "cf login lacks Zone WAF permission; add an http_ratelimit rule in Cloudflare Dashboard if desired",
			}
		}
		throw error
	}
}

const emailRoutingRuleSchema = z.object({
	enabled: z.boolean(),
	matchers: z.array(z.object({ type: z.string(), field: z.string().optional(), value: z.string().optional() })),
	actions: z.array(z.object({ type: z.string(), value: z.array(z.string()).optional() })),
})

// `cf deploy` creates the rule from the email trigger in cloudflare.config.ts. This step only confirms it.
async function confirmEmailRoutingRule(
	zoneIdentifier: string,
	address: string,
	workerName: string,
): Promise<StepReport> {
	const rules = await listCloudflareResources(emailRoutingRuleSchema, [
		"email-routing",
		"rules",
		"list-account",
		"--zone",
		zoneIdentifier,
	])
	if (!rules.some((rule) => routesAddressToWorker(rule, address, workerName))) {
		throw new Error(`No enabled Email Routing rule sends ${address} to ${workerName}.`)
	}
	return { outcome: "already present", detail: `${address} to ${workerName}` }
}

/** An unknown answer counts as enabled, which keeps workers.dev behind Access. */
async function servesWorkersDev(workerName: string): Promise<boolean> {
	const worker = await findCloudflareResource(z.object({ subdomain: z.object({ enabled: z.boolean() }).optional() }), [
		"workers",
		"get",
		workerName,
	])
	return worker?.subdomain?.enabled ?? true
}

const deploymentListSchema = z.object({
	deployments: z.array(z.object({ versions: z.array(z.object({ version_id: z.string() })) })),
})
const workerVersionSchema = z.object({
	bindings: z.array(z.object({ name: z.string(), text: z.string().optional(), json: z.unknown().optional() })),
})

/**
 * True when every live version carries the binding values of the parameters and, with a custom
 * hostname, the route has left workers.dev.
 */
async function servesParameters(parameters: DeploymentParameters & { workerName: string }): Promise<boolean> {
	const listing = await findCloudflareResource(deploymentListSchema, [
		"workers",
		"deployments",
		"list",
		"--worker",
		parameters.workerName,
	])
	const current = listing?.deployments[0]
	if (current === undefined) return false
	for (const { version_id: versionIdentifier } of current.versions) {
		const version = await queryCloudflare(workerVersionSchema, [
			"workers",
			"versions",
			"get",
			versionIdentifier,
			"--worker-id",
			parameters.workerName,
		])
		for (const [bindingName, expected] of Object.entries(parameterBindingValues(parameters))) {
			const binding = version.bindings.find((candidate) => candidate.name === bindingName)
			const live = typeof expected === "string" ? binding?.text : binding?.json
			if (JSON.stringify(live) !== JSON.stringify(expected)) return false
		}
	}
	if (parameters.customHostname !== parameters.deployedCustomHostname) return false
	return parameters.customHostname === undefined || !(await servesWorkersDev(parameters.workerName))
}

async function ensureAccessDeployment(parameters: DeploymentParameters & { workerName: string }): Promise<StepReport> {
	const deployed = { ...parameters, deployedCustomHostname: parameters.customHostname }
	if (await servesParameters(parameters)) {
		writeDeploymentParameters(deployed)
		return { outcome: "already present" }
	}
	await deployWorker(parameters)
	writeDeploymentParameters(deployed)
	return { outcome: "deployed" }
}

async function main(): Promise<void> {
	const commandArguments = process.argv.slice(2)
	// pnpm forwards a `--` separator to the script unchanged.
	if (commandArguments[0] === "--") commandArguments.shift()
	const commandLine = await attempt("Command line", USAGE, () => parseCommandLine(commandArguments))
	const saved = readDeploymentParameters()

	const account = await attempt(
		"Cloudflare account",
		"Sign in with `pnpm exec cf auth login`. When the login reaches several accounts, set CLOUDFLARE_ACCOUNT_ID.",
		resolveAccount,
	)
	process.env.CLOUDFLARE_ACCOUNT_ID = account.id

	const outcome = await obtainAnswers(commandArguments, commandLine, saved)
	if (outcome.kind === "declined") {
		console.log("Nothing was written or created.")
		return
	}
	const { workerName, accessEmails, householdMembers, customHostname, deploymentAdmission, releaseCheck } =
		outcome.answers
	const ingestionEmailAddress = commandLine.ingestionEmailAddress ?? saved.ingestionEmailAddress
	let parameters: DeploymentParameters & { workerName: string } = {
		...saved,
		workerName,
		accessEmails,
		householdMembers: householdMembers.length === 0 ? undefined : householdMembers,
		customHostname,
		ingestionEmailAddress,
		deploymentAdmission,
		releaseCheck: releaseCheck ?? saved.releaseCheck,
	}
	console.log(`Provisioning ${workerName} in ${account.name}`)
	await performStep(
		"Deployment admission",
		`Confirm that \`git status\` and \`pnpm exec cf workers deployments list --worker ${workerName}\` succeed, ${RERUN}.`,
		async () => {
			const { plan, admission } = await admitDeployment({ workerName, deploymentAdmission })
			return {
				outcome: "admitted",
				detail: `${describeVersionRecord(plan.record)} under ${admission}; live version ${describeLiveDeployment(plan.replaces)}`,
			}
		},
	)
	// Saved only once admitted, so a refused fresh clone asks its questions again on the next run.
	await attempt("Command line", USAGE, () => writeDeploymentParameters(parameters))

	const names = resourceNamesFor(workerName)
	const { databaseIdentifier } = await performStep(
		`D1 database ${names.databaseName}`,
		`Confirm that \`pnpm exec cf d1 list\` succeeds, ${RERUN}.`,
		() => ensureDatabase(names.databaseName),
	)
	await performStep(
		`R2 bucket ${names.documentStorageBucketName}`,
		`Enable R2 once in the Cloudflare dashboard, ${RERUN}.`,
		() => ensureBucket(names.documentStorageBucketName),
	)
	await performStep(
		`AI Gateway ${names.aiGatewayIdentifier}`,
		`Confirm that \`pnpm exec cf ai-gateway gateways list\` succeeds, ${RERUN}.`,
		() => ensureGateway(names.aiGatewayIdentifier),
	)
	await performStep(
		`AI Search instance ${names.searchInstanceName}`,
		`Inspect the instance with \`pnpm exec cf ai-search get ${names.searchInstanceName}\`, ${RERUN}.`,
		() => ensureSearchInstance(names.searchInstanceName, names.aiGatewayIdentifier),
	)
	const { namespaceIdentifier: authorizationStateNamespaceIdentifier } = await performStep(
		`KV namespace ${names.authorizationStateNamespaceTitle}`,
		`Confirm that \`pnpm exec cf kv namespaces list\` succeeds, ${RERUN}.`,
		() => ensureKeyValueNamespace(names.authorizationStateNamespaceTitle),
	)
	parameters = {
		...parameters,
		databaseIdentifier,
		documentStorageBucketName: names.documentStorageBucketName,
		searchInstanceName: names.searchInstanceName,
		authorizationStateNamespaceIdentifier,
		aiGatewayIdentifier: names.aiGatewayIdentifier,
	}
	writeDeploymentParameters(parameters)

	await performStep(
		"D1 migrations",
		`List the pending migrations with \`pnpm exec cf d1 migrations list ${databaseIdentifier} --dir ${MIGRATIONS_DIRECTORY}\`. Fix a failing migration with a new one from \`pnpm database:generate\`, never by editing an applied one, ${RERUN}.`,
		() => applyMigrations(databaseIdentifier),
	)
	for (const displayName of householdMembers) {
		await performStep(
			`Household member ${displayName}`,
			`Inspect the table with \`pnpm exec cf d1 query ${databaseIdentifier} --sql "SELECT * FROM household_members"\`, ${RERUN}.`,
			() => ensureHouseholdMember(databaseIdentifier, displayName),
		)
	}
	if (householdMembers.length === 0) console.log("  Household members: none given (pass --household-member)")
	if (releaseCheck === undefined) console.log("  Release check: unchanged (pass --release-check)")
	else {
		await performStep(
			"Release check",
			`Inspect the row with \`pnpm exec cf d1 query ${databaseIdentifier} --sql "SELECT * FROM release_monitoring"\`, ${RERUN}.`,
			() => applyReleaseCheck(databaseIdentifier, releaseCheck),
		)
	}

	const { workerHostname } = await performStep(
		"Locked first deployment",
		`Run \`pnpm run deploy -- --dry-run\` to see the full error. If the deployment succeeded but its address was not found, add "workerHostname" to schublade.deploy.json, ${RERUN}.`,
		() => ensureLockedDeployment(parameters),
	)
	parameters = { ...parameters, workerHostname }
	writeDeploymentParameters(parameters)

	const { teamDomain } = await performStep(
		"Zero Trust organization",
		`Enable Cloudflare Zero Trust once at https://one.dash.cloudflare.com/ (the free plan covers 50 users), ${RERUN}.`,
		findAccessOrganization,
	)
	await performStep(
		"Access identity providers",
		`Add an identity provider under Zero Trust, Settings, Authentication, ${RERUN}.`,
		ensureIdentityProvider,
	)
	const policyName = `schublade ${workerName}: household`
	const { policyIdentifier } = await performStep(
		`Access policy "${policyName}"`,
		`Inspect the policy under Zero Trust, Access, Policies, ${RERUN}.`,
		() => ensureAccessPolicy(policyName, accessEmails),
	)
	const customHostnameZone =
		customHostname === undefined
			? undefined
			: await performStep(
					`Zone of ${customHostname}`,
					`Add the zone to the Cloudflare account and wait until it is active, ${RERUN}.`,
					() => findZone(customHostname),
				)
	if (customHostname !== undefined && customHostnameZone !== undefined) {
		await performStep(
			`Rate limiting on ${customHostname}`,
			`Grant the Cloudflare token Zone WAF edit permission or configure an http_ratelimit rule for /api/v1, /mcp, /oauth/token, and /oauth/register on ${customHostnameZone.zoneName}, ${RERUN}.`,
			() => ensureZoneRateLimiting(customHostnameZone.zoneIdentifier, customHostname, workerName),
		)
	}
	// Access covers a hostname before any deployment serves the Worker on it.
	const applicationName = `schublade ${workerName}`
	const protectedHostnames = async () =>
		accessProtectedHostnames({
			workerHostname,
			customHostname,
			workersDevEnabled: customHostname === undefined || (await servesWorkersDev(workerName)),
		})
	const { audience } = await performStep(
		`Access application "${applicationName}"`,
		`Inspect the application under Zero Trust, Access, Applications, ${RERUN}.`,
		async () =>
			ensureAccessApplication(applicationName, await protectedHostnames(), policyIdentifier, {
				keepCurrentDestinations: true,
			}),
	)
	const primaryHostname = customHostname ?? workerHostname
	const tokenIngestionName = `schublade ${workerName}: token ingestion`
	const { policyIdentifier: bypassPolicyIdentifier } = await performStep(
		`Access policy "${tokenIngestionName}"`,
		`Inspect the policy under Zero Trust, Access, Policies, ${RERUN}.`,
		() => ensureBypassPolicy(tokenIngestionName),
	)
	await performStep(
		`Access application "${tokenIngestionName}"`,
		`Inspect the application under Zero Trust, Access, Applications, ${RERUN}.`,
		() =>
			ensureAccessApplication(tokenIngestionName, tokenIngestionDestinations(primaryHostname), bypassPolicyIdentifier),
	)
	const modelContextProtocolName = `schublade ${workerName}: model context protocol`
	const { policyIdentifier: modelContextProtocolPolicyIdentifier } = await performStep(
		`Access policy "${modelContextProtocolName}"`,
		`Inspect the policy under Zero Trust, Access, Policies, ${RERUN}.`,
		() => ensureBypassPolicy(modelContextProtocolName),
	)
	await performStep(
		`Access application "${modelContextProtocolName}"`,
		`Inspect the application under Zero Trust, Access, Applications, ${RERUN}.`,
		() =>
			ensureAccessApplication(
				modelContextProtocolName,
				modelContextProtocolDestinations(primaryHostname),
				modelContextProtocolPolicyIdentifier,
			),
	)

	const emailZone =
		ingestionEmailAddress === undefined
			? undefined
			: await performStep(
					`Zone of ${ingestionEmailAddress}`,
					`Add the zone of the address to the Cloudflare account and wait until it is active, ${RERUN}.`,
					() => findZone(ingestionEmailAddress.split("@")[1] ?? ""),
				)
	if (emailZone !== undefined) {
		await performStep(
			`Email Routing on ${emailZone.zoneName}`,
			`Move the zone's mail off the MX records named above, or choose an address in a zone without them. To let Email Routing replace them, run \`pnpm run provision --replace-mail-records\`. For any other error, enable Email Routing under the zone's Email, Email Routing page, ${RERUN}.`,
			() => ensureEmailRouting(emailZone, { replaceMailRecords: commandLine.replaceMailRecords }),
		)
	}

	parameters = { ...parameters, accessTeamDomain: teamDomain, accessAudience: audience }
	await performStep(
		"Deployment behind Access",
		`Run \`pnpm run deploy -- --dry-run\` to see the full error. When cf deploy asks to replace or remove an Email Routing rule, run \`pnpm run deploy\` in a terminal and confirm, ${RERUN}.`,
		() => ensureAccessDeployment(parameters),
	)
	// Only now, with the deployment serving its final hostnames, does Access drop the others.
	await performStep(
		`Access application "${applicationName}" after the deployment`,
		`Inspect the application under Zero Trust, Access, Applications, ${RERUN}.`,
		async () => ensureAccessApplication(applicationName, await protectedHostnames(), policyIdentifier),
	)
	if (emailZone !== undefined && ingestionEmailAddress !== undefined) {
		await performStep(
			`Email Routing rule for ${ingestionEmailAddress}`,
			`Run \`pnpm run deploy\` in a terminal and confirm the Email Routing changes it lists, ${RERUN}.`,
			() => confirmEmailRoutingRule(emailZone.zoneIdentifier, ingestionEmailAddress, workerName),
		)
	}

	console.log(`\nSchublade runs at https://${primaryHostname} behind Cloudflare Access.`)
	console.log(`Sign in as ${accessEmails.join(" or ")}. Ship later code changes with \`pnpm run deploy\`.`)
	console.log(
		`The native Schublade applications use the routes under https://${primaryHostname}${CLIENT_PATH_PREFIX} with an API token.`,
	)
	console.log(`MCP clients connect to https://${primaryHostname}${MODEL_CONTEXT_PROTOCOL_PATH}.`)
	if (ingestionEmailAddress !== undefined) {
		console.log(`Mail from ${accessEmails.join(" or ")} to ${ingestionEmailAddress} is archived.`)
	}
}

main().catch((error: unknown) => {
	if (error instanceof StepFailure) {
		console.error(`\nStep failed: ${error.step}\n${error.message}\n\nFix: ${error.remedy}`)
	} else {
		console.error(error)
	}
	process.exitCode = 1
})
