---
title: "Schublade und Google Drive im Vergleich"
description: "Liegt dein Papierkram in Google Drive? Vergleich mit Schublade: Ablage, Texterkennung, Suche, E-Mail-Eingang, Apps, Teilen, Speicherort und Kosten."
competitor: "Google Drive"
competitorUrl: "https://drive.google.com/"
verifiedOn: 2026-11-24
summary: "Google Drive speichert und teilt Dateien aller Art. Schublade benennt deine PDFs und ordnet sie automatisch ein."
aspects:
  - aspect: "Wo es läuft"
    schublade: "Gemeinsames Archiv auf deinem Cloudflare-Konto, in jedem Browser erreichbar."
    competitor: "Ein Dienst von Google, bedient über drive.google.com und die Apps von Google."
  - aspect: "Ablage"
    schublade: "Titel, Datum, Absender, Kategorie und Person werden automatisch ermittelt. Du kannst die Angaben korrigieren."
    competitor: "Ordner und Dateinamen wählst du selbst. Der Scanner der iPhone-App schlägt einen Titel vor."
  - aspect: "Teilen im Haushalt"
    schublade: "Alle angemeldeten Personen sehen sämtliche Dokumente des Haushalts."
    competitor: "Dateien und Ordner teilst du als Betrachter, Kommentator oder Bearbeiter. Bezahlten Speicher teilst du mit bis zu fünf weiteren Personen."
  - aspect: "Kosten"
    schublade: "Open Source. Du zahlst Cloudflare für den Tarif Workers Paid und den Verbrauch."
    competitor: "15 GB kostenlos. Google One Basic mit 100 GB kostet 1,99 EUR im Monat (Tarifseite von Google One, gelesen am 24.11.2026)."
  - aspect: "Wer es pflegt"
    schublade: "Cloudflare betreibt die Infrastruktur. Du installierst Updates."
    competitor: "Google. Du legst ein Konto an und fängst an."
  - aspect: "Texterkennung"
    schublade: "Schublade liest die Textebene eines PDFs direkt. Bei Scans ohne Text kann die Mac-App die Seiten auf dem Gerät erkennen."
    competitor: "Die iPhone-App speichert Scans als durchsuchbare PDFs. Ein PDF oder Bild bis 2 MB lässt sich in ein Google-Dokument mit seinem Text umwandeln."
  - aspect: "Suche"
    schublade: "Suche nach Stichwort oder Bedeutung über Sprachgrenzen hinweg. Filtere nach Absender, Kategorie oder Betrag."
    competitor: "Suche nach Namen und Text mit Filtern für Typ, Personen und Datum. Mit Gemini fragst du in natürlicher Sprache."
  - aspect: "E-Mail-Eingang"
    schublade: "Leite Rechnungen weiter oder wähle PDF-Anhänge aus gespeicherten E-Mails aus. Auch ein reiner Mailtext kann zum PDF werden."
    competitor: "In Gmail legst du jeden Anhang einzeln von Hand in Drive ab (Add to Drive)."
  - aspect: "App fürs Handy"
    schublade: "iPhone-App mit Dokumentenscanner, Teilen-Menü für PDFs und Offline-Suche."
    competitor: "Google-Drive-App fürs iPhone mit eingebautem Dokumentenscanner, heute verfügbar."
  - aspect: "App für den Mac"
    schublade: "Native Mac-App mit Offline-Suche, Ordnerüberwachung und PDF-Import aus Mail."
    competitor: "Drive for desktop zeigt Drive im Finder und streamt oder spiegelt deine Dateien."
  - aspect: "Wo die Daten liegen"
    schublade: "Dateien in R2 und Datensätze in D1 auf deinem Cloudflare-Konto."
    competitor: "Auf den Servern von Google, in deinem Google-Konto."
  - aspect: "Zugriff für KI-Assistenten (MCP)"
    schublade: "Nur Lesezugriff, auf Wunsch begrenzt auf Metadaten, Personen, Kategorien, Absender oder Tags."
    competitor: "Ein Drive-MCP-Server im Workspace Developer Preview Program von Google. Er braucht ein Google-Cloud-Projekt und einen OAuth-Client, und seine Werkzeuge können auch Dateien anlegen."
sources:
  - title: "Google One: Tarife"
    url: "https://one.google.com/about/plans"
  - title: "Google-Drive-Hilfe: Convert PDF and photo files to text"
    url: "https://support.google.com/drive/answer/176692"
  - title: "Google-Drive-Hilfe: Search for files in Google Drive"
    url: "https://support.google.com/drive/answer/2375114"
  - title: "Google-Drive-Hilfe: Scan documents with Google Drive (iPhone und iPad)"
    url: "https://support.google.com/drive/answer/3145835?hl=en&co=GENIE.Platform%3DiOS"
  - title: "Google-Drive-Hilfe: Get updates and summaries on your files with Gemini in Drive"
    url: "https://support.google.com/drive/answer/16686465?hl=en"
  - title: "Google-Drive-Hilfe: Collaborate with Gemini in Google Drive"
    url: "https://support.google.com/drive/answer/14356148?hl=en"
  - title: "Google-Drive-Hilfe: Use Drive for desktop on macOS"
    url: "https://support.google.com/drive/answer/12178485?hl=en"
  - title: "Google-Drive-Hilfe: Share and manage access to files and folders"
    url: "https://support.google.com/drive/answer/2494822?hl=en"
  - title: "Gmail-Hilfe: Open and download attachments"
    url: "https://support.google.com/mail/answer/30719?hl=en&co=GENIE.Platform%3DDesktop"
  - title: "Google for Developers: Configure the Drive MCP server"
    url: "https://developers.google.com/workspace/drive/api/guides/configure-mcp-server"
  - title: "Cloudflare Workers: Preise"
    url: "https://developers.cloudflare.com/workers/platform/pricing/"
---

## Was passt zu deinem Haushalt?

Drive eignet sich für Tabellen, Fotos und freigegebene Ordner. Schublade passt zu Rechnungen und Briefen, die alle im Haushalt sehen dürfen. Leite eine PDF-Rechnung weiter und finde sie später über Betrag, Datum oder Stichwörter.

## Von Google Drive zu Schublade umziehen

1. Richte dein Archiv mit der [Anleitung auf GitHub](https://github.com/SzymonNastaly/schublade#deploy) ein.
2. Hol deinen Papierkram auf den Computer. Drive for desktop kann deine Drive-Dateien (My Drive) spiegeln und hält dann eine vollständige Kopie deiner Dateien in einem Ordner auf dem Mac.
3. Lade die PDFs im [Browser](/de/web/) hoch oder wähle ihren Ordner in der [Mac-App](/de/mac/) aus. Schublade überspringt identische Dateien und vergibt neue Kategorien.
