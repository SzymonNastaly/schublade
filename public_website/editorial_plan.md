# Editorial plan

The plan for blog posts and comparisons on schublade.org. Each piece targets one long-tail query in English and one in German. Every statement about Schublade is checked against the repository before publishing.

## Published

The target queries of pieces published before 2026-11-30 are inferred from their titles, because no plan recorded them.

| Date       | Type        | Target query (EN)                                  | Target query (DE)                                     | Paths |
| ---------- | ----------- | -------------------------------------------------- | ----------------------------------------------------- | ----- |
| 2026-11-20 | Explainer   | self-hosted document archive for a household       | Dokumentenarchiv selbst hosten                        | /blog/introducing-schublade/, /de/blog/schublade-vorgestellt/ |
| 2026-11-21 | Explainer   | where to store personal documents privately        | Dokumente privat in der Cloud speichern               | /blog/document-archive-on-your-own-account/, /de/blog/dokumentenarchiv-im-eigenen-konto/ |
| 2026-11-22 | Explainer   | OCR for photographed receipts                      | fotografierten Beleg mit Texterkennung lesen          | /blog/how-schublade-reads-a-photographed-receipt/, /de/blog/wie-schublade-einen-fotografierten-beleg-liest/ |
| 2026-11-23 | Explainer   | avoid duplicate documents in a document archive    | Duplikate im Dokumentenarchiv vermeiden               | /blog/one-file-one-document/, /de/blog/eine-datei-ein-dokument/ |
| 2026-11-24 | How-to      | paperless routine for a household                  | papierloser Haushalt Routine                          | /blog/paperless-routine-for-a-household/, /de/blog/papierloser-haushalt/ |
| 2026-11-24 | Comparison  | Paperless-ngx alternative                          | Paperless-ngx Alternative                             | /compare/paperless-ngx/, /de/compare/paperless-ngx/ |
| 2026-11-24 | Comparison  | DEVONthink alternative for paperwork               | DEVONthink Alternative                                | /compare/devonthink/, /de/compare/devonthink/ |
| 2026-11-24 | Comparison  | Google Drive for household paperwork               | Google Drive Unterlagen organisieren                  | /compare/google-drive/, /de/compare/google-drive/ |
| 2026-11-30 | How-to      | connect Claude to my documents                     | Claude mit eigenen Dokumenten verbinden               | /blog/connect-claude-to-your-household-documents/, /de/blog/claude-mit-deinen-dokumenten-verbinden/ |

## Candidates

Ranked by how well a small site can rank for the query and how much Schublade has to say. Research from 2026-11-30.

1. **How-to: forward bills by email into an archive.** EN "forward invoices to a document archive automatically", DE "Rechnungen per E-Mail automatisch archivieren". Results today are business tools (Zapier, Qonto, DocuClipper) and nothing for households. Facts: the ingestion address, the allowlist of senders, the `dmarc=pass` check on Cloudflare's own Authentication-Results header, attachments archived, a message without an attachment printed to a PDF, idempotency by Message-ID (`src/ingestion/inbound_mail.ts`, AGENTS.md).
2. **Explainer: why household paperwork needs no folder tree.** EN "folder structure for household documents", DE "Ordnerstruktur private Dokumente". The German results are office guides and the Verbraucherzentrale's paper filing advice. Facts: the standard categories, sender, person, and tag filters, search by meaning across languages, no file naming (`src/ingestion/document_classification.ts`). Must give a usable structure for readers without Schublade, or it reads as an advert.
3. **How-to: keep track of contract renewal dates and notice periods.** EN "track insurance renewal dates and cancellation periods", DE "Kündigungsfristen Verträge im Blick behalten". Facts: the extracted fields `renewal_date` and `cancellation_period`, and the deadline filter of commit 40424f1; verify on which platforms that filter exists before writing.
4. **How-to: collect tax documents through the year.** EN "organize documents for tax return during the year", DE "Belege für die Steuererklärung sammeln digital". Results are tax software vendors and conflicting retention periods. Facts: category filters Tax Notice, Invoice, Receipt, the date filters, extracted amounts. Give no legal advice on retention; link the paperless routine post instead.
5. **Comparison: Docspell.** EN "Docspell alternative", DE "Docspell Alternative". Third-party comparison sites rank today; few first-hand pages. Facts from Docspell's official documentation only.
6. **Comparison: Evernote for documents.** EN "Evernote alternative for scanned documents", DE "Evernote Alternative Dokumente". Facts from Evernote's help center and pricing page.
7. **Comparison: Papermerge.** EN "Papermerge alternative", DE "Papermerge Alternative". Papermerge keeps a folder tree, which contrasts with Schublade's filing.
8. **How-to: scan a multi-page letter with the iPhone into one PDF.** EN "scan multiple pages into one PDF iPhone", DE "mehrere Seiten scannen ein PDF iPhone". Competitive, so aim at the household angle. Facts: the iPhone app's document camera, Save sends one PDF, background uploads, the share sheet (`native_client/iphone_application`).
9. **Explainer: a document archive without a home server.** EN "Paperless-ngx without a server", DE "Paperless-ngx ohne eigenen Server". Overlaps the own-account post and the Paperless-ngx comparison; write only with a new angle.
10. **Comparison: Mayan EDMS.** EN "Mayan EDMS alternative for home", DE "Mayan EDMS Alternative". Mayan targets organizations, so the household contrast is clear.
11. **Comparison: iCloud Drive and the Notes scanner.** EN "iPhone Notes scanner vs document archive", DE "iPhone Notizen Dokumente scannen Alternative". Facts from Apple's support pages.

## Rejected

The owner maintains this list. Never propose or write a topic listed here.
