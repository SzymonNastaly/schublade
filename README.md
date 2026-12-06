# Schublade

**A document archive for your household that files itself, on your own Cloudflare account.**

Scan a letter, forward an invoice, or drop a PDF into a folder. Schublade reads it, gives it a title, a date, a sender, a category, and the person it belongs to, and makes it searchable. You never tag anything by hand.

![Schublade on a Mac and an iPhone: the library with an electricity statement in the reader, and the iPhone library with a scan arriving](public_website/src/assets/device_mockups/readme_overview.png)

Schublade is German for "drawer". It is software, not a service: there is no Schublade account and no Schublade server. You deploy the archive to your Cloudflare account, every app talks only to that archive, and the AI models that read your documents run there too. You need no API key from another provider.

## What it does

- **Files every document.** Each document gets a title, a date, a sender, a category, and a person, plus details such as amounts, due dates, and IBANs.
- **Reads scans and photos.** A PDF is read from its text, and a scan or a photo of a receipt is read by a vision model, even when it is sideways.
- **Finds by meaning.** Search combines keywords with meaning and works across languages. Filter by sender, category, or tag.
- **Takes documents from anywhere.** Upload in the browser, scan with the iPhone, share from any app, let the Mac collect your Downloads or scanner folder, or forward an email.
- **Keeps each file once.** Send the same file twice, by any route, and you get the document that already holds it.
- **Works with your AI assistant.** Connect Claude or another MCP client, and choose whether it reads the whole archive, only selected people, categories, senders, or tags, or metadata only without full text.
- **Belongs to one household.** Everyone you allow signs in through Cloudflare Access and sees the same documents.

## Apps

| App    | What it adds                                                                               | Get it                                                              |
| ------ | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| Web    | The archive itself: upload, search, edit, retry, and delete. Works on any phone or computer. | You deploy it, as below.                                            |
| iPhone | Scanning in one step, the share sheet, and your whole archive offline.                     | [App Store](https://apps.apple.com/app/id6838529522)                |
| Mac    | A native library with offline search, and folders it collects for you.                    | [schublade.org/mac](https://schublade.org/mac/), updates itself |

## Deploy

You need:

- A Cloudflare account on the Workers Paid plan, with Cloudflare Zero Trust enabled. The Zero Trust free plan covers 50 people.
- Node.js 24.22 or later, pnpm, and git.

Clone the newest release, then let Schublade set itself up:

```bash
git clone https://github.com/SzymonNastaly/schublade.git
cd schublade
git checkout $(git tag --list 'archive-*' --sort=-version:refname | head -n 1)
pnpm install
pnpm exec cf auth login
pnpm run provision
```

`pnpm run provision` asks for a name, an optional domain such as `archive.example.com`, the email addresses that may sign in, the names of your household members, and whether your archive may check schublade.org once a day for a new release. That check is off unless you say yes; when it is on, schublade.org sees the domain your archive runs under, and you can change your answer later in **Settings**. After you confirm, it creates everything on your Cloudflare account and prints the address of your archive. Run it again at any time; it reuses what exists.

Each document costs about 0.0023 USD to file, and each scanned page or photo about 0.0008 USD to read. A PDF with a text layer needs no reading.

### Upgrade

A release is a tag named `archive-<n>`. To move to the newest one, run this in your archive's folder:

```bash
pnpm release:install
```

It fetches the newest release, brings your `main` branch forward, installs, and deploys. The deployment updates the database before the new code goes live, and the command refuses a checkout with changes of your own. An archive on `archive-4` or older does not have the command yet, so update it once by hand:

```bash
git checkout main
git pull --ff-only
git checkout $(git tag --list 'archive-*' --sort=-version:refname | head -n 1)
pnpm install
pnpm run deploy
```

Then run `pnpm run provision` once more, so sign-in lets any new routes through; it changes nothing when nothing needs changing.

### Receive documents by email

Run `pnpm run provision -- --email-address documents@example.com` to archive mail that the people you allowed forward to that address. Cloudflare then takes over that domain's mail, so choose a domain that receives no other mail.

## Connect an AI client

Under **Settings → Connected clients**, select **Connect a new client** to open a 15-minute registration window and copy your `https://<your archive>/mcp` address into Claude or another MCP client. A consent page asks which documents it may read and whether to share full text or metadata only. The client is read-only and can be disconnected under **Settings**.

## Contributing

The repository holds the archive in `src/`, the iPhone and Mac apps and the folder collector in `native_client/`, and the website in `public_website/`. To run the archive locally:

```bash
pnpm install
VITE_ACCESS_DEVELOPMENT_EXEMPTION=true pnpm dev   # http://localhost:3000
pnpm check                                        # types, lint, format, unused code, and tests
```

Local development uses your Cloudflare login, because the AI models and search run remotely. Create the development search index once:

```bash
pnpm exec cf ai-search create schublade-development --custom-metadata '[{"field_name":"person","data_type":"text"},{"field_name":"sender","data_type":"text"},{"field_name":"category","data_type":"text"},{"field_name":"document_date","data_type":"datetime"}]'
```

[AGENTS.md](AGENTS.md) explains how everything fits together and the rules for contributors and coding agents. [notes/client_protocol.md](notes/client_protocol.md) describes the API-token routes used by the Schublade apps.

Schublade is licensed under the [AGPL-3.0](LICENSE). Paperless-ngx inspired it, and Fayaz Ahmed's [Coworkers](https://github.com/fayazara/coworkers) informed its runtime choices.
