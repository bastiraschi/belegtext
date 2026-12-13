/*
 * KOST1/KOST2-Auswahl (src/kostenstellen.js) im Erfassungsformular beider DUo-Ansichten prüfen –
 * an einem Nachbau, ohne DATEV.
 *
 *   - neu (duo-belege): Formular im Seitenpanel nach Angular-Material-Art (mat-form-field, label for),
 *     CSP wie in DUo, Felder erscheinen erst nach dem Laden
 *   - bisher (duo-belegebank): Formular nach AngularJS-Art (Beschriftung ohne for im selben Container)
 * Beide Nachbauten führen ein Modell, das wie DATEVs Formular nur über input-Ereignisse erfährt,
 * was im Feld steht. Geprüft wird, dass Tippen nur die Liste filtert, die Auswahl per Enter, Pfeil
 * und Maus Feld und Modell setzt, Backspace leert, Einfügen nichts ins Feld bringt, fremde Werte
 * rot markiert werden, andere Felder unberührt bleiben und der Freitext-Schalter wirkt.
 *
 * Die bisherige Ansicht braucht in der Erweiterung den optionalen Zugriff auf duo-belegebank, den
 * der Nutzer in den Optionen per Chrome-Abfrage erteilt. Die lässt sich headless nicht bestätigen;
 * der Test lädt deshalb eine Kopie der Erweiterung, in der dieser Zugriff schon im Manifest steht.
 * src/background.js registriert das Script dann wie nach der Zustimmung.
 *
 * Aufruf: npm run formular
 */
import { chromium } from 'playwright';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const CSP_NEU = "default-src 'none'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' *.datev.de; "
  + "connect-src 'self' *.datev.de; img-src 'self' data: blob: *.datev.de; frame-src *.datev.de; "
  + "style-src 'self' *.datev.de 'unsafe-inline'; font-src 'self' *.datev.de";

const MODELL = `<script>
  window.modell = {};
  document.addEventListener('input', (e) => { window.modell[e.target.id] = e.target.value; });
</script>`;

const FORMULAR_NEU = `<!doctype html><html><head><meta charset="utf-8"></head><body style="padding:20px">
${MODELL}
<div id="panel"></div>
<script>
  // Angular rendert das Seitenpanel erst nach dem Laden.
  setTimeout(() => {
    const feld = (id, label) => '<mat-form-field style="display:block;margin:12px 0"><label for="' + id + '"><mat-label>'
      + label + '</mat-label></label><br><input id="' + id + '" class="mat-mdc-input-element"></mat-form-field>';
    document.getElementById('panel').innerHTML = feld('k1', 'KOST1') + feld('k2', 'KOST2') + feld('text', 'Buchungstext');
    document.getElementById('k2').value = 'ZZ';
  }, 300);
</script></body></html>`;

const FORMULAR_BISHER = `<!doctype html><html><head><meta charset="utf-8"></head><body style="padding:20px">
${MODELL}
<div class="form-group"><label>KOST 1</label><div><input id="k1" ng-model="beleg.kost1" type="text"></div></div>
<div class="form-group"><label>Kostenstelle 2:</label><div><input id="k2" ng-model="beleg.kost2" type="text" value="ZZ"></div></div>
<div class="form-group"><label>Buchungstext</label><div><input id="text" ng-model="beleg.text" type="text"></div></div>
</body></html>`;

const ANSICHTEN = [
  { name: 'neu (duo-belege, CSP)', origin: 'https://duo-belege.apps.datev.de', html: FORMULAR_NEU, csp: CSP_NEU },
  { name: 'bisher (duo-belegebank)', origin: 'https://duo-belegebank.apps.datev.de', html: FORMULAR_BISHER, csp: null },
];

const KOST1 = '100;Verwaltung\n200\tVertrieb\n4711;Werkstatt';
const KOST2 = 'A1;Projekt Alpha\nB 2;Projekt Beta mit Leerzeichen';

