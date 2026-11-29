import { ARCHIVE_RELEASES, archiveReleaseChangesUrl } from "../../archive_releases.ts"

/**
 * The list every archive reads once a day while its release check is on, which
 * src/release_monitoring/release_monitoring.ts in the repository root parses. Archives already
 * deployed read these member names, so add members and never rename or remove one.
 */
export function GET(): Response {
	const list = {
		releases: ARCHIVE_RELEASES.map((release) => ({
			number: release.number,
			published_at: release.published.replace(/\.000Z$/, "Z"),
			changes_url: archiveReleaseChangesUrl(release),
		})),
	}
	return new Response(`${JSON.stringify(list, null, "\t")}\n`, {
		headers: { "Content-Type": "application/json; charset=utf-8" },
	})
}
