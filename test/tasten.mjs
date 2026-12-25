/*
 * Was src/tasten.js, src/suche.js und src/ansicht.js über mehrere Frames und Seiten hinweg tun – am
 * Nachbau, ohne DATEV, mit dem dreiseitigen Musterbeleg aus test/viewer.mjs:
 *   - Suche läuft über noch nicht gezeichnete Seiten weiter, auch in eine gescannte
 *   - Drehung wird je Seite gemerkt, und DUo dreht nur die Seite aus dem Seitenfeld
 *   - bisherige Ansicht: Der Viewer liegt als Frame im Erfassungsformular (duo-belegebank). Kürzel aus
 *     dem Formular wirken am Beleg und umgekehrt, die Pfeile zum nächsten Beleg gehören dem Formular,
 *     und „Speichern und weiter“ wird nie ausgelöst.
 * Wie test/formular.mjs mit einer Kopie der Erweiterung, in der der optionale Zugriff schon erteilt ist.
 *
 * Aufruf: npm run tasten
 */
import { chromium } from 'playwright';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ANSICHTEN, viewerAusliefern } from './viewer.mjs';
import { mitZugriff } from './erweiterung.mjs';

const [NEU, BISHER] = ANSICHTEN;
const FORMULAR = 'https://duo-belegebank.apps.datev.de';

// Aufbau wie im echten Formular: Die Pfeile reagieren nur auf den inneren span, am letzten Beleg blendet DUo sie aus.
const FORMULAR_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>.ng-hide{display:none}</style></head><body style="margin:0;display:flex">
<iframe id="viewerIframe" src="${BISHER.origin}/?fall=mehrseitig" style="width:1000px;height:1300px;border:0"></iframe>
<div>
  <switch-arrow id="selectPreviousBeleg" class="ng-hide"><span class="btn-arrow left">‹</span></switch-arrow>
  <switch-arrow id="selectNextBeleg"><span class="btn-arrow right">›</span></switch-arrow>
  <input id="field_KOST_1"><div id="saveAndSelectNextBelegButton">Speichern und weiter</div>
</div>
<script>
  window.klicks = { vor: 0, zurueck: 0, speichern: 0 };
  document.querySelector('#selectNextBeleg span').addEventListener('click', () => { window.klicks.vor++; });
  document.querySelector('#selectPreviousBeleg span').addEventListener('click', () => { window.klicks.zurueck++; });
  document.getElementById('saveAndSelectNextBelegButton').addEventListener('click', () => { window.klicks.speichern++; });
