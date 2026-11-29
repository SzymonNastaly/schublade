# Collection control design

How a person controls what the Mac's collector uploads, agreed with the owner on 2026-11-29. The collector itself is described in `notes/collector_design.md`. This note adds the controls a person needs when a large folder is connected for the first time.

## Problem

Connecting a folder today asks one question. Once the survey ends, the folder page offers "Upload N files" or "Remove Folder", and nothing else. After the answer, every PDF and picture of the folder uploads, the backlog in the order it was discovered, and nothing stops it short of removing the folder.

That fails a person who connects Downloads or Documents. Such a folder holds scientific papers, books, manuals, and screenshots next to the paperwork that belongs in the archive. Each upload costs the household Workers AI time, each unwanted document makes the archive's search worse, and removing hundreds of documents afterwards is slow. The person needs to see what is about to upload, stop it, and choose.

The design's earlier `DeclineBacklog` decision was removed during implementation, so `decide_backlog` has one outcome.

## Decisions

1. **Uploads can be paused.** Pausing stops every upload of the collector, survives a restart, and leaves the survey running: listings, digests, and lookups of unresolved contents continue, so a folder added while paused is surveyed and can be decided. A paused collector does not repeat the lookup of an absent content, because the lookup exists only to authorize a submission. A submission already in flight completes.
2. **The backlog uploads newest first.** A folder's arrivals after its decision still come first. Within the backlog, the content whose newest file was modified last comes first, so last month's invoice does not wait behind a manual from 2014.
3. **The status line opens an Uploads page.** The page lists every content awaiting upload with its name, folder, kind, size, page count, modification date, suggested category, and state. It sorts and filters by each column and acts on a selection: Skip, which keeps that content from ever uploading, Upload Next, Quick Look, and Show in Finder. A Skipped filter shows every skipped content and undoes a skip.
4. **Connecting a folder opens a review, not a question.** The review shows the folder's subfolders with their counts, each with a checkbox, a limit on the modification date, a limit on the page count of a PDF, and the suggested categories as groups. Its button names what it uploads, such as "Upload 212 documents". Groups the classifier suggests skipping open unchecked.
5. **A folder's choices become its rules.** Excluded subfolders, both limits, and the skipped categories apply to every later file of the folder without asking. A later file a rule skips appears under Skipped.
6. **Classification is a model on the Mac, with no word lists.** No rule matches a word, a producer, or a pattern in a file. A file's facts, such as its page count, reach the person as sort and filter columns, never as a hidden rule.
7. **The model is Microsoft's multilingual-e5-small in Core ML.** It turns the text of a document's first page into an embedding in one pass. A category is the nearest of a few written category descriptions, so nothing is trained. The model downloads the first time a folder is connected, so the application does not grow for a person who never connects one. Its accuracy is measured on a labelled sample of the owner's real files, kept on the Mac, before a suggestion ships.
8. **Pictures are not classified for now.** A picture follows its folder's rules and appears in the Uploads page like any other file.
9. **A file the model cannot place uploads.** In the review it forms its own group, checked, so the person can uncheck it. A later file the model cannot place uploads, because a person expects a new invoice to arrive.
10. **"Like the ones you skipped."** The embeddings of the contents a person skips or uploads by hand are kept. When waiting contents lie near the skipped ones, the Uploads page offers to skip them too and lists them for review first. The same holds for uploads. Nothing is trained and nothing leaves the Mac.

Categories, as the review and the Uploads page name them: Letters and bills, Contracts and records, Papers and articles, Books, Manuals and datasheets, Slides and course material, and Couldn't tell.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| Apple's Foundation Models | Requires macOS 26 with Apple Intelligence; the application supports macOS 14. |
| Keyword and metadata rules (DOI, ISBN, IBAN, PDF producer) | The owner wants no word lists; a model replaces them. |
| mDeBERTa-v3-base zero-shot classification | About 278M parameters, 280 MB at 8-bit, and one pass per category. Too large for its gain. |
| Qwen3-0.6B with a constrained answer | About 460 MB at 4-bit and less predictable on borderline text than an embedding. |
| IBM Granite Embedding 97M multilingual R2 | A candidate of the same size, without a Core ML conversion to start from. |
| A document image classifier trained on RVL-CDIP | Its weights' license is unconfirmed and its training documents are office scans of the 1990s. |

## Order of delivery

Each step ends in a state a person can use.

1. Pause and Resume, in the menu bar item, the main menu, and the status line, and the backlog newest first.
2. The Uploads page with Skip, Upload Next, sorting, and filters by size, page count, folder, and date. It needs a stored skip of a content and the page count read during the survey.
3. The review when a folder is connected: subfolders, both limits, and the folder's rules for later files.
4. The embedding model: suggested categories in the review and the Uploads page, then "like the ones you skipped".

## Open questions

- Whether a skip belongs to the content, so a copy of the bytes in another folder is skipped too, or to the path. The content is the collector's unit of upload, so the content is the default.
- Whether the categories need a description in German and one in English each, measured on the sample.
- Whether `schublade-collector` on Linux receives the model. It has no Core ML, and only Pause and the rules reach it without one.
