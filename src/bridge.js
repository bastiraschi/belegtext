/*
 * Belegtext – Brücke zwischen src/belegtext.js (MAIN-Welt der Seite) und der Erweiterung.
 * Läuft in der isolierten Welt, weil es chrome.runtime in MAIN nicht gibt.
 *
 * 1. Basis-URL der Erweiterung für das Stylesheet (src/belegtext.css).
 * 2. Texterkennung: belegtext.js schickt einen MessagePort; darüber kommen Seitenbilder
 *    ({ id, bitmap }). Die Brücke reicht sie als PNG an den Service Worker weiter, der sie im
 *    Offscreen-Dokument erkennen lässt, und gibt die Zeilen zurück. Kein Frame in der Seite.
 *    Aktualisiert Chrome die Erweiterung bei offenem Tab, ist diese Brücke bis zum Neuladen der
 *    Seite von ihr getrennt (chrome.runtime.id fehlt); das meldet sie als { id, getrennt: true }.
 */
'use strict';

document.documentElement.dataset.belegtextBase = chrome.runtime.getURL('');

window.addEventListener('message', (event) => {
  if (event.source !== window || event.data !== 'belegtext-ocr' || !event.ports[0]) return;
  const port = event.ports[0];
  port.onmessage = async ({ data: { id, bitmap } }) => {
    try {
      const antwort = await chrome.runtime.sendMessage({ ziel: 'hintergrund', bild: await alsPng(bitmap) });
      port.postMessage(antwort.error ? { id, error: antwort.error, ort: antwort.ort } : { id, lines: antwort.lines });
    } catch (err) {
      port.postMessage(chrome.runtime?.id ? { id, error: String(err?.message ?? err) } : { id, getrennt: true });
    }
  };
});

/** Nachrichten an die Erweiterung sind JSON: Bild verlustfrei als data:-URL. */
async function alsPng(bitmap) {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
