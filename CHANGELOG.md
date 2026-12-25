# Änderungen

## 1.6.0 – 2026-12-25

- Drehung merken: Ein Beleg, den man in DUo gedreht hat, öffnet sich beim nächsten Mal wieder so, je Seite. Gemerkt wird nur im eigenen Browser, am Beleg in DUo ändert sich nichts. Gespeichert werden eine Prüfsumme der Seite und der Winkel, kein Inhalt, kein Name und kein Datum; in den Optionen löschbar
- Zoom merken: Jeder Beleg öffnet sich in der zuletzt gewählten Größe
- Suche im geöffneten Beleg mit Strg+F, auch in Scans, über mehrere Seiten und bei Werten, die das PDF in Stücke zerlegt; IBAN und Beträge mit oder ohne Leerzeichen. Nach Escape bleibt der Treffer markiert. Ein zweites Strg+F öffnet die Suche des Browsers
- Tastenkürzel: Alt+N/V nächster/voriger Beleg, Alt+Bild ab/auf nächste/vorige Seite, Alt+R/L drehen, Alt+Plus/Minus Zoom. Sie lösen DUos eigene Knöpfe aus und speichern nie. Aus dem Erfassungsformular der bisherigen Ansicht heraus wirken sie mit dem Zugriff, den man in den Optionen erteilt; fehlt er, sagt ein Hinweis Bescheid
- Drehung, Zoom und Tastenkürzel lassen sich in den Optionen einzeln abschalten
- Text auch in gedrehten Seitenbildern; in gedrehten digitalen PDFs liegt der Text jetzt an der richtigen Stelle
- Doppelklick und Ziehen funktionieren auch in quer liegendem Text
- Neue Belegansicht: Markierter Text bleibt lesbar, DUos weiße Markierungsschrift liegt nicht mehr darüber
- Texterkennung startet schneller: Die Übergabe des Seitenbilds wartete auf Leerlauf der Seite, gemessen 1 bis 7 Sekunden, jetzt rund 0,1 Sekunden
- Gilt für beide Belegansichten; keine neue Berechtigung
- Neuer Test `npm run tasten`

## 1.5.0 – 2026-12-25

- Fehler automatisch melden, nur nach Zustimmung: Nach der Installation fragt Belegtext, ob es Fehler künftig melden darf, und führt danach zur Anleitung. Wer nicht geantwortet hat oder Belegtext schon vorher nutzte, wird beim ersten Fehler einmal im Popup am Symbol gefragt. Vor einem „Ja“ wird nichts gesendet, „Nein“ löscht aufgezeichnete Fehler; ändern lässt sich die Antwort jederzeit im Popup
- Ein Bericht an rasch.finance besteht nur aus Fehlercode, Stelle im Programmcode von Belegtext, Belegansicht (neu oder bisher) und den Versionen von Belegtext und Browser. Fehlertexte, Adressen und Inhalte aus Belegen sind nie enthalten; derselbe Fehler geht höchstens einmal am Tag hinaus
- Belegtext erkennt auch stille Ausfälle: angezeigte Seiten ohne Textebene und Belege in einem unbekannten Aufbau, etwa nach einer Änderung durch DATEV
- Gilt für beide Belegansichten; keine neue Berechtigung
- Neuer Test `npm run fehlerberichte`

## 1.4.2 – 2026-12-22

- „Texterkennung fehlgeschlagen“ bleibt nicht mehr dauerhaft bestehen: Startete Tesseract einmal nicht oder blieb es beim Erkennen hängen, scheiterten bisher auch alle folgenden Scans und Seitenbilder. Belegtext beendet den gescheiterten Worker jetzt und wiederholt die Seite einmal mit einem neuen
- Aktualisiert Chrome die Erweiterung, während ein DUo-Tab offen ist, kann dieser Tab bis zum Neuladen keinen Text mehr erkennen. Statt „Texterkennung fehlgeschlagen“ steht dort jetzt „Belegtext wurde aktualisiert – bitte Seite neu laden (F5)“
- Neue Belegansicht: Wer nach dem Laden der Belegliste länger als 30 Sekunden wartete, bis er den ersten Beleg öffnete, bekam bis zum Neuladen auf keinem PDF-Beleg Text. Belegtext wartet jetzt ohne Zeitlimit auf den ersten Beleg
- Gilt für beide Belegansichten; keine neue Berechtigung
- Neuer Test `npm run stoerungen`: Tesseract startet nicht, hängt, scheitert dauerhaft, Erweiterung wird bei offenem Tab neu geladen, erster Beleg erst nach 35 Sekunden – je in beiden Ansichten

## 1.4.1 – 2026-12-15

