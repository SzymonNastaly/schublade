import { ARCHIVE_RELEASES, archiveReleaseChangesUrl } from "./archive_releases.ts"
import type { Locale } from "./localization/locales.ts"
import { MACINTOSH_RELEASES } from "./macintosh_releases.ts"
import type { ScreenshotName } from "./screenshots.ts"
import { APP_STORE_URL, REPOSITORY_URL } from "./site_configuration.ts"

// Only versions published on the App Store belong here. The other products have their own feeds.
const IPHONE_RELEASES = [
	{ version: "1.1", published: "2026-12-12T19:04:07Z" },
	{ version: "1.0", published: "2026-11-24T08:00:00Z" },
]

export const RELEASE_PRODUCTS = ["archive", "mac", "iphone"] as const
type Product = (typeof RELEASE_PRODUCTS)[number]
type Release = { product: Product; version: string; published: string; url: string }

// A new release must appear even if its editorial note has not been written yet.
const notes: Partial<Record<`${Product}-${string}`, Record<Locale, string> & { screenshot?: ScreenshotName }>> = {
	"mac-1.5": {
		en: "Fixed a crash when dragging documents into other apps. Other apps can now recognize PDFs before you drop them. If an export fails, your existing file stays intact.",
		de: "Ein Absturz beim Ziehen von Dokumenten in andere Apps wurde behoben. Andere Apps erkennen PDFs jetzt schon vor dem Ablegen. Schlägt ein Export fehl, bleibt die bisherige Datei erhalten.",
	},
	"mac-1.4": {
		screenshot: "mac_archive_connection",
		en: "With archive 6 or later, enter your archive address and approve access in your browser. Search results open the original document on the matching page when available, even for scans.",
		de: "Ab Archiv 6 genügt es, die Archivadresse einzugeben und den Zugriff im Browser zu erlauben. Suchtreffer öffnen das Original auf der passenden Seite, wenn die Seitenzahl bekannt ist. Das gilt auch für Scans.",
	},
	"archive-6": {
		screenshot: "web_document_list",
		en: "The web archive has a simpler document list and clearer icons. Connect a compatible iPhone or Mac app in your browser without copying a token. Uncheck the box before you approve to prevent category changes and deletions.",
		de: "Im Webarchiv findest du eine übersichtlichere Dokumentliste und klarere Symbole. Verbinde kompatible Apps für iPhone und Mac im Browser, ohne ein Token zu kopieren. Entferne vor der Freigabe das Häkchen, um Kategorieänderungen und das Löschen zu verhindern.",
	},
	"iphone-1.1": {
		screenshot: "iphone_photo_scan",
		en: "Turn photos into one PDF. Schublade detects and straightens each page. Adjust the crop, rotate pages or improve contrast before saving. Imports from Files and the share sheet now accept PDFs only.",
		de: "Erstelle aus mehreren Fotos ein PDF. Schublade erkennt die Seitenränder und richtet jede Seite gerade aus. Vor dem Speichern kannst du den Ausschnitt anpassen, Seiten drehen oder den Kontrast erhöhen. Über die Dateien-App und das Teilen-Menü kannst du nur noch PDFs importieren.",
	},
	"mac-1.3": {
		screenshot: "mac_category_review",
		en: "Select documents with Shift or Command to delete them together. With archive 5, review suggested categories for a selection or everything in Other. Upload counts now match the queue.",
		de: "Wähle mit Umschalt oder Befehl mehrere Dokumente zum Löschen aus. Ab Archiv 5 kannst du neue Kategorien für deine Auswahl oder alles unter „Other“ prüfen. Die Upload-Anzahl stimmt wieder mit der Warteschlange überein.",
	},
	"archive-5": {
		screenshot: "web_attachment_review",
		en: "Review PDFs from saved emails before uploading. New imports are PDF only. Clef 2 sorts documents into more categories, including Education, Employment, and Travel. You can also turn on update checks in Settings.",
		de: "Prüfe PDFs aus gespeicherten E-Mails vor dem Hochladen. Neue Importe sind auf PDFs beschränkt. Clef 2 erkennt weitere Kategorien wie Bildung, Beruf und Reisen. Die Suche nach Updates kannst du in den Einstellungen aktivieren.",
	},
	"mac-1.2": {
		screenshot: "mac_attachment_review",
		en: "Drag messages from Mail to choose their PDF attachments. Watched folders skip images. Filter the library by year, amount, or deadline.",
		de: "Ziehe Nachrichten aus Mail in die App und wähle PDF-Anhänge aus. Überwachte Ordner überspringen Bilder. Filtere nach Jahr, Betrag oder Frist.",
	},
	"mac-1.1": {
		en: "Find documents in Spotlight, pause uploads, and choose which subfolders to include. Delete documents from the library with archive 4.",
		de: "Finde Dokumente in Spotlight, pausiere Uploads und wähle Unterordner aus. Ab Archiv 4 kannst du Dokumente in der App löschen.",
	},
	"archive-4": {
		en: "Documents without a clear category go into Other. You choose the tags yourself. App tokens can grant permission to delete documents.",
		de: "Dokumente ohne passende Kategorie landen unter „Other“. Tags vergibst du selbst. App-Tokens können das Löschen von Dokumenten erlauben.",
	},
	"archive-3": {
		en: "The setup guide now asks for your settings on first use. Deleting a document no longer waits for the search index.",
		de: "Die Einrichtung fragt beim ersten Start nach deinen Einstellungen. Beim Löschen musst du nicht mehr auf den Suchindex warten.",
	},
	"archive-2": {
		en: "Updated installation notes for running an archive on published releases. The archive itself is unchanged.",
		de: "Die Hinweise zum Betrieb mit veröffentlichten Versionen wurden ergänzt. Das Archiv selbst blieb unverändert.",
	},
	"archive-1": {
		screenshot: "web_archive_filter",
		en: "The first numbered release brings automatic filing, email forwarding, and full-text search to your own Cloudflare account.",
		de: "Die erste nummerierte Version bietet automatische Ablage, E-Mail-Weiterleitung und Volltextsuche auf deinem Cloudflare-Konto.",
	},
	"mac-1.0": {
		screenshot: "mac_library_reader",
		en: "Browse the archive offline, read PDFs, and collect documents from folders on your Mac.",
		de: "Öffne dein Archiv offline, lies PDFs und sammle Dokumente aus Ordnern auf deinem Mac.",
	},
	"iphone-1.0": {
		screenshot: "iphone_library_arriving",
		en: "Scan letters into one PDF, send documents from the share sheet, and search your library offline.",
		de: "Scanne Briefe als PDF, sende Dokumente über das Teilen-Menü und durchsuche deine Bibliothek offline.",
	},
}

const releases: Release[] = [
	...ARCHIVE_RELEASES.map((release) => ({
		product: "archive" as const,
		version: String(release.number),
		published: release.published,
		url: archiveReleaseChangesUrl(release),
	})),
	...MACINTOSH_RELEASES.map(({ version, published }) => ({
		product: "mac" as const,
		version,
		published,
		url: `${REPOSITORY_URL}/releases/tag/mac-${version}`,
	})),
	...IPHONE_RELEASES.map(({ version, published }) => ({
		product: "iphone" as const,
		version,
		published,
		url: APP_STORE_URL,
	})),
]

export function releaseHistory(locale: Locale) {
	return releases
		.toSorted((first, second) => Date.parse(second.published) - Date.parse(first.published))
		.map((release) => {
			const note = notes[`${release.product}-${release.version}`]
			return { ...release, note: note?.[locale], screenshot: note?.screenshot }
		})
}
