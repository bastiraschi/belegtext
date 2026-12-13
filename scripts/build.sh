#!/usr/bin/env bash
# Baut das Store-Paket: dist/belegtext-<version>-store.zip (manifest.json im ZIP-Wurzelverzeichnis).
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./manifest.json').version")
node --check src/pruefung.js
node --check src/belegtext.js
node --check src/ocr.js
node --check src/bridge.js
node --check src/auswahlsuche.js
node --check src/background.js
node --check src/popup.js
node --check src/kostenstellen.js
node --check src/kostenstellen-seite.js
node --check src/optionen.js
mkdir -p dist
out="dist/belegtext-${version}-store.zip"
rm -f "$out"
zip -qr "$out" manifest.json LICENSE src vendor icons
echo "$out"
