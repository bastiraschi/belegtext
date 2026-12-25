/*
 * Belegtext – Einstellungen zur Belegansicht und gemerkte Drehungen in chrome.storage.local.
 * Gemeinsam für src/bridge.js, src/tasten.js (Erfassungsformular der bisherigen Ansicht) und die
 * Optionsseite. Die KOST-Listen verwalten src/optionen.js und src/kostenstellen.js selbst.
 *
 *   ansicht    { drehung, zoom, tasten: Schalter, zoomWert: zuletzt gewählter Zoom oder null }
 *   drehungen  [[Kennung, Grad], …], zuletzt geänderte am Ende. Die Kennung ist eine Prüfsumme der
 *              Belegseite (src/ansicht.js); Inhalt, Name oder Nummer des Belegs stehen hier nicht.
 *              Nur Belege, die der Nutzer gedreht hat; zurückgedrehte fallen weg.
 *
 * Lizenz: MIT
 */
globalThis.BelegtextEinstellungen = (() => {
  'use strict';

  const STANDARD = { drehung: true, zoom: true, tasten: true, zoomWert: null };
  const DREHUNGEN_MAX = 2000;

  async function lesen() {
    const { ansicht, drehungen } = await chrome.storage.local.get({ ansicht: {}, drehungen: [] });
    return { ...STANDARD, ...ansicht, gemerkt: drehungen.length };
  }

  async function drehungen() {
    return new Map((await chrome.storage.local.get({ drehungen: [] })).drehungen);
  }

  /** Schreibvorgänge nacheinander, damit zwei schnelle Änderungen sich nicht überschreiben. */
  let reihe = Promise.resolve();
  function nacheinander(schritt) {
    const ergebnis = reihe.then(schritt);
    reihe = ergebnis.catch(() => {});
    return ergebnis;
  }

  function aendern(teil) {
    return nacheinander(async () => {
      const { ansicht } = await chrome.storage.local.get({ ansicht: {} });
      await chrome.storage.local.set({ ansicht: { ...ansicht, ...teil } });
    });
  }

  function drehungMerken(kennung, grad) {
    return nacheinander(async () => {
      const alle = await drehungen();
      alle.delete(kennung);
      if (grad) alle.set(kennung, grad);
      await chrome.storage.local.set({ drehungen: [...alle].slice(-DREHUNGEN_MAX) });
    });
  }

  const drehungenVergessen = () => nacheinander(() => chrome.storage.local.remove('drehungen'));

  function beobachten(melden) {
    chrome.storage.onChanged.addListener(async (aenderungen, bereich) => {
      if (bereich === 'local' && (aenderungen.ansicht || aenderungen.drehungen)) melden(await lesen());
    });
  }

  return { lesen, aendern, drehungen, drehungMerken, drehungenVergessen, beobachten };
})();
