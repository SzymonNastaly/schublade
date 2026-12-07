---
title: "E-Mail-Rechnungen privat archivieren: einfach weiterleiten"
description: "Stromabrechnung, Versicherungsschreiben und Bestellbestätigung kommen per Mail. So holst du sie aus dem Postfach in ein durchsuchbares Haushaltsarchiv."
publishedOn: 2026-12-07
translationKey: email-forwarding
tags: ["E-Mail", "papierlos"]
---

Ein großer Teil der Unterlagen eines Haushalts kommt gar nicht mehr auf Papier. Die Stadtwerke schicken die Jahresabrechnung als PDF. Die Versicherung mailt die neue Police. Der Onlineshop schickt eine Rechnung, die Abrechnungsstelle des Zahnarztes die nächste. Alles landet im Postfach, zwischen Newslettern und Mails von Freunden.

Als Archiv taugt das Postfach wenig. Die Suche nach "Rechnung" findet tausend Nachrichten. Anhänge verstecken sich hinter Betreffzeilen, an die sich niemand erinnert. Wechselst du den Mail-Anbieter oder läuft das Postfach voll, ziehen die Unterlagen mit um oder gehen verloren. Und die Briefe, die auf Papier kamen, liegen ganz woanders.

Hier vergleichen wir drei Wege, Unterlagen aus dem Postfach zu holen. Danach zeigen wir, wie das Weiterleiten mit Schublade funktioniert und wo es an Grenzen stößt.

## Drei Wege für Unterlagen aus dem Postfach

**Ein Ordner oder Label im Postfach.** Ein Filter verschiebt Mails bekannter Absender in einen Ordner "Rechnungen". Das kostet nichts und ist in fünf Minuten eingerichtet. Die Unterlagen bleiben aber im Postfach, getrennt von den gescannten Briefen, und der Filter erwischt nur Absender, die du eingetragen hast.

**PDFs in einem Ordner speichern.** Du lädst jeden Anhang in einen Cloud-Ordner oder einen Ordner auf deinem Rechner. Die Scans der Papierpost können in denselben Ordner. Irgendwer muss die Dateien aber benennen, sonst sammeln sich dort `invoice.pdf`, `invoice(1).pdf` und `Rechnung_83420.pdf`.

**An die Adresse eines Archivs weiterleiten.** Ein Dokumentenarchiv bekommt eine eigene E-Mail-Adresse. Du leitest eine Mail dorthin weiter, und das Archiv speichert den Anhang, liest ihn und legt ihn neben deine gescannten Briefe. Das ist am aufwendigsten einzurichten und macht pro Mail am wenigsten Arbeit.

Um diesen dritten Weg geht es im Rest des Artikels.

## Eine Adresse für Schublade einrichten

Schublade empfängt Mails über Cloudflare Email Routing, im selben Cloudflare-Konto, in dem auch das Archiv läuft. Du gibst dem Einrichtungsskript eine Adresse mit:

```
pnpm run provision -- --email-address dokumente@example.com
```

Die Domain muss in deinem Cloudflare-Konto liegen. Email Routing schreibt die MX- und SPF-Einträge der Domain um. Nimm deshalb eine Domain oder Subdomain, über die sonst keine Mails laufen. Hat die Domain schon MX-Einträge, die nicht von Email Routing stammen, bricht das Skript ab und nennt sie, statt sie zu ersetzen.

An die Adresse schreiben dürfen nur die Personen, die sich auch am Archiv anmelden dürfen. Das Skript nimmt für beides dieselbe Liste von Adressen.

## Was mit einer weitergeleiteten Mail passiert

Bevor Schublade etwas speichert, prüft es die Mail:

1. Der Empfänger muss die Adresse des Archivs sein, und die Mail darf höchstens 25 MiB groß sein.
2. Der Absender muss eine der freigegebenen Adressen sein.
3. Cloudflares eigene Prüfung muss für die Domain des Absenders `dmarc=pass` melden, und die eine Adresse in der From-Zeile muss die des Absenders sein.
4. Die Mail braucht eine Message-ID.

Fällt eine Mail durch, lehnt Schublade sie ab, und dein Mail-Anbieter schickt dir eine Rückmeldung mit dem Grund. Ein gefälschter Absender bekommt denselben Grund wie ein unbekannter. So kann niemand ausprobieren, welche Adressen freigegeben sind.

Nach der Prüfung schaut Schublade auf die Anhänge.

