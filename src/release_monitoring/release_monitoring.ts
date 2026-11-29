import { eq } from "drizzle-orm"
import { z } from "zod"
import { parseVersionRecord, releaseTagName } from "../../scripts/deployment_record"
import { releaseMonitoring } from "../database/schema"
import type { ReleaseNumber, VersionRecord } from "../../scripts/deployment_record"
import type { ArchiveDatabase } from "../database/client"

/** public_website/src/pages/archive/releases.json.ts writes this list from archive_releases.json. */
const RELEASE_LIST_URL = "https://schublade.org/archive/releases.json"
const CHECK_INTERVAL_MILLISECONDS = 24 * 60 * 60 * 1000
const REQUEST_TIMEOUT_MILLISECONDS = 10_000

interface PublishedRelease {
	number: ReleaseNumber
	publishedAt: Date
	/** What changed since the release before it. */
	changesUrl: string
}

type ReleaseMonitoring =
	{ kind: "disabled" } | { kind: "enabled"; newest: PublishedRelease | undefined; checkedAt: Date | undefined }

export interface ReleaseStanding {
	/** Undefined for a build that deployWorkerVersion did not record, such as a dev server. */
	running: VersionRecord | undefined
	monitoring: ReleaseMonitoring
	/**
	 * The newest release while it is newer than the release this archive runs. A commit that is no
	 * release is never offered one, because it may hold a release published after it was built.
	 */
	available: PublishedRelease | undefined
}

const releaseListSchema = z.object({
	releases: z
		.array(
			z.object({
				number: z.number().int().positive(),
				published_at: z.iso.datetime(),
				changes_url: z.url({ protocol: /^https$/ }),
			}),
		)
		.min(1),
})

/** The check names the archive's domain to schublade.org, so it stays off until a member turns it on. */
async function readReleaseMonitoring(database: ArchiveDatabase): Promise<ReleaseMonitoring> {
	const [row] = await database.select().from(releaseMonitoring)
	if (row === undefined || !row.monitoringEnabled) return { kind: "disabled" }
	const { newestReleaseNumber, newestReleasePublishedAt, newestReleaseChangesUrl } = row
	const known = newestReleaseNumber !== null && newestReleasePublishedAt !== null && newestReleaseChangesUrl !== null
	return {
		kind: "enabled",
		newest: known
			? {
					number: newestReleaseNumber as ReleaseNumber,
					publishedAt: newestReleasePublishedAt,
					changesUrl: newestReleaseChangesUrl,
				}
			: undefined,
		checkedAt: row.checkedAt ?? undefined,
	}
}

/** `versionRecord` is the ARCHIVE_VERSION_RECORD binding, the message of the running Worker version. */
export async function readReleaseStanding(database: ArchiveDatabase, versionRecord: string): Promise<ReleaseStanding> {
	const running = parseVersionRecord(versionRecord)
	const monitoring = await readReleaseMonitoring(database)
	const newest = monitoring.kind === "enabled" ? monitoring.newest : undefined
	const runningRelease = running?.release
	const available =
		newest !== undefined && runningRelease !== undefined && newest.number > runningRelease ? newest : undefined
	return { running, monitoring, available }
}

const newestReleaseColumns = (release: PublishedRelease | undefined) => ({
	newestReleaseNumber: release?.number ?? null,
	newestReleasePublishedAt: release?.publishedAt ?? null,
	newestReleaseChangesUrl: release?.changesUrl ?? null,
})

/** Turning the check off forgets what it knew, so nothing it learned outlives the member's choice. */
export async function setReleaseMonitoring(database: ArchiveDatabase, enabled: boolean): Promise<void> {
	const columns = enabled
		? { monitoringEnabled: true }
		: { monitoringEnabled: false, ...newestReleaseColumns(undefined), checkedAt: null }
	await database
		.insert(releaseMonitoring)
		.values({ singleRow: 1, ...columns })
		.onConflictDoUpdate({ target: releaseMonitoring.singleRow, set: columns })
}

/**
 * The request carries no header beyond the runtime's own and a User-Agent that names no archive,
 * and no parameter. Cloudflare adds CF-Worker with the zone the archive runs under to every
 * subrequest of a Worker, which no Worker can remove.
 */
async function requestNewestRelease(fetchReleaseList: typeof fetch): Promise<PublishedRelease> {
	const response = await fetchReleaseList(RELEASE_LIST_URL, {
		headers: { "User-Agent": "Schublade archive" },
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MILLISECONDS),
	})
	if (!response.ok) throw new Error(`${RELEASE_LIST_URL} answered ${response.status}`)
	const { releases } = releaseListSchema.parse(await response.json())
	const newest = releases.reduce((left, right) => (right.number > left.number ? right : left))
	return {
		number: newest.number as ReleaseNumber,
		publishedAt: new Date(newest.published_at),
		changesUrl: newest.changes_url,
	}
}

/**
 * Asks for the release list when the check is on and the last request was a day or more before
 * `scheduledTime`, the Cron Trigger's time, which never drifts the way the time of a run does. A
 * failed request keeps the release known before and still counts as the day's request.
 */
export async function checkReleasesOnSchedule(
	database: ArchiveDatabase,
	scheduledTime: Date,
	fetchReleaseList: typeof fetch = fetch,
): Promise<void> {
	const monitoring = await readReleaseMonitoring(database)
	if (monitoring.kind === "disabled") return
	const { checkedAt } = monitoring
	if (checkedAt !== undefined && scheduledTime.getTime() - checkedAt.getTime() < CHECK_INTERVAL_MILLISECONDS) return
	let newest = monitoring.newest
	try {
		newest = await requestNewestRelease(fetchReleaseList)
		console.log(`Scheduled release check: ${releaseTagName(newest.number)} is the newest release`)
	} catch (error) {
		console.error("Scheduled release check failed", error)
	}
	const columns = { ...newestReleaseColumns(newest), checkedAt: scheduledTime }
	// A member who turned the check off while the request ran keeps it off and its columns empty.
	await database
		.insert(releaseMonitoring)
		.values({ singleRow: 1, monitoringEnabled: true, ...columns })
		.onConflictDoUpdate({
			target: releaseMonitoring.singleRow,
			set: columns,
			setWhere: eq(releaseMonitoring.monitoringEnabled, true),
		})
}
