import { expect, test } from "vitest"
import { describeInstallationRefusal, planReleaseInstallation } from "./release_installation_plan"

const tags = ["archive-2", "archive-10", "archive-9", "mac-1.1"]

test("an installation takes the newest release, or the one named, and moves a main that is behind", () => {
	expect(
		planReleaseInstallation({ modifiedPaths: [], releaseTagNames: tags, requested: undefined, mainBranch: "behind" }),
	).toEqual({ kind: "install", releaseTag: "archive-10", fastForwardMain: true })
	expect(
		planReleaseInstallation({ modifiedPaths: [], releaseTagNames: tags, requested: "archive-9", mainBranch: "ahead" }),
	).toEqual({ kind: "install", releaseTag: "archive-9", fastForwardMain: false })
	expect(
		planReleaseInstallation({ modifiedPaths: [], releaseTagNames: tags, requested: undefined, mainBranch: "equal" }),
	).toEqual({ kind: "install", releaseTag: "archive-10", fastForwardMain: false })
})

test("an installation refuses changes, an unknown or absent release, and a main with commits of its own", () => {
	const refusal = (input: Parameters<typeof planReleaseInstallation>[0]) => {
		const plan = planReleaseInstallation(input)
		return plan.kind === "refused" ? describeInstallationRefusal(plan.refusal).message : plan.kind
	}
	expect(
		refusal({ modifiedPaths: ["src/server.ts"], releaseTagNames: tags, requested: undefined, mainBranch: "equal" }),
	).toBe("The checkout has changes: src/server.ts.")
	expect(refusal({ modifiedPaths: [], releaseTagNames: ["mac-1.1"], requested: undefined, mainBranch: "equal" })).toBe(
		"origin holds no release tag archive-<n>.",
	)
	expect(refusal({ modifiedPaths: [], releaseTagNames: tags, requested: "archive-11", mainBranch: "equal" })).toBe(
		"origin holds no release archive-11.",
	)
	expect(refusal({ modifiedPaths: [], releaseTagNames: tags, requested: undefined, mainBranch: "diverged" })).toBe(
		"The local main has commits that origin's main lacks, and lacks commits origin's main holds.",
	)
})
