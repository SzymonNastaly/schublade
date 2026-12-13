import type { PlatformSectionName } from "../platform_presentation.ts"
import type { ScreenshotName } from "../screenshots.ts"
import type { Platform } from "../site_configuration.ts"
import type { Locale } from "./locales.ts"

interface PageMetadataText {
	title: string
	description: string
}

interface PlatformPageText<P extends Platform> extends PageMetadataText {
	heading: string
	introduction: string
	availabilityNote: string
	landingSummary: string
	sections: Record<PlatformSectionName<P>, { heading: string; description: string }>
}

export interface InterfaceText {
	navigation: {
		skipToContent: string
		homeLabel: string
		primaryLabel: string
		breadcrumbLabel: string
		comparisons: string
		blog: string
		about: string
		languageLabel: string
	}
	changelog: PageMetadataText & {
		heading: string
		all: string
		archive: string
		filter: string
		upgrade: string
	}
	landing: PageMetadataText & {
		headline: string
		headlineEmphasis: string
		subheadline: string
		deployAction: string
		platformsAction: string
		hostingRequirement: string
		sourceAction: string
		licenseAction: string
		greeting: string
		introduction: string
		emailAction: string
	}
	platformPages: { [P in Platform]: PlatformPageText<P> }
	platformPage: {
		support: string
		appStoreAction: string
		/** The Mac page's download button, followed by the version it downloads. */
		macintoshDownloadAction: string
	}
	enlargeScreenshot: string
	closeScreenshot: string
	screenshotDescriptions: Record<ScreenshotName, string>
	comparisonIndex: PageMetadataText & { heading: string; introduction: string; empty: string }
	comparison: {
		additionalAspects: string
		aspectColumn: string
		schubladeColumn: string
		sourcesHeading: string
		checkedOn: (date: string) => string
	}
	blogIndex: PageMetadataText & { heading: string; empty: string; feedLabel: string }
	blogPost: {
		readingTime: (minutes: number) => string
		updatedOn: (date: string) => string
		tagsLabel: string
		morePostsHeading: string
	}
	breadcrumbHome: string
	footer: {
		summary: string
		productHeading: string
		resourcesHeading: string
		informationHeading: string
		sourceCode: string
		feed: string
	}
	notFound: { title: string; heading: string; text: string; homeAction: string }
}

