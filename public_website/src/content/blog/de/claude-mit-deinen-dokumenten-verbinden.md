---
title: "Claude mit deinen Dokumenten verbinden, ohne alles freizugeben"
description: "So lässt du Claude über MCP deine Briefe, Rechnungen und Belege durchsuchen, aber nur die Kategorien, Absender und Schlagwörter, die du freigibst."
publishedOn: 2026-11-30
translationKey: claude-connector
tags: ["KI-Assistenten", "Datenschutz"]
---

In den Unterlagen eines Haushalts stecken die Antworten auf viele kleine Fragen. Wann verlängert sich die Kfz-Versicherung? Was hat der Strom dieses Jahr gekostet? Auf welche IBAN will der Vermieter die Kaution? Ein Assistent wie Claude kann das beantworten, wenn er die Dokumente lesen darf. Die eigentliche Frage ist, wie viel vom Archiv er lesen darf.

Hier steht, wie du Claude mit einem Schublade-Archiv verbindest, wie du einschränkst, was Claude liest, und was dabei dein Cloudflare-Konto verlässt.

## So funktioniert die Verbindung

Claude spricht mit anderen Diensten über das Model Context Protocol, kurz MCP. Ein MCP-Server bietet Werkzeuge an, und Claude ruft sie während eines Gesprächs auf. Einen Dienst, der nicht in Claudes Verzeichnis steht, trägst du als benutzerdefinierten Connector mit seiner Adresse ein.

Jedes Schublade-Archiv bringt einen MCP-Server mit, unter `/mcp` auf der Adresse des Archivs. Er läuft im selben Cloudflare Worker wie der Rest des Archivs. Du installierst nichts zusätzlich.

## Was Claude in deinem Archiv tun kann

Der Server gibt Claude vier Werkzeuge. Alle vier lesen nur.

| Werkzeug              | Was es tut |
| --------------------- | ---------- |
| `search_documents`    | Sucht nach Bedeutung und nach genauen Wörtern wie einer IBAN oder einer Rechnungsnummer, in jeder Sprache. Liefert höchstens 20 Dokumente, jedes mit der Textstelle, die am besten passt. |
| `list_documents`      | Listet Dokumente auf, das neueste Dokumentdatum zuerst, 50 pro Seite. Filtert nach Person, Absender, Kategorie, Schlagwort, einem Zeitraum und einer Spanne von Beträgen. |
| `read_document`       | Liefert die Angaben zu einem Dokument und den ganzen Text, den das Archiv daraus gelesen hat, als Markdown. |
| `list_filter_options` | Listet Personen, Absender, Kategorien und Schlagwörter mit der Zahl ihrer Dokumente. |

Zu jedem Dokument bekommt Claude Titel, Datum, Absender, Kategorie, Person, Schlagwörter und die Felder, die das Archiv ausgelesen hat, etwa Betrag, Fälligkeit, IBAN, Versicherungsnummer, Verlängerungsdatum und Kündigungsfrist. Dazu kommt ein Link auf die Seite des Dokuments in deinem Archiv. Wer ihn öffnet, muss sich wie gewohnt anmelden.

Kein Werkzeug lädt etwas hoch, ändert oder löscht etwas. Die Originaldatei bekommt Claude nie zu sehen, nur den gelesenen Text und die Angaben.

## Was du brauchst

Du brauchst ein eingerichtetes Schublade-Archiv. Claude verbindet sich aus Anthropics Cloud und nicht von deinem Rechner aus. Das Archiv muss also aus dem Internet über HTTPS auf Port 443 erreichbar sein, und eine Schublade-Installation ist das bereits. Das Einrichtungsskript lässt `/mcp` und die OAuth-Pfade der Verbindung an Cloudflare Access vorbei. Alles andere, auch die Zustimmungsseite, bleibt hinter der Anmeldung deines Haushalts.

