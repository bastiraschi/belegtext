/* Regeln für Fehlerbeschreibungen (src/fehler.js): nur feste Codes und Stellen im eigenen Code, nie Inhalte. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const BASIS = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop/';
const kontext = vm.createContext({ Error, document: { documentElement: { dataset: { belegtextBase: BASIS } } } });
vm.runInContext(readFileSync(new URL('../src/fehler.js', import.meta.url), 'utf8'), kontext);
const { beschreiben, ungefangen, gueltig } = kontext.BelegtextFehler;

function fehler(message, ...zeilen) {
  return Object.assign(new Error(message), { stack: [`Error: ${message}`, ...zeilen.map((z) => `    at ${z}`)].join('\n') });
}

test('Stelle ist die oberste Zeile im Code von Belegtext', () => {
  const err = fehler('x', 'pdf (https://duo-belege.apps.datev.de/main.js:1:2)', `buildLayer (${BASIS}src/belegtext.js:212:9)`, `${BASIS}src/belegtext.js:9:1`);
  assert.equal(beschreiben('textlayer', err).ort, 'src/belegtext.js:212');
});

test('Meldungstext und fremde Adressen kommen nicht in die Beschreibung', () => {
  const err = fehler(`Beleg RE-4711 Mandant 12345\n    at ${BASIS}src/RE-4711.js`, 'f (https://duo-belege.apps.datev.de/mandant/12345:1:2)', 'g (chrome-extension://ponmlkjihgfedcbaponmlkjihgfedcba/src/x.js:3:4)');
  assert.deepEqual({ ...beschreiben('textlayer', err) }, { code: 'textlayer', ort: '' });
});

test('Mitgelieferte Stelle geht vor; ohne Fehlerobjekt bleibt sie leer', () => {
  assert.equal(beschreiben('texterkennung', Object.assign(new Error('x'), { ort: 'src/ocr.js:42' })).ort, 'src/ocr.js:42');
  assert.equal(beschreiben('kopieren').ort, '');
});

test('Der Service Worker nimmt nur feste Codes und Stellen im eigenen Code an', () => {
  assert.ok(gueltig({ code: 'textlayer', ort: '' }));
  assert.ok(gueltig({ code: 'textlayer', ort: 'vendor/worker.min.js:1' }));
  for (const f of [{ code: 'constructor', ort: '' }, { code: 'RE-4711', ort: '' }, { code: 'textlayer', ort: 'Mandant 12345' }, { code: 'textlayer' }]) {
    assert.equal(gueltig(f), false);
  }
});

test('Nicht abgefangene Fehler zählen nur, wenn sie in Belegtext selbst entstehen', () => {
  const eigener = fehler('x', `f (${BASIS}src/kostenstellen.js:77:3)`, 'g (https://duo-belegebank.apps.datev.de/a.js:1:2)');
  const fremder = fehler('x', 'g (https://duo-belege.apps.datev.de/a.js:1:2)', `belegtextRender (${BASIS}src/belegtext.js:128:9)`);
  assert.deepEqual({ ...ungefangen(eigener.stack) }, { code: 'unerwartet', ort: 'src/kostenstellen.js:77' });
  assert.equal(ungefangen(fremder.stack), null);
});
