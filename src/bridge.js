/*
 * Belegtext – Brücke zwischen den Scripts in der MAIN-Welt der Seite (src/belegtext.js,
 * src/ansicht.js, src/tasten.js) und der Erweiterung. Läuft in der isolierten Welt, weil es
 * chrome.runtime und chrome.storage in MAIN nicht gibt.
 *
 * 1. Basis-URL der Erweiterung für das Stylesheet (src/belegtext.css).
 * 2. Aufträge: belegtext.js schickt einen MessagePort; darüber kommen { id, art, daten } und gehen
 *    { id, ergebnis } oder { id, error, ort } zurück. Welche Aufträge es gibt, steht in AUFTRAEGE.
 *    Aktualisiert Chrome die Erweiterung bei offenem Tab, ist diese Brücke bis zum Neuladen der
 *    Seite von ihr getrennt (chrome.runtime.id fehlt); das meldet sie als { id, getrennt: true }.
 * 3. Ereignisse in die Seite, { ereignis, wert }: geänderte Einstellungen und Tastenkürzel, die im
 *    Erfassungsformular der bisherigen Ansicht (anderer Frame) gedrückt wurden.
 */
(() => {
  'use strict';

  document.documentElement.dataset.belegtextBase = chrome.runtime.getURL('');

  const { lesen, aendern, beobachten } = BelegtextEinstellungen;

  const AUFTRAEGE = {
    /** Seitenbild als PNG über den Service Worker im Offscreen-Dokument erkennen lassen. Kein Frame in der Seite. */
    async texterkennung(bitmap) {
      const { lines, error, ort } = await chrome.runtime.sendMessage({ ziel: 'hintergrund', bild: alsPng(bitmap) });
      if (error) throw Object.assign(new Error(error), { ort });
      return lines;
    },
    einstellungen: () => lesen(),
    async 'drehung-lesen'(kennung) {
      return (await BelegtextEinstellungen.drehungen()).get(kennung) ?? 0;
    },
    'drehung-merken': ({ kennung, drehung }) => BelegtextEinstellungen.drehungMerken(kennung, drehung),
    'zoom-merken': (zoomWert) => aendern({ zoomWert }),
    taste: (aktion) => chrome.runtime.sendMessage({ ziel: 'taste', aktion }),
  };

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.data !== 'belegtext-bruecke' || !event.ports[0]) return;
    const port = event.ports[0];
    port.onmessage = async ({ data: { id, art, daten } }) => {
      try {
        port.postMessage({ id, ergebnis: await AUFTRAEGE[art](daten) });
      } catch (err) {
        port.postMessage(chrome.runtime?.id ? { id, error: String(err?.message ?? err), ort: err?.ort } : { id, getrennt: true });
      }
    };
    beobachten((wert) => port.postMessage({ ereignis: 'einstellungen', wert }));
    chrome.runtime.onMessage.addListener((message) => {
      if (message.ziel === 'taste') port.postMessage({ ereignis: 'taste', wert: message.aktion });
    });
  });

  /**
   * Nachrichten an die Erweiterung sind JSON: Bild verlustfrei als data:-URL. Bewusst synchron:
   * toBlob()/convertToBlob() warten auf Leerlauf der Seite, nach einem Klick gemessen fast 7 s.
   */
  function alsPng(bitmap) {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d', { willReadFrequently: true }).drawImage(bitmap, 0, 0);
    bitmap.close();
    return canvas.toDataURL('image/png');
  }
})();
