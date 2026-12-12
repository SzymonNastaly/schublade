import type { ScreenshotName } from "./screenshots.ts"
import type { Platform } from "./site_configuration.ts"

export const PLATFORM_SECTIONS = {
	web: [
		{ section: "arrival", screenshot: "web_attachment_review" },
		{ section: "reading", screenshot: "web_document_reading" },
		{ section: "mobile", screenshot: "web_phone_archive" },
	],
	iphone: [
		{ section: "shortcuts", screenshot: "iphone_scan_shortcuts" },
		{ section: "share", screenshot: "iphone_share_sheet" },
		{ section: "library", screenshot: "iphone_search_category" },
	],
	mac: [
		{ section: "mail", screenshot: "mac_attachment_review" },
		{ section: "categories", screenshot: "mac_category_review" },
		{ section: "search", screenshot: "mac_text_search" },
	],
} as const satisfies Record<Platform, ReadonlyArray<{ section: string; screenshot: ScreenshotName }>>

export type PlatformSectionName<P extends Platform> = (typeof PLATFORM_SECTIONS)[P][number]["section"]
