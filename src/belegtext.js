/*
 * Belegtext – macht Text in der Belegansicht von DATEV Unternehmen online markier- und kopierbar.
 *
 * Funktionsweise: Die Belegbildanzeige zeichnet Belege auf ein <canvas> – entweder das
 * Original-PDF mit pdf.js oder ein vom Server gerendertes Seitenbild per drawImage. Eine
 * Textebene blendet sie nicht ein. Belegtext hängt sich in beide Zeichenwege ein, weiß dadurch
 * exakt, was in welchem Canvas liegt, und legt einen unsichtbaren Textlayer darüber:
 *   - digitale PDFs: die im PDF enthaltene Textebene (pdf.js TextLayer)
 *   - gescannte PDFs und Seitenbilder: lokale Texterkennung mit Tesseract (WebAssembly) im
 *     Offscreen-Dokument der Erweiterung (src/ocr.html), außerhalb der DATEV-Seite
 *
 * Drehung und Zoom merken (src/ansicht.js), Suche im Beleg (src/suche.js) und Tastenkürzel
 * (src/tasten.js) bauen darauf auf; was sie davon brauchen, steht am Ende in BelegtextViewer.
 *
 * Keine Netzwerkzugriffe. Fehler gehen als Code ohne Inhalte an src/fehler.js.
 * Inoffiziell, keine Verbindung zur DATEV eG.
 *
 * Lizenz: MIT
 */
