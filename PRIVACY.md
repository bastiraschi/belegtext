# Datenschutzerklärung – Belegtext

Stand: 25. Dezember 2026

## Kurzfassung

Belegdaten verlassen Ihren Browser nicht: Belegtext überträgt sie weder an uns noch an Dritte und speichert sie nicht. Belegtext fragt nach der Installation, ob es Fehler automatisch an rasch.finance melden darf; ohne Ihr Ja wird nichts gesendet, und Inhalte aus Belegen sind nie enthalten. Lokal in Ihrem Browser gespeichert werden Ihre Einstellungen, gemerkte Drehungen (als Prüfsumme der Seite, ohne Inhalt), die KOST1/KOST2-Listen, die Sie selbst in den Optionen eintragen, sowie Ihre Antwort und die technischen Angaben zu aufgetretenen Fehlern.

## Was die Erweiterung tut

Belegtext läuft ausschließlich in der Belegansicht von DATEV Unternehmen online (`duo-belege.apps.datev.de` und `duo-belegbildanzeige.apps.datev.de`). Dort liest sie lokal im Browser den Text der gerade angezeigten Belege – aus der Textebene des PDFs oder per Texterkennung aus dem Belegbild – und legt ihn als unsichtbare, markierbare Ebene über den Beleg.

- Die Verarbeitung findet vollständig im Arbeitsspeicher Ihres Browsers statt.
- Es werden keine Belegdaten, Texte oder Bilder gespeichert. Beim Schließen der Seite ist alles verworfen. Das gilt auch für die Suche im Beleg: Suchbegriffe werden weder gespeichert noch übertragen.
- Drehen Sie einen Beleg, merkt sich Belegtext das lokal in Ihrem Browser (`chrome.storage.local`), damit er sich beim nächsten Mal wieder so öffnet. Gespeichert werden nur eine Prüfsumme der gedrehten Seite (SHA-256, gekürzt), ihre Seitenzahl und der Winkel. Aus der Prüfsumme lässt sich der Beleg nicht wiederherstellen; Name, Nummer, Mandant und Zeitpunkt stehen nicht dabei. Zurückgedrehte Belege werden vergessen, es bleiben höchstens die letzten 2.000. In den Optionen können Sie die Funktion abschalten und alle gemerkten Drehungen löschen.
- Außerdem merkt sich Belegtext lokal den zuletzt gewählten Zoom und Ihre Schalter für Drehung, Zoom und Tastenkürzel.
- Netzwerkverbindungen baut die Erweiterung nur für Fehlerberichte auf, wenn Sie dem zugestimmt haben (siehe unten). Die Texterkennung (Tesseract.js) und das Sprachmodell sind in der Erweiterung enthalten. Sie läuft in einem unsichtbaren Dokument der Erweiterung (Offscreen-Dokument) auf Ihrem Rechner, das nur das Bild der gerade angezeigten Belegseite bekommt.
- Kopierter Text landet nur dann in der Zwischenablage, wenn Sie selbst markieren oder doppelklicken.
- Es gibt keine Analyse- oder Trackingfunktionen: Belegtext zählt und meldet nicht, ob oder wie Sie es nutzen.
- In den Belegdetails setzt Belegtext beim Öffnen einer Auswahlliste mit Suchfeld (etwa „Geschäftspartner“) den Cursor ins Suchfeld und ergänzt Pfeiltasten, Enter und Escape. Dabei werden keine Werte gelesen, gespeichert oder übertragen; ausgewählt wird nur, was Sie selbst mit Enter oder Mausklick wählen.
- Haben Sie in den Optionen eine Liste für KOST1 oder KOST2 hinterlegt, zeigt Belegtext am jeweiligen Feld des Erfassungsformulars eine Auswahl und trägt den gewählten Wert ins Feld ein. Die Listen liegen im lokalen Speicher der Erweiterung in Ihrem Browser (`chrome.storage.local`); sie werden nicht synchronisiert und nicht übertragen. Aus DATEV liest Belegtext dafür nur den aktuellen Inhalt dieser beiden Felder, um Werte außerhalb Ihrer Liste zu markieren und Speichern zu verhindern, solange so ein Wert eingetragen ist.

