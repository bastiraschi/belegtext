/*
 * Belegtext in beiden DUo-Belegansichten prüfen – ohne DATEV, nur mit den Musterbelegen.
 *
 * Lädt die Erweiterung in Chromium und liefert unter beiden DUo-Adressen eine Testseite, die
 * den Viewer nachbildet: pdf.js 5.4.54 als window.pdfjsLib, Seite in `.canvas-with-overlays > canvas`.
 *   - neu (duo-belege): Viewer in offener Shadow-Root, Content-Security-Policy wie in DUo
 *     (Worker nur von 'self'/*.datev.de, kein blob:)
 *   - bisher (duo-belegbildanzeige): Viewer im Dokument, ohne CSP
 * Je Ansicht drei Fälle: digitales PDF (Textebene), gescanntes PDF (Texterkennung) und
 * Seitenbild per drawImage (Texterkennung). Erwartet wird jeweils die Rechnungsnummer im Layer.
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
  root.innerHTML = '<div class="canvas-with-overlays" style="position:relative;width:794px"><canvas style="width:794px"></canvas></div>';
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

const profile = mkdtempSync(join(tmpdir(), 'belegtext-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium', // Erweiterungen laufen nicht in der headless shell
  headless: true,
  args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`],
});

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
        result = `ok (${((Date.now() - started) / 1000).toFixed(1)} s, ${text.length} Zeichen)`;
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
