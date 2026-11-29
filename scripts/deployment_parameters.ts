import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { z } from "zod"

const DEPLOYMENT_PARAMETERS_FILE = "schublade.deploy.json"
const DEVELOPMENT_PARAMETERS_FILE = "schublade.development.json"

/**
 * Which commits `pnpm run deploy` admits into the environment. `main_branch_commits`, which a file
 * without the key means, admits a clean checkout of a commit the local main branch holds.
 * `releases_only` admits only a release, an `archive-<n>` tag with its proof from staging, that
 * origin holds on its main branch.
 */
export const deploymentAdmissionSchema = z.enum(["main_branch_commits", "releases_only"])

export type DeploymentAdmission = z.infer<typeof deploymentAdmissionSchema>

/**
 * Whether the archive asks schublade.org once a day for new releases, which shows schublade.org the
 * archive's domain. The archive keeps the setting in its release_monitoring row, which Settings
 * changes, so provisioning writes it only in a run that was given an answer.
 */
export const releaseCheckSchema = z.enum(["enabled", "disabled"])

export type ReleaseCheck = z.infer<typeof releaseCheckSchema>

export const DEFAULT_WORKER_NAME = "schublade"

export const workerNameSchema = z
	.string()
	.trim()
	.regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, "Use lowercase letters, digits, and inner hyphens")
export const emailAddressSchema = z.string().trim().toLowerCase().pipe(z.email())
export const hostnameSchema = z.string().trim().toLowerCase().pipe(z.hostname())
export const householdMemberNameSchema = z.string().trim().min(1)

const deploymentParametersSchema = z.strictObject({
	workerName: workerNameSchema.optional(),
	deploymentAdmission: deploymentAdmissionSchema.optional(),
	accessEmails: z.array(emailAddressSchema).min(1).optional(),
	// Inserted into D1 on every run of `pnpm run provision`, which never changes a member that exists.
	householdMembers: z.array(householdMemberNameSchema).min(1).optional(),
	releaseCheck: releaseCheckSchema.optional(),
	databaseIdentifier: z.uuid().optional(),
	documentStorageBucketName: z.string().min(1).optional(),
	searchInstanceName: z.string().min(1).optional(),
	authorizationStateNamespaceIdentifier: z.string().min(1).optional(),
	aiGatewayIdentifier: z.string().min(1).optional(),
	workerHostname: z.hostname().optional(),
	descriptionModel: z.string().min(1).optional(),
	classificationModel: z.string().min(1).optional(),
	personAssignmentModel: z.string().min(1).optional(),
	accessTeamDomain: z.hostname().optional(),
	accessAudience: z.string().min(1).optional(),
	ingestionEmailAddress: z.email().optional(),
	customHostname: z.hostname().optional(),
	// The custom hostname that the last deployment of `pnpm run provision` attached. cf cannot list a
	// Worker's custom domains, so a differing customHostname tells the script to deploy again.
	deployedCustomHostname: z.hostname().optional(),
})

export type DeploymentParameters = z.infer<typeof deploymentParametersSchema>

// `cf deploy` provisions a new, empty resource for every D1, R2, or KV binding without an
// identifier and never records it, so a build mode accepts only parameters that name them all.
// A new resource binding adds its key here.
const provisionedParametersSchema = deploymentParametersSchema.required({
	workerName: true,
	databaseIdentifier: true,
	documentStorageBucketName: true,
	searchInstanceName: true,
	authorizationStateNamespaceIdentifier: true,
})

export type ProvisionedParameters = z.infer<typeof provisionedParametersSchema>

const developmentParametersSchema = deploymentParametersSchema
	.pick({
		documentStorageBucketName: true,
		aiGatewayIdentifier: true,
		descriptionModel: true,
		classificationModel: true,
		personAssignmentModel: true,
		ingestionEmailAddress: true,
		accessEmails: true,
	})
	.strict()

export type DevelopmentParameters = z.infer<typeof developmentParametersSchema>

function readJsonFile(path: string): unknown {
	return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {}
}

// Files written before the household names were saved name the JSON file those names came from.
// D1 holds its members already, so the key is dropped and the next write omits it.
const LEGACY_PARAMETER_KEY = "householdMembersFile"

export function parseDeploymentParameters(document: unknown): DeploymentParameters {
	const current =
		typeof document === "object" && document !== null
			? Object.fromEntries(Object.entries(document).filter(([key]) => key !== LEGACY_PARAMETER_KEY))
			: document
	return deploymentParametersSchema.parse(current)
}

export function readDeploymentParameters(): DeploymentParameters {
	return parseDeploymentParameters(readJsonFile(DEPLOYMENT_PARAMETERS_FILE))
}

export function writeDeploymentParameters(parameters: DeploymentParameters): void {
	writeFileSync(
		DEPLOYMENT_PARAMETERS_FILE,
		`${JSON.stringify(deploymentParametersSchema.parse(parameters), null, "\t")}\n`,
	)
}

export function parseDevelopmentParameters(document: unknown): DevelopmentParameters {
	const result = developmentParametersSchema.safeParse(document)
	if (result.success) return result.data
	throw new Error(
		`${DEVELOPMENT_PARAMETERS_FILE} holds only what a local mode reads (${Object.keys(developmentParametersSchema.shape).join(", ")}):\n${z.prettifyError(result.error)}`,
	)
}

export function readDevelopmentParameters(): DevelopmentParameters {
	return parseDevelopmentParameters(readJsonFile(DEVELOPMENT_PARAMETERS_FILE))
}

export function requireProvisioned(parameters: DeploymentParameters): ProvisionedParameters {
	const result = provisionedParametersSchema.safeParse(parameters)
	if (result.success) return result.data
	const missingKeys = result.error.issues.map((issue) => issue.path.join("."))
	throw new Error(
		`${DEPLOYMENT_PARAMETERS_FILE} does not name ${missingKeys.join(", ")}. Run \`pnpm run provision\` before building or deploying.`,
	)
}

export function workerNameToProvision(
	requested: string | undefined,
	saved: string | undefined,
): { kind: "named"; workerName: string } | { kind: "refused"; reason: string } {
	if (saved === undefined) return { kind: "named", workerName: requested ?? DEFAULT_WORKER_NAME }
	if (requested === undefined || requested === saved) return { kind: "named", workerName: saved }
	return {
		kind: "refused",
		reason: `This clone is the environment ${saved}, so it cannot provision ${requested}. Provision another environment from another clone of the repository.`,
	}
}
