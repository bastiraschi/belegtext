/*
 * KOST1/KOST2-Auswahl (src/kostenstellen.js) im Erfassungsformular beider DUo-Ansichten prüfen –
 * an einem Nachbau, ohne DATEV.
 *
 *   - neu (duo-belege): Formular im Seitenpanel nach Angular-Material-Art (mat-form-field, label for),
 *     CSP wie in DUo, Felder erscheinen erst nach dem Laden; das Modell erfährt den Wert über
 *     input-Ereignisse; „Speichern und weiter“ ist ein <button> mit click-Handler
 *   - bisher (duo-belegebank): Felder als Dojo-Widgets (echtes Dojo/Dijit wie in DUo) im DOM des
 *     echten Formulars, Beschriftung „KOST1:“ als eingerückter Text (roh über 40 Zeichen), KOST2
 *     mit label ohne for. Die Widgets verhalten sich wie im Live-Test vom 13.12.2026 beobachtet:
 *     Sie halten den Wert selbst, verarbeiten Tasten selbst, ignorieren input/change und zeigen
 *     beim Verlassen wieder ihren Wert. „Speichern und weiter“ ist ein div mit mousedown-Handler.
 * Zusätzlich ein Feld ohne Beschriftung, das nur an seiner id („field_KOST_2“ wie im echten
 * Formular der bisherigen Ansicht) zu erkennen ist. Geprüft wird jeweils am Modell, nicht nur am
 * sichtbaren Feld: Tippen filtert nur die Liste und erreicht das Modell nicht, die Auswahl per
 * Enter, Pfeil und Maus setzt Feld und Modell (auch nach Verlassen des Felds), Backspace leert,
 * Einfügen bringt nichts ins Feld, fremde Werte werden rot markiert, „Speichern und weiter“ löst
 * bei einem Wert außerhalb der Liste nicht aus, andere Felder bleiben unberührt und der
 * Freitext-Schalter wirkt.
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
  window.gespeichert = 0;
  document.addEventListener('input', (e) => { window.modell[e.target.id] = e.target.value; });
</script>`;

// Wie DATEVs Knopf: eigener Handler am Element, zählt nur mit, nichts wird gespeichert.
const SPEICHERN = '<button id="speichern" type="button" onclick="window.gespeichert++">Speichern und weiter</button>';

const FORMULAR_NEU = `<!doctype html><html><head><meta charset="utf-8"></head><body style="padding:20px">
${MODELL}
<div id="panel"></div>
${SPEICHERN}
<script>
  // Angular rendert das Seitenpanel erst nach dem Laden.
  setTimeout(() => {
    const feld = (id, label) => '<mat-form-field style="display:block;margin:12px 0"><label for="' + id + '"><mat-label>'
      + label + '</mat-label></label><br><input id="' + id + '" class="mat-mdc-input-element"></mat-form-field>';
    document.getElementById('panel').innerHTML = feld('k1', 'KOST1') + feld('k2', 'KOST2') + feld('text', 'Buchungstext');
    document.getElementById('k2').value = 'ZZ';
  }, 300);
</script></body></html>`;

const FORMULAR_BISHER = `<!doctype html><html><head><meta charset="utf-8">
<script>var dojoConfig = { async: true, packages: [{ name: 'dojo', location: '/dojo' }, { name: 'dijit', location: '/dijit' }] };</script>
<script src="/dojo/dojo.js"></script></head>
<body style="padding:20px">
<table><tr><td>Sachkonto:</td><td><input id="konto" type="text"></td></tr></table>
<div class="erfassungsZeile">
          <div class="datevLabel">
            KOST1:
          </div>
          <div id="k1-platz"></div>
        </div>
<div class="form-group"><label>Kostenstelle 2:</label><div><div id="k2-platz"></div></div></div>
<div class="form-group"><label>Buchungstext</label><div><input id="text" type="text"></div></div>
<div id="speichern" class="datevButton"><span>Speichern und weiter</span></div>
<script>
  window.gespeichert = 0;
  window.modell = { k1: '', k2: '', text: '' };
  require(['dojo/_base/declare', 'dojo/on', 'dijit/_WidgetBase', 'dijit/_TemplatedMixin', 'dojo/domReady!'],
    (declare, on, _WidgetBase, _TemplatedMixin) => {
      // Nachbau von DATEVs Textfeld-Widget: hält den Wert im Widget, verarbeitet Tasten selbst
      // (keypress fügt ein, Backspace löscht), hört nicht auf input/change und zeigt beim
      // Verlassen wieder den Wert des Widgets. Gespeichert wird der Wert des Widgets.
      const DatevText = declare([_WidgetBase, _TemplatedMixin], {
        templateString: '<div class="datevInputFrame"><div class="datevFrameInner"><div class="datevInputTypeText textErfassungsFeldTextInput">'
          + '<input class="datevInputField" type="text" data-dojo-attach-point="textbox,focusNode"></div></div></div>',
        value: '',
        feldId: '',
        postCreate() {
          this.inherited(arguments);
          const el = this.textbox;
          el.id = this.feldId;
          this.own(
            on(el, 'keypress', (e) => {
              if (e.key.length !== 1) return;
              e.preventDefault();
              this.set('value', el.value.slice(0, el.selectionStart) + e.key + el.value.slice(el.selectionEnd), true);
            }),
            on(el, 'keydown', (e) => {
              if (e.key !== 'Backspace') return;
              e.preventDefault();
              const v = el.selectionStart !== el.selectionEnd ? el.value.slice(0, el.selectionStart) + el.value.slice(el.selectionEnd) : el.value.slice(0, -1);
              this.set('value', v, true);
            }),
            on(el, 'blur', () => { el.value = this.value; }),
          );
        },
        _setValueAttr(v) {
          this._set('value', v);
          this.textbox.value = v;
          window.modell[this.feldId] = v;
        },
      });
      new DatevText({ feldId: 'k1', value: '' }, 'k1-platz');
      new DatevText({ feldId: 'k2', value: 'ZZ' }, 'k2-platz');
      on(document.getElementById('text'), 'input', (e) => { window.modell.text = e.target.value; });
      on(document.getElementById('speichern'), 'mousedown', () => { window.gespeichert++; });
    });
</script>
</body></html>`;

const ANSICHTEN = [
  { name: 'neu (duo-belege, CSP)', origin: 'https://duo-belege.apps.datev.de', html: FORMULAR_NEU, csp: CSP_NEU },
  { name: 'bisher (duo-belegebank)', origin: 'https://duo-belegebank.apps.datev.de', html: FORMULAR_BISHER, csp: null },
];

const KOST1 = '100;Verwaltung\n200\tVertrieb\n4711,Werkstatt';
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

/* Listen per Einfügen in die erste ID-Zelle setzen (wie zwei Spalten aus Excel). */
async function einfuegen(seite, feld, text) {
  await seite.evaluate(([f, t]) => {
    const tbody = document.querySelector(`.liste[data-feld="${f}"] tbody`);
    for (const weg of tbody.querySelectorAll('.weg')) weg.click();
    const dt = new DataTransfer();
    dt.setData('text/plain', t);
    tbody.querySelector('.id').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, [feld, text]);
}

/* Nur den Schalter „Weitere Freitexteingaben erlauben“ umlegen (wirkt ohne Speichern). */
async function freitextSetzen(erlaubt) {
  const seite = await context.newPage();
  await seite.goto(optionenUrl);
  await seite.waitForSelector('.liste tbody tr');
  await seite.setChecked('#freitext', erlaubt);
  await seite.waitForFunction((e) => document.getElementById('freitext-status').textContent.startsWith(e ? 'Aktiv: Freitext' : 'Aktiv: nur'), erlaubt);
  await seite.close();
}

async function optionenSetzen(kost1, kost2, freitext) {
  const seite = await context.newPage();
  await seite.goto(optionenUrl);
  await seite.waitForSelector('.liste tbody tr');
  await einfuegen(seite, 'kost1', kost1);
  await einfuegen(seite, 'kost2', kost2);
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
    const status = await optionenSetzen('100\tA\n100\tB', 'a1\tklein\nA1\tgroß', false);
    pruefen(status.startsWith('Nicht gespeichert') && status.includes('„100“ doppelt') && status.includes('KOST2, Zeile 2: ID „A1“ doppelt'), `Status „${status}“`);
  }],
  ['ID-Spalte blockt unzulässige Zeichen', async () => {
    const seite = await context.newPage();
    await seite.goto(optionenUrl);
    const zelle = seite.locator('.liste[data-feld="kost1"] .id').first();
    await zelle.click();
    await seite.keyboard.press('Control+A');
    await seite.keyboard.type('1-0.Ü/7 a');
    const getippt = await zelle.inputValue();
    // Eingefügt: unzulässige Zeichen fallen weg, Name bleibt mit Komma erhalten, ID auf DATEVs Standardlänge 8 gekürzt.
    await einfuegen(seite, 'kost2', 'K-1,Name, mit Komma\n' + '9'.repeat(40) + ';Lang');
    const ids = await seite.$$eval('.liste[data-feld="kost2"] .id', (els) => els.map((e) => e.value));
    const namen = await seite.$$eval('.liste[data-feld="kost2"] .name', (els) => els.map((e) => e.value));
    await seite.close();
    pruefen(getippt === '107 a', `Getippt „${getippt}“`);
    pruefen(ids[0] === 'K1' && namen[0] === 'Name, mit Komma' && ids[1] === '9'.repeat(8), `Eingefügt ${JSON.stringify(ids)} ${JSON.stringify(namen)}`);
  }],
  ['Listen speichern', async () => {
    const status = await optionenSetzen(KOST1, KOST2, false);
    pruefen(status.startsWith('Listen gespeichert'), `Status „${status}“`);
  }],
  ['Fokus öffnet Liste', async (page) => {
    await page.click('#k1');
    pruefen(await offen(page), 'Liste nicht offen');
    const o = await optionen(page);
    pruefen(o.length === 3 && o[1] === '200Vertrieb', `Optionen ${JSON.stringify(o)}`);
  }],
  ['Feld an der Kennung erkannt', async (page) => {
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div id="ohne-beschriftung"><input id="field_KOST_2" type="text"></div>'));
    await page.keyboard.press('Escape');
    await page.click('#field_KOST_2');
    const o = await optionen(page);
    await page.click('#k1');
    await page.evaluate(() => document.getElementById('ohne-beschriftung').remove());
    pruefen(o.length === 2 && o[0] === 'A1Projekt Alpha', `Optionen ${JSON.stringify(o)}`);
  }],
  ['Tippen filtert nur', async (page) => {
    await page.keyboard.type('Wer');
    pruefen(await wert(page, 'k1') === '' && !await modell(page, 'k1'), `Feld/Modell ${await wert(page, 'k1')}/${await modell(page, 'k1')}`);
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
  ['Speichern gesperrt bei fremdem Wert', async (page) => {
    await page.click('#speichern');
    const gespeichert = await page.evaluate(() => window.gespeichert);
    const fokus = await page.evaluate(() => document.activeElement?.id);
    const kopf = await page.textContent('.belegtext-kost-kopf');
    const vorschlaege = (await optionen(page)).length;
    await page.keyboard.press('Escape');
    pruefen(gespeichert === 0, 'Speichern ausgelöst');
    pruefen(fokus === 'k2' && kopf.includes('„ZZ“ steht nicht in Ihrer Liste'), `Fokus ${fokus}, Kopf „${kopf}“`);
  }],
  ['Pfeil und Enter', async (page) => {
    await page.click('#k2');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    pruefen(await wert(page, 'k2') === 'A1' && await modell(page, 'k2') === 'A1', `Feld/Modell ${await wert(page, 'k2')}/${await modell(page, 'k2')}`);
    pruefen(!await fremd(page, 'k2'), 'A1 markiert');
  }],
  ['Speichern mit Listenwerten', async (page) => {
    await page.click('#speichern');
    pruefen(await page.evaluate(() => window.gespeichert) === 1, 'Speichern nicht ausgelöst');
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
  ['Auswahl bleibt nach Verlassen', async (page) => {
    await page.click('#text');
    const k1 = `${await wert(page, 'k1')}/${await modell(page, 'k1')}`;
    const k2 = `${await wert(page, 'k2')}/${await modell(page, 'k2')}`;
    pruefen(k1 === '200/200' && k2 === 'A1/A1', `Feld/Modell KOST1 ${k1}, KOST2 ${k2}`);
  }],
  ['Andere Felder unberührt', async (page) => {
    await page.click('#text');
    await page.keyboard.type('abc');
    pruefen(await wert(page, 'text') === 'abc' && !await offen(page), `Buchungstext „${await wert(page, 'text')}“`);
  }],
  ['Freitext erlaubt', async (page) => {
    const status = await optionenSetzen(KOST1, KOST2, true);
    pruefen(status.startsWith('Listen gespeichert'), `Status „${status}“`);
    await page.bringToFront();
    await page.click('#k1');
    await page.keyboard.press('Control+A');
    await page.keyboard.type('555');
    const kopf = await page.textContent('.belegtext-kost-kopf');
    const vorschlaege = (await optionen(page)).length;
    await page.keyboard.press('Escape');
    await page.click('#text');
    pruefen(await wert(page, 'k1') === '555' && await modell(page, 'k1') === '555', `Feld/Modell ${await wert(page, 'k1')}/${await modell(page, 'k1')}`);
    pruefen(kopf.includes('Vorschläge') && vorschlaege === 0, `Liste folgt dem Feld nicht: „${kopf}“`);
    pruefen(!await fremd(page, 'k1'), '555 markiert trotz Freitext');
  }],
  ['Optionen in zwei Fenstern bleiben gleich', async () => {
    const zweites = await context.newPage();
    await zweites.goto(optionenUrl);
    await zweites.waitForSelector('.liste tbody tr');
    await freitextSetzen(false);
    const haken = await zweites.isChecked('#freitext');
    const ids = await zweites.$$eval('.liste[data-feld="kost1"] .id', (els) => els.map((e) => e.value).filter(Boolean));
    await zweites.close();
    pruefen(!haken && ids.join() === '100,200,4711', `Zweites Fenster: Haken ${haken}, KOST1 ${ids.join()}`);
  }],
  ['Freitext wieder aus, ohne Neuladen', async (page) => {
    await freitextSetzen(true);
    await freitextSetzen(false);
    await page.bringToFront();
    await page.click('#k1');
    await page.keyboard.type('77');
    const k1 = `${await wert(page, 'k1')}/${await modell(page, 'k1')}`;
    const kopf = await page.textContent('.belegtext-kost-kopf');
    await page.keyboard.press('Escape');
    pruefen(k1 === '555/555' && kopf.includes('suchen: 77'), `Feld/Modell KOST1 ${k1}, Kopf „${kopf}“`);
  }],
];

let fehler = 0;
try {
  // Registrierung für duo-belegebank abwarten (background.js nach onInstalled).
  await sw.evaluate(async () => {
    while ((await chrome.scripting.getRegisteredContentScripts()).length < 2) await new Promise((r) => setTimeout(r, 50));
  });
  for (const ansicht of ANSICHTEN) {
    await context.route(`${ansicht.origin}/**`, (route) => {
      const pfad = new URL(route.request().url()).pathname;
      return route.fulfill(/^\/(dojo|dijit)\//.test(pfad)
        ? { path: join(root, 'node_modules', pfad), contentType: 'text/javascript' }
        : { body: ansicht.html, contentType: 'text/html', headers: ansicht.csp ? { 'content-security-policy': ansicht.csp } : {} });
    });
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
