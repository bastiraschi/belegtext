/*
 * Belegtext – Fehler aus der DATEV-Seite an den Service Worker weiterreichen (isolierte Welt).
 *
 * 1. Beschreibungen aus der MAIN-World (src/fehler.js), weil es chrome.runtime dort nicht gibt.
 * 2. Nicht abgefangene Fehler der eigenen Scripts in dieser Welt. Der Stacktrace bleibt in der
 *    Erweiterung; der Service Worker macht daraus Code und Stelle.
 *
 * Lizenz: MIT
 */
(() => {
  'use strict';

  // Nach einem Update bei offenem Tab ist diese Welt von der Erweiterung getrennt (chrome.runtime.id fehlt).
  const senden = (nachricht) => {
    if (chrome.runtime?.id) chrome.runtime.sendMessage(nachricht).catch(() => {});
  };

  window.addEventListener('message', (event) => {
    if (event.source === window && event.data?.belegtextFehler) senden({ ziel: 'fehler', fehler: event.data.belegtextFehler });
  });
  const ungefangen = (err) => {
    if (err?.stack) senden({ ziel: 'fehler-ungefangen', stack: err.stack });
  };
  window.addEventListener('error', (event) => ungefangen(event.error));
  window.addEventListener('unhandledrejection', (event) => ungefangen(event.reason));
})();