const english: InterfaceText = {
	navigation: {
		skipToContent: "Skip to content",
		homeLabel: "Schublade home",
		primaryLabel: "Main",
		breadcrumbLabel: "Breadcrumb",
		comparisons: "Compare",
		blog: "Blog",
		about: "About",
		languageLabel: "Language",
	},
	changelog: {
		title: "Schublade changelog",
		description:
			"See what changed in each Schublade release for the web archive, Mac, and iPhone. Find release dates, new features, fixes, and the archive upgrade guide.",
		heading: "Changelog",
		all: "All",
		archive: "Archive",
		filter: "Filter releases by product",
		upgrade: "Update your archive",
	},
	landing: {
		title: "Schublade: a self-hosted archive for your paperwork",
		description:
			"Schublade reads, names, and files your letters, invoices, and receipts on your own Cloudflare account. Scan, upload, or forward mail, then search everything.",
		headline: "Your paperwork,",
		headlineEmphasis: "sorted.",
		subheadline:
			"Scan a letter or forward a bill. Schublade files it for you in a searchable archive on your own Cloudflare account.",
		deployAction: "Setup guide",
		platformsAction: "See apps",
		hostingRequirement: "Requires the Cloudflare Workers Paid plan.",
		sourceAction: "Source code on GitHub",
		licenseAction: "AGPL-3.0 license",
		greeting: "Hi, I’m",
		introduction:
			"I study computer science at ETH Zürich and build Schublade. I use it to find old PDFs and other documents, even when I can’t remember where they came from.",
		emailAction: "Email me",
	},
	platformPages: {
		web: {
			title: "Schublade for the web: your document archive in the browser",
			description:
				"Deploy Schublade on your own Cloudflare account. Upload files, forward email, or post from a script, then find any document with search across languages.",
			heading: "on the web",
			introduction:
				"Upload PDFs or forward a bill. Everyone in your household can search the same archive by keyword, sender, or amount.",
			availabilityNote: "You host your archive on the Cloudflare Workers Paid plan.",
			landingSummary: "Find a bill by sender, amount, or keyword.",
			sections: {
				arrival: {
					heading: "Pick the attachments",
					description: "Drop a saved email into your browser. Choose which PDFs to send before anything uploads.",
				},
				reading: {
					heading: "Read the fine print",
					description: "Check dates, amounts, and account numbers alongside the original PDF.",
				},
				mobile: {
					heading: "Find it on your phone",
					description: "Open the archive in a mobile browser to look up a receipt at the counter.",
				},
			},
		},
		iphone: {
			title: "Schublade for iPhone: scan paper straight into your archive",
			description:
				"Scan a letter with your iPhone and it lands in your Schublade archive. Share files from any app, and read and search your documents offline.",
			heading: "for iPhone",
			introduction: "Scan a letter with the camera. Tap Save to send every page to your archive as one searchable PDF.",
			availabilityNote: "Free for iOS 18 or later. Connect your own Schublade archive.",
			landingSummary: "Scan a whole letter into one PDF with the camera.",
			sections: {
				shortcuts: {
					heading: "Start a scan",
					description: "Use the Lock Screen, Control Center, Action button, or Siri to open the scanner.",
				},
				share: {
					heading: "Send from Mail",
					description: "Share a PDF from Mail, Files, or Safari. Offline uploads wait until you reconnect.",
				},
				library: {
					heading: "Search offline",
					description: "Look up a bill by category or search the text of your documents, even without a signal.",
				},
			},
		},
		mac: {
			title: "Schublade for Mac: a native library for your archive",
			description:
				"A native Mac app for your Schublade archive. Read and search every document offline, and let it collect the folders where your PDFs and scans land.",
			heading: "for Mac",
			introduction:
				"Automatically file new PDFs from folders on your Mac. Search the archive offline and press Space for Quick Look.",
			availabilityNote: "Free for macOS 14 or later. Connect your own Schublade archive.",
			landingSummary: "Collect new PDFs from the folders you choose.",
			sections: {
				mail: {
					heading: "Choose PDFs from Mail",
					description: "Drag in a message and select the attachments you want. The email stays on your Mac.",
				},
				categories: {
					heading: "Review categories",
					description:
						"Select documents or right-click Other to review suggestions. Only checked changes are applied. Requires archive 5.",
				},
				search: {
					heading: "Find the exact line",
					description: "Search as you type. Open a match to see the words around it in the document.",
				},
			},
		},
	},
	platformPage: {
		support: "Support",
		appStoreAction: "Download on the App Store",
		macintoshDownloadAction: "Download for Mac",
	},
	enlargeScreenshot: "Enlarge screenshot",
	closeScreenshot: "Close screenshot",
	screenshotDescriptions: {
		mac_archive_connection: "Enter the archive address on the Mac and choose Connect to approve access in the browser.",
		mac_category_review: "Three of four suggested changes are checked. The train ticket will stay in Other.",
		mac_attachment_review: "Three PDF attachments from Mail ready to import on a Mac.",
		web_attachment_review: "Two PDF attachments selected for upload and one left out in the browser.",
		web_document_list:
			"Eleven documents in the web archive, with filters above the list and amounts aligned on the right.",
		iphone_photo_scan: "Four blue handles mark the corners of a photographed receipt on the iPhone.",
		iphone_library_arriving:
			"The iPhone library: a three-page scan arriving at the top while its text is recognized, and documents grouped by month below.",
		iphone_search_category: "The iPhone library narrowed to the Invoice category, with the search field at the bottom.",
		iphone_document_details:
			"An invoice on the iPhone with its details sheet: date, amount, due date, IBAN, and invoice number.",
		iphone_share_sheet: "The Schublade share sheet on the iPhone, sending one document to the archive.",
		iphone_scan_shortcuts:
			"The iPhone settings listing the ways to start a scan: Home Screen, Control Center, Action button, and Siri.",
		mac_library_reader:
			"The Mac library: a sidebar with people, categories, tags, and folders, a list of documents, an electricity statement in the reader, and its details in the inspector.",
		mac_text_search:
			"A search on the Mac for an insurance word, with the match highlighted in the document's extracted text.",
		web_document_reading:
			"A bank statement in the web app: its title and summary, the original PDF, and the details Schublade read, such as the date, amount, and IBAN.",
		web_archive_filter:
			"The archive in the browser with the Category filter open, listing each category with its number of documents.",
		web_phone_archive:
			"The archive in a phone's browser: documents with their sender, date, and amount, and the Upload button at the bottom.",
	},
	comparisonIndex: {
		title: "Schublade compared with other document archives",
		description:
			"How Schublade differs from other ways to keep household paperwork: where each one runs, how it reads documents, and what it costs to operate.",
		heading: "Compare",
		introduction: "See how Schublade compares on filing, sharing, and hosting.",
		empty: "Comparisons are on their way.",
	},
	comparison: {
		additionalAspects: "Compare apps, search, email, and more",
		aspectColumn: "Aspect",
		schubladeColumn: "Schublade",
		sourcesHeading: "Sources",
		checkedOn: (date) => `Competitor details checked ${date}`,
	},
	blogIndex: {
		title: "Schublade blog: paperwork, scanning, and self-hosting",
		description:
			"Articles about keeping household paperwork in order: scanning and text recognition, searching documents, and running your own archive on Cloudflare.",
		heading: "Blog",
		empty: "The first posts are on their way.",
		feedLabel: "RSS feed",
	},
	blogPost: {
		readingTime: (minutes) => `${minutes} min read`,
		updatedOn: (date) => `Updated ${date}`,
		tagsLabel: "Tags",
		morePostsHeading: "More from the blog",
	},
	breadcrumbHome: "Home",
	footer: {
		summary:
			"An open-source document archive that you host on your own Cloudflare account. We never see your documents.",
		productHeading: "Product",
		resourcesHeading: "Resources",
		informationHeading: "Help and legal",
		sourceCode: "Source code",
		feed: "RSS feed",
	},
	notFound: {
		title: "Page not found",
		heading: "This page is not in the drawer.",
		text: "The address may be mistyped, or the page has moved.",
		homeAction: "Go to the home page",
	},
}

