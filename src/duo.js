/*
 * Belegtext – DUos eigene Bedienelemente rund um den Beleg finden und auslösen.
 *
 * Einzige Stelle, die weiß, wie die Werkzeugleiste des Viewers (Seite, Zoom, Drehen) und die Pfeile
 * zum nächsten und vorigen Beleg aussehen. Die Werkzeugleiste ist in beiden Belegansichten dieselbe,
 * in der neuen liegt sie in der Shadow-Root des Viewers. Die Pfeile gehören in der bisherigen Ansicht
 * zum Erfassungsformular (Frame duo-belegebank); dort läuft diese Datei deshalb auch, zusammen mit
 * src/tasten.js.
 *
 * Belegtext löst nur Elemente aus, die in BEDIENUNG stehen: Anzeige und Blättern, nie etwas, das in
 * DUo speichert, bereitstellt oder löscht.
 *
 * Lizenz: MIT
 */
globalThis.BelegtextDuo = (() => {
  'use strict';

  /*
   * Die Werkzeugleiste trägt keine Beschriftung (kein aria-label, kein title), aber feste ids. Bei schmalem
   * Fenster blendet DUo einzelne Knöpfe aus, sie bleiben im DOM und reagieren weiter auf Klicks.
   * Die Pfeile der bisherigen Ansicht blendet das Formular am ersten und letzten Beleg aus.
   */
  const BEDIENUNG = {
    'drehen-links': '#top-command-bar-button-rotate-left',
    'drehen-rechts': '#top-command-bar-button-rotate-right',
    'zoom-groesser': '#top-command-bar-button-scale-increment',
    'zoom-kleiner': '#top-command-bar-button-scale-decrement',
    'seite-vor': '#top-command-bar-button-next-page',
    'seite-zurueck': '#top-command-bar-button-previous-page',
    // bisherige Ansicht (Formular), neue Ansicht (Belege-App)
    'beleg-vor': '#selectNextBeleg:not(.ng-hide) .btn-arrow, button[aria-label="Nächster Beleg"]',
    'beleg-zurueck': '#selectPreviousBeleg:not(.ng-hide) .btn-arrow, button[aria-label="Vorheriger Beleg"]',
  };
  const ZOOMFELD = '#top-command-bar-dropdown-scale-input [role="combobox"]';
  const SEITENFELD = '#top-command-bar-input-page-number';

  /**
   * Der Viewer läuft entweder als eigener Frame (duo-belegbildanzeige) oder als Web Component
   * mit offener Shadow-Root direkt in der Belege-App (duo-belege). Shadow-Roots sind für
   * document.querySelectorAll unsichtbar, deshalb wird hier jede Root abgesucht.
   */
  function queryAllRoots(selector, root = document) {
    const found = [...root.querySelectorAll(selector)];
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) found.push(...queryAllRoots(selector, el.shadowRoot));
    }
    return found;
  }

  const erstes = (selector) => queryAllRoots(selector)[0] ?? null;
  const knopf = (name) => erstes(BEDIENUNG[name]);

  /** Löst das Element aus; false, wenn es fehlt oder gerade gesperrt ist (letzte Seite, größter Zoom). */
  function ausloesen(name) {
    const el = knopf(name);
    if (!el || el.disabled) return false;
    el.click();
    return true;
  }

  /** Bisherige Ansicht: Die Pfeile liegen im Formular, das Belegtext nur mit dem Zugriff aus den Optionen erreicht. */
  const PFEILE_IM_FORMULAR = location.hostname === 'duo-belegbildanzeige.apps.datev.de';

  /** Welches Element ein Ereignis getroffen hat, oder null. */
  function getroffen(event) {
    const pfad = event.composedPath().filter((el) => el instanceof Element);
    if (pfad.some((el) => el === zoomListe())) return 'zoom-auswahl';
    return Object.keys(BEDIENUNG).find((name) => pfad.some((el) => el.matches(BEDIENUNG[name]))) ?? null;
  }

  /* ---------- Zoomauswahl und Seitenzahl ---------- */

  const text = (el) => el.textContent.replace(/\s+/g, ' ').trim();

  /** „Seitengröße“, „Seitenbreite“, „Seitenhöhe“ oder Prozent; null, solange kein Beleg geladen ist. */
  function zoomWert() {
    const feld = erstes(ZOOMFELD);
    return feld ? text(feld) || null : null;
  }

  /** Aufgeklappte Zoomauswahl; das Formular der neuen Ansicht hat eigene Listen mit demselben Aufbau. */
  function zoomListe() {
    const feld = erstes(ZOOMFELD);
    const id = feld?.getAttribute('aria-controls');
    return id ? feld.getRootNode().getElementById(id) : null;
  }

  /**
   * Eintrag der Zoomauswahl mit diesem Text wählen; false, wenn es ihn nicht gibt. Die Auswahl holt sich
   * dabei sonst den Fokus, auch aus dem Formular nebenan, in dem der Nutzer vielleicht schon tippt.
   */
  async function zoomWaehlen(wert) {
    const feld = erstes(ZOOMFELD);
    if (!feld) return false;
    feld.focus = () => {};
    feld.click();
    await new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); });
    // Einen frei eingestellten Wert führt DUo als ausgeblendeten Eintrag.
    const eintrag = [...(zoomListe()?.querySelectorAll('[role="option"]') ?? [])].find((o) => o.getClientRects().length > 0 && text(o) === wert);
    if (eintrag) eintrag.click();
    else feld.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, composed: true, cancelable: true }));
    delete feld.focus;
    return Boolean(eintrag);
  }

  /** Seite, auf die sich die Werkzeugleiste gerade bezieht („Seite [1] von 3“). DUo dreht nur diese. */
  const aktuelleSeite = () => Number(erstes(SEITENFELD)?.value);

  return { queryAllRoots, knopf, ausloesen, getroffen, zoomWert, zoomWaehlen, aktuelleSeite, PFEILE_IM_FORMULAR };
})();
