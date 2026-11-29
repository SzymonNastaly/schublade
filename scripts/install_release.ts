import { parseArgs } from "node:util"
import { runCommand, runCommandForExitCode, runCommandInTerminal } from "./command_execution.ts"
import { describeInstallationRefusal, planReleaseInstallation } from "./release_installation_plan.ts"
import type { MainBranchRelation } from "./release_installation_plan.ts"

async function git(commandArguments: Array<string>): Promise<string> {
	return (await runCommand("git", commandArguments)).standardOutput
}

async function isAncestor(ancestor: string, descendant: string): Promise<boolean> {
	const { exitCode, standardError } = await runCommandForExitCode("git", [
		"merge-base",
		"--is-ancestor",
		ancestor,
		descendant,
	])
	if (exitCode === 0 || exitCode === 1) return exitCode === 0
	throw new Error(
		`\`git merge-base --is-ancestor ${ancestor} ${descendant}\` exited with ${exitCode}:\n${standardError}`,
	)
}

async function readMainBranchRelation(): Promise<MainBranchRelation> {
	const local = "refs/heads/main"
	const origin = "refs/remotes/origin/main"
	const localHoldsOrigin = await isAncestor(origin, local)
	const originHoldsLocal = await isAncestor(local, origin)
	if (localHoldsOrigin && originHoldsLocal) return "equal"
	if (originHoldsLocal) return "behind"
	return localHoldsOrigin ? "ahead" : "diverged"
}

/**
 * `pnpm release:install [archive-<n>]`: brings an installation to a release in one command. It
 * fetches origin, moves a local main that is behind origin's forward, checks out the release,
 * installs its dependencies, and deploys it through scripts/deploy_environment.ts of the release,
 * so the deployment's own admission and checks run as the release wrote them.
 */
async function installRelease(): Promise<void> {
	const commandLine = process.argv.slice(2)
	const { positionals } = parseArgs({
		args: commandLine[0] === "--" ? commandLine.slice(1) : commandLine,
		allowPositionals: true,
		options: {},
	})
	const status = await git(["status", "--porcelain", "--untracked-files=normal"])
	const modifiedPaths = status
		.split("\n")
		.filter((line) => line.length > 0)
		.map((line) => line.slice(3))
	if (modifiedPaths.length === 0) {
		await git(["fetch", "--quiet", "--tags", "origin"])
		await git(["fetch", "--quiet", "origin", "main"])
	}
	const plan = planReleaseInstallation({
		modifiedPaths,
		releaseTagNames: (await git(["tag", "--list", "archive-*"])).split("\n").filter((name) => name.length > 0),
		requested: positionals[0],
		mainBranch: modifiedPaths.length === 0 ? await readMainBranchRelation() : "equal",
	})
	if (plan.kind === "refused") {
		const { message, remedy } = describeInstallationRefusal(plan.refusal)
		console.error(`\nRefused: ${message}\nNothing was changed or deployed.\nFix: ${remedy}`)
		process.exitCode = 1
		return
	}
	// Detached first, so moving main never leaves a checked-out branch behind its working tree.
	await git(["checkout", "--quiet", "--detach"])
	if (plan.fastForwardMain) {
		await git(["update-ref", "refs/heads/main", "refs/remotes/origin/main"])
		console.log("  main: moved forward to origin's main")
	}
	await git(["checkout", "--quiet", "--detach", plan.releaseTag])
	console.log(`  Checked out ${plan.releaseTag}`)
	await runCommandInTerminal("pnpm", ["install", "--frozen-lockfile"])
	await runCommandInTerminal(process.execPath, ["scripts/deploy_environment.ts"])
}

installRelease().catch((error: unknown) => {
	console.error(error instanceof Error ? `\n${error.message}` : error)
	process.exitCode = 1
})