</script></body></html>`;

const { ordner, aufraeumen } = mitZugriff();
const profil = mkdtempSync(join(tmpdir(), 'belegtext-'));
const context = await chromium.launchPersistentContext(profil, {
  channel: 'chromium',
  headless: true,
  viewport: { width: 1300, height: 1300 },
  args: [`--disable-extensions-except=${ordner}`, `--load-extension=${ordner}`],
});
const sw = context.serviceWorkers().find((w) => w.url().endsWith('/src/background.js'))
  ?? await context.waitForEvent('serviceworker', (w) => w.url().endsWith('/src/background.js'));

/** Wartet, bis die Funktion im Frame etwas Wahres liefert. */
async function warten(frame, was, funktion, arg, timeout = 5000) {
  await frame.waitForFunction(funktion, arg, { timeout }).catch(async () => {
    throw new Error(`${was}, war ${JSON.stringify(await frame.evaluate(() => window.zustand?.() ?? window.klicks))}`);
  });
}

async function gemerkt(anzahl) {
  const drehungen = () => sw.evaluate(async () => (await chrome.storage.local.get({ drehungen: [] })).drehungen);
  for (let i = 0; i < 100 && (await drehungen()).length !== anzahl; i++) await new Promise((r) => { setTimeout(r, 50); });
  const ist = await drehungen();
  if (ist.length !== anzahl) throw new Error(`${anzahl} gemerkte Drehungen erwartet, war ${JSON.stringify(ist)}`);
}

const layerDa = () => {
  const host = document.getElementById('viewer');
  return (host.shadowRoot ?? host).querySelector('.belegtext-layer')?.childElementCount > 0;
};
const drehungIst = (soll) => window.zustand().drehung === soll;
const seiteIst = (soll) => window.zustand().seite === soll;
const trefferIst = (soll) => new RegExp(soll).test(document.querySelector('.belegtext-suche [role="status"]')?.textContent ?? '');

/** Schritte auf dem dreiseitigen Beleg, gleich in beiden Ansichten. frame: Viewer. */
async function mehrseitig(page, frame) {
  await warten(frame, 'Textlayer auf Seite 1 erwartet', layerDa, null, 20000);
  await frame.locator('.belegtext-layer').first().click();

  await page.keyboard.press('Control+F');
  await page.keyboard.type('RE-2026-04711');
  // Je Seite drei Treffer. Zwei Seiten sind schon gezeichnet, die dritte (gescannte) liest die Suche erst, wenn sie dort ankommt.
  await warten(frame, 'Treffer 1 erwartet', trefferIst, '^1 von 6 · 1 Seite noch nicht durchsucht');
  for (let i = 0; i < 6; i++) await page.keyboard.press('Enter');
  await warten(frame, 'ersten Treffer der gescannten Seite erwartet', trefferIst, '^7 von 9$', 30000);
  for (let i = 0; i < 3; i++) await page.keyboard.press('Enter');
  await warten(frame, 'nach dem letzten wieder Treffer 1 erwartet', trefferIst, '^1 von 9$');
  await page.keyboard.press('Escape');

  // Seite 2 drehen und den Beleg neu öffnen: Seite 1 bleibt gerade, Seite 2 dreht sich, sobald sie dran ist.
  await frame.evaluate(() => window.belegZeigen());
  await warten(frame, 'Textlayer nach dem Öffnen erwartet', layerDa, null, 20000);
  await page.keyboard.press('Alt+PageDown');
  await warten(frame, 'Seite 2 nach Alt+Bild ab erwartet', seiteIst, 2);
  await page.keyboard.press('Alt+l');
  await warten(frame, 'nur Seite 2 gedreht erwartet', drehungIst, '0/270/0');
  await gemerkt(1);
  await frame.evaluate(() => window.belegZeigen());
  await warten(frame, 'Textlayer nach dem Öffnen erwartet', layerDa, null, 20000);
  if (!await frame.evaluate(drehungIst, '0/0/0')) throw new Error('Seite gedreht, bevor sie an der Reihe war');
  await page.keyboard.press('Alt+PageDown');
  await warten(frame, 'gemerkte Drehung auf Seite 2 erwartet', drehungIst, '0/270/0');
  // Seite 1 selbst drehen darf die gemerkte Drehung von Seite 2 nicht löschen.
  await page.keyboard.press('Alt+PageUp');
  await warten(frame, 'Seite 1 nach Alt+Bild auf erwartet', seiteIst, 1);
  await page.keyboard.press('Alt+r');
  await warten(frame, 'Seite 1 und 2 gedreht erwartet', drehungIst, '90/270/0');
  await gemerkt(2);
  await page.keyboard.press('Alt+l');
  await gemerkt(1);
  await sw.evaluate(() => chrome.storage.local.remove('drehungen'));
}

/** Kürzel zwischen Formular und Viewer der bisherigen Ansicht. */
async function frames(page, frame) {
  const klicks = (soll) => warten(page, `Klicks ${JSON.stringify(soll)} erwartet`, (s) => Object.keys(s).every((k) => window.klicks[k] === s[k]), soll);
  const feld = page.locator('#field_KOST_1');
  await frame.evaluate(() => window.belegZeigen());
  await warten(frame, 'Textlayer erwartet', layerDa, null, 20000);

  await feld.click();
  await page.keyboard.press('Alt+n');
  await klicks({ vor: 1, zurueck: 0, speichern: 0 });
  await page.keyboard.press('Alt+v'); // ausgeblendet: Es gibt keinen vorigen Beleg.
  await page.keyboard.press('Alt+r');
  await warten(frame, 'Drehung aus dem Formular erwartet', drehungIst, '90/0/0');
  await page.keyboard.press('Alt+l');
  await warten(frame, 'Drehung aus dem Formular erwartet', drehungIst, '0/0/0');
  if (await page.evaluate(() => document.activeElement.id) !== 'field_KOST_1') throw new Error('Fokus nicht mehr im Formular');
  if (await feld.inputValue()) throw new Error(`Kürzel haben ins Feld geschrieben: „${await feld.inputValue()}“`);

  await frame.locator('.belegtext-layer').first().click();
  await page.keyboard.press('Alt+n');
  await klicks({ vor: 2, zurueck: 0, speichern: 0 });

  await feld.click();
  await page.keyboard.press('Control+F');
  await warten(frame, 'Suchleiste erwartet', () => document.querySelector('.belegtext-suche input') === document.activeElement);
  await page.keyboard.type('Musterbank');
  await warten(frame, 'Treffer für Eingabe aus dem Formular erwartet', trefferIst, '^1 von ');
  await klicks({ speichern: 0 });
}

const ABLAEUFE = [
  ['neu: mehrseitiger Beleg', `${NEU.origin}/?fall=mehrseitig`, (page) => mehrseitig(page, page.mainFrame())],
  ['bisher: mehrseitiger Beleg', `${BISHER.origin}/?fall=mehrseitig`, (page) => mehrseitig(page, page.mainFrame())],
  ['bisher: Formular und Viewer', `${FORMULAR}/`, async (page) => {
    const frame = await (await page.waitForSelector('#viewerIframe')).contentFrame();
    await warten(frame, 'Textlayer erwartet', layerDa, null, 20000);
    await frames(page, frame);
  }],
];

let fehler = 0;
try {
  await sw.evaluate(async () => {
    while ((await chrome.scripting.getRegisteredContentScripts()).length < 2) await new Promise((r) => { setTimeout(r, 50); });
  });
  for (const ansicht of ANSICHTEN) await viewerAusliefern(context, ansicht);
  await context.route(`${FORMULAR}/**`, (route) => route.fulfill({ body: FORMULAR_HTML, contentType: 'text/html' }));
  for (const [name, adresse, ablauf] of ABLAEUFE) {
    const page = await context.newPage();
    try {
      await page.goto(adresse);
      await ablauf(page);
      console.log(`${name.padEnd(30)} ok`);
    } catch (err) {
      fehler++;
      console.log(`${name.padEnd(30)} FEHLER: ${err.message.split('\n')[0]}`);
    }
    await page.close();
  }
} finally {
  await context.close();
  rmSync(profil, { recursive: true, force: true });
  aufraeumen();
}

if (fehler) {
  console.error(`\n${fehler} Ablauf/Abläufe fehlgeschlagen.`);
  process.exit(1);
}
console.log('\nTastenkürzel, Suche und Drehung über Frames und Seiten bestanden.');
