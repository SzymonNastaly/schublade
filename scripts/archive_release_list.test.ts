import { expect, test } from "vitest"
import { withArchiveRelease } from "./archive_release_list.ts"
import type { ReleaseNumber } from "./deployment_record.ts"

test("a marked release joins the records newest first, and marking it again changes nothing", () => {
	const records = [
		{ number: 4, published: "2026-11-29T17:29:10.000Z" },
		{ number: 3, published: "2026-11-29T10:10:57.000Z" },
	]
	const archiveFive = { number: 5 as ReleaseNumber, published: new Date("2026-12-03T10:15:00Z") }

	const recorded = withArchiveRelease(records, archiveFive)

	expect({ recorded, again: withArchiveRelease(recorded, archiveFive) }).toEqual({
		recorded: [{ number: 5, published: "2026-12-03T10:15:00.000Z" }, ...records],
		again: [{ number: 5, published: "2026-12-03T10:15:00.000Z" }, ...records],
	})
})
