/*
 * Fehlerberichte prüfen, in beiden DUo-Belegansichten (Nachbau aus viewer.mjs).
 *
 * Läuft mit einer Kopie der Erweiterung, in der Tesseract nie startet, die Selbstprüfung schneller
 * läuft und die Berichte an einen lokalen Server gehen statt an rasch.finance. Je Ansicht:
 *   - digitaler Beleg            -> kein Bericht
 *   - gescannter Beleg            -> „texterkennung“ mit der Stelle in src/ocr.js
 *   - Seite, die kein Hook sieht  -> „seite-ohne-text“
 *   - Beleg außerhalb des bekannten Viewer-Aufbaus -> „viewer-unbekannt“
 * Und einmal im Popup: Es öffnet sich beim ersten Fehler von selbst. Vor der Antwort geht nichts hinaus, „Nein“ löscht, „Ja“ sendet die offenen
 * Berichte, derselbe Fehler geht am selben Tag nicht noch einmal hinaus.
 *
 * Aufruf: npm run fehlerberichte (einmalig vorher: npx playwright install chromium)
 */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANSICHTEN, viewerAusliefern } from './viewer.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8')).version;

const empfangen = [];
const server = createServer((req, res) => {
  let body = '';
  req.on('data', (teil) => { body += teil; });
  req.on('end', () => {
    empfangen.push({ methode: req.method, cookie: req.headers.cookie, bericht: JSON.parse(body) });
    res.writeHead(200, { 'Access-Control-Allow-Origin': '*' }).end('{"ok":true}');
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

const ordner = mkdtempSync(join(tmpdir(), 'belegtext-fehler-'));
const erweiterung = join(ordner, 'erweiterung');
for (const teil of ['manifest.json', 'src', 'vendor', 'icons']) cpSync(join(root, teil), join(erweiterung, teil), { recursive: true });
function ersetzen(datei, alt, neu) {
  const pfad = join(erweiterung, datei);
  const text = readFileSync(pfad, 'utf8');
  if (!text.includes(alt)) throw new Error(`„${alt}“ nicht in ${datei}`);
  writeFileSync(pfad, text.replace(alt, neu));
}
writeFileSync(join(erweiterung, 'src/eingriff.js'), 'Tesseract.createWorker = () => Promise.reject();');
ersetzen('src/ocr.html', '<script src="ocr.js" defer>', '<script src="eingriff.js" defer></script><script src="ocr.js" defer>');
ersetzen('src/belegtext.js', 'SELBSTPRUEFUNG_MS = 15000', 'SELBSTPRUEFUNG_MS = 1000');
ersetzen('src/berichte.js', 'https://rasch.finance/api/fehlerbericht', `http://127.0.0.1:${server.address().port}/api/fehlerbericht`);

const context = await chromium.launchPersistentContext(join(ordner, 'profil'), {
  channel: 'chromium', // Erweiterungen laufen nicht in der headless shell
  headless: true,
  args: [`--disable-extensions-except=${erweiterung}`, `--load-extension=${erweiterung}`],
});

let sw;
const stand = () => sw.evaluate(async () => (await chrome.storage.local.get('fehlerberichte')).fehlerberichte);
const abzeichen = () => sw.evaluate(() => chrome.action.getBadgeText({}));
async function bis(was, pruefen) {
  const ende = Date.now() + 20000;
  for (;;) {
    const wert = await pruefen();
    if (wert) return wert;
    if (Date.now() > ende) throw new Error(`Zeit abgelaufen: ${was}`);
    await new Promise((r) => setTimeout(r, 200));
  }
}
const kurz = ({ ansicht, code }) => `${ansicht}/${code}`;

/** Drei Störungen in einer Ansicht auslösen. */
async function stoeren(ansicht) {
  const page = await context.newPage();
  await page.goto(`${ansicht.origin}/test?fall=scan`);
  await page.waitForFunction(() => {
    const host = document.getElementById('viewer');
    return (host.shadowRoot ?? host).querySelector('.belegtext-status')?.textContent === 'Texterkennung fehlgeschlagen';
  }, null, { timeout: 40000 });
  await page.evaluate(async () => {
    const host = document.getElementById('viewer');
    const viewer = host.shadowRoot ?? host;
    const flaeche = (umgebung) => {
      const canvas = document.createElement('canvas');
      canvas.width = 800;
      canvas.height = 600;
      canvas.style.width = '800px';
      umgebung.append(canvas);
      return canvas;
    };
    // Seite im bekannten Aufbau, aber auf einem Weg gezeichnet, den kein Hook sieht.
    const seite = document.createElement('div');
    seite.className = 'canvas-with-overlays';
    viewer.append(seite);
    flaeche(seite).getContext('2d').fillRect(0, 0, 400, 300);
    // Beleg über pdf.js, aber in einem Aufbau, den Belegtext nicht kennt.
    const doc = await window.pdfjsLib.getDocument('/digital.pdf').promise;
    const pdfSeite = await doc.getPage(1);
    await pdfSeite.render({ canvas: flaeche(viewer), viewport: pdfSeite.getViewport({ scale: 1 }) }).promise;
  });
  return page;
}

try {
  const istEigen = (w) => w.url().endsWith('/src/background.js');
  sw = context.serviceWorkers().find(istEigen) ?? await context.waitForEvent('serviceworker', istEigen);
  const popupUrl = new URL('popup.html', sw.url()).href;
  const CODES = ['texterkennung', 'seite-ohne-text', 'viewer-unbekannt'];
  const erwartet = ['neu', 'bisher'].flatMap((a) => CODES.map((c) => `${a}/${c}`)).sort();

  for (const ansicht of ANSICHTEN) await viewerAusliefern(context, ansicht);
  for (const ansicht of ANSICHTEN) {
    const page = await context.newPage();
    await page.goto(`${ansicht.origin}/test?fall=digital`);
    await new Promise((r) => setTimeout(r, 4000)); // mehrere Selbstprüfungen
    await page.close();
  }
  assert.equal(await stand(), undefined);
  console.log('ok: fehlerfreier Beleg erzeugt keinen Bericht');

  for (const ansicht of ANSICHTEN) await stoeren(ansicht);
  const { offen } = await bis('sechs offene Berichte', async () => { const s = await stand(); return s?.offen.length >= erwartet.length && s; });
  assert.deepEqual(offen.map(kurz).sort(), erwartet);
  for (const b of offen) {
    assert.deepEqual(Object.keys(b), ['ansicht', 'browser', 'code', 'ort', 'version']);
    assert.equal(b.version, VERSION);
    assert.match(b.browser, /^(Chrome|Chromium|Edge) \d+$/);
    assert.match(b.ort, b.code === 'texterkennung' ? /^src\/ocr\.js:\d+$/ : /^$/);
  }
  assert.equal(await abzeichen(), '!');
  await bis('Popup hat sich von selbst geöffnet', () => sw.evaluate(async () => (await chrome.runtime.getContexts({ contextTypes: ['POPUP'] })).length === 1));
  assert.equal(empfangen.length, 0);
  console.log('ok: Fehler in beiden Ansichten erkannt, vor der Antwort nichts gesendet');

  const popup = await context.newPage();
  await popup.setViewportSize({ width: 320, height: 640 });
  await popup.goto(popupUrl);
  await popup.locator('#frage').waitFor();
  if (process.env.BILD) await popup.screenshot({ path: process.env.BILD, fullPage: true });
  await popup.click('[data-zustimmung="nein"]');
  await popup.locator('#frage').waitFor({ state: 'hidden' });
  assert.deepEqual((await stand()).offen, []);
  assert.equal(await abzeichen(), '');
  await stoeren(ANSICHTEN[0]);
  await new Promise((r) => setTimeout(r, 4000));
  assert.deepEqual((await stand()).offen, []);
  assert.equal(empfangen.length, 0);
  console.log('ok: „Nein“ löscht die offenen Berichte, danach wird nichts aufgezeichnet');

  await popup.bringToFront();
  await popup.check('#automatisch');
  await bis('Zustimmung gespeichert', async () => (await stand()).zustimmung === true);
  for (const ansicht of ANSICHTEN) await stoeren(ansicht);
  await bis('sechs gesendete Berichte', () => empfangen.length >= erwartet.length);
  await stoeren(ANSICHTEN[1]);
  await new Promise((r) => setTimeout(r, 4000));
  assert.deepEqual(empfangen.map((e) => kurz(e.bericht)).sort(), erwartet);
  assert.ok(empfangen.every((e) => e.methode === 'POST' && !e.cookie));
  assert.deepEqual((await stand()).offen, []);
  console.log('ok: „Ja“ sendet jeden Fehler einmal am Tag');
} finally {
  await context.close();
  server.close();
  rmSync(ordner, { recursive: true, force: true });
}
