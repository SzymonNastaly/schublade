---
title: "Schublade vs DEVONthink"
description: "Schublade or DEVONthink for your paperwork? Compare where each runs, text recognition, filing, email, iPhone and Mac apps, household sharing, and price."
competitor: "DEVONthink"
competitorUrl: "https://www.devontechnologies.com/apps/devonthink"
verifiedOn: 2026-11-24
summary: "DEVONthink keeps a database on your Mac. Schublade gives your household a shared archive in the browser."
aspects:
  - aspect: "Where it runs"
    schublade: "A shared archive on your Cloudflare account, accessible in any browser."
    competitor: "A Mac app for macOS Ventura or later. The Server edition adds a web interface for other devices."
  - aspect: "Automatic classification"
    schublade: "Automatic titles, dates, senders, categories, and household members. You can correct the details."
    competitor: "See Also and Classify suggest related documents and groups in every edition. Pro adds tagging and summaries with a generative model."
  - aspect: "Sharing within a household"
    schublade: "Everyone who signs in can see all household documents."
    competitor: "A license covers two Macs. The Server edition gives others browser access with granular access management."
  - aspect: "Cost"
    schublade: "Open source. You pay Cloudflare for the Workers Paid plan and usage."
    competitor: "One-time purchase with one year of updates: Standard 99 USD, Pro 199 USD, Server 499 USD (DEVONthink pricing page, read 2026-11-24). Update extensions cost extra."
  - aspect: "Who maintains it"
    schublade: "Cloudflare runs the infrastructure. You install updates."
    competitor: "You install and update the app on each Mac. Sync between devices goes through a location you choose."
  - aspect: "Text recognition"
    schublade: "Schublade reads PDF text directly. For scanned PDFs without text, use the Mac app to recognize the pages on your device."
    competitor: "Scanner integration and OCR are part of the Pro and Server editions."
  - aspect: "Search"
    schublade: "Search by keyword or meaning across languages. Filter by sender, category, or amount."
    competitor: "Searches your databases on the Mac. Pro adds assisted search with a generative model."
  - aspect: "Email intake"
    schublade: "Forward bills to the archive or select PDF attachments from saved messages. A plain email can become a PDF."
    competitor: "Archives messages from Apple Mail and Microsoft Outlook on the Mac, or imports mailbox files. Requires Pro or Server."
  - aspect: "iPhone and iPad"
    schublade: "iPhone app with a document scanner, PDF sharing, and offline search."
    competitor: "DEVONthink To Go for iPhone and iPad, with a camera scanner and OCR. Included with Pro and Server licenses."
  - aspect: "Mac app"
    schublade: "Native Mac app with offline search, watched folders, and PDF import from Mail."
    competitor: "Native Mac app, available now in version 4.4.2."
  - aspect: "Data location"
    schublade: "Files in R2 and records in D1 on your Cloudflare account."
    competitor: "Databases stay on your Mac. Sync data in iCloud, Dropbox, or WebDAV can be encrypted."
  - aspect: "AI assistant access (MCP)"
    schublade: "Read-only tools with optional restrictions by person, category, sender, or tag. You can also limit access to metadata."
    competitor: "Since version 4.3, connects to AI apps that support MCP, such as Claude or Codex. Pro works with online models and local ones through Ollama or LM Studio."
sources:
  - title: "DEVONthink product page"
    url: "https://www.devontechnologies.com/apps/devonthink"
  - title: "DEVONthink pricing"
    url: "https://www.devontechnologies.com/apps/devonthink/pricing"
  - title: "DEVONthink editions"
    url: "https://www.devontechnologies.com/apps/devonthink/editions"
  - title: "DEVONthink release notes"
    url: "https://www.devontechnologies.com/apps/devonthink/releases"
  - title: "DEVONthink To Go"
    url: "https://www.devontechnologies.com/apps/devonthinktogo"
  - title: "DEVONtechnologies blog: Scan in DEVONthink To Go"
    url: "https://www.devontechnologies.com/blog/20260609-scan-in-devonthink-to-go"
  - title: "DEVONtechnologies blog: DEVONthink sync"
    url: "https://www.devontechnologies.com/blog/20220628-devonthink-sync"
  - title: "DEVONtechnologies community blog: Discovering DEVONthink 4, handling email"
    url: "https://discourse.devontechnologies.com/t/discovering-devonthink-4-handling-email/84726"
  - title: "DEVONthink 3.8.2 help: The File menu"
    url: "https://download.devontechnologies.com/download/devonthink/3.8.2/DEVONthink.help/Contents/Resources/pgs/menus-file.html"
  - title: "Cloudflare Workers pricing"
    url: "https://developers.cloudflare.com/workers/platform/pricing/"
---

## Which fits your household?

For a research library, DEVONthink offers annotations, smart rules, and scripting. For shared paperwork, Schublade files each PDF by sender, category, and household member. You can search offline on the Mac and use the same archive in a browser.

## Moving from DEVONthink to Schublade

1. Set up your archive with the [installation guide](https://github.com/SzymonNastaly/schublade#deploy).
2. In DEVONthink, select the documents and choose **File > Export > Files and Folders**. DEVONthink writes them in their native format and keeps your groups as Finder folders.
3. Upload the PDFs in the [browser](/web/) or select their folder in the [Mac app](/mac/). Schublade skips identical files and assigns new categories.
