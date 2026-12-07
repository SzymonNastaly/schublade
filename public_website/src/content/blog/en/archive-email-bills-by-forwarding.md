---
title: "How to archive bills from your inbox by forwarding them"
description: "Electricity bills, insurance letters, and order confirmations arrive by email. How to get them out of the inbox and into a searchable household archive."
publishedOn: 2026-12-07
translationKey: email-forwarding
tags: ["email", "paperless"]
---

Much of a household's paperwork never arrives on paper. The electricity supplier sends the annual statement as a PDF. The insurer mails the new policy. The online shop sends an invoice, and the dentist's billing service sends another. They all land in an inbox, between newsletters and messages from friends.

An inbox is a poor archive. Search finds the word "invoice" in a thousand messages. Attachments sit behind subject lines nobody remembers. When you change mail provider or the account fills up, the paperwork moves with it or gets lost. And the letters that came on paper live somewhere else entirely.

This post compares three ways to get emailed paperwork out of the inbox, then shows how forwarding works with Schublade, including the cases where it does not.

## Three ways to keep emailed paperwork

**A folder or label in the mailbox.** A filter moves messages from known senders into a folder called Bills. This costs nothing and takes five minutes. The paperwork still lives in the mailbox, separate from the scanned letters, and the filter only catches senders you have listed.

**Save the PDFs to a folder.** You download each attachment into a cloud folder or a folder on your computer. Paper scans can go to the same place. Someone has to name the files, though, or the folder fills with `invoice.pdf`, `invoice(1).pdf`, and `Rechnung_83420.pdf`.

**Forward to an archive's address.** A document archive gets its own email address. You forward a message there, and the archive stores the attachment, reads it, and files it next to your scanned letters. This takes the most setup and the least work per message.

The rest of this post is about the third way.

## Setting up an address with Schublade

Schublade receives mail through Cloudflare Email Routing on the same Cloudflare account that runs the archive. You give the provisioning script an address:

```
pnpm run provision -- --email-address documents@example.com
```

The domain must be on your Cloudflare account. Turning on Email Routing rewrites the domain's MX and SPF records, so choose a domain or subdomain that receives no other mail. If the domain already has MX records that Email Routing did not create, the script stops and names them instead of replacing them.

Only the people who may sign in to the archive may send to the address. The script uses the same list of addresses for both.

## What happens to a forwarded message

Schublade checks a message before it stores anything:

1. The recipient must be the archive's address, and the message must be at most 25 MiB.
2. The sender must be one of the allowed addresses.
3. Cloudflare's own check must report `dmarc=pass` for the sender's domain, and the one address in the From line must be the sender's address.
4. The message must have a Message-ID.

A message that fails a check is refused, and your mail provider sends you a bounce with the reason. A forged sender gets the same reason as an unknown one, so nobody can test which addresses are allowed.

After the checks, Schublade looks at the attachments.

- **PDF, JPEG, PNG, and WebP attachments** each become a document, up to 25 MB per file. A message with more than 20 attachments is refused as a whole, so split a large batch across several messages.
- **Small inline images**, such as logos in a signature, are skipped. Schublade skips an image under 15 KB unless the message marks it as an attachment.
- **Other files**, such as Word documents, are skipped.
- **A message with no usable attachment** is printed to a PDF, with its subject, sender, and date at the top. An order confirmation or a booking that exists only as an email body becomes a document this way.

Each document then goes through the same steps as an upload. Schublade reads its text, gives it a title, a date, a sender, a category, and the household member it concerns, and adds it to the search index. The models also read the email that delivered it as context: its sender, its subject, and up to 4,000 characters of its text.

## Forward by hand, or check your rule

The From check decides how you can forward.

When you press Forward in your mail app, the new message is from you. Your address is in the From line, your provider signs it, and DMARC passes. This works.

A rule that redirects messages automatically often keeps the original sender, such as the electricity supplier, in the From line. Schublade refuses such a message, because the From line does not name an allowed sender. Mail providers differ in what their rules do, so set up a rule, send yourself one test bill, and look for a bounce.

If you send from your own domain rather than a large provider, the domain needs a DMARC record. Without one, the check reports no pass, and Schublade refuses the message.

## Forwarding twice does no harm

Mail gets forwarded twice. Two people in a household forward the same bill, or you forget you already sent it.

Schublade identifies every file by the SHA-256 of its bytes. When an attachment's bytes are already in the archive, the second message adds no document. If the mail system delivers one message twice, the Message-ID leads both deliveries to the same documents. [How Schublade keeps one document per file](/blog/one-file-one-document/) explains the rule.

## Where forwarding falls short

- **A scanned PDF.** Schublade reads the text of a PDF attachment from its text layer. A PDF from a scanner without a text layer fails with "No text could be read from this document." Send such a file from the [iPhone app](/iphone/) or the [Mac app](/mac/), which read scans on the device. A photo attachment works, because Schublade reads pictures with a vision model.
- **Bills that stay in a portal.** Many banks and phone companies send only a notice that a new statement is waiting in their portal. Forwarding the notice archives the notice. Download the PDF from the portal and upload it, or let the Mac app collect your Downloads folder.
- **Search takes a few minutes.** AI Search indexes a document after it is archived. On Schublade's development instance that took 73 to 145 seconds when 12 uploads arrived together. The list shows the document at once.

## A routine that keeps the inbox clean

1. When a bill or a contract arrives by email, forward it to the archive's address right away.
2. Delete the message or leave it in the inbox. The archive holds the attachment.
3. For portals, download the PDF in your weekly paperwork slot and upload it with the letters you scanned.
4. Look at Failed documents in the same slot.

The weekly slot and the paper side are in [a paperless routine for a household that lasts](/blog/paperless-routine-for-a-household/). If you run Paperless-ngx, which fetches mail from accounts you configure instead, the [comparison with Paperless-ngx](/compare/paperless-ngx/) sets the two approaches side by side.
