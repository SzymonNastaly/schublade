import { PassThrough } from "node:stream"
import { expect, test } from "vitest"
import { askProvisioningQuestions } from "./provisioning_questionnaire"

test("askProvisioningQuestions asks again for an invalid answer, leaves the release check off on a blank answer, and returns the confirmed answers", async () => {
	const input = new PassThrough()
	const output = new PassThrough()
	let transcript = ""
	output.on("data", (chunk: Buffer) => (transcript += chunk.toString()))
	input.end(["", "", "alex@", " Alex@Example.com ", "", "Alex Meyer", "Sam Meyer", "", "", "n", "y", ""].join("\n"))

	expect(await askProvisioningQuestions(input, output)).toEqual({
		kind: "confirmed",
		answers: {
			workerName: "schublade",
			customHostname: undefined,
			accessEmails: ["alex@example.com"],
			householdMembers: ["Alex Meyer", "Sam Meyer"],
			deploymentAdmission: "main_branch_commits",
			releaseCheck: "disabled",
		},
	})
	expect(transcript).toContain("Invalid email address. Answer again.")
	expect(transcript).toContain("  Release check: off\n")
})
