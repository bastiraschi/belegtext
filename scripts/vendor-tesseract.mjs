/*
 * Erzeugt vendor/tesseract.min.js und vendor/worker.min.js aus dem npm-Paket tesseract.js
 * (devDependency, Version siehe package.json).
 *
 * Einzige Änderung gegenüber dem Paket: Tesseract.js trägt als Standard für Worker, Engine und
 * Sprachmodell Adressen auf cdn.jsdelivr.net ein. Belegtext übergibt alle drei Pfade immer selbst
 * (src/ocr.js, Dateien aus vendor/), die Standards werden also nie benutzt. Der Chrome Web Store
 * wertet sie trotzdem als extern gehosteten Code (Ablehnung „Blue Argon“, 15.12.2026). Deshalb
 * werden sie hier durch eine leere Zeichenkette ersetzt: Fehlt ein Pfad, scheitert der Start,
 * statt etwas aus dem Netz zu laden.
 *
 * Aufruf: npm install && node scripts/vendor-tesseract.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'node_modules', 'tesseract.js', 'dist');

const ersetzungen = {
  'tesseract.min.js': [
    ['workerPath:"https://cdn.jsdelivr.net/npm/tesseract.js@v".concat(c,"/dist/worker.min.js")', 'workerPath:""'],
  ],
  'worker.min.js': [
    ['b=s||"https://cdn.jsdelivr.net/npm/@tesseract.js-data/".concat(i,m?"/4.0.0_best_int":"/4.0.0")', 'b=s||""'],
    ['c=o||"https://cdn.jsdelivr.net/npm/tesseract.js-core@v".concat(h.substring(1))', 'c=o||""'],
  ],
};

for (const [datei, liste] of Object.entries(ersetzungen)) {
  let code = readFileSync(join(dist, datei), 'utf8');
  for (const [alt, neu] of liste) {
    const anzahl = code.split(alt).length - 1;
    if (anzahl !== 1) throw new Error(`${datei}: „${alt}“ ${anzahl}-mal gefunden statt einmal (andere tesseract.js-Version?)`);
    code = code.replace(alt, neu);
  }
  const rest = code.match(/https?:\/\/[^"'\s)]*/g);
  if (rest) throw new Error(`${datei}: weiterhin Adressen enthalten: ${rest.join(', ')}`);
  writeFileSync(join(root, 'vendor', datei), code);
  console.log(`vendor/${datei}`);
}
