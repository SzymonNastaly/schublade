---
title: "Privacy policy"
description: "Schublade's apps collect no data for their developer: no account, analytics, tracking, or ads. Your documents go only to the archive you run yourself."
updatedOn: 2026-11-29
---

This policy covers the Schublade apps for iPhone and Mac, the Schublade archive you deploy yourself, and this website.

## Who is responsible

Szymon Nastaly, Loorenstrasse 74, 8053 Zürich, Switzerland. Email: [schublade@szymonnastaly.com](mailto:schublade@szymonnastaly.com).

## In short

The Schublade apps collect no data for their developer. There is no account with the developer, no analytics, no tracking, no advertising, and no third-party SDK in the apps. The developer never receives your documents, your token, or anything about how you use the apps.

## The iPhone and Mac apps

The apps talk only to the archive you connect them to. That archive is your own self-hosted Schublade archive, a Cloudflare Worker in your own Cloudflare account.

- **Documents.** Documents you scan, share, or pick go to your archive and nowhere else.
- **The copy on your device.** The app keeps an offline copy of your archive's records and of the originals you downloaded, so you can read and search without a connection. The Mac app also keeps a small database of the folders you chose and the files it has sent.
- **Your token.** The archive's token is stored in the Keychain of your device. On the iPhone, only the app and its share extension can read it. It leaves your device only in requests to your archive.
- **Camera, Photos, and Files.** The iPhone app uses the camera only for the document scanner. It reads Photos and Files only for the documents you pick.
- **Folders on your Mac.** The Mac app reads only the folders you add, to find documents your archive lacks.
- **Removing the app.** Deleting the app removes its copy, its token, and its settings from the device. Your archive stays as it is.

## Your archive

You deploy the archive on your own Cloudflare account, and it belongs to you. You decide what goes into it and who may sign in. Cloudflare runs it as your provider, under your agreement with Cloudflare. The developer of Schublade has no access to your archive and receives none of its documents or records. The archive can ask schublade.org once a day whether a new release exists. That check is off unless you turn it on, when you set up the archive or later in its Settings. The request carries nothing about the archive or its documents, but Cloudflare adds the domain the archive runs under to every request a Worker sends, so while the check is on this website can see that domain and the time. While the check is off, the archive sends no such request.

## This website

This website is a set of static pages hosted on Cloudflare. It sets no cookies, runs no analytics or tracking, and loads no fonts or scripts from other servers.

To deliver the pages and protect them from attacks, Cloudflare processes technical data of each request, such as your IP address, the page requested, the time, and your browser's user agent. Cloudflare may keep this data in logs for a short time and may process it outside Switzerland and the European Union, including in the United States. The legal basis is the legitimate interest in running a secure website (Art. 6(1)(f) GDPR). Cloudflare describes its processing in its [privacy policy](https://www.cloudflare.com/privacypolicy/).

## Email

When you write to us, we use your address and your message only to answer you. We delete them when the conversation is over, unless the law requires us to keep them.

## Your rights

Under the Swiss Federal Act on Data Protection and, where it applies, the GDPR, you can ask what data about you we hold, and you can have it corrected or deleted. You can also restrict or object to its processing and receive it in a portable format. Write to the address above. You can complain to the Swiss Federal Data Protection and Information Commissioner (FDPIC) or to the data protection authority where you live.

## Changes

We change this policy when the apps or the website change. The date at the top shows the current version.
