/*
 * Belegtext – Seite nach der Installation.
 *
 * Fragt einmal, ob Belegtext Fehler automatisch melden darf, und führt danach im selben Tab zur
 * Anleitung auf rasch.finance. Wer nicht antwortet, wird beim ersten Fehler im Popup gefragt.
 * Aufnehmen und Senden übernimmt der Service Worker (src/berichte.js).
 */
'use strict';

const VERSION = chrome.runtime.getManifest().version;
const ANLEITUNG = `https://rasch.finance/belegtext/start/?v=${VERSION}`;

document.getElementById('anleitung').href = ANLEITUNG;
document.getElementById('beispiel').textContent = JSON.stringify(
  { version: VERSION, browser: 'Chrome 143', ansicht: 'neu', code: 'texterkennung', ort: 'src/ocr.js:47' }, null, 1);

for (const button of document.querySelectorAll('[data-zustimmung]')) {
  button.addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ ziel: 'fehler-zustimmung', zustimmung: button.dataset.zustimmung === 'ja' });
    location.assign(ANLEITUNG);
  });
}
