import { readFileSync, writeFileSync } from "node:fs"
import { z } from "zod"
import type { ReleaseNumber } from "./deployment_record.ts"

/**
 * public_website/src/archive_releases.json, newest first, from which the website serves the list
 * every archive's daily release check reads.
 */
const ARCHIVE_RELEASE_LIST_FILE = new URL("../public_website/src/archive_releases.json", import.meta.url)

const archiveReleaseRecordSchema = z.object({ number: z.number().int().positive(), published: z.iso.datetime() })

type ArchiveReleaseRecord = z.infer<typeof archiveReleaseRecordSchema>

/** The records with the release added in its place, or the same records when they hold it. */
export function withArchiveRelease(
	records: ReadonlyArray<ArchiveReleaseRecord>,
	release: { number: ReleaseNumber; published: Date },
): Array<ArchiveReleaseRecord> {
	if (records.some((record) => record.number === release.number)) return [...records]
	return [...records, { number: release.number, published: release.published.toISOString() }].sort(
		(left, right) => right.number - left.number,
	)
}

/** Adds the release to the website's records. Answers whether the file changed. */
export function recordArchiveRelease(release: { number: ReleaseNumber; published: Date }): boolean {
	const records = z.array(archiveReleaseRecordSchema).parse(JSON.parse(readFileSync(ARCHIVE_RELEASE_LIST_FILE, "utf8")))
	const recorded = withArchiveRelease(records, release)
	if (recorded.length === records.length) return false
	writeFileSync(ARCHIVE_RELEASE_LIST_FILE, `${JSON.stringify(recorded, null, "\t")}\n`)
	return true
}