- Keine CDN-Adressen mehr im Paket: Tesseract.js enthält als Standard für Worker, Engine und Sprachmodell Adressen auf cdn.jsdelivr.net. Belegtext hat sie nie benutzt (alle Pfade zeigen auf `vendor/`), der Chrome Web Store hat 1.4.0 deshalb aber als „extern gehosteten Code“ abgelehnt. `scripts/vendor-tesseract.mjs` erzeugt `vendor/tesseract.min.js` und `vendor/worker.min.js` jetzt aus dem npm-Paket mit leeren Standardwerten; `scripts/build.sh` bricht ab, sobald eine fremde Adresse im Code steht. Funktion unverändert

## 1.4.0 – 2026-12-13

- KOST1 und KOST2 nur aus einer hinterlegten Liste: In den Optionen (Rechtsklick auf das Symbol → Optionen, oder im Popup „KOST1/KOST2-Listen“) pflegt man je Feld eine Tabelle mit den Spalten ID und Name, zwei Spalten aus Excel lassen sich einfügen. In der ID-Spalte lassen sich nur Zeichen eingeben, die DATEV zulässt (Ziffern, Buchstaben ohne Umlaute, Leerzeichen), höchstens so lang wie die Kostenstellen im Mandanten (einstellbar 8 bis 36, DATEV-Standard 8); doppelte IDs, auch in anderer Groß-/Kleinschreibung, werden nicht gespeichert. Im Erfassungsformular erscheint am Feld eine Auswahl; Tippen sucht nur in der Liste (ID-Anfang oder Namensteil), ins Feld kommt nur ein gewählter Wert (Enter, Pfeiltasten, Mausklick), Backspace leert das Feld. Werte, die nicht in der Liste stehen, werden rot umrandet; solange so ein Wert im Feld steht, lässt sich der Beleg nicht speichern oder bereitstellen, Belegtext springt stattdessen ins Feld und öffnet die Auswahl. In der bisherigen Ansicht übernimmt Belegtext den gewählten Wert direkt in das Formular von Unternehmen online, damit genau er gespeichert wird. Schalter „Weitere Freitexteingaben erlauben“ (Standard aus, wirkt sofort ohne Speichern): dann schlägt die Liste nur vor. Änderungen gelten ohne Neuladen in allen offenen DUo-Tabs; mehrere offene Fenster der Optionen bleiben auf demselben Stand. Ohne Liste bleibt das Feld wie bisher
- Neue Ansicht: wirkt sofort. Bisherige Ansicht: Das Formular liegt dort auf `duo-belegebank.apps.datev.de`; den Zugriff darauf erteilt man bei Bedarf in den Optionen (optionale Berechtigung, Chrome fragt einmal). Wer das nicht tut, merkt vom Update nichts
- Neue Berechtigungen „storage“ (Listen lokal im Browser speichern) und „scripting“ (Formular der bisherigen Ansicht erst nach Zustimmung einbinden), beide ohne Warnhinweis und ohne Zustimmungsabfrage beim Update. Die Listen verlassen den Browser nicht
- Neuer Test `npm run formular`: bedient die KOST-Auswahl an Nachbauten beider Formulare

## 1.3.2 – 2026-12-08

