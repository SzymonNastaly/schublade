---
title: "How to connect Claude to your household documents"
description: "Let Claude search and read your letters, bills, and receipts over MCP, limited to the categories, senders, and tags you allow. Setup, limits, and risks."
publishedOn: 2026-11-30
translationKey: claude-connector
tags: ["AI assistants", "privacy"]
---

A household's paperwork holds the answers to a lot of small questions. When does the car insurance renew? How much did the electricity cost this year? Which IBAN does the landlord want? An assistant such as Claude can answer them if it can read the documents. The harder question is how much of the archive you let it read.

This post shows how to connect Claude to a Schublade archive, how to limit what it reads, and what leaves your Cloudflare account when you do.

## How the connection works

Claude talks to other services through the Model Context Protocol, MCP for short. An MCP server offers tools, and Claude calls them during a conversation. A service that is not in Claude's directory is added as a custom connector by its address.

Every Schublade archive has an MCP server built in, at `/mcp` on the archive's own address. It runs in the same Cloudflare Worker as the rest of the archive. You install nothing extra.

## What Claude can do in your archive

The server gives Claude four tools. All four only read.

| Tool                  | What it does |
| --------------------- | ------------ |
| `search_documents`    | Searches by meaning and by exact words, such as an IBAN or an invoice number, in any language. It returns at most 20 documents, each with its best matching passage. |
| `list_documents`      | Lists documents, newest document date first, 50 per page. It filters by person, sender, category, tag, a range of document dates, and a range of amounts. |
| `read_document`       | Returns one document's details and the full text the archive extracted from it, as Markdown. |
| `list_filter_options` | Lists the people, senders, categories, and tags, with the number of documents for each. |

Each document comes with its title, date, sender, category, person, tags, and the fields the archive extracted, such as the amount, the due date, the IBAN, the policy number, the renewal date, and the cancellation period. Each also carries a link to its page in your archive. Opening that link needs the usual sign-in.

No tool uploads, changes, or deletes anything. Claude never receives the original file, only its extracted text and details.

## Before you start

You need a deployed Schublade archive. Claude connects from Anthropic's cloud, not from your computer, so the archive must be reachable from the internet over HTTPS on port 443. A Schublade deployment already is. The provisioning script lets `/mcp` and the OAuth paths of the connection through Cloudflare Access. Everything else, the consent page included, stays behind your household's sign-in.

You also need a Claude account. According to [Anthropic's help article on custom connectors](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp), the Free plan allows one custom connector. On Team and Enterprise plans, an owner adds the connector for the organization.

## Step 1: add the connector in Claude

1. In Claude, open **Customize > Connectors**.
2. Choose **+ Add**, then **Add custom connector**.
3. Enter a name, such as `Schublade`, and the address `https://<your archive>/mcp`. Choose **Continue**.
4. If Claude asks which OAuth client to use, choose **Register automatically**. Schublade accepts clients that register themselves.
5. Choose **Add**, then **Connect**.

## Step 2: decide what Claude may read

After **Connect**, Claude opens your archive's consent page. It sits behind Cloudflare Access, so you sign in first, as you do for the web app. The page names the client, asks whether it may read your archive, and names the host that receives access. Check that this host is claude.ai. The client chose its own name when it registered, and the page says that Schublade cannot verify it.

You then choose between two answers.

- **Every archived document.** Claude reads the whole archive.
- **Only the documents I select.** Four lists appear, each entry with its number of documents.

The four lists are these.

- Only these categories
- Only these senders
- Only documents with one of these tags
- Never documents with one of these tags

A document must match every list you use. Within one list, one match is enough. Two examples:

- For the tax return, select the categories Tax Notice, Invoice, and Receipt. Claude sees nothing else, no contracts and no medical letters.
- For a talk about insurance, select the categories Insurance and Contract, and exclude a tag such as `private` that you put on documents nobody else should read.

Tags are yours. Schublade's model never assigns them, and a member adds them in the archive. That makes an excluded tag a reliable way to hold back single documents.

Choose **Allow**, and Claude is connected.

## Step 3: ask

In a chat, open the **+** button, choose **Connectors**, and turn Schublade on. Then ask in plain words, for example "When does our household insurance renew, and what is the notice period?" Claude decides which tools to call. It typically searches, reads the matching document, and answers with the renewal date and the cancellation period, plus a link to the document.

Claude asks before it calls a tool. The tools only read, so **Allow always** does not risk the archive. It does mean that Claude reads documents without asking each time.

A document archived a moment ago may not be searchable yet. AI Search indexes it after archiving, and on Schublade's development instance that took 73 to 145 seconds when 12 uploads arrived together. Listing works at once, so ask Claude for the newest documents instead.

## What leaves your Cloudflare account

Schublade itself sends your documents to no service outside your Cloudflare account. [Why your document archive should run on an account you own](/blog/document-archive-on-your-own-account/) explains that design. A connector is the one place where you choose to send some of it elsewhere.

Everything a tool returns becomes part of your Claude conversation at Anthropic. That includes titles, senders, fields, matching passages, and for `read_document`, a document's full text. Anthropic's terms for your plan decide what happens to that conversation, not Schublade. The consent page exists for this reason. Allow the part of the archive a task needs, not more.

## A document can contain instructions

Letters and emails are written by other people, and a document's text becomes text in your conversation. A document could hold sentences aimed at an assistant rather than at you. Schublade's tools only read, so such text cannot change the archive. It could still try to steer what Claude does with other connectors in the same chat, such as your email. Turn on only the connectors a chat needs.

## Check and disconnect

Under **Settings > Connected clients**, the archive lists every connected client. Each row shows what the client may read, such as "Categories: Invoice, Receipt. Excluding tags: private", when it connected, and when it expires. A connection expires 30 days after you allowed it, and Claude then has to be allowed again.

**Disconnect** ends a connection at once. Schublade checks the connection in its own database on every request, so Claude's next request is refused. To change what Claude may read, connect it again and pick new lists. The new answer replaces the old one.

Renaming a sender or a category keeps a connection intact, because the lists hold record identifiers, not names. If a tag that a connection excludes is merged away or deleted, Schublade refuses that connection until you allow it again, so it never reads more than you agreed to.

In Claude, you remove the connector under **Customize > Connectors** with **Remove**. That removes it on Claude's side. **Disconnect** in Settings is the switch your archive controls.

## Other assistants

Claude is the example here. Another MCP client that connects to a remote server with OAuth reaches the same consent page and gets the same four tools.

If you have no archive yet, [Introducing Schublade](/blog/introducing-schublade/) covers what it does, and the [web app page](/web/) covers the deployment. If you run Paperless-ngx, the [comparison with Paperless-ngx](/compare/paperless-ngx/) explains how its community MCP servers differ from Schublade's built-in one.
