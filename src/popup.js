/*
 * Belegtext – Popup am Erweiterungssymbol.
 *
 * Öffnet das Feedbackformular oder die Anleitung auf rasch.finance in einem neuen Tab, außerdem
 * die Optionen (KOST1/KOST2-Listen). Übergeben werden dabei nur Versionsnummer und gewählte
 * Kategorie.
 *
 * Außerdem fragt es nach dem ersten Fehler, ob Belegtext Fehler automatisch melden darf, wenn die
 * Frage nach der Installation (src/willkommen.html) unbeantwortet blieb, und lässt die Antwort
 * jederzeit ändern. Aufnehmen und Senden übernimmt der Service Worker (src/berichte.js).
 */
'use strict';

const SITE = 'https://rasch.finance/belegtext';
const VERSION = chrome.runtime.getManifest().version;

function open(url) {
  chrome.tabs.create({ url });
  window.close();
}

document.getElementById('version').textContent = `v${VERSION}`;

for (const button of document.querySelectorAll('[data-typ]')) {
  button.addEventListener('click', () => {
    open(`${SITE}/feedback/?v=${VERSION}&typ=${button.dataset.typ}`);
  });
}

document.querySelector('[data-page="start"]').addEventListener('click', (event) => {
  event.preventDefault();
  open(`${SITE}/start/?v=${VERSION}`);
});

document.querySelector('[data-page="optionen"]').addEventListener('click', (event) => {
  event.preventDefault();
  chrome.runtime.openOptionsPage();
  window.close();
});

document.querySelector('[data-page="datenschutz"]').addEventListener('click', (event) => {
  event.preventDefault();
  open('https://rasch.finance/datenschutz.html#fehlerberichte');
});

const frage = document.getElementById('frage');
const automatisch = document.getElementById('automatisch');

async function standZeigen() {
  const { fehlerberichte } = await chrome.storage.local.get('fehlerberichte');
  const zustimmung = fehlerberichte?.zustimmung ?? null;
  const offen = fehlerberichte?.offen ?? [];
  automatisch.checked = zustimmung === true;
  // Popups sind höchstens 600 px hoch: Solange die Frage offen ist, steht sie allein.
  const fragen = zustimmung === null && offen.length > 0;
  frage.hidden = !fragen;
  document.getElementById('feedback').hidden = fragen;
  document.getElementById('schalter').hidden = fragen;
  document.getElementById('berichte').textContent = offen.map((b) => JSON.stringify(b, null, 1)).join('\n');
}

async function zustimmen(zustimmung) {
  await chrome.runtime.sendMessage({ ziel: 'fehler-zustimmung', zustimmung });
  await standZeigen();
}

for (const button of document.querySelectorAll('[data-zustimmung]')) {
  button.addEventListener('click', () => zustimmen(button.dataset.zustimmung === 'ja'));
}
automatisch.addEventListener('change', () => zustimmen(automatisch.checked));
standZeigen();