// Kopie der Erweiterung mit bereits erteiltem Zugriff auf duo-belegebank.
const kopie = mkdtempSync(join(tmpdir(), 'belegtext-erw-'));
for (const teil of ['manifest.json', 'src', 'vendor', 'icons']) cpSync(join(root, teil), join(kopie, teil), { recursive: true });
const manifest = JSON.parse(readFileSync(join(kopie, 'manifest.json'), 'utf8'));
manifest.host_permissions = manifest.optional_host_permissions;
delete manifest.optional_host_permissions;
writeFileSync(join(kopie, 'manifest.json'), JSON.stringify(manifest, null, 2));

const profil = mkdtempSync(join(tmpdir(), 'belegtext-'));
const context = await chromium.launchPersistentContext(profil, {
  channel: 'chromium',
  headless: true,
  args: [`--disable-extensions-except=${kopie}`, `--load-extension=${kopie}`],
});
const sw = context.serviceWorkers().find((w) => w.url().endsWith('/src/background.js'))
  ?? await context.waitForEvent('serviceworker', (w) => w.url().endsWith('/src/background.js'));
const optionenUrl = sw.url().replace('/src/background.js', '/src/optionen.html');

function pruefen(bedingung, text) {
  if (!bedingung) throw new Error(text);
}

async function optionenSetzen(kost1, kost2, freitext) {
  const seite = await context.newPage();
  await seite.goto(optionenUrl);
  await seite.fill('#kost1', kost1);
  await seite.fill('#kost2', kost2);
  await seite.setChecked('#freitext', freitext);
  await seite.click('button[type="submit"]');
  const status = await seite.textContent('#status');
  await seite.close();
  return status;
}

const wert = (page, id) => page.$eval(`#${id}`, (el) => el.value);
const modell = (page, id) => page.evaluate((i) => window.modell[i], id);
const optionen = (page) => page.$$eval('.belegtext-kost-option', (els) => els.map((e) => e.textContent));
const offen = (page) => page.$('.belegtext-kost-liste').then((el) => el !== null);
const fremd = (page, id) => page.$eval(`#${id}`, (el) => el.classList.contains('belegtext-kost-fremd'));

