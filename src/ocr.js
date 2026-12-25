/*
 * Belegtext – Texterkennung im Offscreen-Dokument der Erweiterung.
 *
 * Tesseract braucht einen Web Worker. In der DATEV-Seite geht das nicht (die CSP der neuen
 * Belegansicht sperrt Worker der Erweiterung, und ein Frame der Erweiterung sperrt den Tab für
 * andere Erweiterungen wie Claude in Chrome). Der Service Worker legt deshalb diese Seite als
 * unsichtbares Offscreen-Dokument an und schickt ihr die Seitenbilder, die src/bridge.js aus der
 * DATEV-Seite liefert. Ein Dokument für alle Tabs. Keine Netzwerkzugriffe: Tesseract, Worker und
 * Sprachmodell liegen in vendor/.
 */
(() => {
  'use strict';

  /* Tesseract hält das Sprachmodell im Speicher; nach dieser Pause ohne Auftrag wird er beendet. */
  const LEERLAUF_MS = 5 * 60 * 1000;
  /* Stürzt der Worker beim Erkennen ab, meldet Tesseract nichts, und alle folgenden Seiten würden
     auf ihn warten. Zwei Versuche passen in OCR_TIMEOUT_MS (120 s) in src/belegtext.js. */
  const VERSUCH_MS = 50 * 1000;

  let workerPromise;
  let leerlaufTimer;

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

  /** Seite erkennen lassen; antwortet der Worker nicht rechtzeitig, gilt der Versuch als gescheitert. */
  async function versuch(canvas) {
    let timer;
    const zeitlimit = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Tesseract ohne Ergebnis nach ${VERSUCH_MS / 1000} s`)), VERSUCH_MS);
    });
    try {
      return await Promise.race([worker().then((w) => w.recognize(canvas, {}, { blocks: true })), zeitlimit]);
    } catch (err) {
      beenden(); // ein gescheiterter Worker bleibt unbrauchbar; der nächste Versuch startet einen neuen
      // Startet der Worker nicht, lehnt Tesseract ohne Fehlerobjekt ab.
      throw err ?? new Error('Tesseract konnte nicht starten');
    } finally {
      clearTimeout(timer);
    }
  }

  /** Ergebnis: Zeilen mit Wörtern, Koordinaten relativ zur Seite im Bereich 0..1. */
  async function recognize(bild) {
    // Kein <img>.decode(): Ein Offscreen-Dokument wird nie gezeichnet, decode() bleibt dort hängen.
    const base64 = bild.slice(bild.indexOf(',') + 1);
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    bitmap.close();

    const { data } = await versuch(canvas).catch(async (err) => {
      const zweiter = await versuch(canvas);
      BelegtextFehler.melden('texterkennung-wiederholt', err);
      return zweiter;
    });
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

  /* Aufträge nacheinander abarbeiten: Ein Tesseract-Worker erkennt ohnehin nur eine Seite zur Zeit. */
  let queue = Promise.resolve();
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.ziel !== 'texterkennung') return false;
    clearTimeout(leerlaufTimer);
    queue = queue.then(() => recognize(message.bild).then(
      (lines) => sendResponse({ lines }),
      (err) => {
        console.warn('[Belegtext] Texterkennung fehlgeschlagen', err);
        sendResponse({ error: String(err?.message ?? err), ort: BelegtextFehler.beschreiben('texterkennung', err).ort });
      },
    )).then(() => {
      clearTimeout(leerlaufTimer);
      leerlaufTimer = setTimeout(beenden, LEERLAUF_MS);
    });
    return true;
  });

  function beenden() {
    const laufend = workerPromise;
    workerPromise = undefined;
    laufend?.then((w) => w.terminate(), () => {});
  }
})();
