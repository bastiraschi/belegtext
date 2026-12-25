/*
 * Belegtext in beiden DUo-Belegansichten prüfen – ohne DATEV, nur mit den Musterbelegen.
 *
 * Lädt die Erweiterung in Chromium und liefert unter beiden DUo-Adressen eine Testseite, die
 * den Viewer nachbildet: pdf.js 5.4.54 als window.pdfjsLib, Seite in `.canvas-with-overlays > canvas`.
 *   - neu (duo-belege): Viewer in offener Shadow-Root, Content-Security-Policy wie in DUo
 *     (Worker nur von 'self'/*.datev.de, kein blob:)
 *   - bisher (duo-belegbildanzeige): Viewer im Dokument, ohne CSP
 * Je Ansicht drei Belegarten: digitales PDF (Textebene), gescanntes PDF (Texterkennung) und
 * Seitenbild per drawImage (Texterkennung). Auf jeder laufen dieselben Bedienschritte mit echter
 * Maus: Doppelklick auf die Rechnungsnummer, Ziehen über die IBAN (Prüfziffer), Doppelklick auf
 * die USt-IdNr. (Prüfziffer), Strg+C, Doppelklick auf einen DATEV-Erkennungskasten, Klick auf
 * einen Pfeil, den DUo über das Bild legt. Geprüft wird der Kopier-Hinweis; er entsteht im
 * copy-Handler aus dem Text, der in der Zwischenablage landet. Zum Schluss hängt sich eine zweite
 * Erweiterung per Debugger an den Tab und macht einen Screenshot, wie Claude in Chrome
 * (test/fremd-debugger/); das scheitert, sobald Belegtext einen eigenen Frame in die Seite setzt.
 *
 * Neue Features bekommen hier einen eigenen Schritt in SCHRITTE – dann laufen sie automatisch
 * in beiden Ansichten und auf allen Belegarten.
 *
 * Aufruf: npm run ansichten (einmalig vorher: npx playwright install chromium)
 */
import { chromium } from 'playwright';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANSICHTEN, viewerAusliefern } from './viewer.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const EXPECTED = 'RE-2026-04711';
const TIMEOUT_MS = 60000;

const FAELLE = ['digital', 'scan', 'bild'];

/* Bedienschritte auf dem fertigen Layer. muster: Text im Layer (Leerräume flexibel), hinweis: erwarteter Kopier-Hinweis. */
const SCHRITTE = [
  { name: 'Doppelklick Rechnungsnummer', aktion: 'doppelklick', muster: 'RE-2026-04711', hinweis: 'Kopiert: RE-2026-04711' },
  { name: 'Ziehen über IBAN', aktion: 'ziehen', muster: 'DE89 3704 0044 0532 0130 00', hinweis: 'IBAN geprüft – Kopiert: DE89 3704 0044 0532 0130 00' },
  // Die USt-IdNr. der Musterrechnung ist erfunden, ihre Prüfziffer stimmt nicht – der Hinweis muss das sagen.
  { name: 'Doppelklick USt-IdNr.', aktion: 'doppelklick', muster: 'DE123456789', hinweis: 'USt-IdNr.-Prüfziffer falsch – Kopiert: DE123456789' },
  { name: 'Strg+C', aktion: 'strg-c', hinweis: 'USt-IdNr.-Prüfziffer falsch – Kopiert: DE123456789' },
  // DATEVs grüner Erkennungskasten liegt über dem Layer; Doppelklick kopiert seinen Wert.
  { name: 'Doppelklick DATEV-Kasten', aktion: 'kasten', hinweis: 'Kopiert: KASTEN-4711' },
  // DUos Pfeile über dem Bild müssen über dem Textlayer liegen und klickbar bleiben.
  { name: 'Klick auf Pfeil über dem Bild', aktion: 'pfeil' },
  // Suche: findet den Wert über Textstücke hinweg, Escape lässt ihn markiert, Strg+C kopiert ihn.
  { name: 'Suche', aktion: 'suche', eingabe: 're-2026-047', hinweis: 'Kopiert: RE-2026-047' },
  { name: 'Suche nach IBAN ohne Leerzeichen', aktion: 'suche', eingabe: 'DE89370400440532013000', hinweis: 'IBAN geprüft – Kopiert: DE89 3704 0044 0532 0130 00' },
  // Der Beleg wird danach jeweils neu geöffnet; DUo zeigt ihn wieder ungedreht in Seitengröße.
  { name: 'Drehung merken', aktion: 'drehen', muster: 'RE-2026-04711', hinweis: 'Kopiert: RE-2026-04711' },
  { name: 'Tastenkürzel', aktion: 'tasten' },
  { name: 'Zoom merken', aktion: 'zoom' },
  // Andere Erweiterungen (Claude in Chrome) müssen den Tab weiter per Debugger bedienen können.
  { name: 'Screenshot durch fremde Erweiterung', aktion: 'debugger' },
];