const SCHRITTE = [
  ['Doppelte ID wird abgelehnt', async () => {
    const status = await optionenSetzen('100;A\n100;B', '', false);
    pruefen(status.startsWith('Nicht gespeichert') && status.includes('„100“ doppelt'), `Status „${status}“`);
  }],
  ['Unzulässige ID wird abgelehnt', async () => {
    const status = await optionenSetzen('10-0;Bindestrich\nMÜ1;Umlaut\n' + '1'.repeat(37), 'a1;klein\nA1;groß', false);
    for (const teil of ['„10-0“ enthält unzulässige', '„MÜ1“ enthält unzulässige', 'länger als 36', 'KOST2, Zeile 2: ID „A1“ doppelt']) {
      pruefen(status.includes(teil), `Status ohne „${teil}“: „${status}“`);
    }
  }],
  ['Listen speichern', async () => {
    const status = await optionenSetzen(KOST1, KOST2, false);
    pruefen(status.startsWith('Gespeichert'), `Status „${status}“`);
  }],
  ['Fokus öffnet Liste', async (page) => {
    await page.click('#k1');
    pruefen(await offen(page), 'Liste nicht offen');
    const o = await optionen(page);
    pruefen(o.length === 3 && o[1] === '200Vertrieb', `Optionen ${JSON.stringify(o)}`);
  }],
  ['Tippen filtert nur', async (page) => {
    await page.keyboard.type('Wer');
    pruefen(await wert(page, 'k1') === '', `Feld „${await wert(page, 'k1')}“`);
    const o = await optionen(page);
    pruefen(o.length === 1 && o[0] === '4711Werkstatt', `Optionen ${JSON.stringify(o)}`);
  }],
  ['Enter wählt', async (page) => {
    await page.keyboard.press('Enter');
    pruefen(await wert(page, 'k1') === '4711' && await modell(page, 'k1') === '4711', `Feld/Modell ${await wert(page, 'k1')}/${await modell(page, 'k1')}`);
    pruefen(!await offen(page), 'Liste noch offen');
  }],
  ['Fremder Wert markiert', async (page) => {
    pruefen(await fremd(page, 'k2'), 'ZZ nicht markiert');
    pruefen(!await fremd(page, 'k1'), '4711 markiert');
  }],
  ['Pfeil und Enter', async (page) => {
    await page.click('#k2');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    pruefen(await wert(page, 'k2') === 'A1' && await modell(page, 'k2') === 'A1', `Feld/Modell ${await wert(page, 'k2')}/${await modell(page, 'k2')}`);
    pruefen(!await fremd(page, 'k2'), 'A1 markiert');
  }],
  ['Kein Treffer ändert nichts', async (page) => {
    await page.click('#k1');
    await page.keyboard.type('9');
    pruefen((await optionen(page)).length === 0, 'Treffer für „9“');
    await page.keyboard.press('Enter');
    pruefen(await wert(page, 'k1') === '4711', `Feld „${await wert(page, 'k1')}“`);
  }],
  ['Backspace leert', async (page) => {
    await page.keyboard.press('Backspace');
    pruefen(await wert(page, 'k1') === '' && await modell(page, 'k1') === '', `Feld/Modell ${await wert(page, 'k1')}/${await modell(page, 'k1')}`);
  }],
  ['Mausklick wählt', async (page) => {
    pruefen(await offen(page), 'Liste nicht offen');
    await page.click('.belegtext-kost-option >> text=Vertrieb');
    pruefen(await wert(page, 'k1') === '200' && await modell(page, 'k1') === '200', `Feld/Modell ${await wert(page, 'k1')}/${await modell(page, 'k1')}`);
  }],
  ['Einfügen bringt nichts ins Feld', async (page) => {
    await page.keyboard.insertText('XYZ');
    pruefen(await wert(page, 'k1') === '200', `Feld „${await wert(page, 'k1')}“`);
    await page.keyboard.press('Escape');
    pruefen(!await offen(page), 'Liste noch offen');
  }],
  ['Andere Felder unberührt', async (page) => {
    await page.click('#text');
    await page.keyboard.type('abc');
    pruefen(await wert(page, 'text') === 'abc' && !await offen(page), `Buchungstext „${await wert(page, 'text')}“`);
  }],
  ['Freitext erlaubt', async (page) => {
    const status = await optionenSetzen(KOST1, KOST2, true);
    pruefen(status.startsWith('Gespeichert'), `Status „${status}“`);
    await page.bringToFront();
    await page.click('#k1');
    await page.keyboard.press('Control+A');
    await page.keyboard.type('555');
    pruefen(await wert(page, 'k1') === '555' && await modell(page, 'k1') === '555', `Feld/Modell ${await wert(page, 'k1')}/${await modell(page, 'k1')}`);
    await page.click('#text');
    pruefen(!await fremd(page, 'k1'), '555 markiert trotz Freitext');
  }],
];

let fehler = 0;
try {
  // Registrierung für duo-belegebank abwarten (background.js nach onInstalled).
  await sw.evaluate(async () => {
    while (!(await chrome.scripting.getRegisteredContentScripts()).length) await new Promise((r) => setTimeout(r, 50));
  });
  for (const ansicht of ANSICHTEN) {
    await context.route(`${ansicht.origin}/**`, (route) => route.fulfill({
      body: ansicht.html, contentType: 'text/html', headers: ansicht.csp ? { 'content-security-policy': ansicht.csp } : {},
    }));
    const page = await context.newPage();
    await page.goto(`${ansicht.origin}/beleg`);
    await page.waitForSelector('#k1');
    let ergebnis = `ok (${SCHRITTE.length} Schritte)`;
    for (const [name, schritt] of SCHRITTE) {
      try {
        await schritt(page);
      } catch (err) {
        fehler++;
        ergebnis = `FEHLER bei „${name}“: ${err.message.split('\n')[0]}`;
        break;
      }
    }
    console.log(`${ansicht.name.padEnd(28)} ${ergebnis}`);
    await page.close();
  }
} finally {
  await context.close();
  rmSync(profil, { recursive: true, force: true });
  rmSync(kopie, { recursive: true, force: true });
}

if (fehler) {
  console.error(`\n${fehler} Ansicht(en) fehlgeschlagen.`);
  process.exit(1);
}
console.log('\nKOST-Auswahl in beiden Ansichten bestanden.');
