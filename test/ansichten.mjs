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
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const EXPECTED = 'RE-2026-04711';
const TIMEOUT_MS = 60000;

const CSP_NEU = "default-src 'none'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' *.datev.de; "
  + "connect-src 'self' *.datev.de; img-src 'self' data: blob: *.datev.de; frame-src *.datev.de; "
  + "style-src 'self' *.datev.de 'unsafe-inline'; font-src 'self' *.datev.de";

const ANSICHTEN = [
  { name: 'neu (duo-belege, Shadow DOM, CSP)', origin: 'https://duo-belege.apps.datev.de', shadow: true, csp: CSP_NEU },
  { name: 'bisher (duo-belegbildanzeige)', origin: 'https://duo-belegbildanzeige.apps.datev.de', shadow: false, csp: null },
];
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
  return { x0: first.left + 1, y0: (first.top + first.bottom) / 2, x1: last.right - 1, y1: (last.top + last.bottom) / 2 };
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
  await page.evaluate(() => document.querySelector('.belegtext-toast')?.classList.remove('belegtext-toast--visible'));
  if (s.aktion === 'strg-c') {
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
    if (s.aktion === 'doppelklick' || s.aktion === 'kasten') {
      await page.mouse.dblclick((pos.x0 + pos.x1) / 2, pos.y0);
    } else {
      await page.mouse.move(pos.x0, pos.y0);
      await page.mouse.down();
      await page.mouse.move((pos.x0 + pos.x1) / 2, (pos.y0 + pos.y1) / 2, { steps: 5 });
      await page.mouse.move(pos.x1, pos.y1, { steps: 5 });
      await page.mouse.up();
    }
  }
  const hinweis = await page.waitForFunction(() => {
    const el = document.querySelector('.belegtext-toast.belegtext-toast--visible');
    return el ? el.textContent : null;
  }, null, { timeout: 3000 }).then((h) => h.jsonValue(), () => '(kein Hinweis)');
  if (hinweis !== s.hinweis) throw new Error(`${s.name}: erwartet „${s.hinweis}“, war „${hinweis}“`);
}

const files = {
  '/pdfjs/pdf.min.mjs': [join(root, 'node_modules/pdfjs-dist/build/pdf.min.mjs'), 'text/javascript'],
  '/pdfjs/pdf.worker.min.mjs': [join(root, 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs'), 'text/javascript'],
  '/digital.pdf': [join(root, 'store/musterbelege/Musterrechnung_digital.pdf'), 'application/pdf'],
  '/scan.pdf': [join(root, 'store/musterbelege/Musterrechnung_scan.pdf'), 'application/pdf'],
};

/* Nachbildung des Viewers. Wie in DUo rendert er erst, wenn pdf.js fertig konfiguriert ist. */
function viewerHtml(shadow, fall) {
  return `<!doctype html><html><head><meta charset="utf-8"></head><body>
<div id="viewer"></div>
<script type="module">
  import * as lib from '/pdfjs/pdf.min.mjs';
  lib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
  window.pdfjsLib = lib;

  const viewer = document.getElementById('viewer');
  const root = ${shadow} ? viewer.attachShadow({ mode: 'open' }) : viewer;
  // Wie in DUo: Pfeil zum nächsten Beleg liegt im Baum nach der Seite, absolut über dem Bild, ohne z-index.
  root.innerHTML = '<div style="position:relative">'
    + '<div class="canvas-with-overlays" style="position:relative;width:794px"><canvas style="width:794px"></canvas>'
    + '<div class="ocr-wrapper" tabindex="-1" style="position:absolute;left:520px;top:600px;padding:2px;border:2px solid green">KASTEN-4711</div></div>'
    + '<button id="pfeil" style="position:absolute;left:700px;top:400px;width:40px;height:40px">›</button></div>';
  window.pfeilKlicks = 0;
  root.querySelector('#pfeil').addEventListener('click', () => window.pfeilKlicks++);
  const canvas = root.querySelector('canvas');

  const doc = await lib.getDocument('/${FALL_PDF[fall]}').promise;
  const page = await doc.getPage(1);
  // Belegtext patcht render() am Prototyp; der echte Viewer rendert ebenfalls erst später.
  while (Object.getPrototypeOf(page).render.name !== 'belegtextRender') await new Promise((r) => setTimeout(r, 50));

  if (${JSON.stringify(fall)} === 'bild') {
    // Seitenbild wie vom Server: PNG in ~96 dpi, als <img> mit Blob-URL per drawImage gezeichnet.
    const viewport = page.getViewport({ scale: 96 / 72 });
    const off = document.createElement('canvas');
    off.width = Math.round(viewport.width);
    off.height = Math.round(viewport.height);
    await page.render({ canvas: off, viewport }).promise;
    const blob = await new Promise((r) => off.toBlob(r, 'image/png'));
    const img = new Image();
    await new Promise((r) => { img.onload = r; img.src = URL.createObjectURL(blob); });
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext('2d').drawImage(img, 0, 0);
  } else {
    const viewport = page.getViewport({ scale: 2 });
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvas, viewport }).promise;
  }
</script></body></html>`;
}
const FALL_PDF = { digital: 'digital.pdf', scan: 'scan.pdf', bild: 'scan.pdf' };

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

let fehler = 0;
try {
  for (const ansicht of ANSICHTEN) {
    await context.route(`${ansicht.origin}/**`, (route) => {
      const url = new URL(route.request().url());
      const file = files[url.pathname];
      if (file) return route.fulfill({ body: readFileSync(file[0]), contentType: file[1] });
      const headers = ansicht.csp ? { 'content-security-policy': ansicht.csp } : {};
      return route.fulfill({ body: viewerHtml(ansicht.shadow, url.searchParams.get('fall')), contentType: 'text/html', headers });
    });

    for (const fall of FAELLE) {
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
} finally {
  await context.close();
  rmSync(profile, { recursive: true, force: true });
}

if (fehler) {
  console.error(`\n${fehler} Fall/Fälle fehlgeschlagen.`);
  process.exit(1);
}
console.log('\nAlle Fälle in beiden Ansichten bestanden.');
