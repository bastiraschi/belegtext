# Datenschutzerklärung – Belegtext

Stand: 8. Dezember 2026

## Kurzfassung

Belegtext verarbeitet keine personenbezogenen Daten außerhalb Ihres Browsers. Die Erweiterung erhebt, speichert und überträgt keine Daten – weder an uns noch an Dritte.

## Was die Erweiterung tut

Belegtext läuft ausschließlich in der Belegansicht von DATEV Unternehmen online (`duo-belege.apps.datev.de` und `duo-belegbildanzeige.apps.datev.de`). Dort liest sie lokal im Browser den Text der gerade angezeigten Belege – aus der Textebene des PDFs oder per Texterkennung aus dem Belegbild – und legt ihn als unsichtbare, markierbare Ebene über den Beleg.

- Die Verarbeitung findet vollständig im Arbeitsspeicher Ihres Browsers statt.
- Es werden keine Belegdaten, Texte oder Bilder gespeichert. Beim Schließen der Seite ist alles verworfen.
- Die Erweiterung baut keine Netzwerkverbindungen auf. Die Texterkennung (Tesseract.js) und das Sprachmodell sind in der Erweiterung enthalten. Sie läuft in einem unsichtbaren Dokument der Erweiterung (Offscreen-Dokument) auf Ihrem Rechner, das nur das Bild der gerade angezeigten Belegseite bekommt.
- Kopierter Text landet nur dann in der Zwischenablage, wenn Sie selbst markieren oder doppelklicken.
- Es gibt keine Analyse-, Tracking- oder Telemetriefunktionen.
- In den Belegdetails setzt Belegtext beim Öffnen einer Auswahlliste mit Suchfeld (etwa „Geschäftspartner“) den Cursor ins Suchfeld und ergänzt Pfeiltasten, Enter und Escape. Dabei werden keine Werte gelesen, gespeichert oder übertragen; ausgewählt wird nur, was Sie selbst mit Enter oder Mausklick wählen.

## Anleitung und Feedbackseite

Einmalig nach der Installation öffnet Belegtext die Anleitung `https://rasch.finance/belegtext/start/` in einem neuen Tab. Beim Entfernen der Erweiterung öffnet Ihr Browser die Feedbackseite `https://rasch.finance/belegtext/feedback/`. Über das Belegtext-Symbol in der Symbolleiste können Sie jederzeit Feedback geben: Ein Klick auf eine Kategorie („Etwas klappt nicht“, „Idee“, „Gefällt mir“) öffnet dieselbe Feedbackseite in einem neuen Tab. Das Popup selbst sendet nichts; Ihr Feedback wird erst übertragen, wenn Sie das Formular auf rasch.finance absenden. In der Adresse steht jeweils nur die Versionsnummer von Belegtext und gegebenenfalls die gewählte Kategorie; Daten aus DATEV Unternehmen online werden nie übergeben. Für diese Seiten gilt die [Datenschutzerklärung von rasch.finance](https://rasch.finance/datenschutz.html).

## Berechtigungen

Belegtext fordert eine Browser-Berechtigung an: „offscreen“. Damit läuft die lokale Texterkennung in einem unsichtbaren Dokument der Erweiterung statt in der DATEV-Seite; Chrome zeigt dafür keinen Hinweis an. Der Zugriff auf Webseiten ist technisch auf die oben genannten Adressen beschränkt; darauf weist Chrome bei der Installation hin („Kann Ihre Daten auf duo-belege.apps.datev.de und duo-belegbildanzeige.apps.datev.de lesen und ändern“). Die Erweiterung braucht diesen Zugriff, um den Textlayer über den angezeigten Beleg zu legen.

## Kontakt

rasch.finance – Anbieterangaben im [Impressum](https://rasch.finance/impressum.html)
E-Mail: belegtext@rasch.finance
Projekt: https://rasch.finance/belegtext/ · Quellcode: https://github.com/bastiraschi/belegtext

---

# Privacy Policy – Belegtext (English)

Belegtext does not collect, store or transmit any data. It runs only on `duo-belege.apps.datev.de` and `duo-belegbildanzeige.apps.datev.de`, reads the text of the document currently displayed (from the PDF text layer or via on-device OCR) entirely within the browser, and overlays it as a selectable layer. In the document details it moves the cursor into the search field of dropdown lists (e.g. business partner) and adds arrow keys, Enter and Escape there; it reads, stores and sends no values. No network requests are made; the OCR engine and language model are bundled and run in an offscreen document of the extension on the user's computer. No analytics or telemetry. The only browser permission is "offscreen" (for the local OCR worker); site access is limited to these two hosts, which Chrome shows as a notice at installation. Once after installation it opens a short guide at `https://rasch.finance/belegtext/start/`, and the browser opens a feedback page at `https://rasch.finance/belegtext/feedback/` when the extension is removed. The toolbar popup opens the same feedback page in a new tab when the user picks a category; the popup itself sends nothing. Only the version number and the chosen category are passed in the address. The privacy policy of rasch.finance applies to these pages.

Contact: rasch.finance (legal notice: https://rasch.finance/impressum.html) · belegtext@rasch.finance
