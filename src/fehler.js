/*
 * Belegtext – Fehler erkennen und beschreiben, in allen Teilen der Erweiterung gleich.
 *
 * Eine Beschreibung besteht nur aus einem Code aus der festen Liste unten und der Stelle im
 * Programmcode von Belegtext („src/belegtext.js:212“). Der Text der Fehlermeldung, Adressen und
 * alles aus der DATEV-Seite bleiben in der Browser-Konsole: Darin könnte etwas aus einem Beleg
 * oder eine Mandantennummer stehen.
 *
 * melden() schreibt den Fehler in die Konsole und gibt die Beschreibung an den Service Worker
 * weiter (src/berichte.js); erst dort entscheidet sich, ob sie gesendet wird. In der MAIN-World
 * gibt es chrome.runtime nicht, dort geht sie per postMessage über src/fehler-bruecke.js in der
 * isolierten Welt. Diese Datei selbst kann dort nicht zusätzlich stehen: Chrome führt ein Script
 * je Frame nur einmal aus, auch wenn es für beide Welten eingetragen ist (gemessen). Der Service
 * Worker prüft jede Beschreibung mit gueltig(), weil auch die Seite solche Nachrichten schicken könnte.
 *
 * Lizenz: MIT
 */
globalThis.BelegtextFehler = (() => {
  'use strict';

  const CODES = {
    'pdfjs-hook': 'Hook in pdf.js konnte nicht installiert werden',
    'pdfjs-worker': 'pdf.js-Worker der Belegbildanzeige wurde nicht konfiguriert',
    'viewer-unbekannt': 'Beleg außerhalb des bekannten Viewer-Aufbaus gezeichnet',
    'seite-ohne-text': 'Angezeigte Seite wurde nicht erkannt, kein Textlayer',
    textlayer: 'Textlayer fehlgeschlagen',
    texterkennung: 'Texterkennung fehlgeschlagen',
    'texterkennung-wiederholt': 'Texterkennung erst mit neuem Worker gelungen',
    kopieren: 'Kopieren vom Browser abgelehnt',
    'ansicht-merken': 'Drehung oder Zoom konnte nicht gelesen oder gemerkt werden',
    'drehen-knopf': 'DUos Drehknopf hat die Seite nicht wie erwartet gedreht',
    'kost-widget': 'Kein Dojo-Widget am KOST-Feld gefunden, Wert nur im Feld gesetzt',
    'kost-zugriff': 'KOST-Auswahl für die bisherige Ansicht nicht registriert',
    unerwartet: 'Unerwarteter Fehler',
  };
  const ORT = /^(?:src|vendor)\/[a-z.-]+\.js:\d{1,6}$/;

  const basis = () => (globalThis.chrome?.runtime?.id ? chrome.runtime.getURL('') : document.documentElement.dataset.belegtextBase);

  /** Stellen im Code von Belegtext aus einem Stacktrace; andere Zeilen (DATEV, andere Erweiterungen) fallen weg. */
  function eigeneStelle(zeile) {
    const start = zeile.indexOf(basis());
    if (start < 0) return null;
    const stelle = /^[^:]+:\d+/.exec(zeile.slice(start + basis().length))?.[0];
    return stelle && ORT.test(stelle) ? stelle : null;
  }

  const stackZeilen = (stack) => (stack ?? '').split('\n').filter((z) => /^\s+at /.test(z));

  /** ort: von einem anderen Teil der Erweiterung mitgelieferte Stelle, sonst die oberste eigene im Stacktrace. */
  function beschreiben(code, err) {
    return { code, ort: err?.ort ?? stackZeilen(err?.stack).map(eigeneStelle).find(Boolean) ?? '' };
  }

  /**
   * Nicht abgefangener Fehler: nur, wenn er in Belegtext selbst entstanden ist, sonst null. Belegtext
   * steht auch im Stacktrace von DATEV-Fehlern, sobald die Seite über einen gepatchten Aufruf
   * (render, drawImage) geht.
   */
  function ungefangen(stack) {
    const [oben] = stackZeilen(stack);
    const ort = oben && basis() ? eigeneStelle(oben) : null;
    return ort && { code: 'unerwartet', ort };
  }

  function gueltig({ code, ort }) {
    return Object.hasOwn(CODES, code) && (ort === '' || (typeof ort === 'string' && ORT.test(ort)));
  }

  function weitergeben(fehler) {
    if (globalThis.chrome?.runtime?.id) chrome.runtime.sendMessage({ ziel: 'fehler', fehler }).catch(() => {}); // Service Worker startet gerade neu
    else window.postMessage({ belegtextFehler: fehler }, location.origin);
  }

  function melden(code, err) {
    console.warn('[Belegtext]', CODES[code], err?.message ?? '');
    weitergeben(beschreiben(code, err));
  }

  if (globalThis.window) {
    const pruefen = (err) => {
      const fehler = ungefangen(err?.stack);
      if (fehler) weitergeben(fehler);
    };
    window.addEventListener('error', (event) => pruefen(event.error));
    window.addEventListener('unhandledrejection', (event) => pruefen(event.reason));
  }

  return { CODES, beschreiben, ungefangen, gueltig, melden };
})();
