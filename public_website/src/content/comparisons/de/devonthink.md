---
title: "Schublade und DEVONthink im Vergleich"
description: "Schublade oder DEVONthink für deinen Papierkram? Betrieb, Texterkennung, Ablage, E-Mail, iPhone- und Mac-Apps, Teilen im Haushalt und Preis im Vergleich."
competitor: "DEVONthink"
competitorUrl: "https://www.devontechnologies.com/apps/devonthink"
verifiedOn: 2026-11-24
summary: "DEVONthink speichert Dokumente auf deinem Mac. Mit Schublade nutzt ihr im Haushalt ein gemeinsames Archiv im Browser."
aspects:
  - aspect: "Wo es läuft"
    schublade: "Gemeinsames Archiv auf deinem Cloudflare-Konto, in jedem Browser erreichbar."
    competitor: "Eine Mac-App ab macOS Ventura. Die Server-Edition ergänzt eine Weboberfläche für andere Geräte."
  - aspect: "Automatische Einordnung"
    schublade: "Titel, Datum, Absender, Kategorie und Person werden automatisch ermittelt. Du kannst die Angaben korrigieren."
    competitor: "See Also und Classify schlagen in jeder Edition verwandte Dokumente und Gruppen vor. Pro ergänzt Tags und Zusammenfassungen durch ein generatives Modell."
  - aspect: "Teilen im Haushalt"
    schublade: "Alle angemeldeten Personen sehen sämtliche Dokumente des Haushalts."
    competitor: "Eine Lizenz gilt für zwei Macs. Die Server-Edition gibt anderen Zugriff im Browser, mit fein einstellbaren Rechten."
  - aspect: "Kosten"
    schublade: "Open Source. Du zahlst Cloudflare für den Tarif Workers Paid und den Verbrauch."
    competitor: "Einmalkauf mit einem Jahr Updates: Standard 99 USD, Pro 199 USD, Server 499 USD (Preisseite von DEVONthink, gelesen am 24.11.2026). Weitere Update-Jahre kosten extra."
  - aspect: "Wer es pflegt"
    schublade: "Cloudflare betreibt die Infrastruktur. Du installierst Updates."
    competitor: "Du installierst und aktualisierst die App auf jedem Mac. Die Synchronisierung läuft über einen Ort, den du wählst."
  - aspect: "Texterkennung"
    schublade: "Schublade liest die Textebene eines PDFs direkt. Bei Scans ohne Text kann die Mac-App die Seiten auf dem Gerät erkennen."
    competitor: "Scanner-Anbindung und Texterkennung gehören zu den Editionen Pro und Server."
  - aspect: "Suche"
    schublade: "Suche nach Stichwort oder Bedeutung über Sprachgrenzen hinweg. Filtere nach Absender, Kategorie oder Betrag."
    competitor: "Durchsucht deine Datenbanken auf dem Mac. Pro ergänzt eine unterstützte Suche mit einem generativen Modell."
  - aspect: "E-Mail-Eingang"
    schublade: "Leite Rechnungen weiter oder wähle PDF-Anhänge aus gespeicherten E-Mails aus. Auch ein reiner Mailtext kann zum PDF werden."
    competitor: "Archiviert Mails aus Apple Mail und Microsoft Outlook auf dem Mac oder importiert Postfachdateien. Nur in Pro und Server."
  - aspect: "iPhone und iPad"
    schublade: "iPhone-App mit Dokumentenscanner, Teilen-Menü für PDFs und Offline-Suche."
    competitor: "DEVONthink To Go für iPhone und iPad, mit Kamera-Scanner und Texterkennung. In Pro- und Server-Lizenzen enthalten."
  - aspect: "App für den Mac"
    schublade: "Native Mac-App mit Offline-Suche, Ordnerüberwachung und PDF-Import aus Mail."
    competitor: "Native Mac-App, heute verfügbar in Version 4.4.2."
  - aspect: "Wo die Daten liegen"
    schublade: "Dateien in R2 und Datensätze in D1 auf deinem Cloudflare-Konto."
    competitor: "Die Datenbanken bleiben auf deinem Mac. Sync-Daten in iCloud, Dropbox oder WebDAV lassen sich verschlüsseln."
  - aspect: "Zugriff für KI-Assistenten (MCP)"
    schublade: "Nur Lesezugriff, auf Wunsch begrenzt auf Metadaten, Personen, Kategorien, Absender oder Tags."
    competitor: "Seit Version 4.3 verbindet es sich mit KI-Apps, die MCP unterstützen, etwa Claude oder Codex. Pro arbeitet mit Online-Modellen und mit lokalen über Ollama oder LM Studio."
sources:
  - title: "DEVONthink: Produktseite"
    url: "https://www.devontechnologies.com/apps/devonthink"
  - title: "DEVONthink: Preise"
    url: "https://www.devontechnologies.com/apps/devonthink/pricing"
  - title: "DEVONthink: Editionen"
    url: "https://www.devontechnologies.com/apps/devonthink/editions"
  - title: "DEVONthink: Versionshinweise"
    url: "https://www.devontechnologies.com/apps/devonthink/releases"
  - title: "DEVONthink To Go"
    url: "https://www.devontechnologies.com/apps/devonthinktogo"
  - title: "DEVONtechnologies-Blog: Scan in DEVONthink To Go"
    url: "https://www.devontechnologies.com/blog/20260609-scan-in-devonthink-to-go"
  - title: "DEVONtechnologies-Blog: DEVONthink sync"
    url: "https://www.devontechnologies.com/blog/20220628-devonthink-sync"
  - title: "DEVONtechnologies-Community-Blog: Discovering DEVONthink 4, Handling Email"
    url: "https://discourse.devontechnologies.com/t/discovering-devonthink-4-handling-email/84726"
  - title: "DEVONthink-3.8.2-Hilfe: The File Menu"
    url: "https://download.devontechnologies.com/download/devonthink/3.8.2/DEVONthink.help/Contents/Resources/pgs/menus-file.html"
  - title: "Cloudflare Workers: Preise"
    url: "https://developers.cloudflare.com/workers/platform/pricing/"
---

## Was passt zu deinem Haushalt?

Für eine Forschungsbibliothek bietet DEVONthink Anmerkungen, intelligente Regeln und Skripte. Für gemeinsame Unterlagen ordnet Schublade jedes PDF nach Absender, Kategorie und Person ein. Du kannst auf dem Mac offline suchen und im Browser dasselbe Archiv öffnen.

## Von DEVONthink zu Schublade umziehen

1. Richte dein Archiv mit der [Anleitung auf GitHub](https://github.com/SzymonNastaly/schublade#deploy) ein.
2. Wähle in DEVONthink die Dokumente aus und nimm den Exportbefehl für Dateien und Ordner (**File > Export > Files and Folders**). DEVONthink schreibt sie im Originalformat und behält deine Gruppen als Finder-Ordner.
3. Lade die PDFs im [Browser](/de/web/) hoch oder wähle ihren Ordner in der [Mac-App](/de/mac/) aus. Schublade überspringt identische Dateien und vergibt neue Kategorien.
