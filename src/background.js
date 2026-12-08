/*
 * Belegtext – Service Worker.
 *
 * Öffnet einmalig nach der Installation die Anleitung auf rasch.finance und hinterlegt die
 * Feedbackseite, die der Browser beim Entfernen der Erweiterung öffnet. Beides braucht keine
 * Berechtigung. Übergeben wird nur die Versionsnummer, keine Daten aus DATEV.
 *
 * Außerdem leitet er Seitenbilder von src/bridge.js an das Offscreen-Dokument (src/ocr.html)
 * weiter, in dem die Texterkennung läuft (Berechtigung „offscreen“). Ein Frame der Erweiterung
 * in der DATEV-Seite würde den Tab für andere Erweiterungen sperren, die ihn per Debugger
 * bedienen; ein Service Worker kann selbst keinen Web Worker starten.
 */
'use strict';

const SITE = 'https://rasch.finance/belegtext';
const VERSION = chrome.runtime.getManifest().version;
const OCR_URL = chrome.runtime.getURL('src/ocr.html');

chrome.runtime.setUninstallURL(`${SITE}/feedback/?v=${VERSION}`);

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === chrome.runtime.OnInstalledReason.INSTALL) {
    chrome.tabs.create({ url: `${SITE}/start/?v=${VERSION}` });
  }
});

/** Es darf nur ein Offscreen-Dokument geben; gleichzeitige Aufträge warten auf dasselbe. */
let offscreenBereit = null;
function offscreen() {
  offscreenBereit ??= (async () => {
    const vorhanden = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'], documentUrls: [OCR_URL] });
    if (!vorhanden.length) {
      await chrome.offscreen.createDocument({
        url: OCR_URL,
        reasons: [chrome.offscreen.Reason.WORKERS],
        justification: 'Lokale Texterkennung (Tesseract) für gescannte Belege in einem Web Worker',
      });
    }
  })().finally(() => { offscreenBereit = null; });
  return offscreenBereit;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.ziel !== 'hintergrund' || !sender.tab) return false;
  offscreen()
    .then(() => chrome.runtime.sendMessage({ ziel: 'texterkennung', bild: message.bild }))
    .then(sendResponse, (err) => sendResponse({ error: String(err?.message ?? err) }));
  return true;
});
