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
 *
 * Und er registriert die KOST1/KOST2-Auswahl (src/kostenstellen.js) für das Erfassungsformular der
 * bisherigen Belegansicht (Frame duo-belegebank.apps.datev.de), sobald der Nutzer dafür in den
 * Optionen den optionalen Zugriff erteilt hat (Berechtigung „scripting“); wird der Zugriff
 * entzogen, entfernt er die Registrierung wieder. In der neuen Ansicht steht das Script im Manifest.
 */
'use strict';

const SITE = 'https://rasch.finance/belegtext';
const VERSION = chrome.runtime.getManifest().version;
const OCR_URL = chrome.runtime.getURL('src/ocr.html');

chrome.runtime.setUninstallURL(`${SITE}/feedback/?v=${VERSION}`);

const BELEGEBANK = {
  id: 'kostenstellen-belegebank',
  matches: ['https://duo-belegebank.apps.datev.de/*'],
  js: ['src/kostenstellen.js'],
  css: ['src/kostenstellen.css'],
  allFrames: true,
  runAt: 'document_idle',
};

/** Registrierung an den erteilten Zugriff angleichen; Aufrufe nacheinander, damit keine doppelt registriert. */
let abgleich = Promise.resolve();
function belegebankAbgleichen() {
  abgleich = abgleich.then(async () => {
    const erlaubt = await chrome.permissions.contains({ origins: BELEGEBANK.matches });
    const registriert = (await chrome.scripting.getRegisteredContentScripts({ ids: [BELEGEBANK.id] })).length > 0;
    if (erlaubt && !registriert) await chrome.scripting.registerContentScripts([BELEGEBANK]);
    if (!erlaubt && registriert) await chrome.scripting.unregisterContentScripts({ ids: [BELEGEBANK.id] });
  }).catch((err) => console.error('Belegtext: KOST-Auswahl für die bisherige Ansicht', err));
  return abgleich;
}

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === chrome.runtime.OnInstalledReason.INSTALL) {
    chrome.tabs.create({ url: `${SITE}/start/?v=${VERSION}` });
  }
  belegebankAbgleichen();
});
chrome.runtime.onStartup.addListener(belegebankAbgleichen);
// Die Optionsseite fragt den Stand erst nach dem Abgleich ab; sonst sieht sie die Registrierung,
// solange der Abgleich nach Neuladen der Erweiterung oder Zustimmung noch läuft, als fehlend.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.ziel !== 'kost-zugriff' || sender.url !== chrome.runtime.getURL('src/optionen.html')) return false;
  belegebankAbgleichen()
    .then(async () => ({
      erlaubt: await chrome.permissions.contains({ origins: BELEGEBANK.matches }),
      registriert: (await chrome.scripting.getRegisteredContentScripts({ ids: [BELEGEBANK.id] })).length > 0,
    }))
    .then(sendResponse);
  return true;
});
chrome.permissions.onAdded.addListener(belegebankAbgleichen);
chrome.permissions.onRemoved.addListener(belegebankAbgleichen);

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
