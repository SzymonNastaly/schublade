---
title: "Schublade vs Paperless-ngx"
description: "Schublade or Paperless-ngx? Compare hosting, upkeep, text recognition, classification, email intake, apps, household sharing, and cost, checked November 2026."
competitor: "Paperless-ngx"
competitorUrl: "https://docs.paperless-ngx.com/"
verifiedOn: 2026-11-24
summary: "Run Paperless-ngx on your own server or Schublade on your Cloudflare account. The main differences are maintenance and access rights."
aspects:
  - aspect: "Where it runs and where files live"
    schublade: "A shared archive on your Cloudflare account, accessible in any browser."
    competitor: "Your own server, usually with Docker Compose. Paperless-ngx stores them as plain files on that server's disk."
  - aspect: "Automatic classification"
    schublade: "Automatic titles, dates, senders, categories, and household members. You can correct the details."
    competitor: "A machine-learning model trained on your own documents assigns tags, correspondents, and document types. Suggestions from a language model through an OpenAI-compatible API or Ollama are opt-in."
  - aspect: "Sharing within a household"
    schublade: "Everyone who signs in can see all household documents."
    competitor: "Users, groups, and permissions per document, plus public share links that can expire."
  - aspect: "Cost"
    schublade: "Open source. You pay Cloudflare for the Workers Paid plan and usage."
    competitor: "Free and open source under GPL-3.0. You pay for the hardware or hosting that runs it."
  - aspect: "Who maintains the server"
    schublade: "Cloudflare runs the infrastructure. You install updates."
    competitor: "You do. A web server, a task processor, a Redis-compatible broker, and a database such as PostgreSQL."
  - aspect: "Text recognition"
    schublade: "Schublade reads PDF text directly. For scanned PDFs without text, use the Mac app to recognize the pages on your device."
    competitor: "Tesseract, which recognizes more than 100 languages. Remote recognition through Azure AI Document Intelligence is opt-in."
  - aspect: "Search"
    schublade: "Search by keyword or meaning across languages. Filter by sender, category, or amount."
    competitor: "Full-text search with autocomplete, highlighted matches, and a search for similar documents."
  - aspect: "Email intake"
    schublade: "Forward bills to the archive or select PDF attachments from saved messages. A plain email can become a PDF."
    competitor: "Fetches mail from accounts you configure, with rules per account that decide what to consume and what to do with the message afterwards."
  - aspect: "Phone app"
    schublade: "iPhone app with a document scanner, PDF sharing, and offline search."
    competitor: "No official app. The project wiki lists community apps for iOS and Android that the team does not endorse."
  - aspect: "Mac app"
    schublade: "Native Mac app with offline search, watched folders, and PDF import from Mail."
    competitor: "No official app. The wiki lists community clients for macOS."
  - aspect: "File types"
    schublade: "PDFs, including scans and email converted to PDF."
    competitor: "PDF, images, plain text, and Office documents. Office files and email need the optional Apache Tika."
  - aspect: "AI assistant access (MCP)"
    schublade: "Read-only tools with optional restrictions by person, category, sender, or tag. You can also limit access to metadata."
    competitor: "No built-in MCP server. The wiki lists community MCP servers. A built-in document chat works with a language model you configure."
sources:
  - title: "Paperless-ngx documentation: Home (docs/index.md)"
    url: "https://github.com/paperless-ngx/paperless-ngx/blob/main/docs/index.md"
  - title: "Paperless-ngx documentation: Setup (docs/setup.md)"
    url: "https://github.com/paperless-ngx/paperless-ngx/blob/main/docs/setup.md"
  - title: "Paperless-ngx documentation: Usage (docs/usage.md)"
    url: "https://github.com/paperless-ngx/paperless-ngx/blob/main/docs/usage.md"
  - title: "Paperless-ngx documentation: Administration, document exporter (docs/administration.md)"
    url: "https://github.com/paperless-ngx/paperless-ngx/blob/main/docs/administration.md"
  - title: "Paperless-ngx wiki: Related projects"
    url: "https://github.com/paperless-ngx/paperless-ngx/wiki/Related-Projects"
  - title: "Paperless-ngx repository on GitHub"
    url: "https://github.com/paperless-ngx/paperless-ngx"
  - title: "Cloudflare Workers pricing"
    url: "https://developers.cloudflare.com/workers/platform/pricing/"
---

## Which fits your household?

Paperless-ngx lets you keep the files on your own hardware, import Office documents, and give each person different permissions. Schublade suits a household that shares all its documents and wants Cloudflare to run the infrastructure.

## Moving from Paperless-ngx to Schublade

1. Set up your archive with the [installation guide](https://github.com/SzymonNastaly/schublade#deploy).
2. Export your originals with the Paperless-ngx document exporter. The `--no-archive` option exports only the original files, without the PDF/A copies.
3. Upload the PDFs in the [browser](/web/) or select their folder in the [Mac app](/mac/). Schublade skips identical files and assigns new categories.
