/*
 * Belegtext – Texterkennung in einem unsichtbaren Frame der Erweiterung.
 *
 * Tesseract braucht einen Web Worker. Die neue Belegansicht (duo-belege) erlaubt per
 * Content-Security-Policy nur Worker von *.datev.de; Blob-Worker und Worker aus der Erweiterung
 * sind dort gesperrt. src/belegtext.js bettet deshalb diese Seite als unsichtbaren Frame ein.
 * Sie läuft mit dem Ursprung der Erweiterung, startet den Worker von dort und bekommt die
 * Seitenbilder über einen MessageChannel. Keine Netzwerkzugriffe: Tesseract, Worker und
 * Sprachmodell liegen in vendor/.
 */
(() => {
  'use strict';

  /* Dieselben Adressen wie content_scripts.matches und web_accessible_resources im Manifest. */
  const ALLOWED_ORIGINS = ['https://duo-belege.apps.datev.de', 'https://duo-belegbildanzeige.apps.datev.de'];

  let workerPromise;

  function worker() {
    workerPromise ??= Tesseract.createWorker('deu', 1 /* LSTM */, {
      // Worker direkt aus der Erweiterung statt als Blob – die CSP der Erweiterungsseite erlaubt nur 'self'.
      workerBlobURL: false,
      workerPath: new URL('../vendor/worker.min.js', location.href).href,
      corePath: new URL('../vendor/core', location.href).href,
      langPath: new URL('../vendor/lang', location.href).href,
      cacheMethod: 'none',
      gzip: true,
    });
    return workerPromise;
  }

  /** Ergebnis: Zeilen mit Wörtern, Koordinaten relativ zur Seite im Bereich 0..1. */
  async function recognize(bitmap) {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    bitmap.close();

    const { data } = await (await worker()).recognize(canvas, {}, { blocks: true });
    const w = canvas.width;
    const h = canvas.height;
    const lines = [];
    for (const block of data.blocks ?? []) {
      for (const paragraph of block.paragraphs) {
        for (const line of paragraph.lines) {
          // Filterregeln in src/pruefung.js, gemessen mit test/ocr-messung.mjs
          const words = BelegtextPruefung.ocrLineWords(line.words).map((word) => ({
            text: word.text,
            x0: word.bbox.x0 / w,
            x1: word.bbox.x1 / w,
            y0: word.bbox.y0 / h,
            y1: word.bbox.y1 / h,
          }));
          if (words.length) lines.push(words);
        }
      }
    }
    return lines;
  }

  /*
   * Nachrichten auf dem Port nacheinander abarbeiten: Ein Tesseract-Worker erkennt ohnehin nur
   * eine Seite zur Zeit.
   */
  function serve(port) {
    port.postMessage({ bereit: true });
    let queue = Promise.resolve();
    port.onmessage = ({ data: { id, bitmap } }) => {
      queue = queue.then(() => recognize(bitmap).then(
        (lines) => port.postMessage({ id, lines }),
        (err) => {
          console.warn('[Belegtext] Texterkennung fehlgeschlagen', err);
          port.postMessage({ id, error: String(err?.message ?? err) });
        },
      ));
    };
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || !ALLOWED_ORIGINS.includes(event.origin)) return;
    if (event.data !== 'belegtext-ocr' || !event.ports[0]) return;
    serve(event.ports[0]);
  });
})();
