# Collection control design

How a person controls what the Mac's collector uploads, agreed with the owner on 2026-11-29. The collector itself is described in `notes/collector_design.md`. This note adds the controls a person needs when a large folder is connected for the first time.

## Problem

Connecting a folder today asks one question. Once the survey ends, the folder page offers "Upload N files" or "Remove Folder", and nothing else. After the answer, every PDF and picture of the folder uploads, the backlog in the order it was discovered, and nothing stops it short of removing the folder.

That fails a person who connects Downloads or Documents. Such a folder holds scientific papers, books, manuals, and screenshots next to the paperwork that belongs in the archive. Each upload costs the household Workers AI time, each unwanted document makes the archive's search worse, and removing hundreds of documents afterwards is slow. The person needs to see what is about to upload, stop it, and choose.

The design's earlier `DeclineBacklog` decision was removed during implementation, so `decide_backlog` has one outcome.

## Decisions

1. **Uploads can be paused.** Pausing stops every upload of the collector, survives a restart, and leaves the survey running: listings, digests, and lookups of unresolved contents continue, so a folder added while paused is surveyed and can be decided. A paused collector does not repeat the lookup of an absent content, because the lookup exists only to authorize a submission. A submission already in flight completes.
2. **The backlog uploads newest first.** A folder's arrivals after its decision still come first. Within the backlog, the content whose newest file was modified last comes first, so last month's invoice does not wait behind a manual from 2014.
3. **The status line opens an Uploads page.** The page lists every content awaiting upload with its name, folder, kind, size, page count, modification date, and state. It sorts and filters by each column and acts on a selection: Skip, which keeps that content from ever uploading, Upload Next, Quick Look, and Show in Finder. A Skipped filter shows every skipped content and undoes a skip.
4. **Connecting a folder opens a review, not a question.** The review shows the folder's subfolders with their counts, each with a checkbox, a limit on the modification date, and a limit on the page count of a PDF. Its button names what it uploads, such as "Upload 212 documents".
5. **A folder's choices become its rules.** Excluded subfolders and both limits apply to every later file of the folder without asking. A later file a rule skips appears under Skipped.

On 2026-11-30 the owner decided against shipping a local embedding model for category suggestions or "like the ones you skipped", so those parts of the original plan and the `DocumentEmbedding` prototype were removed.

## Order of delivery

Each step ends in a state a person can use.

1. Pause and Resume, in the menu bar item, the main menu, and the status line, and the backlog newest first.
2. The Uploads page with Skip, Upload Next, sorting, and filters by size, page count, folder, and date. It needs a stored skip of a content and the page count read during the survey.
3. The review when a folder is connected: subfolders, both limits, and the folder's rules for later files.

## Open questions

- Whether a skip belongs to the content, so a copy of the bytes in another folder is skipped too, or to the path. The content is the collector's unit of upload, so the content is the default.
