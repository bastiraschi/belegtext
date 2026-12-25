/*
 * Belegtext – Suche im geöffneten Beleg (Strg+F).
 *
 * Die Suche des Browsers findet im Textlayer nur, was in einem Stück steht: Bei Scans ist jedes Wort
 * ein eigenes Element, PDFs zerlegen auch einzelne Werte. Außerdem durchsucht sie das Formular mit,
 * und Seiten, die der Viewer noch nicht gezeichnet hat, fehlen ihr. Diese Suche setzt die Textstücke
 * zusammen, kennt andere Schreibweisen von Nummern und Beträgen (BelegtextPruefung.suchmuster) und
 * blättert zu Seiten weiter, die noch nicht gelesen sind.
 *
 * Treffer werden über die CSS Custom Highlight API markiert; am Textlayer ändert sich nichts.
 * Escape schließt die Suche und lässt den Treffer markiert, Strg+C kopiert ihn. Noch einmal Strg+F
 * im Suchfeld öffnet die Suche des Browsers.
 *
 * Lizenz: MIT
 */
(() => {
  'use strict';

  const { ereignisse, stylesIn, layerVon, textSpans, continues, seiten } = BelegtextViewer;
  const { suchmuster } = BelegtextPruefung;
  const ALLE = 'belegtext-treffer';
  const AKTIV = 'belegtext-treffer-aktiv';
  /* Erste gescannte Seite einer Sitzung: Tesseract muss erst laden. */
  const SEITE_WARTEN_MS = 60000;

  let leiste = null;
  let feld;
  let anzeige;
  /** { host, range } in Lesereihenfolge */
  let treffer = [];
  let aktiv = -1;
  /** Laufende Suche auf einer noch nicht gelesenen Seite; ein neuer Schritt bricht sie ab. */
  let weiterlesen = null;

  /* ---------- Treffer ---------- */

  /** Text einer Seite mit der Stelle jedes Zeichens. Aneinanderstoßende Textstücke gehören zusammen. */
  function seitentext(layer) {
    let text = '';
    const stuecke = [];
    let davor = null;
    for (const span of textSpans(layer)) {
      if (davor && !/\s$/.test(text) && !continues(davor, span)) text += ' ';
      stuecke.push({ node: span.firstChild, start: text.length });
      text += span.firstChild.data;
      davor = span;
    }
    return { text, stuecke };
  }

  function trefferAuf(host, muster) {
    const layer = layerVon(host);
    if (!layer) return [];
    const { text, stuecke } = seitentext(layer);
    const stelle = (index) => {
      const stueck = stuecke.findLast((s) => s.start <= index);
      return [stueck.node, Math.min(index - stueck.start, stueck.node.length)];
    };
    return [...text.matchAll(muster)].map((fund) => {
      const range = document.createRange();
      range.setStart(...stelle(fund.index));
      const [node, offset] = stelle(fund.index + fund[0].length - 1);
      range.setEnd(node, offset + 1);
      return { host, range };
    });
  }

  function ungelesen() {
    return seiten().filter((host) => !layerVon(host));
  }

  /** Alle gelesenen Seiten neu durchsuchen; der aktive Treffer bleibt nach Zoom oder Drehen derselbe. */
  function suchen({ behalten }) {
    const vorher = treffer[aktiv];
    const platz = vorher && treffer.filter((t) => t.host === vorher.host).indexOf(vorher);
    const muster = suchmuster(feld.value);
    treffer = muster ? seiten().flatMap((host) => trefferAuf(host, muster)) : [];
    aktiv = -1;
    if (behalten && vorher) aktiv = treffer.indexOf(treffer.filter((t) => t.host === vorher.host)[platz]);
    if (aktiv < 0 && treffer.length) aktiv = Math.max(0, treffer.findIndex((t) => t.range.getBoundingClientRect().bottom > 0));
    zeigen({ rollen: !behalten });
  }

  function zeigen({ rollen }) {
    CSS.highlights.set(ALLE, new Highlight(...treffer.map((t) => t.range)));
    const jetzt = new Highlight(...(treffer[aktiv] ? [treffer[aktiv].range] : []));
    jetzt.priority = 1;
    CSS.highlights.set(AKTIV, jetzt);
    if (rollen && treffer[aktiv]) {
      treffer[aktiv].range.startContainer.parentElement.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
    const offen = ungelesen().length;
    const teile = [];
    if (suchmuster(feld.value)) teile.push(treffer.length ? `${aktiv + 1} von ${treffer.length}` : 'Kein Treffer');
    if (teile.length && weiterlesen) teile.push('Seite wird gelesen …');
    else if (teile.length && offen) teile.push(`${offen} ${offen === 1 ? 'Seite' : 'Seiten'} noch nicht durchsucht, Enter sucht weiter`);
    anzeige.textContent = teile.join(' · ');
    leiste.classList.toggle('belegtext-suche--leer', Boolean(feld.value.trim()) && !treffer.length && !offen);
  }

  /** Nächster oder voriger Treffer; am Ende der gelesenen Seiten geht es auf der nächsten ungelesenen weiter. */
  async function schritt(richtung) {
    weiterlesen?.abort();
    if (!suchmuster(feld.value)) return;
    const naechster = aktiv + richtung;
    const offen = ungelesen();
    if (richtung > 0 && naechster >= treffer.length && offen.length) {
      const abbruch = new AbortController();
      weiterlesen = abbruch;
      zeigen({ rollen: false });
      for (const host of offen) {
        await lesen(host, abbruch.signal);
        if (abbruch.signal.aborted) return;
        const erster = treffer.findIndex((t) => t.host === host);
        if (erster < 0) continue;
        aktiv = erster;
        break;
      }
      weiterlesen = null;
      zeigen({ rollen: true });
      return;
    }
    if (!treffer.length) return;
    aktiv = (naechster + treffer.length) % treffer.length;
    zeigen({ rollen: true });
  }

  /** Zur Seite rollen, damit der Viewer sie zeichnet, und auf ihren Textlayer warten. */
  function lesen(host, signal) {
    return new Promise((resolve) => {
      const fertig = () => {
        clearTimeout(timer);
        ereignisse.removeEventListener('layer', beiLayer);
        resolve();
      };
      const beiLayer = ({ detail }) => { if (detail.host === host && layerVon(host)) fertig(); };
      const timer = setTimeout(fertig, SEITE_WARTEN_MS);
      signal.addEventListener('abort', fertig);
      ereignisse.addEventListener('layer', beiLayer);
      host.scrollIntoView({ block: 'start' });
    });
  }

  ereignisse.addEventListener('layer', () => {
    if (leiste?.isConnected) suchen({ behalten: true });
  });

  /* ---------- Suchleiste ---------- */

  function knopf(text, titel, aktion) {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = text;
    el.title = titel;
    el.setAttribute('aria-label', titel);
    el.addEventListener('click', aktion);
    return el;
  }

  function leisteBauen() {
    leiste = document.createElement('div');
    leiste.className = 'belegtext-suche';
    leiste.setAttribute('role', 'search');
    feld = document.createElement('input');
    feld.type = 'text';
    feld.placeholder = 'Im Beleg suchen';
    feld.setAttribute('aria-label', 'Im Beleg suchen');
    feld.autocomplete = 'off';
    feld.spellcheck = false;
    // Passwortmanager sollen das Feld in Ruhe lassen: Ihr Menü verdeckt die Treffer.
    for (const name of ['data-1p-ignore', 'data-lpignore', 'data-bwignore', 'data-protonpass-ignore']) feld.setAttribute(name, 'true');
    anzeige = document.createElement('span');
    anzeige.setAttribute('role', 'status');
    leiste.append(
      feld,
      anzeige,
      knopf('‹', 'Voriger Treffer (Umschalt+Enter)', () => schritt(-1)),
      knopf('›', 'Nächster Treffer (Enter)', () => schritt(1)),
      knopf('×', 'Suche schließen (Escape)', schliessen),
    );
    feld.addEventListener('input', () => {
      weiterlesen?.abort();
      weiterlesen = null;
      suchen({ behalten: false });
    });
    leiste.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.target === feld && !event.isComposing) {
        event.preventDefault();
        schritt(event.shiftKey ? -1 : 1);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        schliessen();
      }
    });
    // Tasten im Suchfeld gehen DUo nichts an.
    for (const art of ['keydown', 'keypress', 'keyup', 'input']) leiste.addEventListener(art, (event) => event.stopPropagation());
  }

  /** Oben rechts über dem Beleg, auch wenn rechts daneben das Formular liegt. */
  function platzieren() {
    let el = seiten().find((host) => host.getClientRects().length);
    let links = 0;
    let rechts = innerWidth;
    let oben = 0;
    for (; el; el = el.parentElement ?? el.getRootNode().host) {
      if (getComputedStyle(el).overflowX === 'visible') continue;
      const r = el.getBoundingClientRect();
      links = Math.max(links, r.left);
      rechts = Math.min(rechts, r.right);
      oben = Math.max(oben, r.top);
    }
    leiste.style.top = `${oben + 8}px`;
    leiste.style.right = `${innerWidth - rechts + 24}px`;
    leiste.style.maxWidth = `${rechts - links - 32}px`;
  }

  async function oeffnen() {
    if (!leiste) leisteBauen();
    await stylesIn(document);
    if (!leiste.isConnected) document.body.appendChild(leiste);
    platzieren();
    const markiert = window.getSelection().toString().trim();
    if (markiert && !markiert.includes('\n') && document.activeElement !== feld) feld.value = markiert;
    feld.focus();
    feld.select();
    suchen({ behalten: false });
  }

  function schliessen() {
    weiterlesen?.abort();
    weiterlesen = null;
    CSS.highlights.delete(ALLE);
    CSS.highlights.delete(AKTIV);
    leiste.remove();
    const gefunden = treffer[aktiv];
    const layer = gefunden && layerVon(gefunden.host);
    if (!layer) return;
    layer.focus({ preventScroll: true });
    window.getSelection().setBaseAndExtent(
      gefunden.range.startContainer, gefunden.range.startOffset, gefunden.range.endContainer, gefunden.range.endOffset,
    );
  }

  window.addEventListener('resize', () => { if (leiste?.isConnected) platzieren(); });

  BelegtextViewer.suche = {
    oeffnen,
    /** Fokus schon im Suchfeld: dann gehört Strg+F dem Browser. */
    hatFokus: () => Boolean(leiste?.isConnected) && document.activeElement === feld,
  };
})();
