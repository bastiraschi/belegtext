/*
 * Belegtext – Drehung und Zoom merken.
 *
 * DUo öffnet jeden Beleg ungedreht und in Seitengröße. Belegtext merkt sich, was der Nutzer mit DUos
 * eigenen Knöpfen einstellt, und stellt es beim nächsten Öffnen über dieselben Knöpfe wieder her:
 *   - Drehung je Belegseite, nur für Belege, die der Nutzer gedreht hat
 *   - Zoom für alle Belege gleich, der zuletzt gewählte
 * Am Beleg in DUo ändert sich dadurch nichts, gemerkt wird nur in diesem Browser.
 *
 * Eine Belegseite wird an ihrem Inhalt erkannt: SHA-256 über die PDF-Datei und die Seitennummer bzw.
 * über die Bildpunkte des Seitenbilds. So gilt die Drehung in beiden Belegansichten, und gespeichert
 * wird kein Inhalt, kein Name und keine Belegnummer. Solange nichts gemerkt ist, rechnet Belegtext
 * keine Prüfsumme aus.
 *
 * Ob ein Knopf gewirkt hat, zeigt erst die neu gezeichnete Seite (Ereignis „seite“). Wirkt er nicht
 * wie erwartet, hört Belegtext auf und lässt die Ansicht, wie sie ist.
 *
 * Lizenz: MIT
 */
