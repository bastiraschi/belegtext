/*
 * Texterkennung bei Störungen prüfen, in beiden DUo-Belegansichten (Nachbau aus viewer.mjs).
 *
 * Je Störung läuft eine Kopie der Erweiterung, in die der Fehler eingebaut ist:
 *   - start:     Tesseract startet beim ersten Mal nicht -> zweiter Versuch muss den Text liefern
 *   - haenger:   der erste Worker antwortet nie (Absturz) -> neuer Worker muss den Text liefern
 *   - dauerhaft: Tesseract startet nie -> Hinweis „Texterkennung fehlgeschlagen“
 *   - update:    Erweiterung wird bei offenem Tab neu geladen, wie bei einem Update aus dem Store
 *                -> Hinweis, die Seite neu zu laden
 *   - spaet:     der erste Beleg wird erst 35 s nach der Seite geöffnet -> Text muss trotzdem kommen
 *
 * Aufruf: npm run stoerungen (einmalig vorher: npx playwright install chromium)
 */
import { chromium } from 'playwright';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANSICHTEN, viewerAusliefern } from './viewer.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const TEXT = 'RE-2026-04711';
const TIMEOUT_MS = 60000;
const SPAET_MS = 35000;
const HINWEIS_FEHLER = 'Texterkennung fehlgeschlagen';
const HINWEIS_NEU_LADEN = 'Belegtext wurde aktualisiert – bitte Seite neu laden (F5)';

/* Vor src/ocr.js geladen: verändert Tesseract im Offscreen-Dokument. */
const EINGRIFF = {
  start: `const echt = Tesseract.createWorker; let nr = 0;
    Tesseract.createWorker = (...a) => (nr++ ? echt(...a) : Promise.reject());`,
  haenger: `const echt = Tesseract.createWorker; let nr = 0;
    Tesseract.createWorker = async (...a) => {
      const w = await echt(...a);
      if (!nr++) w.recognize = () => new Promise(() => {});
      return w;
    };`,
  dauerhaft: 'Tesseract.createWorker = () => Promise.reject();',
  update: '',
  spaet: '',
};

function ersetzen(datei, alt, neu) {
  const text = readFileSync(datei, 'utf8');
  if (!text.includes(alt)) throw new Error(`„${alt}“ nicht in ${datei}`);
  writeFileSync(datei, text.replace(alt, neu));
}

/** Wartet auf Text im Layer oder einen Hinweis außer „Texterkennung …“. */
function ergebnis(page) {
  return page.waitForFunction((text) => {
    const host = document.getElementById('viewer');
    const viewer = host.shadowRoot ?? host;
    if (viewer.querySelector('.belegtext-layer')?.textContent.includes(text)) return 'Text';
    const status = viewer.querySelector('.belegtext-status')?.textContent;
    return status && status !== 'Texterkennung …' ? status : null;
  }, TEXT, { timeout: TIMEOUT_MS }).then((h) => h.jsonValue());
}

function erwarte(ist, soll) {
  if (ist !== soll) throw new Error(`erwartet „${soll}“, war „${ist}“`);
}

async function pruefen(stoerung) {
  const ordner = mkdtempSync(join(tmpdir(), 'belegtext-stoerung-'));
  const erweiterung = join(ordner, 'erweiterung');
  for (const teil of ['manifest.json', 'src', 'vendor', 'icons']) cpSync(join(root, teil), join(erweiterung, teil), { recursive: true });
  writeFileSync(join(erweiterung, 'src/eingriff.js'), `{ ${EINGRIFF[stoerung]} }`);
  ersetzen(join(erweiterung, 'src/ocr.html'), '<script src="ocr.js" defer>', '<script src="eingriff.js" defer></script><script src="ocr.js" defer>');
  ersetzen(join(erweiterung, 'src/ocr.js'), 'VERSUCH_MS = 50 * 1000', 'VERSUCH_MS = 15 * 1000');

  const context = await chromium.launchPersistentContext(join(ordner, 'profil'), {
    channel: 'chromium', // Erweiterungen laufen nicht in der headless shell
    headless: true,
    args: [`--disable-extensions-except=${erweiterung}`, `--load-extension=${erweiterung}`],
  });
  let fehler = 0;
  try {
    const istEigen = (w) => w.url().endsWith('/src/background.js');
    const sw = context.serviceWorkers().find(istEigen) ?? await context.waitForEvent('serviceworker', istEigen);
    const optionen = new URL('optionen.html', sw.url()).href;
    const seiten = [];
    for (const ansicht of ANSICHTEN) {
      await viewerAusliefern(context, ansicht);
      seiten.push({ ansicht, page: await context.newPage() });
    }
    const melden = async (ansicht, ablauf) => {
      let text = 'ok';
      try {
        await ablauf();
      } catch (err) {
        fehler++;
        text = `FEHLER: ${err.message.split('\n')[0]}`;
      }
      console.log(`${stoerung.padEnd(10)} ${ansicht.name.padEnd(36)} ${text}`);
    };

    if (stoerung === 'update') {
      for (const { ansicht, page } of seiten) {
        await page.goto(`${ansicht.origin}/test?fall=scan`);
        erwarte(await ergebnis(page), 'Text');
      }
      const seite = await context.newPage();
      await seite.goto(optionen);
      await seite.evaluate(() => setTimeout(() => chrome.runtime.reload()));
      await new Promise((r) => setTimeout(r, 3000));
      for (const { ansicht, page } of seiten) {
        await melden(ansicht, async () => {
          await page.bringToFront();
          await page.evaluate(() => window.belegZeigen());
          erwarte(await ergebnis(page), HINWEIS_NEU_LADEN);
        });
      }
    } else if (stoerung === 'spaet') {
      await Promise.all(seiten.map(({ ansicht, page }) => melden(ansicht, async () => {
        await page.goto(`${ansicht.origin}/test?fall=scan&warten=${SPAET_MS}`);
        erwarte(await ergebnis(page), 'Text');
      })));
    } else {
      for (const { ansicht, page } of seiten) {
        await melden(ansicht, async () => {
          await page.bringToFront();
          await page.goto(`${ansicht.origin}/test?fall=scan`);
          erwarte(await ergebnis(page), stoerung === 'dauerhaft' ? HINWEIS_FEHLER : 'Text');
        });
        // Zweite Ansicht soll dieselbe Störung sehen: Das Offscreen-Dokument (mit dem Zähler) neu anlegen.
        await sw.evaluate(() => chrome.offscreen.closeDocument());
      }
    }
  } finally {
    await context.close();
    rmSync(ordner, { recursive: true, force: true });
  }
  return fehler;
}

let fehler = 0;
for (const stoerung of Object.keys(EINGRIFF)) fehler += await pruefen(stoerung);
if (fehler) {
  console.error(`\n${fehler} Fall/Fälle fehlgeschlagen.`);
  process.exit(1);
}
console.log('\nAlle Störungen in beiden Ansichten richtig behandelt.');
