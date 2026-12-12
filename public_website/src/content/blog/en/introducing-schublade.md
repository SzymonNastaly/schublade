---
title: "Introducing Schublade, a document archive you host yourself"
description: "Schublade files and indexes a household's letters, receipts, and PDFs on your own Cloudflare account. What it does, who it suits, and what it costs."
publishedOn: 2026-11-20
updatedOn: 2026-12-12
translationKey: introducing-schublade
tags: ["announcement", "self-hosting"]
---

Schublade means “drawer” in German. Scan a letter or forward a PDF invoice. Schublade files it on your own Cloudflare account and makes it searchable for your household.

This post explains what Schublade does today, the three ways to use it, who it is for, and what it costs to run.

## What happens to a document

Every document goes through the same steps, whichever way it arrives.

1. Schublade stores the original file in R2, Cloudflare's object storage, on your account.
2. Schublade uses the text in the PDF. For scans, the Mac app can recognize text on the device.
3. A language model on Workers AI classifies the document. It writes a title and picks the date, the sender, the category, and the household member it concerns. It also extracts fields such as amounts and IBANs.
4. The text goes into an AI Search index, which combines keyword and semantic search. A search for a word in one language can find a letter written in another.

The standard categories include Invoice, Education, Employment, and Travel. You can review new suggestions for existing documents [on the Mac](/mac/).

If Schublade cannot open a file or read a page, the document appears under Failed documents. You retry it or delete it there.

## Four ways in

Upload up to 20 PDFs at a time, with a limit of 25 MB each and 50 MB in total.

- **Browser.** Choose PDFs or pick the attachments you need from a saved email.
- **Email.** Forward a message from an allowed address to the address you set up. Schublade archives the attachments. Schublade prints a message without one to a PDF and archives that. [How to archive bills from your inbox by forwarding them](/blog/archive-email-bills-by-forwarding/) walks through it.
- **A scanner, script, or Shortcut.** Issue a token in Settings, and the program sends files to the archive with it.
- **A folder on your Mac.** The Mac app watches folders you choose and sends only the files the archive does not hold yet.

Schublade keeps one document per file. Send the same bytes twice, from any of these paths, and the second upload answers with the document that already holds them. [How Schublade keeps one document per file](/blog/one-file-one-document/) explains how.

## Three apps

### The web app

The [web app](/web/) is available now. You deploy it to your own Cloudflare account with one command, and it is the full archive. It lists and filters documents by sender, category, person, and tag. It searches, shows the original beside its extracted text and details, and lets you correct those details. It retries failed documents, renames and merges senders and categories, and issues tokens. Open browsers update live when a new document arrives.

### The iPhone app

The free [iPhone app](/iphone/) scans a whole letter into one PDF. You can also send PDFs from the share sheet in Mail, Files, or Safari.

The app keeps a copy of the archive's records on the phone. You browse, search, and read documents from that copy, also offline.

### The Mac app

The [Mac app](/mac/) watches folders such as Downloads. It asks before sending the PDFs already there, then collects new ones automatically. Drag in a message from Mail to choose particular PDF attachments.

With archive 5, select documents on your Mac to review their categories together. You can also delete a selection with an app token that allows deletion.

## Who it is for

Schublade suits a household that wants its paperwork in one place and searchable, and that is willing to run it on its own Cloudflare account. One deployment serves one household. Everyone who can sign in sees every document. Sign-in goes through Cloudflare Access, and the Worker refuses every browser request without a valid Access sign-in.

It suits people who would rather not hand their bank statements and medical letters to a document service run by someone else. The files, the database, the search index, and the model calls all stay on your account. You need no API key from a third-party model provider.

It does not suit a team that needs separate permissions per person inside one archive. It also does not suit someone who wants an app to install and forget. Somebody in the household has to deploy it and keep the Cloudflare account in order.

You can also connect an AI assistant such as Claude. Add your archive's `/mcp` address as a connector, and a consent page lets you allow the whole archive or only chosen categories, senders, and tags. The assistant gets four read-only tools to search, list, and read documents. [How to connect Claude to your household documents](/blog/connect-claude-to-your-household-documents/) walks through the setup.

## What it costs

Your Cloudflare account needs the [Workers Paid plan](https://developers.cloudflare.com/workers/platform/pricing/). The total depends on usage, including classification, storage, and search.

## Where to start

Follow the [setup guide on GitHub](https://github.com/SzymonNastaly/schublade#deploy) or read about [running the archive on your own account](/blog/document-archive-on-your-own-account/).