/* Im Browser: Bildschirmposition von erstem und letztem Zeichen eines Musters im Layer. */
function positionImLayer(muster) {
  const host = document.getElementById('viewer');
  const layer = (host.shadowRoot ?? host).querySelector('.belegtext-layer');
  const nodes = [];
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  let text = '';
  while (walker.nextNode()) {
    nodes.push({ node: walker.currentNode, start: text.length });
    text += walker.currentNode.data;
  }
  const regex = new RegExp(muster.split(/\s+/).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*'));
  const match = regex.exec(text);
  if (!match) return null;
  const rectAt = (index) => {
    const entry = nodes.findLast((n) => n.start <= index);
    const range = document.createRange();
    range.setStart(entry.node, index - entry.start);
    range.setEnd(entry.node, index - entry.start + 1);
    return range.getBoundingClientRect();
  };
  const first = rectAt(match.index);
  const last = rectAt(match.index + match[0].length - 1);
  const mitte = (r) => ({ x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 });
  const [a, b] = [mitte(first), mitte(last)];
  if (Math.abs(b.y - a.y) > Math.abs(b.x - a.x)) { // quer liegender Text
    return b.y > a.y
      ? { x0: a.x, y0: first.top + 1, x1: b.x, y1: last.bottom - 1 }
      : { x0: a.x, y0: first.bottom - 1, x1: b.x, y1: last.top + 1 };
  }
  return { x0: first.left + 1, y0: a.y, x1: last.right - 1, y1: b.y };
}

async function schritt(page, s, fremd) {
  if (s.aktion === 'debugger') {
    const fehler = await fremd.evaluate((url) => screenshotFehler(url), page.url());
    if (fehler) throw new Error(`${s.name}: ${fehler}`);
    return;
  }
  if (s.aktion === 'pfeil') {
    const pos = await page.evaluate(() => {
      const host = document.getElementById('viewer');
      const r = (host.shadowRoot ?? host).querySelector('#pfeil').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await page.mouse.click(pos.x, pos.y);
    const klicks = await page.evaluate(() => window.pfeilKlicks);
    if (klicks !== 1) throw new Error(`${s.name}: Pfeil hat ${klicks} Klicks bekommen statt 1`);
    return;
  }
  if (s.aktion === 'zoom') {
    // Ein Schritt über „+“ (steht nicht in der Auswahl), dann ein Eintrag der Auswahl.
    await klick(page, 'scale-increment');
    await gemerkt(page, 'ansicht', (w) => w?.zoomWert === '150%');
    await neuOeffnen(page);
    await zustand(page, s.name, { zoom: '150%', drehung: '0', oben: 0 });
    // Beides zusammen: Der Beleg wird beim Öffnen zweimal gezeichnet, erst in der alten Größe.
    await klick(page, 'rotate-right');
    await gemerkt(page, 'drehungen', (w) => w?.length === 1 && w[0][1] === 90);
    await neuOeffnen(page);
    await zustand(page, `${s.name} mit Drehung`, { zoom: '150%', drehung: '90' });
    await klick(page, 'rotate-left');
    await gemerkt(page, 'drehungen', (w) => w?.length === 0);
    for (const wert of ['Seitenbreite', 'Seitengröße']) {
      await page.locator('#zoom').click();
      await page.getByRole('option', { name: wert }).click();
      await gemerkt(page, 'ansicht', (w) => w?.zoomWert === wert);
      await page.evaluate(() => {
        const host = document.getElementById('viewer');
        (host.shadowRoot ?? document).activeElement?.blur();
      });
      await neuOeffnen(page);
      await zustand(page, s.name, { zoom: wert, drehung: '0' });
      const fokus = await page.evaluate(() => {
        const host = document.getElementById('viewer');
        return (host.shadowRoot ?? document).activeElement?.id === 'zoom';
      });
      if (fokus) throw new Error(`${s.name}: Zoomauswahl hat sich den Fokus geholt`);
    }
    return;
  }
  if (s.aktion === 'tasten') {
    const ohneZugriff = new URL(page.url()).hostname !== 'duo-belege.apps.datev.de'; // Pfeile liegen im Formular
    const vorher = await page.evaluate(() => window.pfeilKlicks);
    for (const [taste, soll] of [
      ['Alt+r', { drehung: '90' }], ['Alt+l', { drehung: '0' }],
      ['Alt++', { zoom: '150%' }], ['Alt+-', { zoom: '100%' }],
    ]) {
      await page.keyboard.press(taste);
      await zustand(page, taste, soll);
    }
    await hinweisWeg(page);
    await page.keyboard.press('Alt+n');
    if (ohneZugriff) { // Mit Zugriff: test/tasten.mjs
      await hinweisIst(page, 'Alt+N und Alt+V brauchen „Zugriff erlauben“ in den Belegtext-Einstellungen');
      return;
    }
    const klicks = await page.evaluate(() => window.pfeilKlicks) - vorher;
    if (klicks !== 1) throw new Error(`Alt+N: Pfeil hat ${klicks} Klicks bekommen statt 1`);
    return;
  }
  if (s.aktion === 'drehen') {
    // Zurückgedreht wird am Ende, damit nichts gemerkt bleibt und die übrigen Schritte ungedreht laufen.
    await klick(page, 'rotate-left');
    await gemerkt(page, 'drehungen', (w) => w?.length === 1 && w[0][1] === 270);
    await neuOeffnen(page);
    await zustand(page, s.name, { drehung: '270' });
    if (page.url().endsWith('fall=digital')) { // quer liegende Scans liest die Texterkennung nicht
      await schritt(page, SCHRITTE[0], fremd);
      const satz = 'Sehr geehrte Damen und Herren';
      await schritt(page, { name: 'Ziehen im quer liegenden Text', aktion: 'ziehen', muster: satz, hinweis: `Kopiert: ${satz}` }, fremd);
    }
    // Der Textlayer dreht mit: Um 180° weiter steht die Seite auf dem Kopf, um 90° wieder richtig.
    await klick(page, 'rotate-right');
    await gemerkt(page, 'drehungen', (w) => w?.length === 0);
    await neuOeffnen(page);
    await zustand(page, s.name, { drehung: '0' });
  }
  await hinweisWeg(page);
  if (s.aktion === 'strg-c') {
    await page.keyboard.press('Control+C');
  } else if (s.aktion === 'suche') {
    await page.keyboard.press('Control+F');
    const feld = page.getByRole('textbox', { name: 'Im Beleg suchen' });
    await feld.fill(s.eingabe);
    const stand = await page.locator('.belegtext-suche [role="status"]').textContent();
    if (!/^1 von \d$/.test(stand)) throw new Error(`${s.name}: erwartet Treffer 1, war „${stand}“`);
    await feld.press('Escape');
    if (await page.locator('.belegtext-suche').count()) throw new Error(`${s.name}: Leiste nach Escape noch offen`);
    await page.keyboard.press('Control+C');
  } else {
    const pos = s.aktion === 'kasten'
      ? await page.evaluate(() => {
        const host = document.getElementById('viewer');
        const r = (host.shadowRoot ?? host).querySelector('.ocr-wrapper').getBoundingClientRect();
        return { x0: r.left + 4, y0: (r.top + r.bottom) / 2, x1: r.right - 4, y1: (r.top + r.bottom) / 2 };
      })
      : await page.evaluate(positionImLayer, s.muster);
    if (!pos) throw new Error(`„${s.muster}“ nicht im Layer`);
    if (s.aktion !== 'ziehen') {
      await page.mouse.dblclick((pos.x0 + pos.x1) / 2, pos.y0);
    } else {
      await page.mouse.move(pos.x0, pos.y0);
      await page.mouse.down();
      await page.mouse.move((pos.x0 + pos.x1) / 2, (pos.y0 + pos.y1) / 2, { steps: 5 });
      await page.mouse.move(pos.x1, pos.y1, { steps: 5 });
      await page.mouse.up();
    }
  }
  await hinweisIst(page, s.hinweis, s.name);
}

/** Hinweis des vorigen Schritts ausblenden, damit hinweisIst() nur den neuen sieht. */
const hinweisWeg = (page) => page.evaluate(() => document.querySelector('.belegtext-toast')?.classList.remove('belegtext-toast--visible'));

async function hinweisIst(page, soll, schritt = 'Hinweis') {
  const hinweis = await page.waitForFunction(() => {
    const el = document.querySelector('.belegtext-toast.belegtext-toast--visible');
    return el ? el.textContent : null;
  }, null, { timeout: 3000 }).then((h) => h.jsonValue(), () => '(kein Hinweis)');
  if (hinweis !== soll) throw new Error(`${schritt}: erwartet „${soll}“, war „${hinweis}“`);
}

/* DUos Knöpfe mit echter Maus: Belegtext wertet nur Klicks des Nutzers als Eingabe. */
const klick = (page, name) => page.locator(`#top-command-bar-button-${name}`).click();

/** Wartet, bis der Wert in chrome.storage.local steht. */
async function gemerkt(page, schluessel, passt) {
  const ende = Date.now() + 5000;
  let wert;
  do {
    wert = await eigen.evaluate(async (k) => (await chrome.storage.local.get(k))[k], schluessel);
    if (passt(wert)) return;
    await page.waitForTimeout(50);
  } while (Date.now() < ende);
  throw new Error(`„${schluessel}“ nicht wie erwartet gemerkt, war ${JSON.stringify(wert)}`);
}

/** Beleg wie beim Blättern neu öffnen und auf den Textlayer warten. */
async function neuOeffnen(page) {
  await page.evaluate(() => window.belegZeigen());
}

async function zustand(page, schritt, soll) {
  await page.waitForFunction((soll) => {
    const ist = window.zustand();
    const host = document.getElementById('viewer');
    const layer = (host.shadowRoot ?? host).querySelector('.belegtext-layer');
    return Object.keys(soll).every((k) => ist[k] === soll[k]) && layer?.childElementCount > 0;
  }, soll, { timeout: 20000 }).catch(async () => {
    throw new Error(`${schritt}: erwartet ${JSON.stringify(soll)} mit Textlayer, war ${JSON.stringify(await page.evaluate(() => window.zustand()))}`);
  });
}

const [nurAnsicht, nurFall] = process.argv.slice(2); // „neu“/„bisher“ und Belegart, sonst alles
const fremdDebugger = join(root, 'test/fremd-debugger');
const profile = mkdtempSync(join(tmpdir(), 'belegtext-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium', // Erweiterungen laufen nicht in der headless shell
  headless: true,
  viewport: { width: 1000, height: 1300 }, // ganze Seite sichtbar, damit die Maus jede Stelle erreicht
  args: [`--disable-extensions-except=${root},${fremdDebugger}`, `--load-extension=${root},${fremdDebugger}`],
});
const istFremd = (w) => w.url().endsWith('/background.js') && !w.url().endsWith('/src/background.js');
const fremd = context.serviceWorkers().find(istFremd) ?? await context.waitForEvent('serviceworker', istFremd);
const istEigen = (w) => w.url().endsWith('/src/background.js');
const eigen = context.serviceWorkers().find(istEigen) ?? await context.waitForEvent('serviceworker', istEigen);

let fehler = 0;
try {
  for (const ansicht of ANSICHTEN.filter((a) => !nurAnsicht || a.name.startsWith(nurAnsicht))) {
    await viewerAusliefern(context, ansicht);

    for (const fall of FAELLE.filter((f) => !nurFall || f === nurFall)) {
      const page = await context.newPage();
      const warnings = [];
      page.on('console', (m) => { if (/Belegtext|Content Security Policy/.test(m.text())) warnings.push(m.text()); });
      const started = Date.now();
      let result;
      try {
        await page.goto(`${ansicht.origin}/test?fall=${fall}`);
        const text = await page.waitForFunction((expected) => {
          const host = document.getElementById('viewer');
          const layer = (host.shadowRoot ?? host).querySelector('.belegtext-layer');
          return layer?.textContent.includes(expected) ? layer.textContent : null;
        }, EXPECTED, { timeout: TIMEOUT_MS }).then((h) => h.jsonValue());
        const sekunden = ((Date.now() - started) / 1000).toFixed(1);
        for (const s of SCHRITTE) await schritt(page, s, fremd);
        result = `ok (Layer nach ${sekunden} s, ${text.length} Zeichen, ${SCHRITTE.length} Bedienschritte)`;
      } catch (err) {
        fehler++;
        result = `FEHLER: ${err.message.split('\n')[0]}${warnings.length ? `\n      ${warnings.join('\n      ')}` : ''}`;
      }
      console.log(`${ansicht.name.padEnd(36)} ${fall.padEnd(8)} ${result}`);
      await page.close();
    }
  }
  // Fehlerfreie Abläufe dürfen keinen Fehlerbericht erzeugen, auch die Selbstprüfung nicht.
  const berichte = await eigen.evaluate(async () => (await chrome.storage.local.get('fehlerberichte')).fehlerberichte?.offen ?? []);
  if (berichte.length) {
    fehler++;
    console.log(`Fehlerberichte ohne Fehler: ${berichte.map((b) => `${b.ansicht}/${b.code} ${b.ort}`).join(', ')}`);
  }
} finally {
  await context.close();
  rmSync(profile, { recursive: true, force: true });
}

if (fehler) {
  console.error(`\n${fehler} Fall/Fälle fehlgeschlagen.`);
  process.exit(1);
}
console.log(nurAnsicht ? '\nAusgewählte Fälle bestanden.' : '\nAlle Fälle in beiden Ansichten bestanden.');