- **PDF-, JPEG-, PNG- und WebP-Anhänge** werden jeweils ein Dokument, bis zu 25 MB pro Datei. Eine Mail mit mehr als 20 Anhängen wird als Ganzes abgelehnt, verteile einen großen Stapel also auf mehrere Mails.
- **Kleine eingebettete Bilder** wie Logos in der Signatur überspringt Schublade. Ein Bild unter 15 KB zählt nur, wenn die Mail es ausdrücklich als Anhang kennzeichnet.
- **Andere Dateien** wie Word-Dokumente überspringt Schublade ebenfalls.
- **Eine Mail ohne brauchbaren Anhang** druckt Schublade als PDF, mit Betreff, Absender und Datum oben auf der Seite. So wird auch eine Bestellbestätigung oder eine Buchung, die es nur als Mailtext gibt, zum Dokument.

Danach durchläuft jedes Dokument dieselben Schritte wie ein Upload. Schublade liest den Text, gibt dem Dokument einen Titel, ein Datum, einen Absender, eine Kategorie und das Haushaltsmitglied, um das es geht, und nimmt es in den Suchindex auf. Die Modelle lesen dabei auch die Mail, mit der das Dokument kam: Absender, Betreff und bis zu 4.000 Zeichen Text.

## Von Hand weiterleiten oder die Regel testen

Ob das Weiterleiten klappt, entscheidet die From-Zeile.

Tippst du in deiner Mail-App auf Weiterleiten, ist die neue Mail von dir. In der From-Zeile steht deine Adresse, dein Anbieter signiert die Mail, und DMARC besteht. Das funktioniert.

Eine Regel, die Mails automatisch umleitet, lässt oft den ursprünglichen Absender in der From-Zeile stehen, etwa die Stadtwerke. Solche Mails lehnt Schublade ab, weil die From-Zeile keinen freigegebenen Absender nennt. Was eine automatische Regel genau tut, hängt vom Anbieter ab. Richte die Regel also ein, schick dir eine Testrechnung und schau, ob eine Rückmeldung kommt.

Schreibst du von einer eigenen Domain statt von einem großen Anbieter, braucht die Domain einen DMARC-Eintrag. Ohne ihn meldet die Prüfung kein "pass", und Schublade lehnt die Mail ab.

## Doppelt weitergeleitet schadet nicht

Mails werden doppelt weitergeleitet. Zwei Leute im Haushalt schicken dieselbe Rechnung, oder du hast vergessen, dass du sie schon geschickt hast.

Schublade erkennt jede Datei am SHA-256 ihrer Bytes. Liegen die Bytes eines Anhangs schon im Archiv, entsteht durch die zweite Mail kein neues Dokument. Stellt das Mailsystem eine Nachricht zweimal zu, führt die Message-ID beide Zustellungen zu denselben Dokumenten. Wie das genau funktioniert, steht in [Eine Datei, ein Dokument](/de/blog/eine-datei-ein-dokument/).

## Wo das Weiterleiten an Grenzen stößt

- **Ein gescanntes PDF.** Den Text eines PDF-Anhangs liest Schublade aus seiner Textebene. Ein PDF vom Scanner ohne Textebene scheitert mit der Meldung "No text could be read from this document." Schick so eine Datei aus der [iPhone-App](/de/iphone/) oder der [Mac-App](/de/mac/), die Scans direkt auf dem Gerät lesen. Ein Foto als Anhang klappt, denn Bilder liest Schublade mit einem Bildmodell.
- **Rechnungen, die im Portal bleiben.** Viele Banken und Mobilfunkanbieter schicken nur den Hinweis, dass ein neuer Kontoauszug oder eine neue Rechnung im Kundenportal liegt. Leitest du den Hinweis weiter, archivierst du den Hinweis. Lad das PDF aus dem Portal herunter und dann hoch, oder lass die Mac-App deinen Downloads-Ordner einsammeln.
- **Die Suche braucht ein paar Minuten.** AI Search nimmt ein Dokument erst nach dem Archivieren in den Index auf. Auf der Entwicklungsinstanz von Schublade dauerte das 73 bis 145 Sekunden, als 12 Uploads gleichzeitig kamen. In der Liste steht das Dokument sofort.

## Eine Routine für ein leeres Postfach

1. Kommt eine Rechnung oder ein Vertrag per Mail, leite die Mail sofort an die Adresse des Archivs weiter.
2. Lösch die Mail oder lass sie im Postfach liegen. Das Archiv hat den Anhang.
3. PDFs aus Portalen lädst du an deinem wöchentlichen Termin herunter und lädst sie zusammen mit den gescannten Briefen hoch.
4. Am selben Termin schaust du unter Failed documents nach.

Den Wochentermin und die Papierseite beschreibt [Papierloser Haushalt mit einer Routine, die hält](/de/blog/papierloser-haushalt/). Nutzt du Paperless-ngx, das Mails stattdessen aus eingerichteten Postfächern abholt, stellt der [Vergleich mit Paperless-ngx](/de/compare/paperless-ngx/) beide Ansätze nebeneinander.
