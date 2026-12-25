/*
 * Nachbau des DUo-Viewers in beiden Belegansichten, gemeinsam für ansichten.mjs und stoerungen.mjs.
 * Ausgeliefert unter den echten Adressen, ohne DATEV, nur mit den Musterbelegen.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const CSP_NEU = "default-src 'none'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' *.datev.de; "
  + "connect-src 'self' *.datev.de; img-src 'self' data: blob: *.datev.de; frame-src *.datev.de; "
  + "style-src 'self' *.datev.de 'unsafe-inline'; font-src 'self' *.datev.de";

export const ANSICHTEN = [
  { name: 'neu (duo-belege, Shadow DOM, CSP)', origin: 'https://duo-belege.apps.datev.de', shadow: true, csp: CSP_NEU },
  { name: 'bisher (duo-belegbildanzeige)', origin: 'https://duo-belegbildanzeige.apps.datev.de', shadow: false, csp: null },
];
const files = {
  '/pdfjs/pdf.min.mjs': [join(root, 'node_modules/pdfjs-dist/build/pdf.min.mjs'), 'text/javascript'],
  '/pdfjs/pdf.worker.min.mjs': [join(root, 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs'), 'text/javascript'],
  '/digital.pdf': [join(root, 'store/musterbelege/Musterrechnung_digital.pdf'), 'application/pdf'],
  '/scan.pdf': [join(root, 'store/musterbelege/Musterrechnung_scan.pdf'), 'application/pdf'],
};

/* Nachbildung des Viewers. Wie in DUo rendert er erst, wenn pdf.js fertig konfiguriert ist. */
function viewerHtml(shadow, fall, wartenMs) {
  return `<!doctype html><html><head><meta charset="utf-8"></head><body>
<div id="viewer"></div>
<script type="module">
  import * as lib from '/pdfjs/pdf.min.mjs';
  window.pdfjsLib = lib;
  // Wie in der neuen Ansicht: pdf.js ist mit der Belegliste geladen, der Worker kommt erst mit dem ersten Beleg.
  await new Promise((r) => setTimeout(r, ${wartenMs}));
  lib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';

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

  // Jeder Aufruf öffnet den Beleg neu, wie beim Blättern; Belegtext erkennt ihn dann erneut.
  window.belegZeigen = async () => {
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
  };
  await window.belegZeigen();
</script></body></html>`;
}
const FALL_PDF = { digital: 'digital.pdf', scan: 'scan.pdf', bild: 'scan.pdf' };

/** Beantwortet im Browserkontext alle Anfragen an die Adresse der Ansicht mit dem Nachbau (?fall=digital|scan|bild, &warten=<ms> bis zum ersten Beleg). */
export async function viewerAusliefern(context, ansicht) {
  await context.route(`${ansicht.origin}/**`, (route) => {
    const url = new URL(route.request().url());
    const file = files[url.pathname];
    if (file) return route.fulfill({ body: readFileSync(file[0]), contentType: file[1] });
    const headers = ansicht.csp ? { 'content-security-policy': ansicht.csp } : {};
    return route.fulfill({ body: viewerHtml(ansicht.shadow, url.searchParams.get('fall'), Number(url.searchParams.get('warten'))), contentType: 'text/html', headers });
  });
}
