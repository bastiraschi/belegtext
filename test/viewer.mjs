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
  '/mehrseitig.pdf': [join(root, 'test/mehrseitig.pdf'), 'application/pdf'], // pdfunite: digital, digital, scan
};

/*
 * Nachbildung des Viewers samt Werkzeugleiste (Seite, Zoom, Drehen), die in beiden Ansichten dieselbe
 * ist: feste ids, keine Beschriftung, „+“ und „−“ ändern um den Faktor 1,5 bis höchstens 300 %, gedreht
 * wird nur die Seite aus dem Seitenfeld, und dabei wird aus „Seitengröße“ eine Prozentzahl. Wie in DUo
 * rendert er erst, wenn pdf.js fertig konfiguriert ist, öffnet jeden Beleg ungedreht in „Seitengröße“
 * und zeichnet eine Seite erst, wenn sie in den sichtbaren Bereich kommt; bis dahin hat sie einen
 * Canvas-Puffer von 0×0, danach bleibt sie gezeichnet. Der Beleg „mehrseitig“ hat drei Seiten.
 */
function viewerHtml(shadow, fall, wartenMs) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0}</style></head><body>
<div id="viewer"></div>
<script type="module">
  import * as lib from '/pdfjs/pdf.min.mjs';
  window.pdfjsLib = lib;
  // Wie in der neuen Ansicht: pdf.js ist mit der Belegliste geladen, der Worker kommt erst mit dem ersten Beleg.
  await new Promise((r) => setTimeout(r, ${wartenMs}));
  lib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';

  const FALL = ${JSON.stringify(fall)};
  const SEITENGROESSE = 'Seitengröße';
  const viewer = document.getElementById('viewer');
  const root = ${shadow} ? viewer.attachShadow({ mode: 'open' }) : viewer;
  // Wie in DUo: Pfeil zum nächsten Beleg liegt im Baum nach der Seite, absolut über dem Bild, ohne z-index.
  // In der bisherigen Ansicht gehört er dem Formular (test/tasten.mjs), hier steht er nur für die Überdeckung.
  const taste = (name, zeichen) => '<button id="top-command-bar-button-' + name + '">' + zeichen + '</button>';
  root.innerHTML = '<div id="leiste" style="height:40px">'
    + taste('previous-page', '︿') + '<span>Seite</span><input id="top-command-bar-input-page-number" value="1" size="2"><span id="von"></span>' + taste('next-page', '﹀')
    + taste('scale-decrement', '−')
    + '<div id="top-command-bar-dropdown-scale-input" style="display:inline-block;width:120px"><div id="zoom" role="combobox" tabindex="0" aria-expanded="false"></div></div>'
    + taste('scale-increment', '+') + taste('rotate-left', '↶') + taste('rotate-right', '↷') + '</div>'
    + '<div style="position:relative"><div id="rollen" style="height:1240px;overflow:auto"></div>'
    + '<button id="pfeil" aria-label="${shadow ? 'Nächster Beleg' : 'Formular'}" style="position:absolute;left:700px;top:400px;width:40px;height:40px">›</button></div>';
  const $ = (id) => root.querySelector('#' + id);
  const knopf = (name) => $('top-command-bar-button-' + name);
  const seitenfeld = $('top-command-bar-input-page-number');
  window.pfeilKlicks = 0;
  $('pfeil').addEventListener('click', () => window.pfeilKlicks++);

  let seiten = [];
  let zoom;
  // Zustand für die Tests lesbar.
  window.zustand = () => ({ zoom, oben: Math.round($('rollen').scrollTop), drehung: seiten.map((s) => s.drehung).join('/'), seite: Number(seitenfeld.value) });

  const faktor = () => (zoom.endsWith('%') ? parseFloat(zoom.replace(',', '.')) / 100 : zoom === SEITENGROESSE ? 1 : 1.2);
  const alsProzent = (wert) => (Math.round(wert * 1000) / 10).toString().replace('.', ',') + '%';
  function leisteZeigen() {
    $('zoom').textContent = zoom;
    $('von').textContent = 'von ' + seiten.length;
  }
  const ansichtAendern = () => { leisteZeigen(); return Promise.all(seiten.map((s) => s.anordnen())); };
  // Wie DUo die Mitte des Ausschnitts festhalten; ein vergrößerter Beleg beginnt dadurch nicht mehr oben.
  const stufe = (mal) => () => {
    const rollen = $('rollen');
    const mitte = (rollen.scrollTop + rollen.clientHeight / 2) / faktor();
    zoom = alsProzent(Math.min(3, faktor() * mal));
    ansichtAendern();
    rollen.scrollTop = mitte * faktor() - rollen.clientHeight / 2;
  };
  knopf('scale-increment').addEventListener('click', stufe(1.5));
  knopf('scale-decrement').addEventListener('click', stufe(1 / 1.5));
  const drehen = (grad) => () => {
    const seite = seiten[Number(seitenfeld.value) - 1];
    seite.drehung = (seite.drehung + grad + 360) % 360;
    zoom = alsProzent(faktor());
    ansichtAendern();
  };
  knopf('rotate-left').addEventListener('click', drehen(-90));
  knopf('rotate-right').addEventListener('click', drehen(90));
  const blaettern = (um) => () => seiten[Number(seitenfeld.value) - 1 + um]?.host.scrollIntoView();
  knopf('next-page').addEventListener('click', blaettern(1));
  knopf('previous-page').addEventListener('click', blaettern(-1));
  $('rollen').addEventListener('scroll', () => {
    const oben = $('rollen').getBoundingClientRect().top + 200;
    seitenfeld.value = 1 + Math.max(0, seiten.findLastIndex((s) => s.host.getBoundingClientRect().top < oben));
  });
  // Angular Material: Liste in derselben Root, der frei eingestellte Wert steht ausgeblendet mit darin.
  $('zoom').addEventListener('click', () => {
    if (root.querySelector('#zoomliste')) return;
    const liste = document.createElement('div');
    liste.id = 'zoomliste';
    liste.setAttribute('role', 'listbox');
    liste.style.cssText = 'position:absolute;top:40px;left:200px;z-index:9;background:#fff';
    for (const wert of [null, '100%', SEITENGROESSE, 'Seitenbreite', 'Seitenhöhe']) {
      const eintrag = document.createElement('div');
      eintrag.setAttribute('role', 'option');
      eintrag.textContent = wert ?? alsProzent(faktor());
      eintrag.hidden = !wert;
      eintrag.addEventListener('click', () => { liste.remove(); $('zoom').focus(); zoom = wert; ansichtAendern(); });
      liste.appendChild(eintrag);
    }
    root.appendChild(liste);
    $('zoom').setAttribute('aria-controls', 'zoomliste');
  });
  $('zoom').addEventListener('keydown', (e) => { if (e.key === 'Escape') root.querySelector('#zoomliste')?.remove(); });

  class Seite {
    constructor(quelle) {
      this.quelle = quelle; // pdf.js-Seite oder <img>
      this.drehung = 0;
      this.host = document.createElement('div');
      this.host.className = 'canvas-with-overlays';
      this.canvas = document.createElement('canvas');
      this.canvas.width = this.canvas.height = 0;
      this.host.appendChild(this.canvas);
      $('rollen').appendChild(this.host);
      this.beobachter = new IntersectionObserver(([e]) => { this.sichtbar = e.isIntersecting; this.zeichnen(); }, { root: $('rollen') });
    }
    anordnen() {
      const quer = this.drehung % 180 !== 0;
      const [b, h] = quer ? [1123, 794] : [794, 1123];
      this.host.style.cssText = 'position:relative;margin-bottom:12px;width:' + b * faktor() + 'px;height:' + h * faktor() + 'px';
      this.canvas.style.cssText = 'display:block;width:100%;height:100%';
      this.beobachter.observe(this.host);
      this.gezeichnet = null;
      return this.zeichnen();
    }
    async zeichnen() {
      if (!this.sichtbar && !this.canvas.width) return;
      const stand = zoom + this.drehung;
      if (this.gezeichnet === stand) return;
      this.gezeichnet = stand;
      this.auftrag?.cancel();
      if (this.quelle instanceof Image) {
        const { naturalWidth: b, naturalHeight: h } = this.quelle;
        [this.canvas.width, this.canvas.height] = this.drehung % 180 ? [h, b] : [b, h];
        const context = this.canvas.getContext('2d');
        context.translate(this.canvas.width / 2, this.canvas.height / 2);
        context.rotate((this.drehung * Math.PI) / 180);
        context.drawImage(this.quelle, -b / 2, -h / 2);
        return;
      }
      const viewport = this.quelle.getViewport({ scale: 2, rotation: (this.quelle.rotate + this.drehung) % 360 });
      this.canvas.width = Math.round(viewport.width);
      this.canvas.height = Math.round(viewport.height);
      this.auftrag = this.quelle.render({ canvas: this.canvas, viewport });
      await this.auftrag.promise.catch((err) => { if (err.name !== 'RenderingCancelledException') throw err; });
    }
  }

  async function pdfSeiten(datei) {
    const pdf = await lib.getDocument('/' + datei).promise;
    const pages = await Promise.all(Array.from({ length: pdf.numPages }, (_, i) => pdf.getPage(i + 1)));
    // Belegtext patcht render() am Prototyp; der echte Viewer rendert ebenfalls erst später.
    while (Object.getPrototypeOf(pages[0]).render.name !== 'belegtextRender') await new Promise((r) => setTimeout(r, 50));
    return pages;
  }

  // Seitenbild wie vom Server: PNG in ~96 dpi, als <img> mit Blob-URL per drawImage gezeichnet.
  async function seitenbild(page) {
    const viewport = page.getViewport({ scale: 96 / 72 });
    const off = document.createElement('canvas');
    off.width = Math.round(viewport.width);
    off.height = Math.round(viewport.height);
    await page.render({ canvas: off, viewport }).promise;
    const blob = await new Promise((r) => off.toBlob(r, 'image/png'));
    const img = new Image();
    await new Promise((r) => { img.onload = r; img.src = URL.createObjectURL(blob); });
    return img;
  }

  // Jeder Aufruf öffnet den Beleg neu, wie beim Blättern; Belegtext erkennt ihn dann erneut.
  window.belegZeigen = async (fall = FALL) => {
    const pages = await pdfSeiten(${JSON.stringify(FALL_PDF)}[fall]);
    const quellen = fall === 'bild' ? [await seitenbild(pages[0])] : pages;
    for (const s of seiten) { s.beobachter.disconnect(); s.host.remove(); }
    zoom = SEITENGROESSE;
    seitenfeld.value = 1;
    $('rollen').scrollTop = 0;
    seiten = quellen.map((q) => new Seite(q));
    seiten[0].host.insertAdjacentHTML('beforeend', '<div class="ocr-wrapper" tabindex="-1" style="position:absolute;left:520px;top:600px;padding:2px;border:2px solid green">KASTEN-4711</div>');
    await ansichtAendern();
  };
  await window.belegZeigen();
</script></body></html>`;
}
const FALL_PDF = { digital: 'digital.pdf', scan: 'scan.pdf', bild: 'scan.pdf', mehrseitig: 'mehrseitig.pdf' };

/** Beantwortet im Browserkontext alle Anfragen an die Adresse der Ansicht mit dem Nachbau (?fall=digital|scan|bild|mehrseitig, &warten=<ms> bis zum ersten Beleg). */
export async function viewerAusliefern(context, ansicht) {
  await context.route(`${ansicht.origin}/**`, (route) => {
    const url = new URL(route.request().url());
    const file = files[url.pathname];
    if (file) return route.fulfill({ body: readFileSync(file[0]), contentType: file[1] });
    const headers = ansicht.csp ? { 'content-security-policy': ansicht.csp } : {};
    return route.fulfill({ body: viewerHtml(ansicht.shadow, url.searchParams.get('fall'), Number(url.searchParams.get('warten'))), contentType: 'text/html', headers });
  });
}
