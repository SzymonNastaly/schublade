import { desc, eq } from "drizzle-orm"
import { z } from "zod"
import { auditActorFromCaller, recordAuditEvent } from "../archive/audit_events"
import { apiTokens } from "../database/schema"
import type { ArchiveDatabase } from "../database/client"
import type { Caller, PermissionLevel } from "../authorization/caller_authorization"

// The prefix makes a leaked token recognizable to secret scanners and to the person who finds it.
const TOKEN_PREFIX = "schublade_"
const TOKEN_RANDOM_BYTES = 32
const tokenPattern = /^schublade_[A-Za-z0-9_-]{43}$/
const bearerPattern = /^Bearer +(\S+)$/i

// Recording every use would write to D1 on each upload, so a use within the hour is not recorded.
const LAST_USE_RECORDING_INTERVAL_MILLISECONDS = 60 * 60 * 1000

/**
 * The levels a token holds. Settings issues app tokens for the Mac and iPhone apps, either
 * read (reads and adds documents) or administer (reads, adds, and deletes documents). A token
 * issued earlier at ingest continues working at its level until revoked.
 */
type TokenLevel = Extract<PermissionLevel, "ingest" | "read" | "administer">

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000

/** What a member provides to issue an app token in Settings. */
export const apiTokenIssuanceSchema = z.strictObject({
	description: z.string().trim().min(1).max(200),
	level: z.enum(["read", "administer"]).optional(),
	expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
})

export interface ApiTokenListing {
	id: string
	description: string
	level: PermissionLevel
	createdAt: Date
	lastUsedAt: Date | null
	expiresAt: Date | null
}

function encodeBase64Url(bytes: Uint8Array): string {
	return btoa(String.fromCharCode(...bytes))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replace(/=+$/, "")
}

export async function credentialDigest(token: string): Promise<string> {
	const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)))
	return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("")
}

/** Stores only the digest, so the returned token is the one and only time the caller sees it. */
export async function issueApiToken(
	database: ArchiveDatabase,
	issuance: Omit<z.infer<typeof apiTokenIssuanceSchema>, "level"> & { level: TokenLevel },
	now: Date = new Date(),
): Promise<{ token: string; listing: ApiTokenListing }> {
	const token = TOKEN_PREFIX + encodeBase64Url(crypto.getRandomValues(new Uint8Array(TOKEN_RANDOM_BYTES)))
	const expiresAt =
		issuance.expiresInDays === undefined || issuance.expiresInDays === null
			? null
			: new Date(now.getTime() + issuance.expiresInDays * MILLISECONDS_PER_DAY)
	const [record] = await database
		.insert(apiTokens)
		.values({
			description: issuance.description,
			tokenSha256: await credentialDigest(token),
			authorizationScope: { level: issuance.level },
			expiresAt,
		})
		.returning()
	if (!record) throw new Error("D1 returned no row for the issued token")
	return {
		token,
		listing: {
			id: record.id,
			description: record.description,
			level: record.authorizationScope.level,
			createdAt: record.createdAt,
			lastUsedAt: record.lastUsedAt,
			expiresAt: record.expiresAt,
		},
	}
}

/** Settings and the application sign-in record the same revocable credential and audit event. */
export async function issueApplicationToken(
	database: ArchiveDatabase,
	caller: Caller,
	issuance: z.infer<typeof apiTokenIssuanceSchema>,
) {
	const issued = await issueApiToken(database, { ...issuance, level: issuance.level ?? "administer" })
	await recordAuditEvent(database, {
		...auditActorFromCaller(caller),
		action: "api_token_issued",
		targetIdentifier: issued.listing.id,
		detail: `${issued.listing.description} (${issued.listing.level})`,
	})
	return issued
}

export async function listApiTokens(database: ArchiveDatabase): Promise<Array<ApiTokenListing>> {
	const records = await database
		.select({
			id: apiTokens.id,
			description: apiTokens.description,
			authorizationScope: apiTokens.authorizationScope,
			createdAt: apiTokens.createdAt,
			lastUsedAt: apiTokens.lastUsedAt,
			expiresAt: apiTokens.expiresAt,
		})
		.from(apiTokens)
		.orderBy(desc(apiTokens.createdAt))
	return records.map(({ authorizationScope, ...record }) => ({ ...record, level: authorizationScope.level }))
}

export async function revokeApiToken(database: ArchiveDatabase, tokenId: string): Promise<void> {
	await database.delete(apiTokens).where(eq(apiTokens.id, tokenId))
}

/**
 * Resolves an `Authorization: Bearer <token>` header to the token's caller, or undefined for a
 * missing, malformed, unknown, or revoked token. The lookup compares SHA-256 digests through the
 * unique index: a guessed token's digest is unrelated to any stored digest, so the time the
 * comparison takes reveals nothing about a stored token.
 */
export async function authenticateApiToken(
	database: ArchiveDatabase,
	authorization: string | null,
	now: Date = new Date(),
): Promise<Extract<Caller, { kind: "api_token" }> | undefined> {
	const token = bearerPattern.exec(authorization ?? "")?.[1]
	if (token === undefined || !tokenPattern.test(token)) return undefined
	const [record] = await database
		.select({
			id: apiTokens.id,
			authorizationScope: apiTokens.authorizationScope,
			lastUsedAt: apiTokens.lastUsedAt,
			expiresAt: apiTokens.expiresAt,
		})
		.from(apiTokens)
		.where(eq(apiTokens.tokenSha256, await credentialDigest(token)))
	if (!record) return undefined
	if (record.expiresAt !== null && record.expiresAt <= now) return undefined
	if (
		record.lastUsedAt === null ||
		now.getTime() - record.lastUsedAt.getTime() >= LAST_USE_RECORDING_INTERVAL_MILLISECONDS
	) {
		await database.update(apiTokens).set({ lastUsedAt: now }).where(eq(apiTokens.id, record.id))
	}
	return { kind: "api_token", tokenId: record.id, scope: record.authorizationScope }
}
