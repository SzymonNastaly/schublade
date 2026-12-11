---
title: "Support"
description: "Hilfe zu den Schublade-Apps: was du brauchst, wie du dein Archiv verbindest, welches Token du ausstellst und wie du ohne die App scannst. Schreib uns."
updatedOn: 2026-11-24
---

Schreib an [schublade@szymonnastaly.com](mailto:schublade@szymonnastaly.com), wenn du Fragen, Probleme oder Ideen hast. Nenn dabei dein Gerät und die Version der App. Die Version steht ganz unten in den Einstellungen der App. Ein Problem kannst du auch auf [GitHub](https://github.com/SzymonNastaly/schublade/issues) melden.

## Was braucht Schublade?

Die Apps arbeiten mit einem Schublade-Archiv, das du selbst betreibst. Du richtest das Archiv einmal in deinem eigenen Cloudflare-Konto ein. Danach liest, ordnet und indexiert es jedes Dokument, das du ihm schickst. Die [Anleitung zur Einrichtung](https://github.com/SzymonNastaly/schublade#deploy) nennt die Schritte, und [Schublade im Browser](/de/web/) erklärt, was das Archiv kann. Die Apps haben kein eigenes Konto, und hinter ihnen steht kein Server ihres Entwicklers.

## Wie verbinde ich die iPhone-App?

1. Öffne dein Archiv im Browser und geh zu **Settings**.
2. Beschreib unter **API tokens** das Gerät, etwa „Schublade auf meinem iPhone“, und wähl **Issue app token**. Das Archiv zeigt das Token nur einmal, also kopier es gleich.
3. Öffne Schublade auf deinem iPhone. Gib unter **Connect Your Archive** die Adresse deines Archivs ein und füge das Token ein.

Die App prüft das Token bei deinem Archiv, bevor sie es speichert. Danach kopiert sie die Einträge deines Archivs aufs Telefon. So öffnet und durchsucht sie deine Bibliothek auch ohne Verbindung.

## Welches Token brauche ich?

Das Archiv stellt eine Art von Token aus, das App-Token. Die App sendet damit Dokumente und liest dein Archiv, das braucht sie, um deine Bibliothek zu zeigen. Stell für jedes Gerät ein eigenes aus, dann kannst du das Token eines Geräts widerrufen, das du nicht mehr nutzt. Ein Token, das nur Dokumente hinzufügt und früher für einen Scanner oder ein Skript ausgestellt wurde, funktioniert weiter. Lehnt das Archiv das Token der App ab, stell ein neues aus und trag es in der App unter **Settings**, **Replace Token** ein.

## Wie scanne ich, ohne die App zu öffnen?

- **Home-Bildschirm.** Halte das Schublade-Symbol gedrückt und wähl **Scan Document**.
- **Kontrollzentrum und Sperrbildschirm.** Füg das Steuerelement **Scan Document** hinzu.
- **Aktionstaste.** Wähl in der Einstellungen-App **Aktionstaste**, dann **Kurzbefehl**, dann **Scan Document**.
- **Siri.** Sag „Scan with Schublade“.

## Welche Dateien kann ich senden?

Schick PDFs bis 25 MB pro Datei aus Dateien oder über das Teilen-Menü von Mail, Safari und anderen Apps. Ab Version 1.1 erstellst du mit **More** und **Scan from Photos** ein PDF aus bis zu 20 Fotos. Prüfe jede Seite und tippe auf **Save PDF**. Die Originalfotos bleiben auf deinem iPhone.

## Warum erscheint ein neues Dokument nicht sofort?

Dein Archiv liest jedes Dokument, bevor es es ablegt. Bei einem PDF mit Textebene dauert das Sekunden, bei einem Scan länger. Die Suche findet das Dokument etwa ein bis zwei Minuten später, sobald das Archiv es indexiert hat. Kann das Archiv eine Datei nicht lesen, erscheint das Dokument im Browser unter **Failed documents**. Dort kannst du es erneut versuchen oder löschen.

## Wie lösche ich meine Daten?

Ein Dokument löschst du in deinem Archiv im Browser. Wenn du die App löschst, verschwinden ihre Kopie deines Archivs und ihr Token vom Telefon. Dein Archiv und alles darin gehören dir, also kannst nur du sie löschen. Details stehen in der [Datenschutzerklärung](/de/privacy/).
