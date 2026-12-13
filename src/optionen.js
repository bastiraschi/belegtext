/*
 * Belegtext – Optionen: KOST1/KOST2-Listen für das Erfassungsformular (src/kostenstellen.js).
 *
 * Speichert die Listen lokal in chrome.storage.local (Berechtigung „storage“) und erteilt bzw.
 * entzieht auf Klick den optionalen Zugriff auf das Formular der bisherigen Belegansicht
 * (duo-belegebank.apps.datev.de); src/background.js registriert das Script dann.
 */
'use strict';

const SPEICHER = 'kostenstellen';
const BELEGEBANK = { origins: ['https://duo-belegebank.apps.datev.de/*'] };

const formular = document.getElementById('formular');
const status = document.getElementById('status');
const freitext = document.getElementById('freitext');
const zugriff = document.getElementById('zugriff');
const zugriffStatus = document.getElementById('zugriff-status');
const FELDER = ['kost1', 'kost2'];
/*
 * Zulässig laut DATEV-Hilfe Dok.-Nr. 9264547 (Kostenstelle/-träger anlegen): Ziffern, Buchstaben a–z
 * und A–Z ohne Umlaute, Leerzeichen. Höchstens 36 Zeichen (Buchungsstapel, Dok.-Nr. 1003221); die
 * im KOST-System eingestellte Länge kann kürzer sein, die kennt Belegtext nicht.
 */
const ID_ZEICHEN = /^[0-9A-Za-z ]+$/;
const ID_LAENGE = 36;

/**
 * Zeilen „ID;Name“ oder „ID<Tab>Name“ → Einträge. Fehler: ID fehlt, unzulässige Zeichen, zu lang,
 * doppelt (auch nur in Groß-/Kleinschreibung verschieden, DATEV sortiert sie gleich).
 */
function lesen(text, titel) {
  const eintraege = [];
  const fehler = [];
  text.split(/\r?\n/).forEach((zeile, index) => {
    if (!zeile.trim()) return;
    const [id, ...rest] = zeile.split(/[;\t]/);
    const eintrag = { id: id.trim(), name: rest.join(' ').trim() };
    const zeilenNr = `${titel}, Zeile ${index + 1}`;
    if (!eintrag.id) fehler.push(`${zeilenNr}: ID fehlt`);
    else if (!ID_ZEICHEN.test(eintrag.id)) fehler.push(`${zeilenNr}: ID „${eintrag.id}“ enthält unzulässige Zeichen (erlaubt: Ziffern, Buchstaben ohne Umlaute, Leerzeichen)`);
    else if (eintrag.id.length > ID_LAENGE) fehler.push(`${zeilenNr}: ID „${eintrag.id}“ länger als ${ID_LAENGE} Zeichen`);
    else if (eintraege.some((e) => e.id.toLowerCase() === eintrag.id.toLowerCase())) fehler.push(`${zeilenNr}: ID „${eintrag.id}“ doppelt`);
    else eintraege.push(eintrag);
  });
  return { eintraege, fehler };
}

function schreiben(eintraege) {
  return eintraege.map((e) => (e.name ? `${e.id};${e.name}` : e.id)).join('\n');
}

function anzahl(feld, n) {
  document.getElementById(`anzahl-${feld}`).textContent = n ? `${n} Werte` : 'keine Liste, Feld bleibt frei';
}

async function laden() {
  const wert = (await chrome.storage.local.get(SPEICHER))[SPEICHER];
  for (const feld of FELDER) {
    document.getElementById(feld).value = schreiben(wert?.[feld] ?? []);
    anzahl(feld, wert?.[feld]?.length ?? 0);
  }
  freitext.checked = wert?.freitext ?? false;
}

formular.addEventListener('submit', async (event) => {
  event.preventDefault();
  const wert = { freitext: freitext.checked };
  const fehler = [];
  for (const feld of FELDER) {
    const gelesen = lesen(document.getElementById(feld).value, feld.toUpperCase());
    wert[feld] = gelesen.eintraege;
    fehler.push(...gelesen.fehler);
  }
  if (fehler.length) {
    status.textContent = `Nicht gespeichert: ${fehler.join('; ')}`;
    status.className = 'fehler';
    return;
  }
  await chrome.storage.local.set({ [SPEICHER]: wert });
  for (const feld of FELDER) {
    document.getElementById(feld).value = schreiben(wert[feld]);
    anzahl(feld, wert[feld].length);
  }
  status.textContent = 'Gespeichert. Gilt sofort in geöffneten DUo-Tabs.';
  status.className = 'ok';
});

async function zugriffAnzeigen() {
  const erlaubt = await chrome.permissions.contains(BELEGEBANK);
  zugriff.textContent = erlaubt ? 'Zugriff entziehen' : 'Zugriff erlauben';
  zugriffStatus.textContent = erlaubt
    ? 'Erteilt. Bereits geöffnete DUo-Tabs bitte einmal neu laden.'
    : 'Nicht erteilt. In der bisherigen Ansicht bleibt das Feld frei.';
}

zugriff.addEventListener('click', async () => {
  if (await chrome.permissions.contains(BELEGEBANK)) await chrome.permissions.remove(BELEGEBANK);
  else await chrome.permissions.request(BELEGEBANK);
  await zugriffAnzeigen();
});

laden();
zugriffAnzeigen();
