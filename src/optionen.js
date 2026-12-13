/*
 * Belegtext – Optionen: KOST1/KOST2-Listen für das Erfassungsformular (src/kostenstellen.js).
 *
 * Je Feld eine Tabelle mit den Spalten ID und Name. In der ID-Spalte lassen sich nur Zeichen
 * eingeben, die DATEV in Kostenstellen zulässt; zwei Spalten aus Excel lassen sich in eine Zelle
 * einfügen und ergeben je Zeile einen Eintrag. Gespeichert wird lokal in chrome.storage.local
 * (Berechtigung „storage“). Außerdem erteilt bzw. entzieht die Seite auf Klick den optionalen
 * Zugriff auf das Formular der bisherigen Belegansicht (duo-belegebank.apps.datev.de);
 * src/background.js registriert das Script dann.
 */
'use strict';

const SPEICHER = 'kostenstellen';
const BELEGEBANK = { origins: ['https://duo-belegebank.apps.datev.de/*'] };
const FELDER = ['kost1', 'kost2'];
/*
 * Zulässig laut DATEV-Hilfe Dok.-Nr. 9264547 (Kostenstelle/-träger anlegen): Ziffern, Buchstaben a–z
 * und A–Z ohne Umlaute, Leerzeichen. Länge laut Dok.-Nr. 9240176: standardmäßig 8 Stellen, je
 * Mandant in Stufen auf höchstens 36 erweiterbar. Belegtext kennt die Einstellung des Mandanten
 * nicht; der Nutzer trägt sie ein, ohne Angabe gilt DATEVs Standard.
 */
const UNZULAESSIG = /[^0-9A-Za-z ]/g;
const LAENGE_STANDARD = 8;
const LAENGE_MAX = 36;
/** Trenner zwischen ID und Name beim Einfügen mehrerer Zeilen (Excel: Tabulator). */
const TRENNER = /^([^;,\t]*)(?:[;,\t](.*))?$/;

const formular = document.getElementById('formular');
const status = document.getElementById('status');
const freitext = document.getElementById('freitext');
const zugriff = document.getElementById('zugriff');
const zugriffStatus = document.getElementById('zugriff-status');
const vorlage = document.getElementById('zeile');
const laengeFeld = document.getElementById('laenge');

/** Eingestellte Länge der Kostenstellen, auf DATEVs Spanne 8–36 begrenzt. */
function idLaenge() {
  const wert = Math.round(Number(laengeFeld.value));
  return Math.min(LAENGE_MAX, Math.max(LAENGE_STANDARD, wert || LAENGE_STANDARD));
}

const bereich = (feld) => document.querySelector(`.liste[data-feld="${feld}"]`);
const zeilen = (feld) => [...bereich(feld).querySelectorAll('tbody tr')];
const leer = (tr) => !tr.querySelector('.id').value && !tr.querySelector('.name').value;

function meldung(text, art) {
  status.textContent = text;
  status.className = art;
}

function zeileEinfuegen(feld, eintrag, vor = null) {
  const tr = vorlage.content.firstElementChild.cloneNode(true);
  tr.querySelector('.id').value = eintrag.id;
  tr.querySelector('.id').maxLength = idLaenge();
  tr.querySelector('.name').value = eintrag.name;
  bereich(feld).querySelector('tbody').insertBefore(tr, vor);
  return tr;
}

/** Am Ende steht immer genau eine leere Zeile zum Weiterschreiben. */
function leereZeileAmEnde(feld) {
  const alle = zeilen(feld);
  if (!alle.length || !leer(alle.at(-1))) zeileEinfuegen(feld, { id: '', name: '' });
}

function eintraegeVon(feld) {
  return zeilen(feld)
    .map((tr) => ({ id: tr.querySelector('.id').value.trim(), name: tr.querySelector('.name').value.trim() }))
    .filter((e) => e.id || e.name);
}

function anzeigen(feld, eintraege) {
  bereich(feld).querySelector('tbody').replaceChildren();
  for (const e of eintraege) zeileEinfuegen(feld, e);
  aktualisieren(feld);
}

/** Leere Zeile ergänzen, ID-Zellen prüfen und markieren, Anzahl zeigen; liefert die Fehlertexte. */
function aktualisieren(feld) {
  leereZeileAmEnde(feld);
  const fehler = [];
  const gesehen = new Set();
  zeilen(feld).forEach((tr, index) => {
    const zelle = tr.querySelector('.id');
    zelle.maxLength = idLaenge();
    const id = zelle.value.trim();
    let text = '';
    if (!id && tr.querySelector('.name').value.trim()) text = 'ID fehlt';
    else if (/[^0-9A-Za-z ]/.test(id)) text = `ID „${id}“ enthält unzulässige Zeichen`;
    else if (id.length > idLaenge()) text = `ID „${id}“ länger als ${idLaenge()} Zeichen`;
    else if (id && gesehen.has(id.toLowerCase())) text = `ID „${id}“ doppelt (Groß-/Kleinschreibung unterscheidet DATEV nicht)`;
    if (id) gesehen.add(id.toLowerCase());
    zelle.classList.toggle('fehlerhaft', Boolean(text));
    zelle.title = text;
    if (text) fehler.push(`${feld.toUpperCase()}, Zeile ${index + 1}: ${text}`);
  });
  const n = eintraegeVon(feld).filter((e) => e.id).length;
  bereich(feld).querySelector('.anzahl').textContent = n ? `${n} Werte` : 'keine Liste, Feld bleibt frei';
  return fehler;
}

/* ---------- Eingabe in die ID-Spalte: nur zulässige Zeichen ---------- */