(() => {
  'use strict';

  const { ereignisse, auftrag, GetrenntError, seiten, jobVon } = BelegtextViewer;
  const Duo = BelegtextDuo;
  const { melden } = BelegtextFehler;

  const ZEICHNEN_MS = 5000;
  const SEITENWECHSEL_MS = 500;
  /** Zeit, bis DUos Zoomauswahl nach einem Klick den neuen Wert zeigt. */
  const ZOOMANZEIGE_MS = 400;
  const ZOOMSCHRITTE_MAX = 10;
  /** Prozentpunkte, unter denen zwei Zoomstufen als gleich gelten (Rundung in DUos Anzeige). */
  const ZOOM_GLEICH = 0.5;

  let einstellungen = null;
  auftrag('einstellungen').then((wert) => { einstellungen = wert; seiten().forEach(pruefen); }, fehler('ansicht-merken'));
  ereignisse.addEventListener('einstellungen', ({ detail }) => { einstellungen = detail; });

  function fehler(code) {
    return (err) => {
      if (!(err instanceof GetrenntError)) melden(code, err);
    };
  }

  /* ---------- Beleg erkennen ---------- */

  /** Gehört zu einem angezeigten Beleg: bei PDFs für alle Seiten dasselbe Objekt, bei Seitenbildern je Bild. */
  const belegVon = (job) => (job.kind === 'pdf' ? job.page._transport : job.image.src);

  async function pruefsumme(daten) {
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', daten));
    return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  /** Angezeigter Beleg -> Promise<Prüfsumme> */
  let summen = new Map();
  async function kennung(job) {
    const beleg = belegVon(job);
    if (!summen.has(beleg)) {
      summen.set(beleg, job.kind === 'pdf' ? beleg.getData().then(pruefsumme) : pruefsumme(bildpunkte(job.image)));
    }
    const seite = job.kind === 'pdf' ? job.page.pageNumber : 1;
    return `${(await summen.get(beleg)).slice(0, 32)}-${seite}`;
  }

  function bildpunkte(image) {
    const canvas = new OffscreenCanvas(image.naturalWidth, image.naturalHeight);
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, canvas.width, canvas.height).data;
  }

  /* ---------- Ablauf ---------- */

  /** Belegtext bedient DUo gerade selbst; neu gezeichnete Seiten sind dann keine Eingabe des Nutzers. */
  let stelltEin = null; // { host, fertig: Promise }
  /** Belege, deren Zoom schon eingestellt ist. */
  let zoomFertig = new Set();
  /** Seite -> Beleg, für den der Nutzer sie seit dem Öffnen selbst gedreht hat: Hier zählt nur noch, was er einstellt. */
  const gedreht = new WeakMap();
  /** Seite -> Beleg, für den ihre Drehung schon geprüft ist. */
  const drehungFertig = new WeakMap();
  /** Seiten, die gezeichnet wurden, während Belegtext eine andere einstellte. */
  const nachzuholen = new Set();

  // Zwischenstände der Seite, die Belegtext gerade einstellt, bekommen keinen Textlayer; alle anderen sofort.
  ereignisse.addEventListener('seite', ({ detail: { host, warten } }) => {
    if (stelltEin?.host === host) warten(stelltEin.fertig);
    warten(pruefen(host));
  });

  async function pruefen(host) {
    if (!einstellungen || !jobVon(host)) return;
    if (stelltEin) {
      nachzuholen.add(host);
      return;
    }
    const angezeigt = new Set(belege());
    zoomFertig = new Set([...zoomFertig].filter((beleg) => angezeigt.has(beleg)));
    summen = new Map([...summen].filter(([beleg]) => angezeigt.has(beleg)));
    await seiteEinstellen(host).catch(fehler('ansicht-merken'));
  }

  /** Belege der gezeichneten Seiten. */
  const belege = () => seiten().map(jobVon).filter(Boolean).map(belegVon);

  async function seiteEinstellen(host) {
    const job = jobVon(host);
    if (gedreht.get(host) === belegVon(job)) {
      if (einstellungen.drehung) drehungMerken(job).catch(fehler('ansicht-merken'));
      return;
    }
    let beenden;
    stelltEin = { host, fertig: new Promise((resolve) => { beenden = resolve; }) };
    try {
      await drehungWiederherstellen(host);
      // Nach dem Drehen, denn „Seitenbreite“ hängt davon ab und DUo behält beim Drehen nur die Prozentzahl.
      await zoomWiederherstellen(host);
    } finally {
      stelltEin = null;
      beenden();
      const offen = [...nachzuholen];
      nachzuholen.clear();
      offen.forEach(pruefen);
    }
  }

  /** Auslösen und warten, bis der Viewer die Seite neu gezeichnet hat; false, wenn nichts geschah. */
  function undZeichnen(host, handlung) {
    return new Promise((resolve) => {
      const ende = (ergebnis) => {
        clearTimeout(timer);
        ereignisse.removeEventListener('seite', beiSeite);
        resolve(ergebnis);
      };
      const beiSeite = ({ detail }) => { if (detail.host === host) ende(true); };
      const timer = setTimeout(() => ende(false), ZEICHNEN_MS);
      ereignisse.addEventListener('seite', beiSeite);
      Promise.resolve(handlung()).then((ausgeloest) => { if (!ausgeloest) ende(false); });
    });
  }

  /* ---------- Drehung ---------- */

  async function drehungMerken(job) {
    await auftrag('drehung-merken', { kennung: await kennung(job), drehung: job.drehung });
  }

  async function drehungWiederherstellen(host) {
    if (!einstellungen.drehung || !einstellungen.gemerkt) return;
    const job = jobVon(host);
    const beleg = belegVon(job);
    if (drehungFertig.get(host) === beleg) return;
    const ziel = await auftrag('drehung-lesen', await kennung(job));
    if (jobVon(host) !== job || gedreht.get(host) === beleg) return; // inzwischen weitergeblättert oder selbst gedreht
    if (ziel !== job.drehung && !istAktuelleSeite(host)) {
      spaeterPruefen(host, job);
      return;
    }
    drehungFertig.set(host, beleg);
    const offen = (ziel - job.drehung + 360) % 360;
    const [name, grad, mal] = offen === 270 ? ['drehen-links', 270, 1] : ['drehen-rechts', 90, offen / 90];
    for (let i = 0; i < mal; i++) {
      const erwartet = (jobVon(host).drehung + grad) % 360;
      const gezeichnet = await undZeichnen(host, () => Duo.ausloesen(name));
      const jetzt = jobVon(host);
      if (!jetzt || belegVon(jetzt) !== beleg) return; // weitergeblättert
      if (!gezeichnet || jetzt.drehung !== erwartet) {
        melden('drehen-knopf');
        return;
      }
    }
  }

  /** DUo dreht nur die Seite aus der Werkzeugleiste, deshalb kommt jede erst an die Reihe, wenn sie dort steht. */
  function istAktuelleSeite(host) {
    return seiten()[Duo.aktuelleSeite() - 1] === host;
  }

  function spaeterPruefen(host, job) {
    setTimeout(() => {
      if (jobVon(host) !== job) return;
      if (istAktuelleSeite(host)) pruefen(host);
      else spaeterPruefen(host, job);
    }, SEITENWECHSEL_MS);
  }

  /* ---------- Zoom ---------- */

  const prozent = (wert) => (/%$/.test(wert) ? Number(wert.replace(/[%\s.]/g, '').replace(',', '.')) : null);

  async function zoomWiederherstellen(host) {
    if (!einstellungen.zoom || !einstellungen.zoomWert || !jobVon(host)) return;
    const beleg = belegVon(jobVon(host));
    if (zoomFertig.has(beleg)) return;
    zoomFertig.add(beleg);
    if (Duo.zoomWert() === einstellungen.zoomWert) return;
    await zoomEinstellen(host, einstellungen.zoomWert);
    // DUo hält beim Zoomen die Mitte fest; ein frisch geöffneter Beleg soll aber oben anfangen.
    seiten()[0]?.scrollIntoView({ block: 'start', inline: 'nearest' });
  }

  async function zoomEinstellen(host, ziel) {
    const wert = prozent(ziel);
    if (wert === null || wert === 100) {
      await undZeichnen(host, () => Duo.zoomWaehlen(ziel));
      return;
    }
    // Mit „+“ und „−“ eingestellte Werte stehen nicht in der Auswahl: in denselben Schritten annähern.
    // Bei „Seitengröße“ ist die Prozentzahl unbekannt, der erste Schritt zeigt sie.
    const abstand = () => {
      const jetzt = prozent(Duo.zoomWert() ?? '');
      return jetzt === null ? Infinity : jetzt - wert;
    };
    const schritt = (name) => undZeichnen(host, () => Duo.ausloesen(name));
    for (let i = 0; i < ZOOMSCHRITTE_MAX && Math.abs(abstand()) > ZOOM_GLEICH; i++) {
      const vorher = abstand();
      const [hin, zurueck] = vorher > 0 && vorher !== Infinity ? ['zoom-kleiner', 'zoom-groesser'] : ['zoom-groesser', 'zoom-kleiner'];
      if (!await schritt(hin)) return;
      if (Math.abs(abstand()) >= Math.abs(vorher)) { // Ziel liegt zwischen zwei Stufen, die vorige war näher
        await schritt(zurueck);
        return;
      }
    }
  }

  /* ---------- Eingaben des Nutzers ---------- */

  let zoomTimer;
  function zoomUebernehmen() {
    clearTimeout(zoomTimer);
    zoomTimer = setTimeout(() => {
      const wert = Duo.zoomWert();
      if (!einstellungen?.zoom || !wert || wert === einstellungen.zoomWert) return;
      einstellungen.zoomWert = wert;
      auftrag('zoom-merken', wert).catch(fehler('ansicht-merken'));
    }, ZOOMANZEIGE_MS);
  }

  /** Der Nutzer bedient DUo: über dessen Knöpfe oder ein Tastenkürzel (src/tasten.js). */
  function bedient(name) {
    if (name.startsWith('drehen')) {
      const host = seiten()[Duo.aktuelleSeite() - 1];
      if (host && jobVon(host)) gedreht.set(host, belegVon(jobVon(host)));
    }
    if (name.startsWith('zoom')) {
      for (const beleg of belege()) zoomFertig.add(beleg);
      zoomUebernehmen();
    }
  }

  document.addEventListener('click', (event) => {
    if (!event.isTrusted) return;
    const name = Duo.getroffen(event);
    if (name) bedient(name);
  }, true);

  BelegtextViewer.ansicht = { bedient };
})();
