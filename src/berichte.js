/*
 * Belegtext – Fehlerberichte, Teil des Service Workers (src/background.js).
 *
 * Gesendet wird nur, wenn der Nutzer zugestimmt hat, und nur an rasch.finance. Ein Bericht
 * enthält Fehlercode und Stelle im Programmcode (src/fehler.js), Belegansicht, Version von Belegtext
 * und Browser – keine Kennung des Nutzers, keine Fehlertexte, nichts aus DATEV. Derselbe Fehler
 * geht höchstens einmal am Tag hinaus.
 *
 * Gefragt wird einmal nach der Installation (src/willkommen.html). Wer dort nicht geantwortet hat,
 * bei dem öffnet sich beim ersten Fehler einmalig das Popup mit der Frage; bis zur Antwort bleibt am
 * Symbol ein „!“ und der Fehler liegt lokal (chrome.storage.local, Schlüssel „fehlerberichte“). Bei
 * „Nein“ wird er gelöscht und nichts mehr aufgezeichnet.
 */
'use strict';

const BERICHTE_URL = 'https://rasch.finance/api/fehlerbericht';
const BERICHTE_SPEICHER = 'fehlerberichte';
const BERICHTE_OFFEN_MAX = 20;
// Nur diese Seiten der Erweiterung dürfen die Antwort setzen.
const FRAGESEITEN = ['src/popup.html', 'src/willkommen.html'].map((pfad) => chrome.runtime.getURL(pfad));
const ANSICHT_JE_ADRESSE = {
  'duo-belege.apps.datev.de': 'neu',
  'duo-belegbildanzeige.apps.datev.de': 'bisher',
  'duo-belegebank.apps.datev.de': 'bisher',
};

/** „Edge 143“, „Chrome 143“: Marke und Hauptversion, mehr nicht. */
function browserName() {
  const marken = navigator.userAgentData.brands;
  const { brand, version } = marken.find((m) => m.brand === 'Microsoft Edge')
    ?? marken.find((m) => m.brand === 'Google Chrome')
    ?? marken.find((m) => m.brand === 'Chromium');
  return `${brand.replace(/^(Microsoft|Google) /, '')} ${version}`;
}

async function senden(bericht) {
  try {
    // text/plain: ohne CORS-Voranfrage, deshalb ohne Hostzugriff auf rasch.finance.
    const antwort = await fetch(BERICHTE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(bericht),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    return antwort.ok;
  } catch {
    return false; // offline oder Server nicht erreichbar: beim nächsten Fehler erneut
  }
}

/** Zugriffe auf den Speicher nacheinander, damit gleichzeitige Fehler sich nicht überschreiben. */
let berichteReihe = Promise.resolve();
function mitStand(aendern) {
  const ergebnis = berichteReihe.then(async () => {
    const { [BERICHTE_SPEICHER]: stand = { zustimmung: null, gefragt: false, offen: [], gesendet: {} } } = await chrome.storage.local.get(BERICHTE_SPEICHER);
    await aendern(stand);
    await chrome.storage.local.set({ [BERICHTE_SPEICHER]: stand });
    await chrome.action.setBadgeText({ text: stand.zustimmung === null && stand.offen.length ? '!' : '' });
  });
  berichteReihe = ergebnis.catch((err) => console.error('Belegtext: Fehlerberichte', err));
  return ergebnis;
}

/** Nicht JSON.stringify: chrome.storage gibt die Felder in anderer Reihenfolge zurück. */
const schluesselVon = ({ version, browser, ansicht, code, ort }) => [version, browser, ansicht, code, ort].join('|');

async function offeneSenden(stand) {
  const heute = new Date().toISOString().slice(0, 10);
  const offen = [];
  for (const bericht of stand.offen) {
    if (await senden(bericht)) stand.gesendet[schluesselVon(bericht)] = heute;
    else offen.push(bericht);
  }
  stand.offen = offen;
}

/** Fehler aufnehmen; ansicht: „neu“, „bisher“ oder leer, wenn er nicht aus einer Belegansicht kommt. */
function fehlerAufnehmen({ code, ort }, ansicht) {
  return mitStand(async (stand) => {
    if (stand.zustimmung === false) return;
    const bericht = { version: chrome.runtime.getManifest().version, browser: browserName(), ansicht, code, ort };
    const schluessel = schluesselVon(bericht);
    const heute = new Date().toISOString().slice(0, 10);
    stand.gesendet = Object.fromEntries(Object.entries(stand.gesendet).filter(([, tag]) => tag === heute));
    if (schluessel in stand.gesendet) return;
    if (!stand.offen.some((b) => schluesselVon(b) === schluessel)) {
      stand.offen = [...stand.offen, bericht].slice(-BERICHTE_OFFEN_MAX);
    }
    if (stand.zustimmung) {
      await offeneSenden(stand);
    } else if (!stand.gefragt) {
      stand.gefragt = true;
      // Nach dem Speichern öffnen, damit das Popup den Fehler schon sieht. Ohne openPopup (vor
      // Chrome 127) oder ohne aktives Fenster bleibt das „!“ am Symbol.
      setTimeout(() => chrome.action.openPopup?.().catch(() => {}), 500);
    }
  });
}

chrome.action.setBadgeBackgroundColor({ color: '#b42318' });

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.ziel === 'fehler' || message.ziel === 'fehler-ungefangen') {
    const fehler = message.ziel === 'fehler' ? message.fehler : BelegtextFehler.ungefangen(message.stack);
    if (fehler && BelegtextFehler.gueltig(fehler)) fehlerAufnehmen(fehler, ANSICHT_JE_ADRESSE[new URL(sender.origin).host] ?? '');
    return false;
  }
  if (message.ziel === 'fehler-zustimmung' && FRAGESEITEN.includes(sender.url)) {
    mitStand(async (stand) => {
      stand.zustimmung = message.zustimmung;
      if (stand.zustimmung) await offeneSenden(stand);
      else Object.assign(stand, { offen: [], gesendet: {} });
    }).then(() => sendResponse({ ok: true }));
    return true;
  }
  return false;
});
