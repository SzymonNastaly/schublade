import { newestReleaseNumber, releaseTagName } from "./deployment_record.ts"

/** Where the installation's own `main` stands against origin's. */
export type MainBranchRelation = "equal" | "behind" | "ahead" | "diverged"

export type InstallationRefusal =
	| { kind: "modified_tree"; modifiedPaths: Array<string> }
	| { kind: "no_release" }
	| { kind: "release_unknown"; requested: string }
	| { kind: "main_branch_diverged" }

export type InstallationPlan =
	{ kind: "install"; releaseTag: string; fastForwardMain: boolean } | { kind: "refused"; refusal: InstallationRefusal }

/**
 * Pure. The deployment that follows admits only a commit the local `main` holds, so a `main` that
 * is behind origin moves forward first, and one with commits of its own that origin lacks is left
 * alone and refused, since moving it would drop them.
 */
export function planReleaseInstallation(input: {
	modifiedPaths: Array<string>
	releaseTagNames: Array<string>
	requested: string | undefined
	mainBranch: MainBranchRelation
}): InstallationPlan {
	if (input.modifiedPaths.length > 0)
		return { kind: "refused", refusal: { kind: "modified_tree", modifiedPaths: input.modifiedPaths } }
	let releaseTag: string
	if (input.requested === undefined) {
		const newest = newestReleaseNumber(input.releaseTagNames)
		if (newest === undefined) return { kind: "refused", refusal: { kind: "no_release" } }
		releaseTag = releaseTagName(newest)
	} else {
		if (!input.releaseTagNames.includes(input.requested))
			return { kind: "refused", refusal: { kind: "release_unknown", requested: input.requested } }
		releaseTag = input.requested
	}
	if (input.mainBranch === "diverged") return { kind: "refused", refusal: { kind: "main_branch_diverged" } }
	return { kind: "install", releaseTag, fastForwardMain: input.mainBranch === "behind" }
}

export function describeInstallationRefusal(refusal: InstallationRefusal): { message: string; remedy: string } {
	switch (refusal.kind) {
		case "modified_tree":
			return {
				message: `The checkout has changes: ${refusal.modifiedPaths.join(", ")}.`,
				remedy: "An installation receives releases only, so discard or move those changes, then run this again.",
			}
		case "no_release":
			return {
				message: "origin holds no release tag archive-<n>.",
				remedy: "Check that origin is the Schublade repository with `git remote -v`.",
			}
		case "release_unknown":
			return {
				message: `origin holds no release ${refusal.requested}.`,
				remedy: "Name a tag that `git tag --list 'archive-*'` lists, or name none for the newest.",
			}
		case "main_branch_diverged":
			return {
				message: "The local main has commits that origin's main lacks, and lacks commits origin's main holds.",
				remedy:
					"Move your own commits off main, for example with `git branch my-changes main`, then reset main with `git branch --force main origin/main` and run this again.",
			}
	}
}
