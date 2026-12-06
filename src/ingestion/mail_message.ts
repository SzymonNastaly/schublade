import PostalMime from "postal-mime"
import type { Attachment, Email, PostalMimeOptions } from "postal-mime"
import type { MailContext } from "./classification_request"

// Household mail nests a few levels and holds a few dozen parts. The postal-mime defaults of 256
// levels, 10,000 parts, 2 MiB of headers, and inline messages 10 deep admit far more, and every
// inline message/rfc822 level keeps its own copy of the nested message.
const PARSE_LIMITS = {
	maxNestingDepth: 32,
	maxPartCount: 1000,
	maxHeadersSize: 256 * 1024,
	maxRfc822NestingDepth: 2,
} satisfies PostalMimeOptions

// The body is classification context in the workflow payload, so it is cut to a bounded length.
const MAXIMUM_BODY_CHARACTERS = 4000

/** Parses under PARSE_LIMITS and returns undefined for a message beyond them. */
export async function parseMailWithinLimits(
	content: Uint8Array<ArrayBuffer>,
	options: Pick<PostalMimeOptions, "attachmentEncoding"> = {},
): Promise<Email | undefined> {
	try {
		return await PostalMime.parse(content, { ...PARSE_LIMITS, ...options })
	} catch (error) {
		if (error instanceof Error && "code" in error && String(error.code).startsWith("EMAX")) return undefined
		throw error
	}
}

export function mailContextOf(email: Email, senderAddress: string): MailContext {
	return {
		senderAddress,
		subject: email.subject?.trim() ?? "",
		bodyText: (email.text ?? "").trim().slice(0, MAXIMUM_BODY_CHARACTERS),
	}
}

function escapeMarkup(text: string): string {
	return text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)
}

function decodedContentIdentifier(reference: string): string {
	try {
		return decodeURIComponent(reference)
	} catch {
		return reference
	}
}

// Only inert raster image types are inlined as data: URIs; SVG can carry active markup.
const INLINE_IMAGE_MEDIA_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"])
const MAXIMUM_INLINE_IMAGE_EMBEDDINGS = 200
const MAXIMUM_EXPANDED_HTML_CHARACTERS = 10_000_000

/**
 * Inline images have no address a browser can load, so each cid: reference becomes a data: URI
 * up to a bounded count and aggregate HTML length so repeated references cannot exhaust isolate memory.
 */
function embedInlineImages(html: string, attachments: ReadonlyArray<Attachment>): string {
	const imagesByContentIdentifier = new Map<string, { mimeType: string; content: string }>()
	for (const attachment of attachments) {
		const mimeType = attachment.mimeType.trim().toLowerCase()
		const contentIdentifier = attachment.contentId?.replace(/^<|>$/g, "")
		if (
			contentIdentifier !== undefined &&
			INLINE_IMAGE_MEDIA_TYPES.has(mimeType) &&
			!imagesByContentIdentifier.has(contentIdentifier)
		) {
			imagesByContentIdentifier.set(contentIdentifier, { mimeType, content: String(attachment.content) })
		}
	}
	if (imagesByContentIdentifier.size === 0) return html
	let embeddedCount = 0
	let expandedLength = html.length
	return html.replace(/cid:([^"'\s)>]+)/gi, (reference, contentIdentifier: string) => {
		const image = imagesByContentIdentifier.get(decodedContentIdentifier(contentIdentifier))
		if (image === undefined) return reference
		const replacementLength = 13 + image.mimeType.length + image.content.length
		if (
			embeddedCount >= MAXIMUM_INLINE_IMAGE_EMBEDDINGS ||
			expandedLength + replacementLength - reference.length > MAXIMUM_EXPANDED_HTML_CHARACTERS
		) {
			return reference
		}
		embeddedCount += 1
		expandedLength += replacementLength - reference.length
		return `data:${image.mimeType};base64,${image.content}`
	})
}

function printedHeaderRows(email: Email): Array<{ label: string; value: string }> {
	const rows = [
		{ label: "Subject", value: email.subject },
		{ label: "From", value: email.from?.address ?? email.from?.name },
		{ label: "Date", value: email.date },
	]
	return rows.flatMap(({ label, value }) => (value === undefined || value === "" ? [] : [{ label, value }]))
}

function printableHeader(email: Email): string {
	const printedRows = printedHeaderRows(email).map(
		({ label, value }) => `<div><b>${label}:</b> ${escapeMarkup(value)}</div>`,
	)
	return `<div style="font:12px/1.5 sans-serif;color:#000;margin-bottom:16px;padding-bottom:8px;border-bottom:1px solid #999">${printedRows.join("")}</div>`
}

/**
 * The page that Browser Run prints: the subject, sender, and date above the body, so the PDF
 * records where it came from. Parse the message with base64 attachments. Returns undefined for a
 * message without a body.
 */
export function composePrintableMail(email: Email): string | undefined {
	const html = email.html?.trim()
	const text = email.text?.trim()
	let body: string
	if (html !== undefined && html !== "") body = embedInlineImages(html, email.attachments)
	else if (text !== undefined && text !== "") {
		body = `<pre style="font:14px/1.5 sans-serif;white-space:pre-wrap">${escapeMarkup(text)}</pre>`
	} else return undefined
	return `<!doctype html><meta charset="utf-8">${printableHeader(email)}${body}`
}
