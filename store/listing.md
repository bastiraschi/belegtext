# Store-Einträge

Gilt für Chrome Web Store und Microsoft Edge Add-ons. Hochgeladen wird `belegtext-1.6.0-store.zip` (Manifest liegt im ZIP-Wurzelverzeichnis).

## Grunddaten

- **Name (max. 75 Zeichen, steht im Manifest):** Belegtext für DATEV Unternehmen online (DUo)
- **Kurzbeschreibung (max. 132 Zeichen, steht im Manifest):**
  Text in der Belegansicht von DATEV Unternehmen online (DUo) markieren und kopieren – auch bei Scans. Inoffiziell, läuft lokal.
- **Kategorie:** Chrome: „Produktivität → Workflow und Planung“; Edge: „Produktivität“
- **Sprache:** Deutsch
- **Herausgeber:** rasch.finance
- **Projektseite (Website):** https://rasch.finance/belegtext/
- **Support:** belegtext@rasch.finance (Support-URL: https://rasch.finance/belegtext/#faq)
- **Datenschutzerklärung (URL):** https://github.com/bastiraschi/belegtext/blob/main/PRIVACY.md
- **Grafiken:** Symbol `icons/icon-128.png`, kleine Werbekachel `store/kachel-440x280.png`, Screenshots 1280×800 (siehe `screenshots.md`)

## Ausführliche Beschreibung

```
Schluss mit Abtippen: Belegtext macht Text in der Belegansicht von DATEV Unternehmen online (DUo) markier- und kopierbar.

Rechnungsnummern, IBANs, Beträge, Kundennummern, Lieferantennamen – per Doppelklick kopiert, per Ziehen markiert. Funktioniert bei digitalen PDF-Rechnungen und bei gescannten Belegen.

SO FUNKTIONIERT ES
• Doppelklick auf einen Wert kopiert ihn sofort – auch Rechnungsnummern mit Bindestrich, Datumsangaben und Beträge
• DATEVs grüne und orange Erkennungskästen bleiben bedienbar
• Ziehen markiert beliebige Stellen, auch über mehrere Zeilen, und kopiert beim Loslassen
• Strg+C funktioniert zusätzlich wie gewohnt
• Suchen im Beleg: Strg+F findet Text auch in Scans und über mehrere Seiten
• Drehung merken: Ein gedrehter Beleg öffnet sich beim nächsten Mal wieder richtig herum
• Zoom merken: Jeder Beleg öffnet sich in der Größe, die Sie zuletzt gewählt haben
• Tastenkürzel zum Blättern, Drehen und Zoomen, z. B. Alt+N für den nächsten Beleg
• Auswahllisten wie „Geschäftspartner“: Cursor steht sofort im Suchfeld, Pfeiltasten und Enter wählen den Treffer
• KOST1 und KOST2 nur aus Ihrer Liste: ID und Name in den Optionen hinterlegen, im Erfassungsformular per Auswahl eintragen – keine Tippfehler, keine abweichenden Kostenstellen mehr; Belege mit fremden Werten lassen sich nicht speichern. Freitext auf Wunsch zusätzlich erlaubt
• IBAN, USt-IdNr. und Fahrgestellnummer (FIN) werden beim Kopieren geprüft – mit Warnung, wenn etwas nicht stimmt
• Digitale PDFs: Die im PDF vorhandene Textebene wird über den Beleg gelegt
• Scans und Belegbilder: Der Text wird lokal per Texterkennung (Tesseract) erkannt

DATENSCHUTZ
• Zugriff nur auf die Belegansicht von Unternehmen online; weitere Berechtigungen ohne Warnhinweis: „offscreen“ (lokale Texterkennung), „storage“ (Einstellungen, gemerkte Drehungen, KOST-Listen und Antwort zu Fehlerberichten lokal speichern), „scripting“ (KOST-Auswahl und Tastenkürzel im Formular der bisherigen Ansicht, nur nach Ihrer Zustimmung)
• Keine Übertragung von Belegdaten – Texterkennung und Sprachmodell sind enthalten
• Keine Speicherung von Belegdaten; für gemerkte Drehungen nur eine Prüfsumme der Seite und der Winkel (in den Optionen löschbar). Einstellungen und KOST-Listen bleiben lokal im Browser
• Fehlerberichte nur, wenn Sie zustimmen: Belegtext fragt nach der Installation, ohne Antwort noch einmal beim ersten Fehler. Gesendet werden dann Fehlercode, Programmstelle, Belegansicht und die Versionen von Belegtext und Browser an rasch.finance – nie Inhalte aus Belegen. Jederzeit abschaltbar
• Nach dieser Frage öffnet sich einmalig eine kurze Anleitung auf rasch.finance
• Feedback über das Symbol in der Symbolleiste: öffnet ein Formular auf rasch.finance, aus DATEV wird nichts übernommen
• Open Source (MIT): https://github.com/bastiraschi/belegtext

HINWEISE
• Bei Scans ist der Text eine Texterkennung. IBAN und USt-IdNr. prüft Belegtext an der Prüfziffer, Beträge bitte kurz gegenprüfen.
• Inoffizielle Erweiterung ohne Verbindung zur DATEV eG. DATEV ist eine Marke der DATEV eG.
```

## Datenschutzpraktiken (Chrome-Dashboard, Reiter „Datenschutz“)

- **Einziger Zweck (Single purpose):**
  Belegtext erleichtert das Erfassen von Belegen in der Belegansicht von DATEV Unternehmen online: Es legt eine unsichtbare, markier-, durchsuch- und kopierbare Textebene über das angezeigte Belegbild, merkt sich Drehung und Zoom der Belegansicht, bedient sie per Tastenkürzel, macht die Auswahllisten der Belegdetails (z. B. „Geschäftspartner“) direkt per Tastatur durchsuchbar und beschränkt die Felder KOST1/KOST2 auf vom Nutzer hinterlegte Werte. Damit diese Funktionen nach Änderungen an der Belegansicht weiter laufen, meldet die Erweiterung eigene Fehler, wenn der Nutzer zugestimmt hat.
- **Begründung Hostzugriff (`duo-belege.apps.datev.de`, `duo-belegbildanzeige.apps.datev.de`):**
  Die Erweiterung muss in der Belegansicht laufen, um dort die Textebene über den angezeigten Beleg zu legen. DATEV zeigt Belege je nach Oberfläche in einem eigenen Frame (`duo-belegbildanzeige`) oder direkt in der Belege-App (`duo-belege`). Die Erweiterung läuft auf keiner anderen Seite und wird dort nur am Belegbild, an den Knöpfen der Belegansicht (Drehen, Zoom, Seite, nächster Beleg; ausgelöst per Tastenkürzel oder um eine gemerkte Drehung bzw. Größe wiederherzustellen) und an Auswahllisten mit Suchfeld in den Belegdetails aktiv (Cursor ins Suchfeld, Pfeiltasten, Enter, Escape; es werden keine Werte gelesen oder gesetzt) sowie an den Feldern KOST1/KOST2, wenn der Nutzer dafür in den Optionen eine Liste hinterlegt hat (Auswahl am Feld, gewählte ID wird eingetragen; steht dort ein Wert außerhalb der Liste, wird ein Klick auf „Speichern“/„Bereitstellen“ abgefangen und die Auswahl geöffnet).
- **Begründung `offscreen`:**
  Die Texterkennung (Tesseract, im Paket enthalten) braucht einen Web Worker. In der DATEV-Seite selbst ist das nicht möglich: Die Content-Security-Policy der Belegansicht sperrt Worker der Erweiterung, und ein eingebetteter Frame der Erweiterung würde den Tab für andere Erweiterungen sperren. Das Offscreen-Dokument (`src/ocr.html`, Grund `WORKERS`) startet den Worker deshalb außerhalb der Seite. Es bekommt nur das Bild der gerade angezeigten Belegseite, erkennt den Text lokal und gibt ihn an die Seite zurück; nichts wird gespeichert oder übertragen.
- **Begründung `storage`:**
  Speichert die KOST1/KOST2-Listen (ID und Name), die der Nutzer auf der Optionsseite der Erweiterung einträgt, und den Schalter „Weitere Freitexteingaben erlauben“ lokal in `chrome.storage.local`. Die Content Scripts lesen die Listen, um am Feld die Auswahl anzuzeigen; die Listen werden nicht synchronisiert und nicht übertragen. Ebenso lokal liegen die Schalter für Drehung, Zoom und Tastenkürzel, der zuletzt gewählte Zoom und die gemerkten Drehungen (gekürzte Prüfsumme der Belegseite, Seitenzahl und Winkel; kein Inhalt, kein Name, kein Datum; auf der Optionsseite löschbar). Außerdem liegen dort die Antwort des Nutzers zu Fehlerberichten und bis dahin die technischen Angaben zu aufgetretenen Fehlern (Fehlercode, Programmstelle, Ansicht, Versionen).
- **Begründung `scripting` und optionaler Hostzugriff (`duo-belegebank.apps.datev.de`):**
  In der bisherigen Belegansicht liegt das Erfassungsformular in einem eigenen Frame auf `duo-belegebank.apps.datev.de`. Diesen Zugriff fordert die Erweiterung nicht bei der Installation an, sondern nur, wenn der Nutzer auf der Optionsseite „Zugriff erlauben“ klickt (`optional_host_permissions`, `chrome.permissions.request`). Erst dann registriert der Service Worker mit `chrome.scripting.registerContentScripts` die Scripts für die KOST-Auswahl (`src/kostenstellen.js`) und die Tastenkürzel (`src/tasten.js`, bedient dort nur die Pfeile zum nächsten und vorigen Beleg) auf dieser Adresse, dazu `src/kostenstellen-seite.js` im Seitenkontext, das den gewählten Wert über das Eingabe-Widget des Formulars übernimmt (nur dieses eine Feld); wird der Zugriff entzogen, entfernt er die Registrierung. `scripting` wird für nichts anderes verwendet, es wird kein Code in andere Seiten eingeschleust.
- **Remote-Code:** Nein. Sämtlicher Code einschließlich der Texterkennung ist im Paket enthalten.
- **Service Worker:** öffnet nur einmalig nach der Installation die Seite `src/willkommen.html` der Erweiterung (Frage nach Fehlerberichten, danach Anleitung auf rasch.finance) und setzt die Feedbackseite für die Deinstallation (`chrome.tabs.create`, `chrome.runtime.setUninstallURL`, beides ohne Berechtigung). Außerdem legt er das Offscreen-Dokument für die Texterkennung an, reicht ihm die Seitenbilder weiter und registriert nach Zustimmung des Nutzers die KOST-Auswahl für das Formular der bisherigen Ansicht.
- **Fehlerberichte:** Nach der Installation nennt eine Seite der Erweiterung die Daten und fragt nach der Zustimmung; blieb sie unbeantwortet, öffnet sich beim ersten Fehler einmal das Popup mit derselben Frage. Erst nach „Ja“ sendet der Service Worker je Fehler Fehlercode (feste Liste), Stelle im Programmcode der Erweiterung, Belegansicht, Version der Erweiterung sowie Name und Hauptversion des Browsers an `https://rasch.finance/api/fehlerbericht` (Anbieter der Erweiterung, kein Dritter). Keine Fehlertexte, Adressen, Seiteninhalte oder Nutzerkennungen. „Nein“ löscht den aufgezeichneten Fehler; Widerruf jederzeit im Popup.
- **Popup (`action`):** keine Berechtigung. Öffnet auf Klick die Feedbackseite oder die Anleitung auf rasch.finance in einem neuen Tab (`chrome.tabs.create`) und verwaltet die Zustimmung zu Fehlerberichten. Der Link „Einstellungen und Tastenkürzel“ öffnet die Optionsseite der Erweiterung (`chrome.runtime.openOptionsPage`).
- **Optionsseite (`options_ui`):** Schalter für Drehung, Zoom und Tastenkürzel, Löschen gemerkter Drehungen, Pflege der KOST1/KOST2-Listen (Berechtigung `storage`) und Knopf für den optionalen Zugriff auf das Formular der bisherigen Ansicht. Sendet nichts.
- **Datennutzung:** Keine der Kategorien ankreuzen: Die Fehlerberichte enthalten technische Angaben zur Erweiterung selbst und nichts aus den aufgeführten Kategorien (keine personenbezogenen Daten, keine Aktivität, keine Seiteninhalte); die IP-Adresse wird nicht ausgewertet und steht nicht im Bericht. Offengelegt sind sie in Beschreibung, Seite nach der Installation, Popup und Datenschutzerklärung. Verlangt der Store bei der Prüfung eine Angabe, die Kategorie wählen, die er nennt.
- **Bestätigungen:** alle drei Erklärungen bestätigen (kein Verkauf, keine zweckfremde Nutzung, keine Bonitätsprüfung).
- **Datenschutzerklärung (URL):** https://github.com/bastiraschi/belegtext/blob/main/PRIVACY.md

## Testanweisungen (Chrome-Reiter „Testanweisungen“, Edge „Hinweise für die Zertifizierung“)

Benutzername und Passwort leer lassen (kein Testzugang möglich). Zusätzliche Anweisungen, Englisch, höchstens 500 Zeichen:

```
Runs only in DATEV Unternehmen online (duo-belege / duo-belegbildanzeige.apps.datev.de). No test account possible (hardware token login). Overlays a selectable text layer on invoices (PDF text or bundled OCR, offscreen doc) with search, shortcuts, remembered rotation/zoom. Options: KOST1/KOST2 lists restrict those fields; duo-belegebank only after opt-in (optional host + scripting). No document data sent, no remote code. Error reports only after opt-in. github.com/bastiraschi/belegtext
```

## Händlerstatus (EU-Digital-Services-Act)

Beide Stores fragen, ob du als **Händler (Trader)** oder **Nicht-Händler** veröffentlichst.

**Wir veröffentlichen als Händler.** Belegtext ist kostenlos, wird aber von einem Unternehmen herausgegeben und verweist auf dessen Website. Die Händlerangaben (Name, Anschrift, E-Mail, Telefon) entsprechen dem [Impressum von rasch.finance](https://rasch.finance/impressum.html) und werden nur in den Dashboards eingetragen, nicht hier.

Im Chrome Web Store kommen Telefonnummer und Anschrift aus der Händlerverifizierung, nicht aus einem Kontaktfeld. Die Telefonnummer wird per SMS bestätigt und muss deshalb SMS-fähig sein. Ändern lassen sich Name, Telefonnummer und Land nur über eine neue Verifizierung: Händlerstatus kurz auf „Nicht-Händler“ und wieder auf „Händler“ stellen.

## Ablauf

1. Chrome: https://chrome.google.com/webstore/devconsole – einmalig 5 USD Registrierung, dann „Neues Element“ → ZIP hochladen → Einträge ausfüllen → zur Prüfung einreichen.
2. Edge: https://partner.microsoft.com/dashboard/microsoftedge – kostenlos, gleiches ZIP, gleiche Texte.
3. Nach Freigabe die Store-Links in README und auf der Projektseite (rasch.finance/belegtext) eintragen.