const german: InterfaceText = {
	navigation: {
		skipToContent: "Zum Inhalt springen",
		homeLabel: "Schublade Startseite",
		primaryLabel: "Hauptmenü",
		breadcrumbLabel: "Navigationspfad",
		comparisons: "Vergleiche",
		blog: "Blog",
		about: "Über mich",
		languageLabel: "Sprache",
	},
	changelog: {
		title: "Neues in Schublade",
		description:
			"Alle Veröffentlichungen von Schublade für das Webarchiv, den Mac und das iPhone mit Datum, neuen Funktionen, Korrekturen und der Anleitung zum Aktualisieren.",
		heading: "Neues",
		all: "Alle",
		archive: "Archiv",
		filter: "Versionen nach Produkt filtern",
		upgrade: "Archiv aktualisieren",
	},
	landing: {
		title: "Schublade: dein selbst gehostetes Archiv für Papierkram",
		description:
			"Schublade liest, benennt und sortiert Briefe, Rechnungen und Belege auf deinem eigenen Cloudflare-Konto. Scannen, hochladen oder mailen, dann alles finden.",
		headline: "Dein Papierkram,",
		headlineEmphasis: "gut sortiert.",
		subheadline:
			"Scanne Briefe oder leite Rechnungen weiter. Schublade sortiert sie für dich und macht sie auf deinem Cloudflare-Konto durchsuchbar.",
		deployAction: "Einrichten",
		platformsAction: "Zu den Apps",
		hostingRequirement: "Du brauchst den Workers-Paid-Tarif von Cloudflare.",
		sourceAction: "Quellcode auf GitHub",
		licenseAction: "Lizenz AGPL-3.0",
		greeting: "Hallo, ich bin",
		introduction:
			"Ich studiere Informatik an der ETH Zürich und entwickle Schublade. Damit finde ich alte PDFs und andere Dokumente wieder, auch wenn ich nicht mehr weiß, woher sie stammen.",
		emailAction: "Schreib mir",
	},
	platformPages: {
		web: {
			title: "Schublade im Browser: dein Dokumentenarchiv im Web",
			description:
				"Richte Schublade auf deinem eigenen Cloudflare-Konto ein. Lade Dateien hoch, leite E-Mails weiter oder schick sie per Skript und finde jedes Dokument wieder.",
			heading: "im Browser",
			introduction:
				"Lade PDFs hoch oder leite eine Rechnung weiter. Alle im Haushalt können das Archiv nach Begriffen, Absendern und Beträgen durchsuchen.",
			availabilityNote: "Dein Archiv läuft auf deinem Cloudflare-Konto im Tarif Workers Paid.",
			landingSummary: "Finde Rechnungen nach Absender, Betrag oder Stichwort.",
			sections: {
				arrival: {
					heading: "Anhänge auswählen",
					description:
						"Ziehe eine gespeicherte E-Mail ins Browserfenster. Du entscheidest vor dem Hochladen, welche PDFs ins Archiv kommen.",
				},
				reading: {
					heading: "Details prüfen",
					description: "Vergleiche Datum, Betrag und Kontonummer direkt mit dem Original.",
				},
				mobile: {
					heading: "Unterwegs nachsehen",
					description: "Öffne dein Archiv im Handy-Browser und finde den Kassenbon noch an der Ladentheke.",
				},
			},
		},
		iphone: {
			title: "Schublade fürs iPhone: Papier direkt ins Archiv scannen",
			description:
				"Scanne einen Brief mit dem iPhone, und er landet in deinem Schublade-Archiv. Teile Dateien aus jeder App und lies und durchsuche deine Dokumente offline.",
			heading: "fürs iPhone",
			introduction:
				"Scanne einen Brief mit der Kamera. Tippe auf „Sichern“, um alle Seiten als ein durchsuchbares PDF ins Archiv zu senden.",
			availabilityNote: "Kostenlos ab iOS 18. Du brauchst ein eigenes Schublade-Archiv.",
			landingSummary: "Scanne mehrere Seiten als ein PDF.",
			sections: {
				shortcuts: {
					heading: "Scan starten",
					description: "Öffne den Scanner über den Sperrbildschirm, das Kontrollzentrum, die Aktionstaste oder Siri.",
				},
				share: {
					heading: "Aus Mail senden",
					description:
						"Teile ein PDF aus Mail, Dateien oder Safari. Ohne Netz wartet der Upload, bis du wieder online bist.",
				},
				library: {
					heading: "Offline suchen",
					description: "Finde Rechnungen nach Kategorie oder durchsuche den Text deiner Dokumente auch ohne Empfang.",
				},
			},
		},
		mac: {
			title: "Schublade für den Mac: eine native Bibliothek für dein Archiv",
			description:
				"Eine native Mac-App für dein Schublade-Archiv. Lies und durchsuche jedes Dokument offline und lass sie die Ordner einsammeln, in denen PDFs und Scans landen.",
			heading: "für den Mac",
			introduction:
				"Lass neue PDFs aus deinen Ordnern automatisch ablegen. Durchsuche dein Archiv offline und öffne die Vorschau mit der Leertaste.",
			availabilityNote: "Kostenlos ab macOS 14. Du brauchst ein eigenes Schublade-Archiv.",
			landingSummary: "Lege PDFs aus deinen Ordnern automatisch ab.",
			sections: {
				mail: {
					heading: "PDFs aus Mail wählen",
					description: "Ziehe eine Nachricht in die App und wähle die Anhänge aus. Die E-Mail bleibt auf deinem Mac.",
				},
				categories: {
					heading: "Kategorien prüfen",
					description:
						"Wähle Dokumente aus oder klicke mit der rechten Maustaste auf „Other“. Du übernimmst nur markierte Vorschläge. Ab Archiv 5.",
				},
				search: {
					heading: "Textstellen finden",
					description:
						"Schon beim Tippen siehst du Treffer. Öffne einen davon, um die Stelle im Zusammenhang zu lesen.",
				},
			},
		},
	},
	platformPage: {
		support: "Hilfe",
		appStoreAction: "Laden im App Store",
		macintoshDownloadAction: "Für Mac laden",
	},
	enlargeScreenshot: "Bildschirmfoto vergrößern",
	closeScreenshot: "Bildschirmfoto schließen",
	screenshotDescriptions: {
		mac_archive_connection:
			"Auf dem Mac die Archivadresse eingeben und „Connect“ wählen, um den Zugriff im Browser zu erlauben.",
		mac_category_review: "Drei von vier Vorschlägen sind ausgewählt. Die Fahrkarte bleibt in „Other“.",
		mac_attachment_review: "Drei PDF-Anhänge aus Mail sind auf dem Mac zum Import ausgewählt.",
		web_attachment_review: "Zwei PDF-Anhänge sind im Browser zum Hochladen ausgewählt, einer bleibt zurück.",
		web_document_list: "Elf Dokumente im Webarchiv, mit Filtern über der Liste und Beträgen am rechten Rand.",
		iphone_photo_scan: "Vier blaue Punkte markieren auf dem iPhone die Ecken eines fotografierten Kassenbons.",
		iphone_library_arriving:
			"Die iPhone-Bibliothek: oben ein dreiseitiger Scan, dessen Text gerade erkannt wird, darunter die Dokumente nach Monat.",
		iphone_search_category: "Die iPhone-Bibliothek, eingegrenzt auf die Kategorie Rechnung, mit dem Suchfeld unten.",
		iphone_document_details:
			"Eine Rechnung auf dem iPhone mit ihren Details: Datum, Betrag, Fälligkeit, IBAN und Rechnungsnummer.",
		iphone_share_sheet: "Das Teilen-Fenster von Schublade auf dem iPhone, das ein Dokument ans Archiv schickt.",
		iphone_scan_shortcuts:
			"Die iPhone-Einstellungen mit den Wegen, einen Scan zu starten: Home-Bildschirm, Kontrollzentrum, Aktionstaste und Siri.",
		mac_library_reader:
			"Die Mac-Bibliothek: Seitenleiste mit Personen, Kategorien, Schlagworten und Ordnern, eine Dokumentliste, eine Stromabrechnung in der Leseansicht und ihre Details daneben.",
		mac_text_search:
			"Eine Suche auf dem Mac nach einem Versicherungswort, mit dem Treffer markiert im erkannten Text des Dokuments.",
		web_document_reading:
			"Ein Kontoauszug in der Web-App: Titel und Zusammenfassung, das Original-PDF und die Angaben, die Schublade gelesen hat, etwa Datum, Betrag und IBAN.",
		web_archive_filter:
			"Das Archiv im Browser mit geöffnetem Kategorie-Filter, der jede Kategorie mit der Zahl ihrer Dokumente zeigt.",
		web_phone_archive:
			"Das Archiv im Browser eines Handys: Dokumente mit Absender, Datum und Betrag, unten die Schaltfläche zum Hochladen.",
	},
	comparisonIndex: {
		title: "Schublade im Vergleich mit anderen Dokumentenarchiven",
		description:
			"Worin sich Schublade von anderen Wegen unterscheidet, Papierkram aufzubewahren: wo es läuft, wie es Dokumente liest und was der Betrieb kostet.",
		heading: "Vergleiche",
		introduction: "Vergleiche Schublade bei Ablage, Freigaben und Betrieb.",
		empty: "Die Vergleiche folgen bald.",
	},
	comparison: {
		additionalAspects: "Apps, Suche, E-Mail und mehr vergleichen",
		aspectColumn: "Punkt",
		schubladeColumn: "Schublade",
		sourcesHeading: "Quellen",
		checkedOn: (date) => `Angaben zum anderen Anbieter geprüft am ${date}`,
	},
	blogIndex: {
		title: "Schublade-Blog: Papierkram, Scannen und eigenes Hosting",
		description:
			"Artikel rund um Ordnung im Papierkram: Scannen und Texterkennung, Dokumente durchsuchen und dein eigenes Archiv auf Cloudflare betreiben.",
		heading: "Blog",
		empty: "Die ersten Artikel folgen bald.",
		feedLabel: "RSS-Feed",
	},
	blogPost: {
		readingTime: (minutes) => `${minutes} Min. Lesezeit`,
		updatedOn: (date) => `Aktualisiert am ${date}`,
		tagsLabel: "Schlagworte",
		morePostsHeading: "Mehr aus dem Blog",
	},
	breadcrumbHome: "Start",
	footer: {
		summary:
			"Ein Open-Source-Dokumentenarchiv, das du auf deinem eigenen Cloudflare-Konto betreibst. Deine Dokumente sehen wir nie.",
		productHeading: "Produkt",
		resourcesHeading: "Mehr",
		informationHeading: "Hilfe und Rechtliches",
		sourceCode: "Quellcode",
		feed: "RSS-Feed",
	},
	notFound: {
		title: "Seite nicht gefunden",
		heading: "Diese Seite liegt nicht in der Schublade.",
		text: "Vielleicht hat sich ein Tippfehler in die Adresse geschlichen, oder die Seite ist umgezogen.",
		homeAction: "Zur Startseite",
	},
}

export const INTERFACE_TEXT: Record<Locale, InterfaceText> = { en: english, de: german }
