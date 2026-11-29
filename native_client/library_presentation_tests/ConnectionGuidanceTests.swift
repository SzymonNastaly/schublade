import LibraryPresentation
import Testing

struct ConnectionGuidanceTests {
	@Test func theStepsNameTheDeviceAndTheArchivesOwnWords() {
		let device = DeviceWording(phrase: "this Mac", storageLimitChoices: [nil])
		let guidance = ConnectionGuidance(device: device)
		#expect(guidance.tokenNote == "Issue an app token for this Mac in your archive's Settings.")
		#expect(guidance.tokenSteps == [
			"Open your archive in the browser and go to Settings.",
			"Under API tokens, describe this Mac and choose \u{201C}Issue app token\u{201D}.",
			"Copy the token, which the archive shows only once, and paste it here.",
		])
	}

	@Test func anEnteredAddressBecomesTheArchivesOrigin() {
		#expect(ConnectionGuidance.archiveAddress(entered: " https://Archive.Example.org/settings?tab=tokens\n")
			== "https://archive.example.org")
		#expect(ConnectionGuidance.archiveAddress(entered: "archive.example.org") == "https://archive.example.org")
		#expect(ConnectionGuidance.archiveAddress(entered: "http://localhost:3000/") == "http://localhost:3000")
		#expect(ConnectionGuidance.archiveAddress(entered: " ").isEmpty)
		#expect(ConnectionGuidance.archiveAddress(entered: "not an address") == "not an address")
	}
}
