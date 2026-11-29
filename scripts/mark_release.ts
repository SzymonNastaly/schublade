import { recordArchiveRelease } from "./archive_release_list.ts"
import { runCommand } from "./command_execution.ts"
import { decideReleaseMarking, describeReleaseMarkingRefusal } from "./deployment_admission.ts"
import { readDeploymentParameters, requireProvisioned } from "./deployment_parameters.ts"
import { composeReleaseAnnotation, releaseTagName } from "./deployment_record.ts"
import {
	CommandRefused,
	readLiveDeployment,
	readOriginState,
	readRepositoryState,
	relationToHead,
} from "./worker_version_deployment.ts"

async function markRelease(): Promise<void> {
	const { workerName, deploymentAdmission } = requireProvisioned(readDeploymentParameters())
	console.log(`Marking a release proven on ${workerName}`)
	const repository = await readRepositoryState()
	const origin = await readOriginState()
	const live = await readLiveDeployment(workerName, repository.headCommit)
	const newestRelease = repository.releaseTags.releases.at(-1)
	const marking = decideReleaseMarking({
		workerName,
		admission: deploymentAdmission ?? "main_branch_commits",
		repository,
		origin,
		live,
		newestReleaseRelation:
			newestRelease === undefined ? undefined : await relationToHead(newestRelease.commit, repository.headCommit),
	})
	if (marking.kind === "refused") throw new CommandRefused(describeReleaseMarkingRefusal(marking.refusal))

	const release = marking.kind === "mark" ? marking.release : marking.release.number
	const tag = releaseTagName(release)
	if (marking.kind === "mark") {
		await runCommand("git", [
			"tag",
			"--annotate",
			tag,
			"--message",
			composeReleaseAnnotation(marking.release, marking.proof),
			marking.commit,
		])
		console.log(
			`  Tag ${tag}: created on ${marking.commit.slice(0, 7)}, proven by version ${marking.proof.versionIdentifier}`,
		)
	} else {
		console.log(`  Tag ${tag}: already on HEAD`)
	}
	const taggedAt = (await runCommand("git", ["for-each-ref", "--format=%(taggerdate:iso-strict)", `refs/tags/${tag}`]))
		.standardOutput
	const recorded = recordArchiveRelease({ number: release, published: new Date(taggedAt.trim()) })
	console.log(`  Website record: ${recorded ? "added to" : "already in"} public_website/src/archive_releases.json`)

	const steps = [
		...(origin.releaseCommits.has(tag) ? [] : [`git push origin refs/tags/${tag}`]),
		...(recorded
			? [`git commit -m "Record the archive release ${release}" public_website/src/archive_releases.json`]
			: []),
		"pnpm --dir public_website run deploy",
	]
	console.log(
		`\n${origin.releaseCommits.has(tag) ? `origin holds ${tag} already.` : `${tag} is not on origin.`} With the owner's go, publish it to every archive's daily check by running:\n${steps.map((step) => `  ${step}`).join("\n")}`,
	)
}

markRelease().catch((error: unknown) => {
	if (error instanceof CommandRefused) {
		console.error(`\nRefused: ${error.message}\nNo tag was created.\nFix: ${error.remedy}`)
	} else {
		console.error(error instanceof Error ? `\n${error.message}` : error)
	}
	process.exitCode = 1
})
