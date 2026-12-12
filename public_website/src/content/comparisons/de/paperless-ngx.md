---
title: "Schublade und Paperless-ngx im Vergleich"
description: "Schublade oder Paperless-ngx? Betrieb, Wartung, Texterkennung, Einordnung, E-Mail-Eingang, Apps, Teilen und Kosten im Vergleich, Stand November 2026."
competitor: "Paperless-ngx"
competitorUrl: "https://docs.paperless-ngx.com/"
verifiedOn: 2026-11-24
summary: "Paperless-ngx läuft auf deinem Server, Schublade auf deinem Cloudflare-Konto. Die wichtigsten Unterschiede liegen bei Wartung und Zugriffsrechten."
aspects:
  - aspect: "Wo es läuft und wo die Dateien liegen"
    schublade: "Gemeinsames Archiv auf deinem Cloudflare-Konto, in jedem Browser erreichbar."
    competitor: "Auf deinem eigenen Server, meist mit Docker Compose. Die Dateien liegen als normale Dateien auf dessen Festplatte."
  - aspect: "Automatische Einordnung"
    schublade: "Titel, Datum, Absender, Kategorie und Person werden automatisch ermittelt. Du kannst die Angaben korrigieren."
    competitor: "Ein Modell, das auf deinen eigenen Dokumenten lernt, vergibt Tags, Korrespondenten und Dokumenttypen. Vorschläge eines Sprachmodells über eine OpenAI-kompatible API oder Ollama lassen sich zuschalten."
  - aspect: "Teilen im Haushalt"
    schublade: "Alle angemeldeten Personen sehen sämtliche Dokumente des Haushalts."
    competitor: "Benutzer, Gruppen und Rechte pro Dokument, dazu öffentliche Freigabelinks mit Ablaufdatum."
  - aspect: "Kosten"
    schublade: "Open Source. Du zahlst Cloudflare für den Tarif Workers Paid und den Verbrauch."
    competitor: "Kostenlos und quelloffen unter GPL-3.0. Du zahlst für die Hardware oder das Hosting."
  - aspect: "Wer den Server pflegt"
    schublade: "Cloudflare betreibt die Infrastruktur. Du installierst Updates."
    competitor: "Du selbst. Webserver, Task-Prozessor, ein Redis-kompatibler Broker und eine Datenbank wie PostgreSQL."
  - aspect: "Texterkennung"
    schublade: "Schublade liest die Textebene eines PDFs direkt. Bei Scans ohne Text kann die Mac-App die Seiten auf dem Gerät erkennen."
    competitor: "Tesseract, das mehr als 100 Sprachen erkennt. Texterkennung über Azure AI Document Intelligence lässt sich zuschalten."
  - aspect: "Suche"
    schublade: "Suche nach Stichwort oder Bedeutung über Sprachgrenzen hinweg. Filtere nach Absender, Kategorie oder Betrag."
    competitor: "Volltextsuche mit Autovervollständigung, markierten Treffern und der Suche nach ähnlichen Dokumenten."
  - aspect: "E-Mail-Eingang"
    schublade: "Leite Rechnungen weiter oder wähle PDF-Anhänge aus gespeicherten E-Mails aus. Auch ein reiner Mailtext kann zum PDF werden."
    competitor: "Holt Mails aus Postfächern, die du einrichtest. Regeln pro Postfach legen fest, was übernommen wird und was danach mit der Mail passiert."
  - aspect: "App fürs Handy"
    schublade: "iPhone-App mit Dokumentenscanner, Teilen-Menü für PDFs und Offline-Suche."
    competitor: "Keine offizielle App. Das Projekt-Wiki listet Community-Apps für iOS und Android, die das Team nicht offiziell unterstützt."
  - aspect: "App für den Mac"
    schublade: "Native Mac-App mit Offline-Suche, Ordnerüberwachung und PDF-Import aus Mail."
    competitor: "Keine offizielle App. Das Wiki listet Community-Programme für macOS."
  - aspect: "Dateitypen"
    schublade: "PDFs, auch aus Scans und als PDF gespeicherten E-Mails."
    competitor: "PDF, Bilder, Text und Office-Dokumente. Office-Dateien und E-Mails brauchen das optionale Apache Tika."
  - aspect: "Zugriff für KI-Assistenten (MCP)"
    schublade: "Nur Lesezugriff, auf Wunsch begrenzt auf Metadaten, Personen, Kategorien, Absender oder Tags."
    competitor: "Kein eingebauter MCP-Server. Das Wiki listet Community-Server. Ein eingebauter Dokumenten-Chat arbeitet mit einem Sprachmodell, das du einrichtest."
sources:
  - title: "Paperless-ngx-Dokumentation: Startseite (docs/index.md)"
    url: "https://github.com/paperless-ngx/paperless-ngx/blob/main/docs/index.md"
  - title: "Paperless-ngx-Dokumentation: Installation (docs/setup.md)"
    url: "https://github.com/paperless-ngx/paperless-ngx/blob/main/docs/setup.md"
  - title: "Paperless-ngx-Dokumentation: Nutzung (docs/usage.md)"
    url: "https://github.com/paperless-ngx/paperless-ngx/blob/main/docs/usage.md"
  - title: "Paperless-ngx-Dokumentation: Verwaltung, Dokument-Exporter (docs/administration.md)"
    url: "https://github.com/paperless-ngx/paperless-ngx/blob/main/docs/administration.md"
  - title: "Paperless-ngx-Wiki: Related Projects"
    url: "https://github.com/paperless-ngx/paperless-ngx/wiki/Related-Projects"
  - title: "Paperless-ngx auf GitHub"
    url: "https://github.com/paperless-ngx/paperless-ngx"
  - title: "Cloudflare Workers: Preise"
    url: "https://developers.cloudflare.com/workers/platform/pricing/"
---

## Was passt zu deinem Haushalt?

Mit Paperless-ngx behältst du die Dateien auf deiner Hardware, importierst Office-Dokumente und vergibst individuelle Rechte. Schublade passt zu einem Haushalt, der alle Dokumente teilt und den Betrieb der Infrastruktur Cloudflare überlässt.

## Von Paperless-ngx zu Schublade umziehen

1. Richte dein Archiv mit der [Anleitung auf GitHub](https://github.com/SzymonNastaly/schublade#deploy) ein.
2. Exportiere deine Originale mit dem Dokument-Exporter von Paperless-ngx. Mit der Option `--no-archive` bekommst du nur die Originaldateien, ohne die PDF/A-Kopien.
3. Lade die PDFs im [Browser](/de/web/) hoch oder wähle ihren Ordner in der [Mac-App](/de/mac/) aus. Schublade überspringt identische Dateien und vergibt neue Kategorien.
