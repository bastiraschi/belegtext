/*
 * Fehlerberichte prüfen, in beiden DUo-Belegansichten (Nachbau aus viewer.mjs).
 *
 * Läuft mit einer Kopie der Erweiterung, in der Tesseract nie startet, die Selbstprüfung schneller
 * läuft und die Berichte an einen lokalen Server gehen statt an rasch.finance. Je Ansicht:
 *   - digitaler Beleg            -> kein Bericht
 *   - gescannter Beleg            -> „texterkennung“ mit der Stelle in src/ocr.js
 *   - Seite, die kein Hook sieht  -> „seite-ohne-text“
 *   - Beleg außerhalb des bekannten Viewer-Aufbaus -> „viewer-unbekannt“, auch wenn ihn kein Hook sieht
 *   - KOST-Feld ohne Dojo-Widget im bisherigen Erfassungsformular -> „kost-widget“
 *   - nicht abgefangener Fehler in den Scripts der isolierten Welt -> „unerwartet“
 * Nach der Installation öffnet sich src/willkommen.html: „Ja“ und „Nein“ werden gespeichert und führen zur
 * Anleitung, ohne Antwort bleibt die Frage offen und nichts wird gespeichert.
 * Und einmal im Popup: Es öffnet sich beim ersten Fehler von selbst, wenn die Frage offen ist. Vor der Antwort geht nichts hinaus, „Nein“ löscht, „Ja“ sendet die offenen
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
// Zugriff auf das bisherige Erfassungsformular schon erteilt, wie in formular.mjs.
ersetzen('manifest.json', '"optional_host_permissions"', '"host_permissions"');
ersetzen('src/kostenstellen.js', "(() => {\n  'use strict';", "(() => {\n  'use strict';\n  addEventListener('test-absturz', () => { throw new Error('Mandant 12345'); });");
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

/** Letzte aufgenommene Fehler, ohne Reihenfolge. */
const offeneCodes = async () => ((await stand())?.offen ?? []).map(kurz).sort();

/** DATEV benennt den Viewer um und zeichnet auf einem Weg, den kein Hook sieht. */
async function umgebauterViewer() {
  for (const ansicht of ANSICHTEN) {
    await context.route(`${ansicht.origin}/umgebaut`, (route) => route.fulfill({
      contentType: 'text/html',
      body: `<div id="viewer"></div><script>
        const viewer = document.getElementById('viewer');
        const root = ${ansicht.shadow} ? viewer.attachShadow({ mode: 'open' }) : viewer;
        root.innerHTML = '<div class="neuer-aufbau"><canvas width="800" height="1000"></canvas></div>';
        root.querySelector('canvas').getContext('2d').fillRect(0, 0, 400, 300);
      </script>`,
    }));
    const page = await context.newPage();
    await page.goto(`${ansicht.origin}/umgebaut`);
    const code = `${ansicht.shadow ? 'neu' : 'bisher'}/viewer-unbekannt`;
    await bis(code, async () => (await offeneCodes()).includes(code));
    await page.close();
  }
  console.log('ok: umgebauter Viewer in beiden Ansichten erkannt');
}

/** Bisheriges Erfassungsformular (duo-belegebank) und Seitenpanel der neuen Ansicht. */
async function erfassungsformular() {
  await sw.evaluate(async () => {
    while ((await chrome.scripting.getRegisteredContentScripts()).length < 2) await new Promise((r) => setTimeout(r, 50));
  });
  for (const [origin, ansicht] of [['https://duo-belegebank.apps.datev.de', 'bisher'], ['https://duo-belege.apps.datev.de', 'neu']]) {
    await context.route(`${origin}/formular`, (route) => route.fulfill({ contentType: 'text/html', body: '<input id="field_KOST_1">' }));
    const page = await context.newPage();
    await page.goto(`${origin}/formular`);
    await page.waitForTimeout(500); // Scripts laufen ab document_idle
    await page.evaluate(() => {
      document.querySelector('input').dispatchEvent(new CustomEvent('belegtext-kost-wert', { bubbles: true }));
      window.dispatchEvent(new CustomEvent('test-absturz'));
    });
    const codes = ansicht === 'bisher' ? ['bisher/kost-widget', 'bisher/unerwartet'] : ['neu/unerwartet'];
    await bis(codes.join(', '), async () => { const offen = await offeneCodes(); return codes.every((c) => offen.includes(c)); });
    await page.close();
  }
  const absturz = (await stand()).offen.filter((b) => b.code === 'unerwartet');
  assert.ok(absturz.every((b) => /^src\/kostenstellen\.js:\d+$/.test(b.ort)));
  assert.ok(!JSON.stringify(await stand()).includes('12345'));
  console.log('ok: Fehler im Erfassungsformular beider Ansichten erkannt, ohne Fehlertext');
}

/** Seite nach der Installation: öffnet sich von selbst, jede Antwort führt zur Anleitung. */
async function nachInstallation() {
  const seite = new URL('willkommen.html', sw.url()).href;
  const anleitung = `https://rasch.finance/belegtext/start/?v=${VERSION}`;
  await context.route('https://rasch.finance/**', (route) => route.fulfill({ contentType: 'text/html', body: 'Anleitung' }));
  const page = await bis('Seite nach der Installation', () => context.pages().find((p) => p.url() === seite));
  if (process.env.BILD_WILLKOMMEN) await page.screenshot({ path: process.env.BILD_WILLKOMMEN });
  assert.equal(await stand(), undefined);

  await page.click('#anleitung');
  await page.waitForURL(anleitung);
  assert.equal(await stand(), undefined); // Frage bleibt offen, das Popup fragt beim ersten Fehler

  for (const [antwort, zustimmung] of [['nein', false], ['ja', true]]) {
    await page.goto(seite);
    await page.click(`[data-zustimmung="${antwort}"]`);
    await page.waitForURL(anleitung);
    assert.equal((await stand()).zustimmung, zustimmung);
  }
  assert.equal(empfangen.length, 0);
  await page.close();
  await sw.evaluate(() => chrome.storage.local.clear());
  console.log('ok: Frage nach der Installation, jede Antwort wird gespeichert und führt zur Anleitung');
}

try {
  const istEigen = (w) => w.url().endsWith('/src/background.js');
  sw = context.serviceWorkers().find(istEigen) ?? await context.waitForEvent('serviceworker', istEigen);
  const popupUrl = new URL('popup.html', sw.url()).href;
  await nachInstallation();
  const CODES = ['texterkennung', 'seite-ohne-text', 'viewer-unbekannt'];
  const erwartet = ['neu', 'bisher'].flatMap((a) => CODES.map((c) => `${a}/${c}`)).sort();
  await umgebauterViewer();
  await erfassungsformular();
  await sw.evaluate(() => chrome.storage.local.clear());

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