## Fehlerberichte (nur mit Ihrer Einwilligung)

Nach der Installation öffnet sich einmal eine Seite der Erweiterung und fragt, ob Belegtext Fehler automatisch melden darf. Haben Sie dort nicht geantwortet oder Belegtext schon vorher genutzt, öffnet sich beim ersten Fehler einmal das Popup am Symbol mit derselben Frage und zeigt, was genau gesendet würde. Bis zu Ihrer Antwort bleibt ein Fehler lokal in Ihrem Browser (`chrome.storage.local`); bei „Nein“ wird er gelöscht und kein weiterer aufgezeichnet.

Bei „Ja“ sendet Belegtext je Fehler an `https://rasch.finance/api/fehlerbericht`:

- einen Fehlercode aus einer festen Liste (z. B. „texterkennung“)
- die Stelle im Programmcode von Belegtext (z. B. „src/ocr.js:47“)
- die Belegansicht (neu oder bisher)
- die Version von Belegtext sowie Name und Hauptversion des Browsers (z. B. „Chrome 143“)

Nicht enthalten sind Fehlertexte, Adressen aufgerufener Seiten, Inhalte aus Belegen, Mandantendaten und Kennungen Ihres Geräts. Derselbe Fehler wird höchstens einmal am Tag gesendet. Ihre IP-Adresse ist für die Übertragung technisch nötig; unser Webserver speichert sie bei Fehlerberichten nicht, und in den Bericht kommt sie nicht. Die Verbindung läuft wie bei der gesamten Website rasch.finance über das Netzwerk von Cloudflare (USA). Der Bericht erreicht uns als E-Mail, dient nur dazu, Fehler in Belegtext zu beheben, und wird gelöscht, sobald der Fehler behoben oder geklärt ist. Rechtsgrundlage ist Ihre Einwilligung (Art. 6 Abs. 1 lit. a DSGVO, § 25 Abs. 1 TDDDG). Sie ist freiwillig; widerrufen können Sie sie jederzeit im Popup über „Fehler automatisch an rasch.finance melden“. Einzelheiten zum Server stehen in der [Datenschutzerklärung von rasch.finance](https://rasch.finance/datenschutz.html#fehlerberichte).

## Anleitung und Feedbackseite

Die Seite nach der Installation gehört zur Erweiterung und baut keine Verbindung auf. Nach Ihrer Antwort oder über den Link „Ohne Antwort weiter zur Anleitung“ öffnet sie im selben Tab die Anleitung `https://rasch.finance/belegtext/start/`. Beim Entfernen der Erweiterung öffnet Ihr Browser die Feedbackseite `https://rasch.finance/belegtext/feedback/`. Über das Belegtext-Symbol in der Symbolleiste können Sie jederzeit Feedback geben: Ein Klick auf eine Kategorie („Etwas klappt nicht“, „Idee“, „Gefällt mir“) öffnet dieselbe Feedbackseite in einem neuen Tab. Ihr Feedback wird erst übertragen, wenn Sie das Formular auf rasch.finance absenden. In der Adresse steht jeweils nur die Versionsnummer von Belegtext und gegebenenfalls die gewählte Kategorie; Daten aus DATEV Unternehmen online werden nie übergeben. Für diese Seiten gilt die [Datenschutzerklärung von rasch.finance](https://rasch.finance/datenschutz.html).

## Berechtigungen

Belegtext fordert drei Browser-Berechtigungen an, für die Chrome keinen Hinweis anzeigt: „offscreen“ (die lokale Texterkennung läuft in einem unsichtbaren Dokument der Erweiterung statt in der DATEV-Seite), „storage“ (Ihre Einstellungen, gemerkte Drehungen, KOST1/KOST2-Listen, Ihre Antwort zu Fehlerberichten und die technischen Angaben dazu lokal speichern) und „scripting“ (die KOST-Auswahl und die Tastenkürzel in das Erfassungsformular der bisherigen Belegansicht einbinden, nachdem Sie dem zugestimmt haben). Der Zugriff auf Webseiten ist technisch auf die oben genannten Adressen beschränkt; darauf weist Chrome bei der Installation hin („Kann Ihre Daten auf duo-belege.apps.datev.de und duo-belegbildanzeige.apps.datev.de lesen und ändern“). Die Erweiterung braucht diesen Zugriff, um den Textlayer über den angezeigten Beleg zu legen. Den Zugriff auf `duo-belegebank.apps.datev.de` (Erfassungsformular der bisherigen Belegansicht) erteilen Sie nur, wenn Sie dort die KOST-Auswahl oder die Tastenkürzel nutzen wollen, über „Zugriff erlauben“ in den Optionen; entziehen lässt er sich dort ebenso.

## Kontakt

rasch.finance – Anbieterangaben im [Impressum](https://rasch.finance/impressum.html)
E-Mail: belegtext@rasch.finance
Projekt: https://rasch.finance/belegtext/ · Quellcode: https://github.com/bastiraschi/belegtext

---

# Privacy Policy – Belegtext (English)

Belegtext never transmits or stores document data. After installation it asks whether it may report errors automatically; if that question was not answered, it asks once more when the first error occurs. Without a yes nothing is sent; a no deletes any recorded error and stops recording. A report to `https://rasch.finance/api/fehlerbericht` contains only an error code from a fixed list, the position in Belegtext's own source code, the DATEV viewer (new or previous), the Belegtext version, and the browser's name and major version – no error messages, page addresses, document content or device identifiers. The IP address is technically required for the connection, which runs through Cloudflare's network (USA) like the rest of rasch.finance; our web server does not store it for error reports, and it is not part of the report. Reports are deleted once the error is fixed or resolved. The legal basis is consent (Art. 6(1)(a) GDPR, § 25(1) TDDDG), which can be withdrawn in the toolbar popup at any time. Stored locally in the browser (`chrome.storage.local`, not synced) are the user's settings, the last zoom level, remembered page rotations (a truncated SHA-256 checksum of the page, its page number and the angle – no content, name or date; can be deleted on the options page), the KOST1/KOST2 lists the user enters on the options page, the answer about error reports and the technical details of errors. It runs only on `duo-belege.apps.datev.de` and `duo-belegbildanzeige.apps.datev.de`, reads the text of the document currently displayed (from the PDF text layer or via on-device OCR) entirely within the browser, and overlays it as a selectable layer. In the document details it moves the cursor into the search field of dropdown lists (e.g. business partner) and adds arrow keys, Enter and Escape there; it reads, stores and sends no values. If the user has entered a KOST1/KOST2 list, it shows a picker at those form fields and writes the chosen ID into the field; values outside the list are outlined in red and saving is blocked until they are replaced. Apart from consented error reports the extension makes no network requests; the OCR engine and language model are bundled and run in an offscreen document of the extension on the user's computer. No analytics or usage tracking. Permissions: "offscreen" (local OCR worker), "storage" (the KOST lists, the answer about error reports and the error details) and "scripting" (to add the KOST picker to the entry form of the older viewer, `duo-belegebank.apps.datev.de`, an optional host permission granted only by the user on the options page). Required site access is limited to the two hosts above, which Chrome shows as a notice at installation. Once after installation it opens a page of the extension with the question about error reports, which leads to a short guide at `https://rasch.finance/belegtext/start/`, and the browser opens a feedback page at `https://rasch.finance/belegtext/feedback/` when the extension is removed. The toolbar popup opens the same feedback page in a new tab when the user picks a category. Only the version number and the chosen category are passed in the address. The privacy policy of rasch.finance applies to these pages.

Contact: rasch.finance (legal notice: https://rasch.finance/impressum.html) · belegtext@rasch.finance
