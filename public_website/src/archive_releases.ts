import recordedReleases from "./archive_releases.json" with { type: "json" }
import { REPOSITORY_URL } from "./site_configuration.ts"

/**
 * One release of the archive, the annotated tag `archive-<number>`. `pnpm release:mark` in the
 * repository root adds each release to archive_releases.json, newest first, with the tag's date.
 */
export interface ArchiveRelease {
	number: number
	/** RFC 3339, the date of the tag. */
	published: string
}

export const ARCHIVE_RELEASES: ReadonlyArray<ArchiveRelease> = recordedReleases

/** The commits since the release before, or every commit of the first release. */
export function archiveReleaseChangesUrl(release: ArchiveRelease): string {
	const tag = `archive-${release.number}`
	return release.number === 1
		? `${REPOSITORY_URL}/commits/${tag}`
		: `${REPOSITORY_URL}/compare/archive-${release.number - 1}...${tag}`
}
