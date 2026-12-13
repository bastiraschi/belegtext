# Belegtext – Projektkontext für Claude Code

Chrome-/Edge-Erweiterung (Manifest V3), die Text in der Belegansicht von DATEV Unternehmen online (DUo) markier- und kopierbar macht. Herausgeber: rasch.finance. Projektseite: https://rasch.finance/belegtext/ (Quelle im Website-Repo `MrNic3Guy030/Website` unter `belegtext/`). Veröffentlichungsplan, Händlerangaben und Entwürfe für Community-/LinkedIn-Beiträge liegen privat im Website-Repo unter `docs/`.

Arbeitssprache Deutsch (Code-Kommentare, UI-Texte, Doku). Keine Emojis. Deutsche Anführungszeichen „…“ in Texten.

## Arbeitsweise

- Keine Rückwärtskompatibilität: Bei Interface-Änderungen alle Aufrufstellen im selben Change anpassen, keine Adapter.
- „Rewrite, don't staple“: Bei geänderten Anforderungen so umschreiben, als wäre die neue Version von Anfang an der Plan gewesen.
- Keine Fallbacks oder Defaults, außer für Fehler, die tatsächlich erwartet werden und sinnvoll behandelt werden.
- Als Berater auftreten: eigene Einschätzung, klare Empfehlung, Annahmen hinterfragen.

## Zwei DUo-Ansichten, jedes Feature in beiden

DATEV betreibt zwei Belegansichten parallel, und Nutzer haben je nach Mandant oder Umstellungsstand die eine oder die andere. Jedes Feature und jeder Fix muss in beiden funktionieren; kein Nutzer bleibt zurück.

| | bisherige Ansicht | neue Ansicht (seit Nov. 2026) |
|---|---|---|
| Adresse des Viewers | `duo-belegbildanzeige.apps.datev.de` als Frame in `duo-belegebank` | `duo-belege.apps.datev.de`, kein Frame |
| DOM | Viewer im Dokument | Web Component mit offener Shadow-Root (`composedPath()[0]`, Suche pro Root, CSS per `<link>` in die Root) |
| CSP | lässt Blob-Worker zu | `script-src 'self' … *.datev.de`, kein `worker-src`: keine Blob-Worker, keine Worker aus der Erweiterung |
| Erfassungsformular | AngularJS in `duo-belegebank` (nicht in `matches`, nur optionaler Hostzugriff) | Angular-Seitenpanel im selben Dokument |

