import { applyD1Migrations, env, reset } from "cloudflare:test"
import { beforeEach, expect, inject, test } from "vitest"
import { connectDatabase } from "../database/client"
import { checkReleasesOnSchedule, readReleaseStanding, setReleaseMonitoring } from "./release_monitoring"

const database = connectDatabase(env.DATABASE)
const runningArchiveFour = "commit 164e08f3a9c2d7b1e5f04a6c8d2b9e7f1a3c5d08 release archive-4"
const runningCommit = "commit 582757a64f64b46d5fb327e607e4e3c5c6226f40"

const releaseList = {
	releases: [
		{
			number: 4,
			published_at: "2026-11-29T17:29:10Z",
			changes_url: "https://github.com/SzymonNastaly/schublade/compare/archive-3...archive-4",
		},
		{
			number: 5,
			published_at: "2026-12-03T10:15:00Z",
			changes_url: "https://github.com/SzymonNastaly/schublade/compare/archive-4...archive-5",
		},
	],
}

/** Serves the list from the test and records every request the check sends. */
function releaseListServer(answer: () => Response) {
	const requests: Array<{ url: string; headers: Record<string, string> }> = []
	const fetchReleaseList: typeof fetch = (input, init) => {
		const request = new Request(input, init)
		requests.push({ url: request.url, headers: Object.fromEntries(request.headers) })
		return Promise.resolve(answer())
	}
	return { requests, fetchReleaseList }
}

beforeEach(async () => {
	await reset()
	await applyD1Migrations(env.DATABASE, inject("databaseMigrations"))
})

test("without a member's choice the check is off and asks nothing", async () => {
	const server = releaseListServer(() => Response.json(releaseList))

	await checkReleasesOnSchedule(database, new Date("2026-12-04T09:00:00Z"), server.fetchReleaseList)

	expect({
		requests: server.requests.length,
		standing: await readReleaseStanding(database, runningArchiveFour),
	}).toEqual({
		requests: 0,
		standing: {
			running: { commit: "164e08f3a9c2d7b1e5f04a6c8d2b9e7f1a3c5d08", release: 4 },
			monitoring: { kind: "disabled" },
			available: undefined,
		},
	})
})

test("the check asks once a day with nothing but a User-Agent, and offers a newer release only to a release", async () => {
	const server = releaseListServer(() => Response.json(releaseList))

	await setReleaseMonitoring(database, true)
	await checkReleasesOnSchedule(database, new Date("2026-12-04T09:00:00Z"), server.fetchReleaseList)
	await checkReleasesOnSchedule(database, new Date("2026-12-05T08:45:00Z"), server.fetchReleaseList)
	await checkReleasesOnSchedule(database, new Date("2026-12-05T09:00:00Z"), server.fetchReleaseList)
	const release = await readReleaseStanding(database, runningArchiveFour)
	const commit = await readReleaseStanding(database, runningCommit)

	expect({
		requests: server.requests,
		available: release.available,
		commitAvailable: commit.available,
		monitoring: release.monitoring,
	}).toEqual({
		requests: [0, 1].map(() => ({
			url: "https://schublade.org/archive/releases.json",
			headers: { "user-agent": "Schublade archive" },
		})),
		available: {
			number: 5,
			publishedAt: new Date("2026-12-03T10:15:00Z"),
			changesUrl: "https://github.com/SzymonNastaly/schublade/compare/archive-4...archive-5",
		},
		commitAvailable: undefined,
		monitoring: {
			kind: "enabled",
			newest: {
				number: 5,
				publishedAt: new Date("2026-12-03T10:15:00Z"),
				changesUrl: "https://github.com/SzymonNastaly/schublade/compare/archive-4...archive-5",
			},
			checkedAt: new Date("2026-12-05T09:00:00Z"),
		},
	})
})

test("a failed request keeps the release known before and waits a day before it asks again", async () => {
	const answers = [
		() => Response.json(releaseList),
		() => new Response("Bad gateway", { status: 502 }),
		() => Response.json({ releases: [{ number: 6, changes_url: "javascript:alert(1)" }] }),
	]
	const server = releaseListServer(() => (answers.shift() ?? answers[0])!())

	await setReleaseMonitoring(database, true)
	await checkReleasesOnSchedule(database, new Date("2026-12-04T09:00:00Z"), server.fetchReleaseList)
	await checkReleasesOnSchedule(database, new Date("2026-12-05T09:00:00Z"), server.fetchReleaseList)
	await checkReleasesOnSchedule(database, new Date("2026-12-05T12:00:00Z"), server.fetchReleaseList)
	await checkReleasesOnSchedule(database, new Date("2026-12-06T09:00:00Z"), server.fetchReleaseList)

	expect({
		requests: server.requests.length,
		standing: await readReleaseStanding(database, runningArchiveFour),
	}).toEqual({
		requests: 3,
		standing: {
			running: { commit: "164e08f3a9c2d7b1e5f04a6c8d2b9e7f1a3c5d08", release: 4 },
			monitoring: {
				kind: "enabled",
				newest: {
					number: 5,
					publishedAt: new Date("2026-12-03T10:15:00Z"),
					changesUrl: "https://github.com/SzymonNastaly/schublade/compare/archive-4...archive-5",
				},
				checkedAt: new Date("2026-12-06T09:00:00Z"),
			},
			available: {
				number: 5,
				publishedAt: new Date("2026-12-03T10:15:00Z"),
				changesUrl: "https://github.com/SzymonNastaly/schublade/compare/archive-4...archive-5",
			},
		},
	})
})

test("turning the check off forgets the release and stops the requests, and turning it on asks at the next run", async () => {
	const server = releaseListServer(() => Response.json(releaseList))

	await setReleaseMonitoring(database, true)
	await checkReleasesOnSchedule(database, new Date("2026-12-04T09:00:00Z"), server.fetchReleaseList)
	await setReleaseMonitoring(database, false)
	await checkReleasesOnSchedule(database, new Date("2026-12-06T09:00:00Z"), server.fetchReleaseList)
	const disabled = await readReleaseStanding(database, runningArchiveFour)
	await setReleaseMonitoring(database, true)
	await checkReleasesOnSchedule(database, new Date("2026-12-06T09:15:00Z"), server.fetchReleaseList)

	expect({
		requests: server.requests.length,
		disabled,
		enabled: (await readReleaseStanding(database, runningArchiveFour)).monitoring,
	}).toEqual({
		requests: 2,
		disabled: {
			running: { commit: "164e08f3a9c2d7b1e5f04a6c8d2b9e7f1a3c5d08", release: 4 },
			monitoring: { kind: "disabled" },
			available: undefined,
		},
		enabled: {
			kind: "enabled",
			newest: {
				number: 5,
				publishedAt: new Date("2026-12-03T10:15:00Z"),
				changesUrl: "https://github.com/SzymonNastaly/schublade/compare/archive-4...archive-5",
			},
			checkedAt: new Date("2026-12-06T09:15:00Z"),
		},
	})
})
