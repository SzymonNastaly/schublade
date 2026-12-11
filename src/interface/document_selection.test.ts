import { expect, test } from "vitest"
import { reviewDocumentSelection } from "./document_selection"

test("a saved message offers only its PDF attachment, even when a JPEG claims to be a PDF", async () => {
	const message = [
		"Subject: Private",
		"MIME-Version: 1.0",
		"Content-Type: multipart/mixed; boundary=documents",
		"",
		"--documents",
		"Content-Type: text/plain",
		"",
		"Private note",
		"--documents",
		"Content-Type: application/pdf",
		"Content-Disposition: attachment; filename=photo.pdf",
		"Content-Transfer-Encoding: base64",
		"",
		"/9j/4A==",
		"--documents",
		"Content-Type: application/octet-stream",
		'Content-Disposition: attachment; filename="../Invoice.pdf"',
		"Content-Transfer-Encoding: base64",
		"",
		"JVBERi0xLjc=",
		"--documents--",
	].join("\r\n")
	const { documents, warnings } = await reviewDocumentSelection([
		new File([message], "Mail.EML"),
		new File([new Uint8Array([0xff, 0xd8, 0xff])], "Picture.pdf"),
	])
	expect(warnings).toEqual(["No PDF found in Picture.pdf."])
	expect(documents.map((file) => file.name)).toEqual(["Invoice.pdf"])
	expect(await documents[0]?.text()).toBe("%PDF-1.7")
})
