---
title: "Schublade vorgestellt, dein selbst gehostetes Dokumentenarchiv"
description: "Schublade legt Rechnungen, Belege und Briefe deines Haushalts in deinem eigenen Cloudflare-Konto ab. Was es kann, für wen es passt und was es kostet."
publishedOn: 2026-11-20
updatedOn: 2026-12-12
translationKey: introducing-schublade
tags: ["Ankündigung", "Selbst hosten"]
---

In vielen Haushalten gibt es eine Schublade für die Post. Scanne einen Brief oder leite eine PDF-Rechnung weiter. Schublade legt sie auf deinem Cloudflare-Konto ab und macht sie für deinen Haushalt durchsuchbar.

Hier erfährst du, was Schublade heute kann, auf welchen drei Wegen du es nutzt, für wen es gedacht ist und was der Betrieb kostet.

## Was mit einem Dokument passiert

Jedes Dokument durchläuft dieselben Schritte, egal wie es ankommt.

1. Schublade speichert die Originaldatei in R2, dem Objektspeicher von Cloudflare, in deinem Konto.
2. Schublade nutzt die Textebene des PDFs. Bei Scans kann die Mac-App den Text auf dem Gerät erkennen.
3. Ein Sprachmodell auf Workers AI ordnet das Dokument ein. Es schreibt einen Titel und bestimmt Datum, Absender, Kategorie und das Haushaltsmitglied, um das es geht. Außerdem liest es Felder wie Beträge und IBANs aus.
4. Der Text kommt in einen AI-Search-Index, der Stichwortsuche und semantische Suche verbindet. Du kannst auf Deutsch suchen und einen englischen Brief finden.

Zu den Standardkategorien gehören Rechnungen, Bildung, Beruf und Reisen. Für vorhandene Dokumente kannst du [auf dem Mac](/de/mac/) neue Vorschläge prüfen.

Kann Schublade eine Datei nicht öffnen oder eine Seite nicht lesen, landet das Dokument unter Failed documents. Dort startest du es neu oder löschst es.

## Vier Wege ins Archiv

Lade bis zu 20 PDFs auf einmal hoch, höchstens 25 MB pro Datei und 50 MB insgesamt.

- **Im Browser.** Wähle PDFs oder einzelne Anhänge einer gespeicherten E-Mail aus.
- **Per E-Mail.** Leite eine Nachricht von einer freigegebenen Adresse an die Adresse weiter, die du eingerichtet hast. Schublade archiviert die Anhänge. Eine Mail ohne Anhang druckt es als PDF und archiviert sie so. Wie das im Einzelnen läuft, steht in [E-Mail-Rechnungen privat archivieren](/de/blog/rechnungen-aus-e-mails-archivieren/).
- **Mit Scanner, Skript oder Kurzbefehl.** Erstelle unter Settings ein Token, mit dem das Programm die Dateien ans Archiv schickt.
- **Aus einem Ordner auf dem Mac.** Die Mac-App beobachtet Ordner, die du auswählst, und schickt nur die Dateien, die dem Archiv noch fehlen.

Schublade führt zu jeder Datei genau ein Dokument. Schickst du dieselben Bytes zweimal, auf welchem Weg auch immer, antwortet der zweite Upload mit dem Dokument, das sie schon enthält. Wie das funktioniert, steht in [Eine Datei, ein Dokument](/de/blog/eine-datei-ein-dokument/).

## Drei Apps

### Die Web-App

Die [Web-App](/de/web/) gibt es jetzt. Du richtest sie mit einem Befehl in deinem eigenen Cloudflare-Konto ein, und sie ist das vollständige Archiv. Sie listet Dokumente und filtert nach Absender, Kategorie, Person und Schlagwort. Sie sucht, zeigt das Original neben dem erkannten Text und den Details und lässt dich diese Details korrigieren. Fehlgeschlagene Dokumente startest du dort neu, Absender und Kategorien benennst du um oder führst sie zusammen, und Tokens stellst du dort aus. Offene Browserfenster zeigen ein neues Dokument, sobald es da ist.

### Die iPhone-App

Die kostenlose [iPhone-App](/de/iphone/) scannt einen ganzen Brief als ein PDF. Über das Teilen-Menü kannst du auch PDFs aus Mail, Dateien oder Safari senden.

Die App hält eine Kopie der Archivdaten auf dem iPhone. Du blätterst, suchst und liest darin, auch offline.

### Die Mac-App

Die [Mac-App](/de/mac/) beobachtet Ordner wie Downloads. Vor dem Senden vorhandener PDFs fragt sie nach, neue sammelt sie automatisch ein. Ziehe eine Nachricht aus Mail in die App, um einzelne PDF-Anhänge auszuwählen.

Ab Archiv 5 kannst du auf dem Mac mehrere Dokumente auswählen und ihre Kategorien gemeinsam prüfen. Mit den passenden Token-Rechten kannst du eine Auswahl auch löschen.

## Für wen Schublade gedacht ist

Schublade passt zu einem Haushalt, der seinen Papierkram an einem Ort und durchsuchbar haben will und bereit ist, ihn im eigenen Cloudflare-Konto zu betreiben. Eine Installation gehört zu einem Haushalt. Wer sich anmelden kann, sieht alle Dokumente. Die Anmeldung läuft über Cloudflare Access, und der Worker lehnt jede Browseranfrage ohne gültige Anmeldung ab.

Es passt zu dir, wenn du Kontoauszüge und Arztbriefe nicht bei einem fremden Dokumentendienst ablegen willst. Dateien, Datenbank, Suchindex und Modellaufrufe bleiben in deinem Konto. Einen API-Schlüssel eines anderen KI-Anbieters brauchst du nicht.

Es passt nicht zu einem Team, das innerhalb eines Archivs getrennte Rechte pro Person braucht. Es passt auch nicht, wenn du eine App installieren und dann vergessen willst. Jemand im Haushalt muss Schublade einrichten und das Cloudflare-Konto pflegen.

Du kannst auch einen KI-Assistenten wie Claude anbinden. Trag die `/mcp`-Adresse deines Archivs als Connector ein. Auf einer Zustimmungsseite gibst du das ganze Archiv frei oder nur ausgewählte Kategorien, Absender und Schlagwörter. Der Assistent bekommt vier Werkzeuge, mit denen er Dokumente sucht, auflistet und liest, aber nichts ändert. Wie das Schritt für Schritt geht, steht in [Claude mit deinen Dokumenten verbinden, ohne alles freizugeben](/de/blog/claude-mit-deinen-dokumenten-verbinden/).

## Was es kostet

Du brauchst ein Cloudflare-Konto mit dem [Tarif Workers Paid](https://developers.cloudflare.com/workers/platform/pricing/). Die Gesamtkosten hängen von der Nutzung ab, etwa für Einordnung, Speicher und Suche.

## Wo du anfängst

Folge der [Anleitung auf GitHub](https://github.com/SzymonNastaly/schublade#deploy) oder lies mehr über [das Archiv im eigenen Konto](/de/blog/dokumentenarchiv-im-eigenen-konto/).
