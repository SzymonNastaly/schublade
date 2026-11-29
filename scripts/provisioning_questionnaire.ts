import { createInterface } from "node:readline/promises"
import { z } from "zod"
import {
	DEFAULT_WORKER_NAME,
	emailAddressSchema,
	hostnameSchema,
	householdMemberNameSchema,
	workerNameSchema,
} from "./deployment_parameters.ts"
import type { Readable, Writable } from "node:stream"
import type { DeploymentAdmission, ReleaseCheck } from "./deployment_parameters.ts"

/** What `pnpm run provision` needs from a person, from its questions or from its flags and the saved parameters. */
export interface ProvisioningAnswers {
	workerName: string
	accessEmails: [string, ...Array<string>]
	householdMembers: Array<string>
	customHostname?: string
	deploymentAdmission: DeploymentAdmission
	/** Given in this run; without it, provisioning leaves the archive's setting as Settings left it. */
	releaseCheck?: ReleaseCheck
}

export type QuestionnaireOutcome = { kind: "confirmed"; answers: ProvisioningAnswers } | { kind: "declined" }

const yesOrNoSchema = z
	.string()
	.toLowerCase()
	.pipe(z.enum(["y", "yes", "n", "no"], { error: "Neither y nor n" }))
	.transform((answer) => answer.startsWith("y"))

export async function askProvisioningQuestions(input: Readable, output: Writable): Promise<QuestionnaireOutcome> {
	const lineReader = createInterface({ input, output })
	// The iterator keeps lines that arrive before their question, such as pasted ones, which question() drops.
	const lines = lineReader[Symbol.asyncIterator]()
	let inputOpen = true
	lineReader.on("close", () => (inputOpen = false))
	lineReader.on("SIGINT", () => lineReader.close())
	const say = (text: string) => output.write(`${text}\n`)

	async function ask(prompt: string): Promise<string> {
		// Ended input can still hold lines to answer with, but a closed interface refuses prompt().
		if (inputOpen) {
			lineReader.setPrompt(prompt)
			lineReader.prompt()
		} else output.write(prompt)
		const line = await lines.next()
		if (line.done === true) throw new Error("The questions ended before every one was answered.")
		return line.value.trim()
	}

	async function askFor<TValue, TBlank>(
		prompt: string,
		schema: z.ZodType<TValue, string>,
		whenBlank: TBlank,
	): Promise<TValue | TBlank> {
		for (;;) {
			const answer = await ask(prompt)
			if (answer === "") return whenBlank
			const result = schema.safeParse(answer)
			if (result.success) return result.data
			say(`  ${result.error.issues[0]?.message ?? "Invalid answer"}. Answer again.`)
		}
	}

	async function askForRequired<TValue>(prompt: string, schema: z.ZodType<TValue, string>): Promise<TValue> {
		for (;;) {
			const answer = await askFor(prompt, schema, undefined)
			if (answer !== undefined) return answer
			say("  Give at least one.")
		}
	}

	async function askForList<TValue>(prompt: string, schema: z.ZodType<TValue, string>): Promise<Array<TValue>> {
		const answers: Array<TValue> = []
		for (;;) {
			const answer = await askFor(prompt, schema, undefined)
			if (answer === undefined) return answers
			answers.push(answer)
		}
	}

	try {
		const workerName = await askFor(`Worker name [${DEFAULT_WORKER_NAME}]: `, workerNameSchema, DEFAULT_WORKER_NAME)
		const customHostname = await askFor(
			"Custom hostname, such as archive.example.com (blank keeps the workers.dev address): ",
			hostnameSchema,
			undefined,
		)
		say("Email addresses that may sign in, one per line. A blank line ends the list.")
		const firstEmail = await askForRequired("  Email address: ", emailAddressSchema)
		const otherEmails = await askForList("  Email address: ", emailAddressSchema)
		say("Names of the household members whom documents belong to, one per line. A blank line ends the list.")
		const householdMembers = await askForList("  Name: ", householdMemberNameSchema)
		const checksReleases = await askFor(
			"Check schublade.org once a day for new archive releases? schublade.org then sees the domain this archive runs under. [y/N]: ",
			yesOrNoSchema,
			false,
		)
		say("Releases only deploys release tags (archive-<n>) and never a commit of main that is no release.")
		const releasesOnly = await askFor("Accept releases only? [Y/n]: ", yesOrNoSchema, true)
		const answers: ProvisioningAnswers = {
			workerName,
			customHostname,
			accessEmails: [firstEmail, ...otherEmails],
			householdMembers,
			deploymentAdmission: releasesOnly ? "releases_only" : "main_branch_commits",
			releaseCheck: checksReleases ? "enabled" : "disabled",
		}

		say("\nThe environment:")
		say(`  Worker: ${answers.workerName}`)
		say(
			`  Address: ${customHostname === undefined ? "the workers.dev address of the Worker" : `https://${customHostname}`}`,
		)
		say(`  Sign-in: ${answers.accessEmails.join(", ")}`)
		say(`  Household members: ${householdMembers.length === 0 ? "none" : householdMembers.join(", ")}`)
		say(`  Release check: ${checksReleases ? "once a day at schublade.org" : "off"}`)
		say(`  Deployments: ${releasesOnly ? "releases only" : "every commit of main"}`)
		const confirmed = await askFor("Provision this environment? [Y/n]: ", yesOrNoSchema, true)
		return confirmed ? { kind: "confirmed", answers } : { kind: "declined" }
	} finally {
		lineReader.close()
	}
}