(() => {
  'use strict';

  const HOST_SELECTOR = '.canvas-with-overlays';
  const LAYER_CLASS = 'belegtext-layer';
  const STATUS_CLASS = 'belegtext-status';
  const OCR_DPI = 300;
  /* Seitenbilder liefert DATEV mit ~96 dpi. Ohne Hochskalieren liest Tesseract dort
     nachweislich falsche IBAN-Ziffern. */
  const IMAGE_OCR_UPSCALE = 3;
  const OCR_MAX_SIDE = 4200;
  const IMAGE_CACHE_SIZE = 50;
  /* Erste Seite einer Sitzung inklusive Laden von Tesseract und Sprachmodell: einige Sekunden.
     Fehlt die Brücke, kommt nie eine Antwort. */
  const OCR_TIMEOUT_MS = 120000;
  const STATUS_ERROR_MS = 5000;

  const warn = (...args) => console.warn('[Belegtext]', ...args.map((a) => (a instanceof Error ? a.message : a)));

  /** Canvas -> zuletzt gestarteter Renderauftrag des Viewers */
  const renders = new WeakMap();
  /** PDFPageProxy -> Promise<TextContent> */
  const textContents = new WeakMap();
  /** PDFPageProxy -> Map<rotation, Promise<OcrLine[]>> */
  const pdfOcrResults = new WeakMap();
  /** Bild-URL und Drehung -> Promise<OcrLine[]> (begrenzt, älteste fliegen raus) */
  const imageOcrResults = new Map();

  let pdfjs;
  const { melden } = BelegtextFehler;
  const { queryAllRoots } = BelegtextDuo;

  /**
   * Was src/ansicht.js und src/suche.js erfahren müssen:
   *   seite  { host, warten }       Seite fertig gezeichnet; der Textlayer kommt erst nach dem an warten()
   *                                 übergebenen Promise. Stellt src/ansicht.js Zoom oder Drehung ein, wird
   *                                 die Seite dabei neu gezeichnet und nur einmal erkannt
   *   layer  { host }               Textlayer der Seite steht oder ist entfallen
   */
  const ereignisse = new EventTarget();
  const senden = (name, detail) => ereignisse.dispatchEvent(new CustomEvent(name, { detail }));

  /* ------------------------------------------------------------------ */
  /* 1. pdf.js der Belegbildanzeige abfangen                             */
  /* ------------------------------------------------------------------ */

  if (window.pdfjsLib) {
    onPdfjs(window.pdfjsLib);
  } else {
    // pdf.js setzt beim Laden globalThis.pdfjsLib. Wir fangen die Zuweisung ab,
    // um den Hook zu installieren, bevor der Viewer die erste Seite rendert.
    let pending;
    Object.defineProperty(window, 'pdfjsLib', {
      configurable: true,
      enumerable: true,
      get: () => pending,
      set(lib) {
        pending = lib;
        Object.defineProperty(window, 'pdfjsLib', { configurable: true, enumerable: true, writable: true, value: lib });
        onPdfjs(lib);
      },
    });
  }

  /*
   * Die neue Belegansicht lädt pdf.js schon mit der Belegliste, setzt den Worker aber erst, wenn der
   * erste Beleg geöffnet wird – das kann beliebig lange dauern, deshalb ohne Zeitlimit warten.
   */
  function onPdfjs(lib) {
    pdfjs = lib;
    (function waitForWorker() {
      const { workerSrc, workerPort } = lib.GlobalWorkerOptions;
      if (workerSrc || workerPort) {
        installRenderHook(lib).catch((err) => melden('pdfjs-hook', err));
        return;
      }
      setTimeout(waitForWorker, 25);
    })();
  }

  /**
   * PDFPageProxy wird von pdf.js nicht exportiert. Wir laden ein minimales PDF,
   * um an das Prototyp-Objekt zu kommen, und patchen dort render().
   */
  async function installRenderHook(lib) {
    const loadingTask = lib.getDocument({ data: minimalPdf() });
    const doc = await loadingTask.promise;
    const proto = Object.getPrototypeOf(await doc.getPage(1));
    if (!lib.GlobalWorkerOptions.workerPort) await loadingTask.destroy();

    const originalRender = proto.render;
    proto.render = function belegtextRender(params) {
      const task = originalRender.apply(this, arguments);
      const canvas = params.canvas ?? params.canvasContext?.canvas;
      if (canvas instanceof HTMLCanvasElement) onRenderStart(canvas, this, params.viewport, task);
      return task;
    };

    reportMissedPages();
  }

  /*
   * Belege, deren Original nicht ausgeliefert wird, zeichnet der Viewer als Seitenbild:
   * <img> mit Blob-URL, per drawImage ins Canvas. Der Prototyp existiert ab Dokumentstart,
   * hier gibt es also keine Zeitkonkurrenz.
   */
  const originalDrawImage = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function belegtextDrawImage(source) {
    const result = originalDrawImage.apply(this, arguments);
    if (source instanceof HTMLImageElement) onImageDrawn(this, source);
    return result;
  };

  function minimalPdf() {
    const objects = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 10 10] >>',
    ];
    let pdf = '%PDF-1.4\n';
    const offsets = objects.map((body, i) => {
      const offset = pdf.length;
      pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
      return offset;
    });
    const xref = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    pdf += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return new TextEncoder().encode(pdf);
  }

  /** Seiten, die der Viewer vor der Hook-Installation gezeichnet hat, bekommen erst beim nächsten Rendern (Zoom, Blättern) einen Textlayer. */
  function reportMissedPages() {
    const missed = queryAllRoots(`${HOST_SELECTOR} > canvas`).filter((c) => c.width > 0 && !renders.has(c));
    if (missed.length) warn(`${missed.length} Seite(n) vor der Initialisierung gerendert – Text erscheint nach Zoom oder Blättern.`);
  }

  /*
   * Stille Ausfälle: Ändert DATEV den Viewer, wirft Belegtext keinen Fehler, der Beleg bleibt nur
   * ohne Text. Deshalb regelmäßig nach angezeigten Seiten suchen, die keiner der beiden Hooks
   * gesehen hat – im bekannten Aufbau oder, wenn es den auf der Seite nicht mehr gibt, auf jeder
   * Zeichenfläche in Beleggröße. Gemeldet wird erst, was zwei Prüfungen lang so bleibt, und einmal
   * pro Seitenaufruf.
   */
  const SELBSTPRUEFUNG_MS = 15000;
  const BELEG_MIN = 400; // CSS-Pixel, Breite und Höhe; Miniaturen und Symbole sind kleiner

  function istBelegGross(canvas) {
    return canvas.isConnected && canvas.clientWidth >= BELEG_MIN && canvas.clientHeight >= BELEG_MIN;
  }

  let unbekanntGemeldet = false;
  function viewerUnbekannt() {
    if (unbekanntGemeldet) return;
    unbekanntGemeldet = true;
    melden('viewer-unbekannt');
  }

  let verdaechtig = new Set();
  const selbstpruefung = setInterval(() => {
    if (document.hidden) return;
    const flaechen = queryAllRoots('canvas');
    const imAufbau = flaechen.filter((c) => c.closest(HOST_SELECTOR));
    const ohneText = (imAufbau.length ? imAufbau : flaechen).filter((c) => istBelegGross(c) && !renders.has(c)
      && c.width > 0 && !(c.width === 300 && c.height === 150)); // 300×150: noch nicht gezeichnet
    if (ohneText.some((c) => verdaechtig.has(c))) {
      if (imAufbau.length) melden('seite-ohne-text');
      else viewerUnbekannt();
      clearInterval(selbstpruefung);
    }
    verdaechtig = new Set(ohneText);
  }, SELBSTPRUEFUNG_MS);

  /* ------------------------------------------------------------------ */
  /* 2. Textlayer pro gerenderter Seite                                  */
  /* ------------------------------------------------------------------ */

  function onRenderStart(canvas, page, viewport, task) {
    const host = canvas.closest(HOST_SELECTOR);
    if (!host) { // eigene OCR-Renderings, Miniaturansichten
      if (istBelegGross(canvas)) viewerUnbekannt();
      return;
    }

    // Alter Layer passt ab jetzt nicht mehr zum Canvas-Inhalt.
    clearHost(host);
    const job = {
      kind: 'pdf', page, rotation: viewport.rotation, drehung: (viewport.rotation - page.rotate + 360) % 360, rendering: true,
    };
    renders.set(canvas, job);
    watchCanvas(canvas);

    task.promise.then(
      () => {
        job.rendering = false;
        if (renders.get(canvas) !== job) return;
        seiteFertig(host, canvas, job);
      },
      (err) => {
        job.rendering = false;
        if (!(err instanceof pdfjs.RenderingCancelledException)) warn('Rendern fehlgeschlagen', err);
      },
    );
  }

  function onImageDrawn(context, image) {
    const canvas = context.canvas;
    const host = canvas.closest(HOST_SELECTOR);
    if (!host) {
      if (image.src.startsWith('blob:') && istBelegGross(canvas)) viewerUnbekannt();
      return;
    }
    if (renders.get(canvas)?.rendering) return; // Bild innerhalb einer PDF-Seite, die pdf.js gerade zeichnet

    const { a, b } = context.getTransform();
    clearHost(host);
    const job = { kind: 'image', image, drehung: (Math.round(Math.atan2(b, a) / (Math.PI / 2)) * 90 + 360) % 360 };
    renders.set(canvas, job);
    watchCanvas(canvas);
    // drawImage ist synchron; der Viewer kann im selben Durchlauf aber noch weitere Aufrufe machen.
    setTimeout(() => {
      if (renders.get(canvas) !== job) return;
      seiteFertig(host, canvas, job);
    });
  }

  async function seiteFertig(host, canvas, job) {
    const abwarten = [];
    senden('seite', { host, warten: (promise) => abwarten.push(promise) });
    await Promise.all(abwarten);
    if (renders.get(canvas) === job) layerBauen(host, canvas, job);
  }

  function layerBauen(host, canvas, job) {
    buildLayer(host, canvas, job).then(() => senden('layer', { host }), (err) => {
      if (istAktuell(canvas, job)) melden('textlayer', err);
    });
  }

  /** Beim schnellen Blättern gibt der Viewer das Dokument frei; Fehler abgelöster Aufträge bedeuten nichts. */
  function istAktuell(canvas, job) {
    return canvas.isConnected && renders.get(canvas) === job;
  }

  async function buildLayer(host, canvas, job) {
    await Promise.all([stylesIn(document), stylesIn(host.getRootNode())]);
    if (renders.get(canvas) !== job) return;

    if (job.kind === 'pdf') {
      const { page, rotation } = job;
      if (!textContents.has(page)) textContents.set(page, page.getTextContent());
      const textContent = await textContents.get(page);
      if (renders.get(canvas) !== job) return; // inzwischen neu gerendert

      if (textContent.items.some((item) => item.str?.trim())) {
        const scale = canvas.clientWidth / page.getViewport({ scale: 1, rotation }).width;
        const viewport = page.getViewport({ scale, rotation });
        const layer = createLayer(host, scale);
        await new pdfjs.TextLayer({ textContentSource: textContent, container: layer, viewport }).render();
        return;
      }
    }

    // Scan oder Seitenbild: Texterkennung.
    const status = showStatus(host, 'Texterkennung …');
    let lines;
    try {
      lines = job.kind === 'pdf' ? await recognizePdfPage(job.page, job.rotation) : await recognizeImage(job.image, job.drehung);
    } catch (err) {
      if (err instanceof GetrenntError) {
        // Bleibt stehen: Bis zum Neuladen der Seite wird hier nichts mehr erkannt.
        status.textContent = err.message;
      } else {
        status.textContent = 'Texterkennung fehlgeschlagen';
        setTimeout(() => status.remove(), STATUS_ERROR_MS);
        if (istAktuell(canvas, job)) melden('texterkennung', err);
      }
      return;
    }
    status.remove();
    if (renders.get(canvas) !== job) return;
    renderOcrLayer(createLayer(host, 1), lines, canvas.clientWidth, canvas.clientHeight);
  }

  /*
   * Stylesheets aus dem Manifest gelten nur im Dokument, nicht in Shadow-Roots. Deshalb hängt
   * Belegtext sein CSS selbst in jede Root, in der ein Layer entsteht (und ins Dokument für den
   * Kopier-Hinweis), und baut den Layer erst nach dem Laden – sonst wäre der Text kurz sichtbar.
   */
  const styleLoads = new WeakMap();
  function stylesIn(root) {
    if (!styleLoads.has(root)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = `${extensionBase()}src/belegtext.css`;
      styleLoads.set(root, new Promise((resolve, reject) => {
        link.onload = resolve;
        link.onerror = () => reject(new Error(`Konnte ${link.href} nicht laden`));
      }));
      (root === document ? document.head ?? document.documentElement : root).appendChild(link);
    }
    return styleLoads.get(root);
  }

  /** Basis-URL der Erweiterung, gesetzt von src/bridge.js (chrome.runtime gibt es in MAIN nicht). */
  function extensionBase() {
    const base = document.documentElement.dataset.belegtextBase;
    if (!base) throw new Error('Pfad zu den Dateien der Erweiterung fehlt');
    return base;
  }

  function createLayer(host, scale) {
    clearHost(host);
    const layer = document.createElement('div');
    layer.className = LAYER_CLASS;
    layer.tabIndex = -1; // fokussierbar, damit Strg+C beim Layer ankommt
    layer.style.setProperty('--total-scale-factor', String(scale));
    layer.style.setProperty('--scale-factor', String(scale));
    host.appendChild(layer);
    return layer;
  }

  function layerVon(host) {
    return host.querySelector(`:scope > .${LAYER_CLASS}`);
  }

  function clearHost(host) {
    layerVon(host)?.remove();
  }

  function showStatus(host, text) {
    host.querySelector(`:scope > .${STATUS_CLASS}`)?.remove();
    const el = document.createElement('div');
    el.className = STATUS_CLASS;
    el.textContent = text;
    host.appendChild(el);
    return el;
  }

  /* Größenänderung ohne neues Rendern (reines CSS-Skalieren) und freigegebene Canvases behandeln. */
  const watched = new WeakSet();
  const resizeObserver = new ResizeObserver((entries) => {
    for (const { target: canvas } of entries) {
      const host = canvas.closest(HOST_SELECTOR);
      const job = renders.get(canvas);
      if (!host || !job || !layerVon(host)) continue;
      layerBauen(host, canvas, job);
    }
  });
  const attributeObserver = new MutationObserver((mutations) => {
    for (const { target: canvas } of mutations) {
      if (canvas.width === 0 || canvas.height === 0) {
        renders.delete(canvas);
        const host = canvas.closest(HOST_SELECTOR);
        if (host) {
          clearHost(host);
          senden('layer', { host });
        }
      }
    }
  });
  function watchCanvas(canvas) {
    if (watched.has(canvas)) return;
    watched.add(canvas);
    resizeObserver.observe(canvas);
    attributeObserver.observe(canvas, { attributes: true, attributeFilter: ['width', 'height'] });
  }

  /* ------------------------------------------------------------------ */
  /* 3. Texterkennung für Seiten ohne Textebene                          */
  /* ------------------------------------------------------------------ */

  /** Chrome hat die Erweiterung bei offenem Tab aktualisiert; diese Seite erreicht sie erst nach dem Neuladen wieder. */
  class GetrenntError extends Error {
    constructor() {
      super('Belegtext wurde aktualisiert – bitte Seite neu laden (F5)');
    }
  }

  /*
   * Tesseract braucht einen Web Worker. Die CSP der neuen Belegansicht (duo-belege) erlaubt Worker
   * nur von *.datev.de, und ein Frame der Erweiterung in der Seite sperrt den Tab für andere
   * Erweiterungen, die ihn per Debugger bedienen (z. B. Claude in Chrome: „Cannot access a
   * chrome-extension:// URL of different extension“). Die Erkennung läuft deshalb außerhalb der
   * Seite im Offscreen-Dokument der Erweiterung (src/ocr.html). Der Weg dorthin: MessageChannel zu
   * src/bridge.js (isolierte Welt, hat chrome.runtime), von dort über den Service Worker.
   */
  let port = null;
  let auftragId = 0;
  /** id -> { resolve, reject } offener Aufträge an src/bridge.js */
  const auftraege = new Map();

  function bridgePort() {
    if (!port) {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = ({ data }) => {
        if (data.ereignis) { // von der Brücke aus: geänderte Einstellungen, Taste aus dem Erfassungsformular
          senden(data.ereignis, data.wert);
          return;
        }
        const auftrag = auftraege.get(data.id);
        if (!auftrag) return; // nach Zeitüberschreitung verworfen
        auftraege.delete(data.id);
        if (data.getrennt) auftrag.reject(new GetrenntError());
        else if (data.error) auftrag.reject(Object.assign(new Error(data.error), { ort: data.ort }));
        else auftrag.resolve(data.ergebnis);
      };
      window.postMessage('belegtext-bruecke', location.origin, [port2]);
      port = port1;
    }
    return port;
  }

  /** Auftrag an src/bridge.js; dort steht, welche es gibt. */
  function auftrag(art, daten, { transfer = [], zeitlimit = 0 } = {}) {
    const id = ++auftragId;
    return new Promise((resolve, reject) => {
      const timer = zeitlimit && setTimeout(() => {
        auftraege.delete(id);
        reject(new Error(`„${art}“ ohne Ergebnis nach ${zeitlimit / 1000} s`));
      }, zeitlimit);
      auftraege.set(id, {
        resolve: (ergebnis) => { clearTimeout(timer); resolve(ergebnis); },
        reject: (err) => { clearTimeout(timer); reject(err); },
      });
      bridgePort().postMessage({ id, art, daten }, transfer);
    });
  }

  /** Gescannte PDF-Seite: in 300 dpi rendern und erkennen. */
  function recognizePdfPage(page, rotation) {
    if (!pdfOcrResults.has(page)) pdfOcrResults.set(page, new Map());
    const byRotation = pdfOcrResults.get(page);
    if (!byRotation.has(rotation)) {
      const result = (async () => {
        const base = page.getViewport({ scale: 1, rotation });
        const scale = Math.min(OCR_DPI / 72, OCR_MAX_SIDE / Math.max(base.width, base.height));
        const viewport = page.getViewport({ scale, rotation });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvas, viewport }).promise;
        return ocr(canvas);
      })();
      result.catch(() => byRotation.delete(rotation)); // nächster Versuch beim nächsten Rendern
      byRotation.set(rotation, result);
    }
    return byRotation.get(rotation);
  }

  /** Seitenbild vom Server: so gedreht, wie es angezeigt wird, hochskalieren und erkennen. */
  function recognizeImage(image, drehung) {
    const key = `${drehung} ${image.currentSrc || image.src}`;
    if (!imageOcrResults.has(key)) {
      const scale = Math.min(IMAGE_OCR_UPSCALE, OCR_MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      const width = Math.round(image.naturalWidth * scale);
      const height = Math.round(image.naturalHeight * scale);
      [canvas.width, canvas.height] = drehung % 180 ? [height, width] : [width, height];
      const context = canvas.getContext('2d');
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.translate(canvas.width / 2, canvas.height / 2);
      context.rotate((drehung * Math.PI) / 180);
      context.drawImage(image, -width / 2, -height / 2, width, height);

      const result = ocr(canvas);
      result.catch(() => imageOcrResults.delete(key));
      imageOcrResults.set(key, result);
      if (imageOcrResults.size > IMAGE_CACHE_SIZE) imageOcrResults.delete(imageOcrResults.keys().next().value);
    }
    return imageOcrResults.get(key);
  }

  /** Ergebnis: Zeilen mit Wörtern, Koordinaten relativ zur Seite im Bereich 0..1. */
  async function ocr(canvas) {
    const bitmap = await createImageBitmap(canvas);
    return auftrag('texterkennung', bitmap, { transfer: [bitmap], zeitlimit: OCR_TIMEOUT_MS });
  }

  const measureContext = document.createElement('canvas').getContext('2d');

  /** Jedes Wort bekommt seine eigene Box – Zeilenboxen werden durch Störzeichen zu hoch. */
  function renderOcrLayer(layer, lines, width, height) {
    const fragment = document.createDocumentFragment();
    for (const words of lines) {
      words.forEach((word, i) => {
        const fontSize = Math.max(1, (word.y1 - word.y0) * height);
        measureContext.font = `${fontSize}px sans-serif`;
        const textWidth = measureContext.measureText(word.text).width;
        const boxWidth = (word.x1 - word.x0) * width;
        const span = document.createElement('span');
        span.textContent = i < words.length - 1 ? `${word.text} ` : word.text;
        span.style.cssText = `left:${word.x0 * width}px;top:${word.y0 * height}px;font-size:${fontSize}px;`
          + `font-family:sans-serif;transform:scaleX(${textWidth > 0 ? boxWidth / textWidth : 1});`;
        fragment.appendChild(span);
      });
      fragment.appendChild(document.createElement('br'));
    }
    layer.appendChild(fragment);
  }

  /* ------------------------------------------------------------------ */
  /* 4. Markieren                                                        */
  /* ------------------------------------------------------------------ */

  /*
   * Ziehen: Chromes native Markierung springt auf unsichtbaren, absolut positionierten
   * Textlayern, sobald Start oder Ende in einer Lücke zwischen Zeilen liegt. Deshalb führen
   * wir jede Zieh-Markierung selbst: Anker ist das Zeichen nächst zum Mausklick, Fokus das
   * Zeichen nächst zum Mauszeiger.
   *
   * Doppelklick: Chrome trennt Wörter an Bindestrichen und Punkten („IN-85951534“ ergibt
   * „IN“). Belegwerte sind aber Zeichenketten bis zum nächsten Leerzeichen – Rechnungsnummern,
   * Datumsangaben, Beträge, IBAN-Blöcke. Wir wählen deshalb selbst, auch über Textstücke
   * hinweg, in die das PDF eine Zeichenkette zerlegt hat.
   *
   * DATEVs eigene Erkennungskästen (grün/orange, .ocr-wrapper) liegen per CSS über unserem
   * Layer und bleiben bedienbar. Doppelklick auf einen Kasten kopiert DATEVs erkannten Wert.
   *
   * Dreifachklick (Zeile) bleibt nativ.
   */
  const DATEV_BOX = '.ocr-wrapper:not(.ocr-no-text)';
  const TOKEN_LEAD = /[(\[{"„“‚‘'«]/;
  const TOKEN_TRAIL = /[.,;:!?)\]}"“”‘’'»]/;

  let drag = null;
  let pendingMove = null;

  function textSpans(layer) {
    return [...layer.querySelectorAll('span:not(.markedContent)')].filter((span) => span.firstChild?.nodeType === Node.TEXT_NODE && span.textContent.trim());
  }

  /*
   * Text kann auf dem Bildschirm quer oder auf dem Kopf stehen: gedrehte Seite oder quer gesetzter
   * Text im PDF. Gerechnet wird deshalb in Koordinaten, in denen die Leserichtung nach rechts zeigt.
   */
  const leserichtungen = new WeakMap();

  /** Leserichtung in Vierteldrehungen im Uhrzeigersinn: Drehung des Textstücks plus Drehung des Layers. */
  function leserichtung(span) {
    if (!leserichtungen.has(span)) {
      const winkel = [span, span.closest(`.${LAYER_CLASS}`)].reduce((summe, el) => {
        const { a, b } = new DOMMatrixReadOnly(getComputedStyle(el).transform);
        return summe + Math.atan2(b, a);
      }, 0);
      leserichtungen.set(span, (Math.round(winkel / (Math.PI / 2)) + 4) % 4);
    }
    return leserichtungen.get(span);
  }

  const inLeserichtung = (richtung, x, y) => [[x, y], [y, -x], [-x, -y], [-y, x]][richtung];

  /** Rechteck eines Textstücks oder einzelner Zeichen daraus. */
  function rechteck(el, richtung) {
    const r = el.getBoundingClientRect();
    const [x0, y0] = inLeserichtung(richtung, r.left, r.top);
    const [x1, y1] = inLeserichtung(richtung, r.right, r.bottom);
    return { left: Math.min(x0, x1), right: Math.max(x0, x1), top: Math.min(y0, y1), bottom: Math.max(y0, y1) };
  }

  function caretNear(layer, bildschirmX, bildschirmY) {
    let nearest = null;
    let nearestDistance = Infinity;
    for (const span of textSpans(layer)) {
      const richtung = leserichtung(span);
      const r = rechteck(span, richtung);
      const [x, y] = inLeserichtung(richtung, bildschirmX, bildschirmY);
      const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      const distance = dy * 4 + dx; // Zeile wichtiger als horizontale Nähe
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = span;
      }
    }
    if (!nearest) return null;
    return { node: nearest.firstChild, offset: offsetAt(nearest, bildschirmX, bildschirmY) };
  }

  /** Zeichenposition per Messung der einzelnen Zeichen – unabhängig davon, welches Element am Punkt oben liegt. */
  function offsetAt(span, bildschirmX, bildschirmY) {
    const node = span.firstChild;
    const richtung = leserichtung(span);
    const [x] = inLeserichtung(richtung, bildschirmX, bildschirmY);
    const range = document.createRange();
    for (let i = 0; i < node.length; i++) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const r = rechteck(range, richtung);
      if (x < (r.left + r.right) / 2) return i;
    }
    return node.length;
  }

  /** Zwei Textstücke gehören zur selben Zeichenkette, wenn sie auf einer Zeile ohne Lücke aneinanderstoßen. */
  function continues(left, right) {
    if (/\s$/.test(left.textContent) || /^\s/.test(right.textContent)) return false;
    const richtung = leserichtung(left);
    if (leserichtung(right) !== richtung) return false;
    const a = rechteck(left, richtung);
    const b = rechteck(right, richtung);
    const height = Math.min(a.bottom - a.top, b.bottom - b.top);
    const gap = b.left - a.right;
    return Math.abs(a.top - b.top) < height / 2 && gap > -height && gap < height * 0.3;
  }

  /** Markiert die Zeichenkette bis zum nächsten Leerzeichen um die Klickposition. */
  function selectToken(layer, x, y) {
    const caret = caretNear(layer, x, y);
    if (!caret) return;
    const spans = textSpans(layer);
    const text = (i) => spans[i].firstChild.data;

    let first = spans.indexOf(caret.node.parentElement);
    let start = caret.offset;
    while (start > 0 && !/\s/.test(text(first)[start - 1])) start--;
    while (start === 0 && first > 0 && continues(spans[first - 1], spans[first])) {
      first--;
      start = text(first).length;
      while (start > 0 && !/\s/.test(text(first)[start - 1])) start--;
    }

    let last = spans.indexOf(caret.node.parentElement);
    let end = caret.offset;
    while (end < text(last).length && !/\s/.test(text(last)[end])) end++;
    while (end === text(last).length && last < spans.length - 1 && continues(spans[last], spans[last + 1])) {
      last++;
      end = 0;
      while (end < text(last).length && !/\s/.test(text(last)[end])) end++;
    }

    while ((first < last || start < end) && start < text(first).length && TOKEN_LEAD.test(text(first)[start])) start++;
    while ((first < last || start < end) && end > 0 && TOKEN_TRAIL.test(text(last)[end - 1])) end--;

    window.getSelection().setBaseAndExtent(spans[first].firstChild, start, spans[last].firstChild, end);
  }

  /** In der Shadow-Root des Layers suchen – document.elementsFromPoint endet am Shadow-Host. */
  function layerAt(root, x, y) {
    return root.elementsFromPoint(x, y).find((el) => el.classList.contains(LAYER_CLASS)) ?? null;
  }

  document.addEventListener(
    'mousedown',
    (event) => {
      // Im Shadow DOM zeigt event.target auf den Shadow-Host; das eigentliche Ziel steht im Pfad.
      const target = event.composedPath()[0];
      if (event.button !== 0 || event.detail > 2 || !(target instanceof Element)) return;

      if (event.detail === 2) {
        const box = target.closest(DATEV_BOX);
        if (box) {
          event.preventDefault();
          box.focus({ preventScroll: true });
          window.getSelection().selectAllChildren(box);
          copySelection();
          return;
        }
        const layer = target.closest(`.${LAYER_CLASS}`);
        if (!layer) return;
        event.preventDefault();
        layer.focus({ preventScroll: true });
        selectToken(layer, event.clientX, event.clientY);
        copySelection();
        return;
      }

      const layer = target.closest(`.${LAYER_CLASS}`);
      if (!layer) return;
      const anchor = caretNear(layer, event.clientX, event.clientY);
      if (!anchor) return;
      event.preventDefault();
      // preventDefault verhindert den Fokuswechsel – ohne Fokus ginge Strg+C an das
      // Erfassungsformular (Nachbar-Frame oder Seitenpanel).
      layer.focus({ preventScroll: true });
      drag = { layer, anchor, moved: false };
      window.getSelection().setBaseAndExtent(anchor.node, anchor.offset, anchor.node, anchor.offset);
    },
    true,
  );

  document.addEventListener(
    'mousemove',
    (event) => {
      if (!drag) return;
      drag.moved = true;
      const first = pendingMove === null;
      pendingMove = { x: event.clientX, y: event.clientY };
      if (first) requestAnimationFrame(applyMove);
    },
    true,
  );

  function applyMove() {
    const move = pendingMove;
    pendingMove = null;
    if (!drag || !move) return;
    const layer = layerAt(drag.layer.getRootNode(), move.x, move.y) ?? drag.layer;
    const focus = caretNear(layer, move.x, move.y);
    if (!focus) return;
    const { anchor } = drag;
    window.getSelection().setBaseAndExtent(anchor.node, anchor.offset, focus.node, focus.offset);
  }

  document.addEventListener(
    'mouseup',
    (event) => {
      if (!drag) return;
      const { moved } = drag;
      pendingMove = { x: event.clientX, y: event.clientY };
      applyMove();
      drag = null;
      if (moved) copySelection();
    },
    true,
  );

  /* ------------------------------------------------------------------ */
  /* 5. Kopieren                                                         */
  /* ------------------------------------------------------------------ */

  const inCopyRegion = (node) => {
    const element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
    return Boolean(element?.closest(`.${LAYER_CLASS}, ${DATEV_BOX}`));
  };

  function normalize(text) {
    return text
      .replace(/\u00a0/g, ' ')
      .split('\n')
      .map((line) => line.replace(/[ \t]+/g, ' ').trim())
      .filter(Boolean)
      .join('\n');
  }

  /** Doppelklick und Ziehen kopieren sofort. Den Hinweis zeigt der copy-Handler. */
  function copySelection() {
    if (!normalize(window.getSelection().toString())) return;
    if (document.execCommand('copy')) return;
    toast('Kopieren nicht möglich – bitte Strg+C verwenden', true);
    melden('kopieren');
  }

  /*
   * Strg+C und automatisches Kopieren: Zeilen bereinigt, ohne angehängte Leerzeichen.
   * IBAN und USt-IdNr. werden an der Prüfziffer gemessen; der Hinweis sagt, ob sie stimmt.
   */
  document.addEventListener(
    'copy',
    (event) => {
      const selection = window.getSelection();
      if (!selection.rangeCount || !inCopyRegion(selection.anchorNode)) return;
      const text = normalize(selection.toString());
      if (!text) return;
      const { text: checked, notes } = BelegtextPruefung.checkValues(text);
      event.clipboardData.setData('text/plain', checked);
      event.preventDefault();
      const problems = notes.filter((note) => !note.ok);
      const shown = problems.length ? problems : notes;
      const prefix = [...new Set(shown.map((note) => note.message))].join(', ');
      toast(`${prefix ? `${prefix} – ` : ''}Kopiert: ${checked.replace(/\n/g, ' ')}`, problems.length > 0);
    },
    true,
  );

  let toastTimer;
  /** Warnungen bleiben länger stehen und sind farbig abgesetzt. */
  function toast(message, warning = false) {
    stylesIn(document).catch((err) => melden('textlayer', err));
    let el = document.querySelector('.belegtext-toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'belegtext-toast';
      document.body.appendChild(el);
    }
    el.textContent = message.length > 90 ? `${message.slice(0, 87)}…` : message;
    el.classList.toggle('belegtext-toast--warnung', warning);
    el.classList.add('belegtext-toast--visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('belegtext-toast--visible'), warning ? 4000 : 1600);
  }

  /** Für src/ansicht.js, src/suche.js und src/tasten.js. */
  globalThis.BelegtextViewer = {
    ereignisse, auftrag, GetrenntError, stylesIn, layerVon, textSpans, continues, hinweis: toast,
    /** Seiten des angezeigten Belegs von oben nach unten; noch nicht gezeichnete haben keinen Layer. */
    seiten: () => queryAllRoots(HOST_SELECTOR).filter((host) => host.querySelector(':scope > canvas')),
    belegOffen: () => queryAllRoots(`${HOST_SELECTOR} > canvas`).some((canvas) => renders.has(canvas) && canvas.getClientRects().length > 0),
    /** Letzter Zeichenauftrag der Seite: { kind, page | image, drehung }. */
    jobVon: (host) => renders.get(host.querySelector(':scope > canvas')),
  };
})();