Aufbau in zwei Schichten: Was von der Ansicht abhängt, steht nur an den folgenden Stellen; alles andere (Textlayer, Texterkennung und ihre Filter, Markieren, Doppelklick, Kopieren, Prüfung von IBAN/USt-IdNr./FIN in `src/pruefung.js`) ist ein gemeinsames Paket und weiß nicht, in welcher Ansicht es läuft. Wer eine dieser Stellen anfasst oder eine neue braucht, prüft beide Ansichten:
- Adressen: `manifest.json` (`content_scripts.matches`, `web_accessible_resources.matches`, `optional_host_permissions`) und die dynamische Registrierung für `duo-belegebank` in `src/background.js`.
- DOM-Zugriff: `queryAllRoots`, `canvas.closest(…)` (bleibt in der Root), `stylesIn(host.getRootNode())`, `composedPath()[0]`, `layerAt(root, …)`. Nie `document.querySelector`/`event.target`/`document.elementsFromPoint` für Viewer-Elemente.
- Laufzeitumgebung der Seite (CSP): Alles, was die Seite selbst starten müsste (Worker, Skripte, Verbindungen), läuft im Offscreen-Dokument der Erweiterung (`src/ocr.html`), nicht in MAIN. Was in MAIN läuft, darf nur DOM und Canvas der Seite nutzen. **Nie Frames, `<embed>` oder `<object>` mit `chrome-extension://`-Adresse in die Seite setzen:** Das sperrt den Tab für andere Erweiterungen, die ihn per `chrome.debugger` bedienen (Claude in Chrome: „Cannot access a chrome-extension:// URL of different extension“, Bug-Report 8.12.2026). Ein `<link>` aufs Stylesheet ist unkritisch (getestet).
- Formular: `src/auswahlsuche.js` gilt nur für die neue Ansicht (bewusst, siehe Tabelle). `src/kostenstellen.js` läuft in beiden: neu per Manifest auf `duo-belege`, bisher auf `duo-belegebank`, das `src/background.js` per `chrome.scripting.registerContentScripts` erst registriert, wenn der Nutzer in den Optionen den optionalen Zugriff erteilt hat (keine Zustimmungsabfrage beim Update für alle).

Vor jedem PR, der Verhalten ändert:
1. `npm run ansichten` – lädt die Erweiterung und führt auf digitalem PDF, Scan und Seitenbild in beiden Ansichten (neue mit Shadow DOM und DUo-CSP) dieselben Bedienschritte mit echter Maus aus: Doppelklick, Ziehen über die IBAN, USt-IdNr., Strg+C, DATEV-Kasten, Klick auf einen DUo-Pfeil über dem Bild, zum Schluss ein Screenshot durch eine zweite Erweiterung per `chrome.debugger` (`test/fremd-debugger/`, wie Claude in Chrome). Neue Features bekommen dort einen eigenen Schritt in `SCHRITTE` und laufen damit automatisch in allen sechs Kombinationen.
2. Was nur im Formular wirkt, prüft `npm run ansichten` nicht. Für die KOST-Auswahl gibt es `npm run formular` (Nachbau beider Formulare, neue mit DUo-CSP; die bisherige mit einer Kopie der Erweiterung, in der der optionale Zugriff schon erteilt ist). Neue Formular-Features dort als Schritt ergänzen. Gilt ein Feature nur für eine Ansicht (z. B. `src/auswahlsuche.js`): im PR sagen, warum, und mit Sebastian klären, ob die andere nachgezogen wird. Neue Adressen nie in `matches`, sondern als `optional_host_permissions` mit Zustimmung in den Optionen: eine neue Adresse in `matches` heißt Zustimmungsabfrage beim Update für alle Nutzer. Die echten DOM-Strukturen der Formulare kennt der Nachbau nur vermutet; Live-Test durch Sebastian ist hier Pflicht.
3. Live-Test in DUo durch Sebastian in beiden Ansichten, soweit er beide erreicht.
4. Neue Erkenntnisse über eine Ansicht (CSP, DOM, Frames) unten unter „Erkenntnisse über DUo“ ergänzen und in `test/ansichten.mjs` nachbilden.

## Unverhandelbare Invarianten

1. **Keine Browser-Berechtigungen** im Manifest außer `offscreen` (Texterkennung; von Sebastian am 8.12.2026 freigegeben, siehe Architektur), `storage` (KOST-Listen lokal) und `scripting` (KOST-Auswahl in `duo-belegebank` nach Zustimmung; beide von Sebastian am 13.12.2026 freigegeben), alle ohne Warnhinweis. Hostzugriff fest nur über `content_scripts.matches` auf `https://duo-belege.apps.datev.de/*` und `https://duo-belegbildanzeige.apps.datev.de/*` (Chrome zeigt dafür bei der Installation einen Zugriffshinweis; in Texten deshalb „Zugriff nur auf die Belegansicht“, nie „keine Berechtigungen“), optional `https://duo-belegebank.apps.datev.de/*` (`optional_host_permissions`, erteilt der Nutzer in den Optionen). `chrome.tabs.create`, `chrome.runtime.setUninstallURL` und das Popup am Erweiterungssymbol (`action.default_popup`) brauchen keine.
2. **Keine Datenübertragung.** Kein fetch/XHR aus der Erweiterung zu Dritten, keine Telemetrie, kein nachgeladener Code (MV3-Regel). OCR-Engine und Sprachmodell liegen gebündelt in `vendor/`. Einzige Verbindungen nach außen sind Seiten auf rasch.finance, die in einem neuen Tab geöffnet werden: `src/background.js` öffnet einmalig nach der Installation `rasch.finance/belegtext/start/?v=<version>` und setzt `rasch.finance/belegtext/feedback/?v=<version>` als Deinstallationsseite; das Popup (`src/popup.js`) öffnet auf Klick `rasch.finance/belegtext/feedback/?v=<version>&typ=<problem|idee|lob>` oder die Anleitung. Übergeben werden nur Versionsnummer und Kategorie, nie Daten aus DATEV. Das Popup sendet selbst nichts; abgeschickt wird das Formular auf rasch.finance.
3. **Keine Werbung oder Markenhinweise in der DATEV-Oberfläche.** Der Verweis auf rasch.finance läuft ausschließlich über Store-Eintrag, Projektseite (`rasch.finance/belegtext/`), Willkommensseite nach Installation, README.
4. **Nie echte Belege** in Repo, Issues, Screenshots oder Tests. Nur `store/musterbelege/`. Das Repo ist öffentlich: auch keine Mandanten- oder Beraternummern, Zugangsdaten, DATEV-internen Schnittstellendetails und keine personenbezogenen Daten (Namen, Anschriften, Telefonnummern) – für Anbieterangaben auf das Impressum von rasch.finance verweisen.
5. **In DUo nichts speichern, bereitstellen oder übergeben.** Kein Klick auf „Speichern und weiter“. Den Login macht ausschließlich ein Mensch.

## Architektur

`src/belegtext.js` läuft in der MAIN-World der Seite mit dem Viewer ab `document_start`, davor `src/pruefung.js` (DOM-freie Regeln: OCR-Wortfilter und Prüfziffern für IBAN, USt-IdNr. und FIN; europäische FINs haben keine Pflicht-Prüfziffer, also nie als falsch melden; stellt `BelegtextPruefung` bereit, damit `test/` dieselben Regeln prüft), `src/bridge.js` in der isolierten Welt (übergibt per `data-belegtext-base` die Basis-URL der Erweiterung für `src/belegtext.css` und ist die Brücke zur Texterkennung, weil `chrome.runtime` in MAIN nicht existiert). Das CSS steht nicht im Manifest, sondern wird als `<link>` in jede Root gehängt, in der ein Layer entsteht (Dokument und Shadow-Root des Viewers), weil Manifest-CSS nicht in Shadow DOM wirkt. `src/auswahlsuche.js` (isolierte Welt, nur `duo-belege`, mit Manifest-CSS `src/auswahlsuche.css`, weil die Liste im Hauptdokument liegt) setzt beim Öffnen einer Auswahlliste mit Suchfeld (Geschäftspartner) den Fokus ins Suchfeld und ergänzt dort Pfeiltasten/Enter/Escape; erkennt die Liste nur über ARIA (`role=combobox` + `aria-controls` → `role=listbox` mit `input` und `role=option`). DATEVs Suchfeld stoppt alle `keydown` (deshalb wirken Pfeile dort nativ nicht), und Material holt den Fokus nach dem Öffnen auf das Auswahlfeld zurück (deshalb `focusin`-Umleitung). Enter klickt nur den per Pfeil markierten Eintrag; Escape wird als `keydown` mit `keyCode` 27 am Auswahlfeld zugestellt. Live-Tests an der echten Liste nie mit Enter oder Tippen, solange der Fokus auf dem Auswahlfeld liegt: Material-Typeahead plus Enter wählt einen anderen Eintrag. Die Texterkennung läuft im Offscreen-Dokument `src/ocr.html`/`src/ocr.js` (Berechtigung `offscreen`, Grund `WORKERS`, eins für alle Tabs, Tesseract wird nach 5 min Leerlauf beendet). Weg: `belegtext.js` schickt per `window.postMessage` einen `MessagePort` an `bridge.js`, darüber das Seitenbild als `ImageBitmap`; `bridge.js` macht daraus ein PNG (`data:`-URL, weil Runtime-Nachrichten JSON sind) und schickt es per `chrome.runtime.sendMessage` an `src/background.js`, der das Offscreen-Dokument bei Bedarf anlegt und weiterleitet; zurück kommen die gefilterten Zeilen. Grund: Die CSP von `duo-belege` erlaubt Worker nur von `*.datev.de` (kein `blob:`), Worker aus der Erweiterung scheitern an der Same-Origin-Regel, ein Service Worker kann keine Worker starten, und ein Frame der Erweiterung in der Seite (so bis 1.3.1) sperrt den Tab für Claude in Chrome. Im Offscreen-Dokument startet Tesseract mit `workerBlobURL: false`, weil die Erweiterungs-CSP nur `'self'` erlaubt. Dort nie `<img>.decode()` verwenden: Das Dokument wird nie gezeichnet, `decode()` bleibt hängen (gemessen); stattdessen `createImageBitmap(blob)`. In `web_accessible_resources` steht nur `src/belegtext.css`. `src/kostenstellen.js` (isolierte Welt, Manifest-CSS `src/kostenstellen.css`) legt an den Feldern KOST1/KOST2 eine Auswahl aus den Listen an, die der Nutzer in `src/optionen.html` pflegt (`chrome.storage.local`, Schlüssel `kostenstellen`: `kost1`/`kost2` als `{id, name}`, `freitext`); erkennt die Felder an der id (bisherige Ansicht: `field_KOST_1`/`field_KOST_2`) oder an der Beschriftung (Texte vor dem Vergleich auf einfache Leerzeichen gebracht; `aria-label`, `label for`, `name`/`formcontrolname`, Text der umgebenden Container, solange sie nur dieses eine Feld enthalten: „KOST1:“, „KOST 2“, „Kostenstelle 1“). Die Optionsseite ist eine Tabelle ID | Name; die ID-Spalte lässt nur DATEV-zulässige Zeichen zu (Dok.-Nr. 9264547: Ziffern, a–z, A–Z ohne Umlaute, Leerzeichen) und höchstens die eingestellte Länge (`laenge`, Dok.-Nr. 9240176: Standard 8, je Mandant bis 36). Ohne Freitext fängt es `beforeinput` ab (Tippen filtert nur die Liste) und sperrt Speichern: ein `click` auf einen Knopf mit „Speichern“/„Bereitstellen“ (bzw. `submit` eines Formulars mit dem Feld) wird in der Capture-Phase am `window` abgefangen, solange ein KOST-Feld einen Wert außerhalb der Liste hat; der Fokus springt ins Feld, die Liste öffnet sich mit Hinweis. Andere Speicherwege (Tastenkürzel, automatisches Speichern) kennt der Nachbau nicht. `autocomplete=off` an erkannten Feldern, damit Chromes Eingabehistorie keine alten Werte anbietet, die Auswahl setzt den Wert per nativem Setter mit `input`/`change`, damit Angular und AngularJS ihn übernehmen. `src/background.js` (Service Worker) öffnet Anleitung und Feedbackseite, leitet an die Texterkennung weiter und gleicht die Registrierung von `src/kostenstellen.js` für `duo-belegebank` mit dem erteilten optionalen Zugriff ab, `src/popup.html`/`popup.js`/`popup.css` ist das Popup am Erweiterungssymbol (Feedback in drei Kategorien, Anleitung), siehe Invariante 2. Die Seiten liegen im Website-Repo `MrNic3Guy030/Website` unter `belegtext/`.

Zwei Hooks, beide liefern eine **exakte** Zuordnung „was liegt in welchem Canvas“:

- **pdf.js-Pfad:** `PDFPageProxy.prototype.render` wird gepatcht. pdf.js exportiert die Klasse nicht; der Prototyp kommt über ein minimal erzeugtes PDF. Die Zuweisung von `window.pdfjsLib` wird per Setter abgefangen, damit der Hook vor dem ersten Rendern sitzt (Viewer rendert frühestens nach ca. 500 ms).
- **Seitenbild-Pfad:** `CanvasRenderingContext2D.prototype.drawImage` wird gepatcht. Gezeichnete `<img>`-Elemente (Blob-URL) sind direkt die OCR-Quelle.

Layer-Aufbau pro Seite in `.canvas-with-overlays`:
- Seite mit Textebene → pdf.js `TextLayer`.
- Gescannte PDF-Seite → in 300 dpi rendern → Tesseract.
- Seitenbild → 3-fach hochskalieren → Tesseract.

Markieren: eigene Zieh-Logik (`caretNear` + zeichengenaue Messung `offsetAt` per Range-Rects). Doppelklick ebenfalls eigen (`selectToken`): markiert die Zeichenkette bis zum nächsten Leerzeichen, auch über Textstücke hinweg, in die das PDF sie zerlegt hat (Chrome trennt nativ an Bindestrich und Punkt: „IN-85951534“ ergäbe „IN“); umschließende Klammern, Anführungszeichen und Satzzeichen am Ende fallen weg. Dreifachklick bleibt nativ. Ziehen und Doppelklick kopieren sofort; Strg+C zusätzlich. Der Layer holt sich beim Mausklick den Fokus.

DATEVs eigene Erkennungskästen (grün/orange, `.ocr-wrapper:not(.ocr-no-text)`) liegen per CSS über dem Layer (z-index 6, Status-Hinweis 7) und bleiben bedienbar; Doppelklick auf einen Kasten kopiert DATEVs erkannten Wert.

## Erkenntnisse über DUo (Stand 22.11.2026)

- **Neue Belegansicht (seit Nov. 2026):** `duo-belege.apps.datev.de` (Angular, Belegdetails mit Seitenpanel). Der Viewer ist kein Frame mehr, sondern die Web Component `abba-web-component` mit **offener Shadow-Root** im Hauptdokument; darin derselbe DOM wie unten (`.canvas-with-overlays` > `canvas`, `.ocr-wrapper`), pdf.js 5.4.54 weiterhin als `window.pdfjsLib`. Folgen: `event.target` ist der Shadow-Host (deshalb `composedPath()[0]`), `document.elementsFromPoint`/`querySelectorAll` enden am Host, Manifest-CSS greift nicht. `window.getSelection().setBaseAndExtent` mit Knoten in der Shadow-Root funktioniert in Chrome. CSP der Seite: `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' *.datev.de`, kein `worker-src` (fällt auf `script-src` zurück); DATEVs eigenes pdf.js läuft dort deshalb mit „fake worker“. Frames von `chrome-extension://` (web-accessible) lädt Chrome trotz `frame-src *.datev.de`; den Texterkennungs-Frame bis 1.3.1 entfernte die Seite aber teils kurz nach dem Anlegen wieder (live beobachtet 30.11.2026). Seit 1.3.2 gibt es keinen Frame mehr. Die Pfeile zum nächsten/vorigen Beleg liegen per Slot absolut über dem Bild, im Baum nach `.canvas-with-overlays` und ohne z-index; deshalb bekommt `.canvas-with-overlays` `isolation: isolate`, sonst verdeckt der Textlayer (z-index 5) sie beim Zoomen.
- **Bisherige Frame-Kette:** `duo-apphost.apps.datev.de` → `duo-belegebank.apps.datev.de` (AngularJS, Erfassungsformular) → `duo-belegbildanzeige.apps.datev.de` (Viewer, Angular, pdf.js 5.4.54 als `window.pdfjsLib`). Alle cross-origin zueinander.
- **Erfassungsformular bisher (`duo-belegebank`, live 13.12.2026):** KOST-Felder sind `input.datevInputField` mit id `field_KOST_1`/`field_KOST_2` in `div.datevInputFrame` > `div.datevFrameInner` > `div.datevInputTypeText`; die Beschriftung „KOST1:“ steht als eingerückter Text in einem Nachbar-Container (roh weit über 40 Zeichen Leerraum).
- **Viewer-DOM:** `abba-document-wrapper` > … > `abba-file-wrapper` > `.canvas-wrapper` > `.canvas-with-overlays` (position: relative) > `canvas`. Nicht sichtbare Seiten haben Canvas-Puffer 0×0 (Lazy Rendering).
- Strg+C ging anfangs an den Belegebank-Frame, weil `preventDefault` auf `mousedown` den Fokuswechsel verhindert – daher `layer.focus()`.
- Weitere Notizen (Schnittstellen, Testaufbau) liegen privat im Website-Repo unter `docs/belegtext-duo-notes.md`. Nichts davon ins öffentliche Repo, in Issues oder Commit-Texte übernehmen.

## Verworfene Ansätze (nicht erneut versuchen)

- **Pixelvergleich** zur Zuordnung Canvas ↔ PDF-Seite: unterscheidet keine Belege mit gleichem Layout und anderen Ziffern (gemessen) – Gefahr, Text des falschen Belegs zu kopieren.
- **PerformanceObserver / „zuletzt geladenes Dokument“** als Zuordnung: unsicher bei Vorabladen und Zurückblättern.
- **pdf.js-`endOfContent`-Selection-Logik** portiert: kollidiert mit nativer Markierung, Sprünge. Ersetzt durch eigene Zieh-Logik.
- **`caretPositionFromPoint`** für die Zeichenposition: trifft an Wortkanten den Layer statt des Spans.
- **OCR ohne Hochskalieren** bei Seitenbildern: falsche IBAN-Ziffern mit Konfidenz 77.
- **Texterkennung in einem Frame der Erweiterung in der DUo-Seite** (bis 1.3.1): sperrt den Tab für Claude in Chrome und andere Debugger-Erweiterungen. Ersetzt durch das Offscreen-Dokument.

## OCR-Parameter (begründet, nicht ohne Messung ändern)

Stehen in `src/pruefung.js`. Messen mit `npm run messen` (Musterrechnung in fünf Varianten, Felder und Fehlwörter); eine Änderung nur übernehmen, wenn die Summe nicht schlechter wird. Stand 1.2.0: 94/100 Felder, 782 richtige Wörter, 8 Fehlwörter (1.1.0: 91, 778, 12). Die Messung rendert mit pdf.js in Node, nicht im Browser – kleine Abweichungen zur Erweiterung sind möglich.

- `OCR_MIN_CONFIDENCE = 30`: Rauschen (Linien, Kästchen) lag bei 0–15, echte Felder meist > 60.
- `OCR_ALWAYS_KEEP` = 4 Buchstaben/Ziffern oder reine Zahl: Belegnummer in DATEVs grüner Markierung hatte Konfidenz 15, USt-IdNr. der Musterrechnung 0, Mengen um 23.
- `OCR_LINE_NOISE` = drei gleiche Buchstaben hintereinander bei unsicheren Wörtern: Tabellenlinien („LLLLLLLa0Gß…“, „EEE“) kamen sonst über `OCR_ALWAYS_KEEP` in den Layer.
- `OCR_JOIN_GAP = 0.25` Zeichenhöhe, nur zwischen Buchstaben/Ziffern: Tesseract trennt „DE123456789“ mit 0,15 Zeichenhöhe Lücke; echte Wortabstände liegen um 0,5. Ohne die Buchstaben/Ziffern-Bedingung klebten im Seitenbild „19 %“ und „61,98 €“ zusammen (gemessen).
- Tesseract.js 7.0.0, Core 7.0.0 (nur LSTM-Varianten), Sprachmodell `deu` 4.0.0_best_int. Prüfsummen im README.

## Testen

- `npm test` (Regeln), `npm run messen` (Texterkennung an den Musterbelegen), `npm run ansichten` (Erweiterung in beiden DUo-Ansichten, Playwright; einmalig `npx playwright install chromium`) und `npm run formular` (KOST-Auswahl an Nachbauten beider Formulare) nach `npm install`; alles läuft ohne DATEV.
- Mit `claude --chrome` in einer eingeloggten Sitzung. Den Login macht immer ein Mensch, nie Claude.
- Nach Änderungen an der installierten Erweiterung: `chrome://extensions` → Belegtext → Neu laden, DUo-Tab neu laden.
- Testaufbau ohne Neuinstallation: siehe private Notizen.

## Release

`store/listing.md` ist die einzige Quelle für alle Texte in den Store-Dashboards (Beschreibung, Datenschutzpraktiken, Testanweisungen, Händlerangaben), `store/screenshots.md` für die Screenshot-Motive. Wer Verhalten, Berechtigungen, Netzwerkzugriffe oder Bedienung ändert, passt im selben Change `store/listing.md`, bei sichtbaren Änderungen `store/screenshots.md`, README, PRIVACY.md und die Landingpage (`belegtext/index.html` im Website-Repo, inkl. FAQ) an und überträgt die Änderungen beim nächsten Upload in beide Dashboards.

1. Version in `manifest.json` erhöhen, `CHANGELOG.md` ergänzen.
2. Geänderte Store-Texte vorher im Chrome-Dashboard eintragen und speichern (nicht einreichen): Beschreibung, Datenschutz-Reiter und Testanweisungen mit `store/listing.md`, Screenshots mit `store/screenshots.md` abgleichen. Die API setzt nur das Paket.
3. Nach dem Merge unter Actions → Release → „Run workflow“ auf `main` starten (https://github.com/bastiraschi/belegtext/actions/workflows/release.yml). `.github/workflows/release.yml` liest die Version aus `manifest.json`, baut mit `./scripts/build.sh` das ZIP `dist/belegtext-<version>-store.zip`, lädt es über die Chrome Web Store API (v2, `scripts/chrome-store-upload.sh`) hoch, reicht es zur Prüfung ein und legt Tag `v<version>` und GitHub-Release mit dem ZIP an. Einrichtung der Secrets: `store/chrome-web-store-api.md`. Claude-Sitzungen können weder Tags pushen noch Workflows starten; den Knopf drückt Sebastian.
4. Edge Add-ons manuell im Partner Center hochladen, Texte ebenso abgleichen.