Außerdem brauchst du ein Claude-Konto. Laut [Anthropics Hilfeartikel zu benutzerdefinierten Connectoren](https://support.claude.com/de/articles/11175166) erlaubt der kostenlose Plan einen benutzerdefinierten Connector. In den Plänen Team und Enterprise fügt ein Owner den Connector für die Organisation hinzu.

## Schritt 1: den Connector in Claude eintragen

1. Öffne in Claude **Anpassen > Connectoren**.
2. Wähle **+ Hinzufügen** und dann **Benutzerdefinierten Connector hinzufügen**.
3. Gib einen Namen ein, etwa `Schublade`, und die Adresse `https://<dein Archiv>/mcp`. Wähle **Weiter**.
4. Fragt Claude, welcher OAuth-Client verwendet werden soll, wähle **Automatisch registrieren**. Schublade nimmt Clients an, die sich selbst registrieren.
5. Wähle **Hinzufügen** und dann **Verbinden**.

## Schritt 2: festlegen, was Claude lesen darf

Nach **Verbinden** öffnet Claude die Zustimmungsseite deines Archivs. Sie liegt hinter Cloudflare Access, du meldest dich also zuerst an, wie bei der Web-App. Die Seite nennt den Client, fragt, ob er dein Archiv lesen darf, und nennt den Host, an den der Zugang geht. Prüf, dass dort claude.ai steht. Seinen Namen hat sich der Client bei der Registrierung selbst gegeben, und die Seite sagt dir, dass Schublade ihn nicht prüfen kann.

Dann wählst du zwischen zwei Antworten. Die Seite ist englisch, deshalb stehen die Beschriftungen hier im Original.

- **Every archived document.** Claude liest das ganze Archiv.
- **Only the documents I select.** Es erscheinen vier Listen, jeder Eintrag mit der Zahl seiner Dokumente.

Die vier Listen sind:

- Only these categories, also nur diese Kategorien
- Only these senders, also nur diese Absender
- Only documents with one of these tags, also nur Dokumente mit einem dieser Schlagwörter
- Never documents with one of these tags, also nie Dokumente mit einem dieser Schlagwörter

Ein Dokument muss zu jeder Liste passen, die du benutzt. Innerhalb einer Liste reicht ein Treffer. Zwei Beispiele:

- Für die Steuererklärung wählst du die Kategorien Tax Notice, Invoice und Receipt, also Steuerbescheid, Rechnung und Beleg. Sonst sieht Claude nichts, keine Verträge und keine Arztbriefe.
- Für Fragen zu Versicherungen wählst du die Kategorien Insurance und Contract und schließt ein Schlagwort wie `privat` aus, das du an Dokumente hängst, die sonst niemand lesen soll.

Schlagwörter vergibst nur du. Das Modell von Schublade setzt nie eines, ein Mitglied des Haushalts fügt sie im Archiv hinzu. Deshalb hältst du mit einem ausgeschlossenen Schlagwort einzelne Dokumente zuverlässig zurück.

Wähle **Allow**, und Claude ist verbunden.

## Schritt 3: fragen

Öffne in einem Chat die Schaltfläche **+**, wähle **Connectoren** und schalte Schublade ein. Dann fragst du ganz normal, etwa: "Wann verlängert sich unsere Hausratversicherung, und welche Kündigungsfrist gilt?" Welche Werkzeuge Claude aufruft, entscheidet Claude selbst. Meist sucht Claude, liest das passende Dokument und antwortet mit Verlängerungsdatum und Kündigungsfrist, dazu mit dem Link auf das Dokument.

Bevor Claude ein Werkzeug aufruft, fragt Claude nach. Die Werkzeuge lesen nur, mit **Immer zulassen** riskierst du also nichts am Archiv. Claude liest dann aber Dokumente, ohne jedes Mal zu fragen.

Ein Dokument, das gerade erst archiviert wurde, ist vielleicht noch nicht durchsuchbar. AI Search nimmt es nach dem Archivieren in den Index auf, und auf der Entwicklungsinstanz von Schublade dauerte das 73 bis 145 Sekunden, als 12 Uploads gleichzeitig kamen. Die Liste zeigt es sofort, frag Claude also nach den neuesten Dokumenten.

## Was dein Cloudflare-Konto verlässt

Schublade selbst schickt deine Dokumente an keinen Dienst außerhalb deines Cloudflare-Kontos. Warum das so gebaut ist, steht in [Warum dein Dokumentenarchiv in deinem eigenen Konto laufen sollte](/de/blog/dokumentenarchiv-im-eigenen-konto/). Ein Connector ist die eine Stelle, an der du dich entscheidest, einen Teil davon woanders hinzuschicken.

Alles, was ein Werkzeug zurückgibt, wird Teil deines Gesprächs mit Claude bei Anthropic. Dazu gehören Titel, Absender, Felder, passende Textstellen und bei `read_document` der ganze Text eines Dokuments. Was mit diesem Gespräch geschieht, regeln Anthropics Bedingungen für deinen Plan, nicht Schublade. Genau dafür gibt es die Zustimmungsseite. Gib den Teil des Archivs frei, den eine Aufgabe braucht, und nicht mehr.

## Ein Dokument kann Anweisungen enthalten

Briefe und Mails schreiben andere Leute, und der Text eines Dokuments wird zu Text in deinem Gespräch. Ein Dokument könnte Sätze enthalten, die sich an einen Assistenten richten statt an dich. Die Werkzeuge von Schublade lesen nur, solcher Text kann das Archiv also nicht ändern. Er könnte aber versuchen zu steuern, was Claude mit anderen Connectoren im selben Chat tut, etwa mit deinem Postfach. Schalte in einem Chat nur die Connectoren ein, die er braucht.

## Prüfen und trennen

Unter **Settings > Connected clients** listet das Archiv jeden verbundenen Client. Jede Zeile zeigt, was der Client lesen darf, etwa "Categories: Invoice, Receipt. Excluding tags: privat", wann er verbunden wurde und wann die Verbindung abläuft. Eine Verbindung läuft 30 Tage nach deiner Zustimmung ab, danach musst du Claude erneut zulassen.

**Disconnect** trennt eine Verbindung sofort. Schublade prüft die Verbindung bei jeder Anfrage in seiner eigenen Datenbank, und schon Claudes nächste Anfrage wird abgelehnt. Willst du ändern, was Claude lesen darf, verbindest du es noch einmal und wählst neue Listen. Die neue Antwort ersetzt die alte.

Benennst du einen Absender oder eine Kategorie um, bleibt die Verbindung bestehen, denn die Listen halten die Kennungen der Einträge und nicht ihre Namen. Wird ein Schlagwort, das eine Verbindung ausschließt, zusammengeführt oder gelöscht, lehnt Schublade diese Verbindung ab, bis du sie neu zulässt. So liest sie nie mehr, als du erlaubt hast.

In Claude entfernst du den Connector unter **Anpassen > Connectoren** mit **Entfernen**. Damit ist er auf Claudes Seite weg. **Disconnect** unter Settings ist der Schalter, den dein Archiv in der Hand hat.

## Andere Assistenten

Claude ist hier nur das Beispiel. Jeder andere MCP-Client, der sich per OAuth mit einem entfernten Server verbindet, landet auf derselben Zustimmungsseite und bekommt dieselben vier Werkzeuge.

Hast du noch kein Archiv, erklärt [Schublade vorgestellt](/de/blog/schublade-vorgestellt/), was Schublade kann, und die Seite zur [Web-App](/de/web/), wie du es einrichtest. Nutzt du Paperless-ngx, zeigt der [Vergleich mit Paperless-ngx](/de/compare/paperless-ngx/), wie sich dessen MCP-Server aus der Community vom eingebauten Server in Schublade unterscheiden.