- Belegtext sperrt den DUo-Tab nicht mehr für andere Erweiterungen, die ihn fernsteuern (z. B. Claude in Chrome: „Cannot access a chrome-extension:// URL of different extension“). Ursache war der unsichtbare Texterkennungs-Frame, den Belegtext bei Scans und Seitenbildern in die Seite setzte und der bis zum Neuladen blieb. Die Texterkennung läuft jetzt im Offscreen-Dokument der Erweiterung, außerhalb der DATEV-Seite; in die Seite kommt kein Frame mehr. Gilt für beide Belegansichten
- Neue Berechtigung „offscreen“ (ohne Warnhinweis, keine Zustimmungsabfrage beim Update); weiterhin lokal, ohne Netzwerkzugriff. Ein Texterkennungs-Dokument für alle Tabs; Tesseract gibt den Speicher nach fünf Minuten ohne Auftrag frei
- Freigegeben für die DATEV-Seiten ist nur noch `src/belegtext.css`
- `npm run ansichten` prüft zusätzlich, dass eine zweite Erweiterung den Tab per Debugger bedienen kann (Screenshot wie Claude in Chrome)

## 1.3.1 – 2026-11-30

- Texterkennung für Scans und Seitenbilder läuft wieder in der neuen Belegansicht (`duo-belege.apps.datev.de`). Die Seite lässt dort keine Hintergrundprozesse (Web Worker) der Erweiterung zu; die Erkennung läuft deshalb jetzt in einem unsichtbaren Frame der Erweiterung (`src/ocr.html`). Weiterhin lokal, ohne Netzwerkzugriff, keine neue Berechtigung
- Freigegeben für die DATEV-Seiten ist nur noch `src/ocr.html` statt des ganzen Ordners `vendor/`
- Texterkennung bleibt nicht mehr bei „Texterkennung …“ hängen: Entfernt DUo den unsichtbaren Frame, startet Belegtext einen neuen; scheitert die Erkennung, steht kurz „Texterkennung fehlgeschlagen“ da
- Beim Zoomen lassen sich die Pfeile zum nächsten und vorigen Beleg wieder anklicken; der Textlayer lag bisher darüber
- Neuer Test `npm run ansichten`: bedient die Erweiterung in beiden Belegansichten (neu und bisher) auf digitalem PDF, Scan und Seitenbild

## 1.3.0 – 2026-11-22

- Auswahllisten mit Suchfeld in den Belegdetails (z. B. „Geschäftspartner“): Beim Öffnen steht der Cursor direkt im Suchfeld, man kann sofort lostippen. Pfeiltasten markieren einen Treffer, Enter wählt ihn, Escape schließt die Liste. Bisher musste man erst ins Suchfeld klicken, und die Pfeiltasten wirkten dort nicht
- Gilt nur für die neue Belegansicht (`duo-belege.apps.datev.de`); keine neue Adresse, keine neue Berechtigung

## 1.2.1 – 2026-11-22

- Läuft in der neuen Belegansicht von DATEV Unternehmen online (`duo-belege.apps.datev.de`, Belegdetails mit Seitenpanel). Der Viewer ist dort kein eigener Frame mehr, sondern in die Belege-App eingebettet (Web Component mit Shadow DOM); Textlayer, Doppelklick, Ziehen und DATEVs Erkennungskästen funktionieren dort wieder. Die bisherige Belegansicht (`duo-belegbildanzeige.apps.datev.de`) wird weiter unterstützt
- Chrome fragt beim Update einmal nach Zugriff auf die zusätzliche Adresse `duo-belege.apps.datev.de`

## 1.2.0 – 2026-11-20

- IBAN und deutsche USt-IdNr. werden beim Kopieren an der Prüfziffer geprüft; der Hinweis zeigt „IBAN geprüft“ oder warnt farbig, wenn die Prüfziffer nicht stimmt. Liest die Texterkennung in einer reinen Ziffern-IBAN einen Buchstaben (O statt 0), wird die korrigierte IBAN kopiert, wenn erst sie die Prüfziffer erfüllt
- FIN (Fahrgestellnummer) wird beim Kopieren geprüft: Format (17 Zeichen, I/O/Q als Lesefehler zu 1/0 korrigiert), Prüfziffer an Stelle 9 als Zusatz; eine abweichende Prüfziffer gilt nur bei nordamerikanischen FINs als Fehler. Doppelt gelesene Null („0O“, 18 Zeichen) wird entfernt, wenn danach die Prüfziffer stimmt
- Texterkennung: Müll aus Tabellenlinien („LLLLLLL…“) landet nicht mehr im Textlayer; unsichere Mengen (einzelne Ziffern) bleiben erhalten; ohne Lücke getrennte Zeichenketten werden zusammengefügt („DE“ + „123456789“ ergibt wieder die USt-IdNr.)
- Strg+C zeigt jetzt ebenfalls den Hinweis „Kopiert: …“
- Messskript und Tests für die Texterkennung (`npm test`, `npm run messen`); an der Musterrechnung in fünf Varianten 94 statt 91 von 100 Feldern erkannt, 8 statt 12 Fehlwörter

## 1.1.0 – 2026-11-20

- Popup am Belegtext-Symbol: Feedback in drei Kategorien („Etwas klappt nicht“, „Idee“, „Gefällt mir“) und Link zur Anleitung. Öffnet das Formular auf rasch.finance in einem neuen Tab; das Popup sendet nichts und braucht keine Berechtigung

## 1.0.1 – 2026-11-18

- Name im Store: „Belegtext für DATEV Unternehmen online (DUo)“, Kurzbeschreibung nennt DUo – damit die Erweiterung auch bei der Suche nach „DUo“ gefunden wird

## 1.0.0 – 2026-11-08

Erste öffentliche Version.

- Textlayer für digitale PDFs (pdf.js-Textebene)
- Lokale Texterkennung für gescannte PDFs (300 dpi) und Seitenbilder (3-fach hochskaliert)
- Doppelklick und Ziehen kopieren sofort; Strg+C funktioniert zusätzlich
- Doppelklick markiert die ganze Zeichenkette bis zum nächsten Leerzeichen (Rechnungsnummern mit Bindestrich, Datumsangaben, Beträge)
- DATEVs Erkennungskästen bleiben bedienbar; Doppelklick darauf kopiert DATEVs erkannten Wert
- Eigene Zieh-Markierung ohne Sprünge über Zeilenlücken
- Filter für OCR-Rauschen (Formularlinien, Kästchen)
