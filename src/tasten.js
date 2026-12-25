/*
 * Belegtext – Tastenkürzel für den Beleg. Sie lösen DUos eigene Knöpfe aus (src/duo.js), damit beide
 * Hände auf der Tastatur bleiben können; gespeichert wird nie etwas.
 *
 * Läuft zweimal, weil in der bisherigen Belegansicht Beleg und Erfassungsformular in zwei Frames liegen:
 *   - MAIN-Welt im Viewer (beide Ansichten): bedient Drehen, Zoom, Seiten und Suche.
 *   - isolierte Welt im Formular der bisherigen Ansicht (duo-belegebank, nur mit dem Zugriff aus den
 *     Optionen): hat den Fokus, während man tippt, und enthält die Pfeile zum nächsten Beleg.
 * Findet ein Teil das Element nicht bei sich, reicht er das Kürzel über den Service Worker an den
 * anderen weiter (src/bridge.js, src/background.js).
 *
 * Lizenz: MIT
 */
(() => {
  'use strict';

  /** Alt + Taste. Buchstaben über event.code, damit Umschalt und Feststelltaste egal sind. */
  const ALT = {
    KeyR: 'drehen-rechts',
    KeyL: 'drehen-links',
    KeyN: 'beleg-vor',
    KeyV: 'beleg-zurueck',
    PageDown: 'seite-vor',
    PageUp: 'seite-zurueck',
    NumpadAdd: 'zoom-groesser',
    NumpadSubtract: 'zoom-kleiner',
  };
  const ALT_ZEICHEN = { '+': 'zoom-groesser', '-': 'zoom-kleiner' };

  /** DUo schreibt die Adresse ohne Schrägstrich: „…datev.de?…“. */
  const VIEWER_FRAME = 'iframe[src^="https://duo-belegbildanzeige.apps.datev.de"]';

  const viewer = globalThis.BelegtextViewer ?? null;
  let an = false;

  /** Ohne angezeigten Beleg (Belegliste) und nach einem Update der Erweiterung gehören alle Tasten DUo und dem Browser. */
  function belegOffen() {
    if (viewer) return viewer.belegOffen();
    return Boolean(chrome.runtime?.id) && [...document.querySelectorAll(VIEWER_FRAME)].some((frame) => frame.getClientRects().length > 0);
  }

  function kuerzel(event) {
    if (event.metaKey || event.isComposing || event.getModifierState('AltGraph')) return null;
    if (event.ctrlKey && !event.altKey && !event.shiftKey && event.code === 'KeyF') return 'suche';
    if (event.altKey && !event.ctrlKey && !event.shiftKey) return ALT[event.code] ?? ALT_ZEICHEN[event.key] ?? null;
    return null;
  }

  /** Im eigenen Frame ausführen; false, wenn das Element hier fehlt oder gesperrt ist. */
  function ausfuehren(aktion) {
    if (aktion === 'suche') {
      if (!viewer) return false;
      window.focus(); // aus dem Formular (anderer Frame) aufgerufen
      viewer.suche.oeffnen();
      return true;
    }
    if (!BelegtextDuo.knopf(aktion)) return false;
    viewer?.ansicht.bedient(aktion);
    BelegtextDuo.ausloesen(aktion);
    return true;
  }

  function weiterreichen(aktion) {
    if (!viewer) {
      chrome.runtime.sendMessage({ ziel: 'taste', aktion });
      return;
    }
    viewer.auftrag('taste', aktion).then(({ formularErlaubt }) => {
      if (BelegtextDuo.PFEILE_IM_FORMULAR && aktion.startsWith('beleg-') && !formularErlaubt) {
        viewer.hinweis('Alt+N und Alt+V brauchen „Zugriff erlauben“ in den Belegtext-Einstellungen', true);
      }
    }, () => {}); // getrennt: Der Hinweis zum Neuladen steht am Beleg
  }

  window.addEventListener('keydown', (event) => {
    if (!an) return;
    const aktion = kuerzel(event);
    if (!aktion || !belegOffen()) return;
    if (aktion === 'suche' && viewer?.suche.hatFokus()) return; // Suche des Browsers
    event.preventDefault();
    event.stopImmediatePropagation();
    // Gedrückt gehaltene Tasten: nur beim Zoomen sinnvoll, nie Belege überspringen.
    if (event.repeat && !aktion.startsWith('zoom')) return;
    if (!ausfuehren(aktion)) weiterreichen(aktion);
  }, true);

  if (viewer) {
    viewer.auftrag('einstellungen').then(({ tasten }) => { an = tasten; }, () => {});
    viewer.ereignisse.addEventListener('einstellungen', ({ detail }) => { an = detail.tasten; });
    viewer.ereignisse.addEventListener('taste', ({ detail }) => {
      if (viewer.belegOffen()) ausfuehren(detail);
    });
  } else {
    BelegtextEinstellungen.lesen().then(({ tasten }) => { an = tasten; });
    BelegtextEinstellungen.beobachten(({ tasten }) => { an = tasten; });
    chrome.runtime.onMessage.addListener((message) => {
      if (message.ziel === 'taste') ausfuehren(message.aktion);
    });
  }
})();
