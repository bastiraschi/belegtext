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
node --check src/fehler.js
node --check src/fehler-bruecke.js
node --check src/berichte.js
node --check src/popup.js
node --check src/willkommen.js
node --check src/kostenstellen.js
node --check src/kostenstellen-seite.js
node --check src/optionen.js
# Kein extern gehosteter Code (MV3-Regel): Der Chrome Web Store lehnt schon ungenutzte
# CDN-Adressen als Standardwert ab („Blue Argon“). Erlaubt sind nur die eigenen Seiten auf
# rasch.finance und die DATEV-Adressen aus dem Manifest.
if grep -oE 'https?://[^"'"'"' )]+' src/*.js vendor/*.js vendor/core/*.js \
    | grep -vE ':https://(rasch\.finance/|duo-[a-z]+\.apps\.datev\.de/)'; then
  echo "Fremde Adresse im Code (siehe oben). vendor/ mit scripts/vendor-tesseract.mjs neu erzeugen." >&2
  exit 1
fi
mkdir -p dist
out="dist/belegtext-${version}-store.zip"
rm -f "$out"
zip -qr "$out" manifest.json LICENSE src vendor icons
echo "$out"