formular.addEventListener('beforeinput', (event) => {
  if (!event.target.classList?.contains('id') || !event.data) return;
  if (event.data.replace(UNZULAESSIG, '') !== event.data) {
    event.preventDefault();
    meldung('In der ID sind nur Ziffern, Buchstaben ohne Umlaute und Leerzeichen erlaubt.', 'fehler');
  }
});

formular.addEventListener('paste', (event) => {
  const zelle = event.target;
  const liste = zelle instanceof HTMLInputElement ? zelle.closest('.liste') : null;
  if (!liste) return;
  const feld = liste.dataset.feld;
  const text = event.clipboardData.getData('text/plain');
  const mehrere = /[\r\n\t]/.test(text.trim());
  if (!mehrere && !zelle.classList.contains('id')) return;
  event.preventDefault();
  if (!mehrere) {
    const sauber = text.replace(UNZULAESSIG, '');
    zelle.setRangeText(sauber, zelle.selectionStart, zelle.selectionEnd, 'end');
    zelle.value = zelle.value.slice(0, idLaenge());
    if (sauber !== text) meldung('Unzulässige Zeichen beim Einfügen entfernt. Bitte prüfen.', 'fehler');
  } else {
    // Mehrere Zeilen (z. B. zwei Spalten aus Excel): je Zeile ein Eintrag, ab der aktuellen Zeile.
    let tr = zelle.closest('tr');
    const geaendert = [];
    for (const zeile of text.split(/\r?\n/)) {
      if (!zeile.trim()) continue;
      const [, roh, name = ''] = TRENNER.exec(zeile);
      const id = roh.trim().replace(UNZULAESSIG, '').slice(0, idLaenge());
      if (id !== roh.trim()) geaendert.push(roh.trim());
      if (!tr || !leer(tr)) tr = zeileEinfuegen(feld, { id: '', name: '' }, tr ? tr.nextElementSibling : null);
      tr.querySelector('.id').value = id;
      tr.querySelector('.name').value = name.trim();
      tr = tr.nextElementSibling;
    }
    if (geaendert.length) meldung(`Eingefügt. Unzulässige Zeichen entfernt bei: ${geaendert.join(', ')}. Bitte prüfen.`, 'fehler');
    else meldung('Eingefügt. Zum Übernehmen speichern.', '');
  }
  aktualisieren(feld);
});

formular.addEventListener('input', (event) => {
  if (event.target === laengeFeld) {
    FELDER.forEach(aktualisieren);
    return;
  }
  const liste = event.target.closest?.('.liste');
  if (liste) aktualisieren(liste.dataset.feld);
});

formular.addEventListener('click', async (event) => {
  const knopf = event.target.closest?.('button');
  const liste = knopf?.closest('.liste');
  if (!liste) return;
  const feld = liste.dataset.feld;
  if (knopf.classList.contains('weg')) {
    knopf.closest('tr').remove();
  } else if (knopf.classList.contains('neu')) {
    leereZeileAmEnde(feld);
    zeilen(feld).find(leer).querySelector('.id').focus();
  } else if (knopf.classList.contains('kopieren')) {
    await navigator.clipboard.writeText(eintraegeVon(feld).map((e) => `${e.id}\t${e.name}`).join('\n'));
    meldung(`${feld.toUpperCase()} in die Zwischenablage kopiert (ID und Name, getrennt durch Tabulator).`, 'ok');
  }
  aktualisieren(feld);
});

/* ---------- Laden und Speichern ---------- */

async function laden() {
  const wert = (await chrome.storage.local.get(SPEICHER))[SPEICHER];
  laengeFeld.value = wert?.laenge ?? LAENGE_STANDARD;
  for (const feld of FELDER) anzeigen(feld, wert?.[feld] ?? []);
  freitext.checked = wert?.freitext ?? false;
}

formular.addEventListener('submit', async (event) => {
  event.preventDefault();
  const fehler = FELDER.flatMap(aktualisieren);
  if (fehler.length) {
    meldung(`Nicht gespeichert: ${fehler.join('; ')}`, 'fehler');
    return;
  }
  laengeFeld.value = idLaenge();
  const wert = { freitext: freitext.checked, laenge: idLaenge() };
  for (const feld of FELDER) wert[feld] = eintraegeVon(feld);
  await chrome.storage.local.set({ [SPEICHER]: wert });
  for (const feld of FELDER) anzeigen(feld, wert[feld]);
  meldung('Gespeichert. Gilt sofort in geöffneten DUo-Tabs.', 'ok');
});

/* ---------- Zugriff auf die bisherige Ansicht ---------- */

async function zugriffAnzeigen() {
  const erlaubt = await chrome.permissions.contains(BELEGEBANK);
  zugriff.textContent = erlaubt ? 'Zugriff entziehen' : 'Zugriff erlauben';
  const registriert = (await chrome.scripting.getRegisteredContentScripts()).length > 0;
  zugriffStatus.textContent = !erlaubt
    ? 'Nicht erteilt. In der bisherigen Ansicht bleibt das Feld frei.'
    : registriert
      ? 'Erteilt und aktiv. Bereits geöffnete DUo-Tabs bitte einmal neu laden.'
      : 'Erteilt, aber noch nicht aktiv. Bitte die Seite in ein paar Sekunden neu laden.';
}

zugriff.addEventListener('click', async () => {
  if (await chrome.permissions.contains(BELEGEBANK)) await chrome.permissions.remove(BELEGEBANK);
  else await chrome.permissions.request(BELEGEBANK);
  await zugriffAnzeigen();
});

laden();
zugriffAnzeigen();
