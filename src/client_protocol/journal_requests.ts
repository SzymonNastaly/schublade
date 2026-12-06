import { eq } from "drizzle-orm"
import { deniedTagsAllExist } from "../archive/document_listing"
import { isRestrictedScope } from "../authorization/caller_authorization"
import { apiTokens } from "../database/schema"
import { sha256Hexadecimal } from "../ingestion/content_identity"
import { readReleaseStanding } from "../release_monitoring/release_monitoring"
import { formatJournalCursor, parseJournalCursor, readJournalIdentity, readJournalPage } from "./change_journal"
import { problem, undefinedParameters } from "./problem_details"
import type { AuthorizationScope, Caller } from "../authorization/caller_authorization"
import type { ArchiveDatabase } from "../database/client"
import type { ReleaseStanding } from "../release_monitoring/release_monitoring"
import type { JournaledRecord, RecordChange } from "./change_journal"

// This module owns the wire names of GET /api/v1/authorization and GET /api/v1/changes, which
// notes/client_protocol.md defines and test_fixtures/client_protocol/ holds for both implementations.

type ApiTokenCaller = Extract<Caller, { kind: "api_token" }>

/**
 * Equal digests mean equal visibility, so the lists are deduplicated and sorted, an absent list is
 * null, and the level takes no part. A list added to the schema fails to compile here until the
 * digest reads it, so no change of what a token sees can leave the digest unchanged.
 */
function scopeDigest(scope: AuthorizationScope): Promise<string> {
	const fields = {
		allowedCategories: scope.allowedCategories,
		allowedTags: scope.allowedTags,
		deniedTags: scope.deniedTags,
		allowedSenders: scope.allowedSenders,
		allowedHouseholdMembers: scope.allowedHouseholdMembers,
		metadataOnly: scope.metadataOnly,
	} satisfies Record<Exclude<keyof AuthorizationScope, "level">, Array<string> | boolean | undefined>
	const baseLists = [fields.allowedCategories, fields.allowedTags, fields.deniedTags, fields.allowedSenders].map(
		(list) => (list === undefined ? null : [...new Set(list)].sort()),
	)
	const canonical: Array<unknown> =
		fields.allowedHouseholdMembers === undefined && fields.metadataOnly !== true
			? baseLists
			: [
					...baseLists,
					fields.allowedHouseholdMembers === undefined ? null : [...new Set(fields.allowedHouseholdMembers)].sort(),
					fields.metadataOnly === true,
				]
	return sha256Hexadecimal(new TextEncoder().encode(JSON.stringify(canonical)))
}

/** A creation time holds whole seconds, so its milliseconds are always zero. */
const wireTime = (time: Date) => time.toISOString().replace(/\.000Z$/, "Z")

/** The newest release is null while the check is off or has not received a list. */
function wireReleases({ running, monitoring }: ReleaseStanding) {
	const newest = monitoring.kind === "enabled" ? monitoring.newest : undefined
	return {
		running_release: running?.release ?? null,
		newest_release:
			newest === undefined
				? null
				: { number: newest.number, published_at: wireTime(newest.publishedAt), changes_url: newest.changesUrl },
	}
}

/** `versionRecord` is the ARCHIVE_VERSION_RECORD binding, the message of the running Worker version. */
export async function serveAuthorization(
	database: ArchiveDatabase,
	request: Request,
	caller: ApiTokenCaller,
	versionRecord: string,
): Promise<Response> {
	const names = undefinedParameters(request, [])
	if (names !== undefined) return problem(400, `This request takes no parameters, not ${names}`)
	const [[token], journalIdentifier, releaseStanding] = await Promise.all([
		database.select({ description: apiTokens.description }).from(apiTokens).where(eq(apiTokens.id, caller.tokenId)),
		readJournalIdentity(database),
		readReleaseStanding(database, versionRecord),
	])
	if (!token) throw new Error(`The API token ${caller.tokenId} was revoked while its request ran`)
	return Response.json({
		journal_identifier: journalIdentifier,
		token: {
			description: token.description,
			permission_level: caller.scope.level,
			restricted: isRestrictedScope(caller.scope),
			scope_digest: await scopeDigest(caller.scope),
		},
		...wireReleases(releaseStanding),
	})
}

function wireRecord(record: JournaledRecord) {
	switch (record.kind) {
		case "document":
			return {
				document: {
					status: record.status,
					failure_reason: record.failureReason,
					title: record.title,
					document_date: record.documentDate,
					sender_id: record.senderId,
					category_id: record.categoryId,
					person:
						record.person.kind === "member" ? { kind: "member", member_id: record.person.memberId } : record.person,
					summary: record.summary,
					media_type: record.mimeType,
					byte_size: record.byteSize,
					page_count: record.pageCount,
					original_sha256: record.originalSha256,
					arrived_at: wireTime(record.createdAt),
					tag_ids: record.tagIds,
					fields: record.fields.map((field) => ({
						key: field.fieldKey,
						type: field.fieldType,
						value: field.value,
						confidence: field.confidenceScore,
					})),
				},
			}
		case "household_member":
			return { household_member: { display_name: record.displayName } }
		case "sender":
			return { sender: { name: record.name } }
		case "category":
			return { category: { name: record.name, expected_fields: record.expectedFields } }
		case "tag":
			return { tag: { name: record.name, color_hex: record.colorHex } }
	}
}

function wireChange(change: RecordChange) {
	if (change.change === "removal") return { record: change.kind, id: change.id, change: "removal" }
	return { record: change.record.kind, id: change.record.id, change: "upsert", ...wireRecord(change.record) }
}

export async function serveChanges(
	database: ArchiveDatabase,
	request: Request,
	caller: ApiTokenCaller,
): Promise<Response> {
	const names = undefinedParameters(request, ["after"])
	if (names !== undefined) return problem(400, `The journal takes only the parameter after, not ${names}`)
	const [after, ...repeated] = new URL(request.url).searchParams.getAll("after")
	const cursor = after === undefined ? undefined : parseJournalCursor(after)
	if (after !== undefined && (cursor === undefined || repeated.length > 0)) {
		return problem(400, "The cursor is not one this archive answered. Send the cursor of the last page as it came.")
	}
	if (!(await deniedTagsAllExist(database, caller.scope.deniedTags))) {
		return problem(403, "A tag this token excludes no longer exists. Issue a new token.")
	}
	const outcome = await readJournalPage(database, caller.scope, cursor)
	if (outcome.kind === "cursor_refused") {
		return problem(410, "This archive holds no such position. Read the journal from the start.")
	}
	const { changes, nextCursor, remainingEntries } = outcome.page
	return Response.json({
		changes: changes.map(wireChange),
		cursor: formatJournalCursor(nextCursor),
		complete: remainingEntries === 0,
		remaining: remainingEntries,
	})
}
