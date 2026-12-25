/*
 * Kopie der Erweiterung, in der der optionale Zugriff auf duo-belegebank schon im Manifest steht. Die
 * Chrome-Abfrage aus den Optionen lässt sich headless nicht bestätigen; src/background.js registriert
 * die Scripts für das Formular der bisherigen Ansicht dann wie nach der Zustimmung.
 */
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function mitZugriff() {
  const ordner = mkdtempSync(join(tmpdir(), 'belegtext-erw-'));
  for (const teil of ['manifest.json', 'src', 'vendor', 'icons']) cpSync(join(root, teil), join(ordner, teil), { recursive: true });
  const manifest = JSON.parse(readFileSync(join(ordner, 'manifest.json'), 'utf8'));
  manifest.host_permissions = manifest.optional_host_permissions;
  delete manifest.optional_host_permissions;
  writeFileSync(join(ordner, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return { ordner, aufraeumen: () => rmSync(ordner, { recursive: true, force: true }) };
}
