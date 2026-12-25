# Belegtext

Ein Projekt von [rasch.finance](https://rasch.finance/belegtext/).

Chrome- und Edge-Erweiterung, die Text in der Belegansicht von **DATEV Unternehmen online (DUo)** markier- und kopierbar macht – Rechnungsnummern, IBANs, Beträge, Fahrgestellnummern, Namen. Funktioniert bei digitalen PDFs und bei Scans. Kein Abtippen, kein Umweg über Screenshot-OCR.

> Inoffiziell. Keine Verbindung zur DATEV eG. „DATEV“ ist eine Marke der DATEV eG und wird hier nur beschreibend verwendet.

## Installation

- **Chrome:** [Belegtext im Chrome Web Store](https://chromewebstore.google.com/detail/belegtext/cfflgepphklkecaeemcmlbkokeojidgh)
- **Edge:** Microsoft Edge Add-ons – *Link folgt nach Freigabe*. Bis dahin lässt sich Belegtext auch in Edge aus dem Chrome Web Store installieren („Erweiterungen aus anderen Stores zulassen“).
- **Manuell:** Release-ZIP herunterladen und entpacken, `chrome://extensions` öffnen, Entwicklermodus einschalten, **Entpackte Erweiterung laden** und den Ordner wählen. Eine bereits geöffnete DATEV-Seite einmal neu laden.

## Bedienung

- **Doppelklick** auf einen Wert kopiert ihn sofort – die ganze Zeichenkette bis zum nächsten Leerzeichen, also auch Rechnungsnummern mit Bindestrich (`IN-85951534`), Datumsangaben und Beträge.
- **DATEVs Erkennungskästen** (grün/orange) bleiben bedienbar. Ein Doppelklick auf einen Kasten kopiert den Wert, den DATEV erkannt hat.
- **Ziehen** markiert beliebige Textstellen, auch über mehrere Zeilen, und kopiert beim Loslassen.
- **Strg+C** funktioniert zusätzlich wie gewohnt.
- Ein kurzer Hinweis „Kopiert: …“ bestätigt jeden Kopiervorgang. Kopierter Text wird bereinigt (keine angehängten oder doppelten Leerzeichen).
- **IBAN und USt-IdNr. werden geprüft.** Enthält der kopierte Text eine IBAN oder eine deutsche USt-IdNr., rechnet Belegtext die Prüfziffer nach: „IBAN geprüft – Kopiert: …“. Stimmt sie nicht, bleibt ein farbiger Hinweis „IBAN-Prüfziffer falsch“ einige Sekunden stehen. Hat die Texterkennung in einer IBAN, die nur aus Ziffern besteht, einen Buchstaben gelesen (O statt 0) und stimmt die Prüfziffer erst nach dem Ersetzen, wird die korrigierte IBAN kopiert und kurz „IBAN korrigiert“ angezeigt.
- **FIN (Fahrgestellnummer) wird ebenfalls geprüft.** 17 Zeichen, I, O und Q kommen in einer FIN nicht vor und werden als Lesefehler zu 1 bzw. 0 korrigiert („FIN korrigiert“). Stimmt die Prüfziffer an Stelle 9, zeigt der Hinweis „FIN geprüft“, sonst wird ohne Zusatz kopiert – europäische Hersteller müssen diese Prüfziffer nicht verwenden, deshalb gilt eine abweichende nur bei nordamerikanischen FINs (beginnen mit 1–5) als Fehler („FIN-Prüfziffer falsch“). Liest die Texterkennung eine Null doppelt (Schreibmaschinenschrift: „0O“ statt „0“) und hat die FIN dadurch 18 Zeichen, wird das überzählige Zeichen nur entfernt, wenn danach die Prüfziffer stimmt; sonst bleibt der Text, und der Hinweis lautet „FIN unsicher, bitte prüfen“.
- **Woran die Werte erkannt werden:** nur an der Form der kopierten Zeichenkette, nicht an der Beschriftung daneben. IBAN: Ländercode, zwei Prüfziffern und genau die Länge, die das Land vorschreibt. USt-IdNr.: „DE“ und neun Ziffern. FIN: genau 17 Buchstaben und Ziffern ohne Leerzeichen, mit mindestens zwei Buchstaben und fünf Ziffern. Andere Werte bleiben unverändert und ohne Prüfhinweis.
- **Suchen im Beleg:** **Strg+F** öffnet eine Suche für den angezeigten Beleg, auch bei Scans. **Enter** springt zum nächsten Treffer, **Umschalt+Enter** zum vorigen; am Ende der gelesenen Seiten geht es auf der nächsten weiter. **Escape** schließt die Suche und lässt den Treffer markiert, Strg+C kopiert ihn dann. IBAN und Beträge findet sie mit und ohne Leerzeichen. Ein zweites Strg+F öffnet die Suche des Browsers.
- **Drehung merken:** Ein Beleg, den Sie mit DUos Knöpfen gedreht haben, öffnet sich beim nächsten Mal wieder so, je Seite. Das gilt nur in Ihrem Browser; am Beleg in DUo ändert sich nichts. Bei mehrseitigen Belegen dreht sich eine Seite, sobald sie in der Werkzeugleiste an der Reihe ist.
- **Zoom merken:** Jeder Beleg öffnet sich in der zuletzt gewählten Größe. Werte zwischen zwei DUo-Stufen werden angenähert.
- **Tastenkürzel:** **Alt+N** / **Alt+V** nächster / voriger Beleg (ohne zu speichern), **Alt+Bild ab** / **Alt+Bild auf** nächste / vorige Seite, **Alt+R** / **Alt+L** nach rechts / links drehen, **Alt+Plus** / **Alt+Minus** größer / kleiner. Sie wirken auch, während man im Erfassungsformular tippt; in der bisherigen Belegansicht dafür einmal in den Optionen „Zugriff erlauben“.
- **Abschalten:** Drehung, Zoom und Tastenkürzel haben je einen Schalter in den Optionen (Rechtsklick auf das Symbol → **Optionen**, oder im Popup „Einstellungen und Tastenkürzel“).
- **Auswahllisten mit Suche** in den Belegdetails, etwa „Geschäftspartner“: Beim Öffnen steht der Cursor sofort im Suchfeld, also direkt lostippen. **Pfeiltasten** markieren einen Treffer, **Enter** wählt ihn, **Escape** schließt die Liste. Belegtext wählt dabei nie selbst etwas aus und speichert nichts; Enter wirkt wie ein Mausklick auf den markierten Eintrag.
- **KOST1 und KOST2 nur aus Ihrer Liste:** In den Optionen von Belegtext (Rechtsklick auf das Symbol → **Optionen**, oder im Popup „Einstellungen und Tastenkürzel“) je Feld eine Tabelle mit den Spalten ID und Name füllen; zwei Spalten aus Excel lassen sich in eine ID-Zelle einfügen, jede Zeile wird ein Eintrag. Wie in DATEV lassen sich in der ID nur Ziffern, Buchstaben ohne Umlaute und Leerzeichen eingeben, höchstens so viele Zeichen wie die Kostenstellen im Mandanten lang sind (in den Optionen einstellbar, DATEV-Standard 8, erweiterbar bis 36); Dubletten (auch in anderer Groß-/Kleinschreibung) lehnt Belegtext beim Speichern ab. „Liste kopieren“ legt die Liste für einen anderen Rechner in die Zwischenablage. Im Erfassungsformular erscheint am Feld dann eine Auswahl mit ID und Name. Tippen sucht nur in der Liste, ins Feld kommt ausschließlich ein gewählter Wert (**Enter**, **Pfeiltasten**, Mausklick); **Backspace** leert das Feld. Werte, die nicht in der Liste stehen (etwa von DATEV vorbelegt), werden rot umrandet, und „Speichern“ bzw. „Bereitstellen“ bleibt wirkungslos, bis dort ein Wert aus der Liste steht oder das Feld leer ist; Belegtext springt dann ins Feld und öffnet die Auswahl. Mit „Weitere Freitexteingaben erlauben“ schlägt die Liste nur vor; der Schalter wirkt sofort, die Listen nach „Listen speichern“, beides ohne Neuladen in allen offenen DUo-Tabs. Nur nach einem Update von Belegtext müssen offene DUo-Tabs einmal neu geladen werden, die Auswahl weist dann darauf hin. Ohne Liste bleibt das Feld wie gewohnt. In der bisherigen Belegansicht liegt das Formular auf einer eigenen Adresse; dort wirkt die Auswahl erst, nachdem man in den Optionen auf „Zugriff erlauben“ klickt.
- **Fehler automatisch melden:** Nach der Installation fragt Belegtext, ob es Fehler künftig an rasch.finance melden darf; wer nicht antwortet, wird beim ersten Fehler einmal im Popup gefragt. Ohne „Ja“ wird nichts gesendet; ändern lässt sich das jederzeit im Popup.
- **Feedback:** Ein Klick auf das Belegtext-Symbol in der Symbolleiste öffnet ein kleines Menü („Etwas klappt nicht“, „Idee“, „Gefällt mir“). Tipp: Symbol über das Puzzle-Menü anheften.
- Bei **Scans und Seitenbildern** erscheint oben rechts kurz „Texterkennung …“. Beim ersten Scan einer Sitzung dauert das einige Sekunden, danach meist 2–4 Sekunden pro Seite.

## Wie es funktioniert

Die Belegbildanzeige von DATEV Unternehmen online zeichnet Belege auf ein Canvas, blendet aber keine Textebene ein. Je nach Beleg auf zwei Wegen: Entweder lädt sie das Original-PDF und zeichnet es mit [pdf.js](https://github.com/mozilla/pdf.js), oder sie lädt ein vom Server gerendertes Seitenbild (ca. 96 dpi) und zeichnet es per `drawImage`.

Belegtext hängt sich in beide Zeichenwege ein. Dadurch ist bei jeder Seite exakt bekannt, was in welchem Canvas liegt – inklusive Zoom. Über das Canvas wird ein unsichtbarer Textlayer gelegt:

- **Digitale PDFs:** die im PDF enthaltene Textebene (pdf.js TextLayer).
- **Gescannte PDFs:** Die Seite wird in 300 dpi gerendert und mit [Tesseract.js](https://github.com/naptha/tesseract.js) (WebAssembly, deutsches Sprachmodell) erkannt.
- **Seitenbilder:** Das Bild wird dreifach hochskaliert und ebenfalls mit Tesseract erkannt. Ohne Hochskalieren liest Tesseract bei 96 dpi nachweislich falsche Ziffern.

Formularlinien, Kästchen und Flecken werden herausgefiltert; Zeichenketten, die Tesseract ohne Lücke in zwei Wörter zerlegt („DE“ + „123456789“), werden wieder zusammengefügt. Die Regeln stehen in `src/pruefung.js` und werden an den Musterbelegen gemessen (siehe „Entwickeln“). Es gibt keine Heuristik zur Zuordnung von Seiten und keinen Bildabgleich, also keine Gefahr, Text eines anderen Belegs zu kopieren.

## Datenschutz und Sicherheit

- **Nur die Belegansicht.** Die Erweiterung läuft ausschließlich auf `duo-belege.apps.datev.de` (neue Belegansicht, Viewer direkt in der Belege-App) und `duo-belegbildanzeige.apps.datev.de` (bisherige Belegansicht als eingebetteter Frame) und fordert die Berechtigungen `offscreen`, `storage` und `scripting` an (kein `host_permissions`-Eintrag). Aktiv wird sie dort nur am Belegbild, an Auswahllisten mit Suchfeld und an den Feldern KOST1/KOST2, wenn dafür eine Liste hinterlegt ist; außerdem bedient sie DUos Knöpfe für Drehen, Zoom, Seite und nächsten Beleg. `offscreen` braucht die Texterkennung: Tesseract läuft in einem unsichtbaren Dokument der Erweiterung außerhalb der DATEV-Seite, weil die Seite keine Worker der Erweiterung zulässt und ein Frame der Erweiterung in der Seite andere Erweiterungen (etwa Claude in Chrome) aus dem Tab aussperren würde. Chrome zeigt dafür keinen Hinweis. Chrome weist bei der Installation darauf hin, dass sie diese Seiten lesen und ändern darf – das ist der Textlayer über dem Beleg. `storage` speichert die KOST1/KOST2-Listen, die Einstellungen zur Belegansicht, gemerkte Drehungen (Prüfsumme der Seite und Winkel) und die Antwort zu Fehlerberichten samt der technischen Angaben dazu lokal im Browser. Das Erfassungsformular der bisherigen Belegansicht (`duo-belegebank.apps.datev.de`) ist eine optionale Berechtigung: Erst wenn man in den Optionen zustimmt, bindet Belegtext dort per `scripting` die KOST-Auswahl und die Tastenkürzel ein. Für `storage` und `scripting` zeigt Chrome keinen Hinweis.
- **Keine Übertragung von Belegdaten.** Gearbeitet wird mit dem, was der DATEV-Viewer ohnehin geladen hat. Texterkennung und Sprachmodell sind in der Erweiterung enthalten – Belegdaten verlassen den Rechner nicht.
- **Anleitung und Feedback.** Einmalig nach der Installation öffnet sich eine Seite der Erweiterung mit der Frage nach Fehlerberichten, die danach zur [Anleitung auf rasch.finance](https://rasch.finance/belegtext/start/) führt, beim Entfernen eine kurze Feedbackseite. Das Popup am Symbol öffnet auf Klick dieselbe Feedbackseite in einem neuen Tab; abgeschickt wird erst dort. Übergeben werden nur Versionsnummer und gewählte Kategorie.
- **Fehlerberichte nur nach Zustimmung.** Gesendet werden an rasch.finance ausschließlich Fehlercode, Stelle im Programmcode von Belegtext, Belegansicht (neu oder bisher) und die Versionen von Belegtext und Browser – nie Fehlertexte, Adressen oder Inhalte aus Belegen. Derselbe Fehler geht höchstens einmal am Tag hinaus. Sonst sendet die Erweiterung nichts.
- **Keine Nutzungsstatistik, keine Dienste Dritter, kein nachgeladener Code.**
- **Nachprüfbar:** Die eigene Logik steht vollständig in `src/belegtext.js` (rund 780 Zeilen, kommentiert), `src/pruefung.js` (Filterregeln der Texterkennung, Prüfziffern und Suchmuster, rund 250 Zeilen), `src/duo.js` (DUos Knöpfe finden und auslösen, rund 110 Zeilen), `src/ansicht.js` (Drehung und Zoom merken, rund 240 Zeilen), `src/suche.js` (Suche im Beleg, rund 250 Zeilen), `src/tasten.js` (Tastenkürzel, rund 90 Zeilen), `src/einstellungen.js` (Einstellungen und gemerkte Drehungen lokal speichern, rund 60 Zeilen), `src/bridge.js` (Brücke zur Erweiterung, rund 60 Zeilen), `src/ocr.js` (Texterkennung im Offscreen-Dokument, rund 90 Zeilen), `src/auswahlsuche.js` (Suchfeld in Auswahllisten, rund 100 Zeilen), `src/kostenstellen.js` (KOST1/KOST2-Auswahl, rund 500 Zeilen), `src/kostenstellen-seite.js` (übernimmt den gewählten Wert ins Formular der bisherigen Ansicht, rund 70 Zeilen), `src/optionen.js` und `src/optionen-ansicht.js` (Optionen, zusammen rund 290 Zeilen), `src/background.js` (Anleitung, Feedbackseite, Weiterleitung an die Texterkennung, KOST-Auswahl in der bisherigen Ansicht, rund 120 Zeilen), `src/fehler.js` und `src/fehler-bruecke.js` (Fehler erkennen und auf Code und Programmstelle reduzieren, zusammen rund 110 Zeilen), `src/berichte.js` (Zustimmung und Versand der Fehlerberichte, rund 120 Zeilen), `src/popup.js` (Popup am Symbol, rund 70 Zeilen) und `src/willkommen.js` (Frage nach der Installation, rund 20 Zeilen). Jede Store-Version entspricht einem Git-Tag in diesem Repository.

Datenschutzerklärung: [PRIVACY.md](PRIVACY.md)

### Drittkomponenten prüfen

Die Dateien in `vendor/` stammen aus den offiziellen npm-Paketen. Engine und Sprachmodell sind unverändert. `vendor/tesseract.min.js` und `vendor/worker.min.js` erzeugt `scripts/vendor-tesseract.mjs` aus tesseract.js 7.0.0 mit genau einer Änderung: Die drei Standardadressen auf cdn.jsdelivr.net (Worker, Engine, Sprachmodell) werden durch eine leere Zeichenkette ersetzt. Belegtext übergibt alle Pfade selbst (`src/ocr.js`), lädt also nie etwas aus dem Netz; ohne die Adressen ist das auch im Code sichtbar.

| Datei | Paket | SHA-256 |
|---|---|---|
| `vendor/tesseract.min.js` | tesseract.js 7.0.0 (`dist/`), per `scripts/vendor-tesseract.mjs` | `692222ac5fcba05b4246b38d33414def292b8a98d81d0f5c057a173db052e973` |
| `vendor/worker.min.js` | tesseract.js 7.0.0 (`dist/`), per `scripts/vendor-tesseract.mjs` | `a092a5bb06132c3f1b9c15f3651c53440d1ee6920265c2280b6fff0796a72679` |
| `vendor/core/tesseract-core-lstm.wasm.js` | tesseract.js-core 7.0.0 | `eef5f8b2f8e20e150680b20adaec4a60babafee3adbe8a94583c81fee46e8680` |
| `vendor/core/tesseract-core-simd-lstm.wasm.js` | tesseract.js-core 7.0.0 | `c58b46a4c796c0b8afccf77591d5b875b6896b45d402bbce8caa6f5362447b38` |
| `vendor/core/tesseract-core-relaxedsimd-lstm.wasm.js` | tesseract.js-core 7.0.0 | `861a536cf9ef8e63cb644d57bab39c388f37f7d6b6f60024b741c5f6b39a59b3` |
| `vendor/lang/deu.traineddata.gz` | @tesseract.js-data/deu 1.0.0 (`4.0.0_best_int/`) | `306c4280d0cbed46fbff727486bd43b92730181bae80f56941a091f363bdf28b` |

Selbst nachprüfen:

```bash
npm install && node scripts/vendor-tesseract.mjs && git diff --exit-code vendor/
npm pack tesseract.js-core@7.0.0 @tesseract.js-data/deu@1.0.0
for f in *.tgz; do mkdir -p "${f%.tgz}" && tar -xzf "$f" -C "${f%.tgz}"; done
sha256sum tesseract.js-core-7.0.0/package/tesseract-core-*lstm.wasm.js \
          tesseract.js-data-deu-1.0.0/package/4.0.0_best_int/deu.traineddata.gz
```

## Grenzen

- **Handschrift** wird kaum erkannt.
- **Seitenbilder (96 dpi):** Normale Schrift, Nummern und Beträge werden zuverlässig erkannt, sehr kleine Schrift (z. B. Anschriften im Sichtfenster) oft fehlerhaft. Das liegt an der Auflösung, die DATEV ausliefert.
- **Mehrspaltige Formulare bei Scans:** Die Texterkennung liest zeilenweise über die ganze Breite. Markiert man mehrere Zeilen in einer Spalte, kann Text aus der Nachbarspalte mitkommen. Einzelne Felder sind nicht betroffen.
- **Suche in mehrseitigen Belegen:** DUo lädt Seiten erst beim Blättern. Die Suche zeigt deshalb an, wie viele Seiten noch nicht durchsucht sind, und liest sie mit Enter nach.
- **Erkennungsfehler:** Bei Scans ist der Text eine Texterkennung, kein Originaltext. IBAN und USt-IdNr. prüft Belegtext an der Prüfziffer, Beträge und andere Werte nicht – kurz gegenprüfen.
- **Doppelklick auf eine IBAN** kopiert nur den Viererblock. Zum Prüfen die ganze IBAN markieren (Ziehen oder Dreifachklick).
- **Abhängig von DATEV-Interna.** Ändert DATEV den Aufbau oder die Sicherheitseinstellungen der Belegbildanzeige, kann eine Anpassung nötig sein.

## Entwickeln

Für Tests und Messungen (nicht Teil des Store-Pakets) einmal `npm install`, dann:

- `npm test` prüft die Regeln aus `src/pruefung.js` (Filter, IBAN, USt-IdNr.).
- `npm run messen` lässt die Musterrechnung in fünf Varianten durch dieselbe Texterkennung wie die Erweiterung laufen (Scan-PDF in 300 dpi, schief, schlechter Scan, Seitenbild eines Scans, Seitenbild eines digitalen PDFs) und zählt erkannte Felder und Fehlwörter. `-- --details` zeigt fehlende Felder, Fehlwörter und verworfene Wörter. Erwartete Werte: `test/korpus/musterrechnung.json`.
- `npm run ansichten` lädt die Erweiterung in Chromium und bedient sie mit der Maus (Doppelklick, Ziehen, Strg+C, Prüfziffern, DATEV-Kasten) auf digitalem PDF, Scan und Seitenbild in beiden Belegansichten: der neuen (`duo-belege`, Viewer im Shadow DOM, mit der Sicherheitsrichtlinie von DUo) und der bisherigen (`duo-belegbildanzeige`). Einmalig vorher `npx playwright install chromium`.
- `npm run tasten` prüft Suche und Drehung an einem mehrseitigen Beleg in beiden Ansichten und die Tastenkürzel zwischen Erfassungsformular und Beleg in der bisherigen.
- `npm run fehlerberichte` prüft in beiden Belegansichten, dass Fehler und stille Ausfälle erkannt werden, dass vor der Zustimmung und nach „Nein“ nichts gesendet wird und dass ein Bericht nur die genannten Angaben enthält. Die Berichte gehen dabei an einen lokalen Server.
- `npm run stoerungen` prüft in beiden Belegansichten, dass sich die Texterkennung erholt, wenn Tesseract nicht startet oder hängen bleibt, und dass sie nach einem Update der Erweiterung bei offenem Tab zum Neuladen auffordert.

Änderungen an der Texterkennung nur übernehmen, wenn die Messung nicht schlechter wird. Nur Musterbelege verwenden, nie echte Belege.

## Fehler melden und Feedback

Am einfachsten über das Belegtext-Symbol in der Symbolleiste. Alternativ über [GitHub Issues](https://github.com/bastiraschi/belegtext/issues) oder per E-Mail an [belegtext@rasch.finance](mailto:belegtext@rasch.finance). **Keine echten Belege, Mandantendaten oder Screenshots davon anhängen.** Für Beispiele eignen sich die Musterbelege in `store/musterbelege/`.

Hilfreich für Fehlermeldungen: Meldungen aus der Entwicklerkonsole (F12) mit dem Präfix `[Belegtext]`. In der neuen Belegansicht (`duo-belege.apps.datev.de`) erscheinen sie direkt in der Konsole; in der bisherigen Ansicht läuft der Beleg in einem eingebetteten Frame – dort oben links im Kontext-Auswahlfeld `duo-belegbildanzeige.apps.datev.de` wählen.

## Herausgeber

[rasch.finance](https://rasch.finance/belegtext/) · [Impressum](https://rasch.finance/impressum.html) · [belegtext@rasch.finance](mailto:belegtext@rasch.finance)

## Lizenz

MIT, siehe [LICENSE](LICENSE).

Enthaltene Drittkomponenten in `vendor/`: Tesseract.js, Tesseract.js-core und das deutsche Tesseract-Sprachmodell (jeweils Apache-2.0, Lizenztexte in `vendor/`). Die Styles des Textlayers sind an `pdf_viewer.css` von pdf.js (Apache-2.0) angelehnt.
