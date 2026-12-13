/*
 * Belegtext – KOST1/KOST2 im Erfassungsformular nur aus hinterlegten Listen.
 *
 * In den Optionen der Erweiterung (src/optionen.html) pflegt man je eine Liste für KOST1 und
 * KOST2 (ID und Name). Steht für ein Feld eine Liste, legt dieses Script beim Fokus eine
 * Auswahlliste unter DATEVs Eingabefeld. Tippen filtert nur die Liste (nach ID-Anfang oder
 * Namensteil) und landet nicht im Feld; erst die Auswahl per Klick oder Enter schreibt die ID
 * so ins Feld, als wäre sie getippt worden (Wert setzen, `input`- und `change`-Ereignis), damit
 * DATEVs Formular sie übernimmt. Backspace bei leerem Filter leert das Feld. Ein Wert, der nicht
 * in der Liste steht (z. B. von DATEV vorbelegt), wird rot umrandet. Ist in den Optionen
 * „Weitere Freitexteingaben erlauben“ gesetzt, tippt man wie gewohnt ins Feld, die Liste
 * schlägt nur vor.
 *
 * Erkannt werden die Felder an ihrer Beschriftung („KOST1“, „KOST 2“, „Kostenstelle 1“ …), nicht
 * an DATEV-Klassen oder -IDs. Ohne Liste für ein Feld bleibt es unberührt. Gespeichert wird in
 * DUo weiterhin nur über DATEVs eigene Knöpfe; die Listen liegen lokal in chrome.storage.local.
 *
 * Läuft in der isolierten Welt der Erweiterung: in der neuen Ansicht auf duo-belege.apps.datev.de
 * (Formular im Seitenpanel, Manifest), in der bisherigen im Frame duo-belegebank.apps.datev.de,
 * dort aber nur, wenn der Nutzer den Zugriff in den Optionen erteilt hat (optionale
 * Hostberechtigung, src/background.js registriert das Script dann).
 *
 * Lizenz: MIT
 */
(() => {
  'use strict';

  const SPEICHER = 'kostenstellen';
  const FELD_MUSTER = /^(?:kost|kostenstelle|cost[-_ ]?cent(?:er|re))[-_ .]?([12])$/i;
  /* Technische Kennung des Felds (bisherige Ansicht: id „field_KOST_1“). */
  const ID_MUSTER = /(?:^|[-_])kost[-_]?([12])$/i;
  /* Beschriftungstexte sind kurz; längere Container-Texte sind keine Beschriftung. */
  const TEXT_MAX = 40;
  const KANDIDAT = 'input:not([type]), input[type="text"], input[type="search"], input[type="tel"], input[type="number"]';
  /* Sichtbare Formularfelder; versteckte Hilfsfelder von Widget-Bibliotheken zählen nicht. */
  const FELD = 'input:not([type="hidden"]), select, textarea';
  const MARKE_FREMD = 'belegtext-kost-fremd';
  /* Knöpfe, die den Beleg speichern oder weitergeben („Speichern und weiter“, „Bereitstellen“). */
  const SPEICHERN = /speichern|bereitstellen/i;

  /** { kost1: [{ id, name }], kost2: [...], freitext: boolean } */
  let einstellungen = { kost1: [], kost2: [], freitext: false };
  /** Eingabefeld → 'kost1' | 'kost2' */
  let felder = new WeakMap();
  /** Alle erkannten Felder, für die regelmäßige Markierung. */
  const erkannt = new Set();

  /** Zustand der offenen Liste */
  let offen = null; // { input, feld, filter, treffer, aktiv }
  let schreibt = false;
  /*
   * Nach einem Update oder Neuladen der Erweiterung läuft dieses Script in schon offenen Tabs
   * weiter, erfährt aber keine geänderten Einstellungen mehr (chrome.storage ist dann getrennt).
   * Es arbeitet mit dem letzten Stand weiter und sagt in der Liste, dass die Seite neu geladen
   * werden muss.
   */
  let getrennt = false;

  /* ---------- Felder finden ---------- */

  function beschriftungen(input) {
    const texte = [
      input.getAttribute('aria-label'),
      input.getAttribute('placeholder'),
      input.getAttribute('name'),
      input.getAttribute('formcontrolname'),
    ];
    for (const id of (input.getAttribute('aria-labelledby') ?? '').split(/\s+/)) {
      if (id) texte.push(document.getElementById(id)?.textContent);
    }
    for (const label of input.labels ?? []) texte.push(label.textContent);
    // Beschriftung ohne Verknüpfung (Text in einer Nachbarzelle, einem span oder label): Text der
    // umgebenden Container (bis acht Ebenen), solange sie nur dieses eine Feld enthalten.
    let container = input.parentElement;
    for (let ebene = 0; container && ebene < 8; ebene++, container = container.parentElement) {
      if (container.querySelectorAll(FELD).length > 1) break;
      texte.push(container.textContent);
    }
    return texte;
  }

  /** Container-Texte enthalten Einrückung und unsichtbare Zeichen: erst vereinheitlichen, dann messen. */
  function vereinheitlichen(text) {
    return text.replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  }

  function feldVon(input) {
    const kennung = ID_MUSTER.exec(input.id);
    if (kennung) return `kost${kennung[1]}`;
    for (const roh of beschriftungen(input)) {
      if (!roh) continue;
      const text = vereinheitlichen(roh);
      if (text.length > TEXT_MAX) continue;
      const treffer = FELD_MUSTER.exec(text.replace(/[\s*:]+$/, ''));
      if (treffer) return `kost${treffer[1]}`;
    }
    return null;
  }

  function aktiv(feld) {
    return einstellungen[feld]?.length > 0;
  }

  function durchsuchen() {
    for (const input of document.querySelectorAll(KANDIDAT)) {
      if (!felder.has(input)) {
        const feld = feldVon(input);
        if (feld) {
          felder.set(input, feld);
          erkannt.add(input);
        }
      }
      markieren(input);
    }
  }

  let geplant = false;
  function spaeterDurchsuchen() {
    if (geplant) return;
    geplant = true;
    requestAnimationFrame(() => {
      geplant = false;
      durchsuchen();
    });
  }

  /* ---------- Werte ---------- */

  function feldVonInput(input) {
    const feld = input instanceof HTMLInputElement ? felder.get(input) : null;
    return feld && aktiv(feld) ? feld : null;
  }

  function eintrag(feld, id) {
    return einstellungen[feld].find((e) => e.id === id) ?? null;
  }

  /** Steht im Feld ein Wert, der nicht in der Liste ist, obwohl nur Listenwerte erlaubt sind? */
  function istFremd(input) {
    const feld = feldVonInput(input);
    return Boolean(feld && !einstellungen.freitext && input.value.trim() && !eintrag(feld, input.value.trim()));
  }

  function markieren(input) {
    const feld = feldVonInput(input);
    if (feld) {
      // Chromes eigene Eingabehistorie würde früher getippte Werte neben der Liste anbieten.
      input.autocomplete = 'off';
      // Kennzeichen für src/kostenstellen-seite.js (MAIN-World, bisherige Ansicht).
      input.setAttribute('data-belegtext-kost', feld);
    }
    input.classList.toggle(MARKE_FREMD, istFremd(input));
  }

  const setzeWert = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;

  /**
   * Schreibt den Wert ins Feld und in DATEVs Modell. Angular (neue Ansicht) übernimmt ihn über
   * input/change. DATEVs Felder in der bisherigen Ansicht sind Dojo-Widgets, die den Wert selbst
   * halten und aus der isolierten Welt nicht erreichbar sind: dort setzt ihn
   * src/kostenstellen-seite.js in der MAIN-World über das Widget, beauftragt per Ereignis
   * „belegtext-kost-wert“, Wert im Attribut (Attribute teilen beide Welten, Objekte nicht).
   */
  function schreiben(input, wert) {
    schreibt = true;
    try {
      setzeWert.call(input, wert);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.setAttribute('data-belegtext-wert', wert);
      input.dispatchEvent(new Event('belegtext-kost-wert', { bubbles: true }));
      input.removeAttribute('data-belegtext-wert');
    } finally {
      schreibt = false;
    }
    markieren(input);
  }

  /* ---------- Liste ---------- */

  const liste = document.createElement('div');
  liste.className = 'belegtext-kost-liste';
  liste.setAttribute('role', 'listbox');
  // Klicks in die Liste dürfen dem Feld den Fokus nicht nehmen.
  liste.addEventListener('mousedown', (event) => event.preventDefault());
  liste.addEventListener('click', (event) => {
    const option = event.target instanceof Element ? event.target.closest('[data-index]') : null;
    if (option && offen) waehlen(offen.treffer[Number(option.dataset.index)]);
  });

  function filtern(feld, filter) {
    const f = filter.trim().toLowerCase();
    const alle = einstellungen[feld];
    if (!f) return alle;
    const idAnfang = alle.filter((e) => e.id.toLowerCase().startsWith(f));
    const sonst = alle.filter((e) => !idAnfang.includes(e) && `${e.id} ${e.name}`.toLowerCase().includes(f));
    return [...idAnfang, ...sonst];
  }

  function oeffnen(input, feld) {
    offen = { input, feld, filter: '', treffer: [], aktiv: -1 };
    aktualisieren();
    document.body.append(liste);
    positionieren();
  }

  function schliessen() {
    if (!offen) return;
    const { input } = offen;
    offen = null;
    liste.remove();
    markieren(input);
  }

  function aktualisieren() {
    const { input, feld, filter } = offen;
    offen.treffer = filtern(feld, filter);
    const exakt = offen.treffer.findIndex((e) => e.id.toLowerCase() === filter.trim().toLowerCase());
    const jetzig = offen.treffer.findIndex((e) => e.id === input.value.trim());
    offen.aktiv = exakt >= 0 ? exakt : filter.trim() ? (offen.treffer.length ? 0 : -1) : jetzig;

    liste.replaceChildren();
    const kopf = document.createElement('div');
    kopf.className = 'belegtext-kost-kopf';
    const titel = feld === 'kost1' ? 'KOST1' : 'KOST2';
    kopf.textContent = einstellungen.freitext
      ? `${titel}: Vorschläge aus Ihrer Liste`
      : filter ? `${titel} suchen: ${filter}`
        : istFremd(input) ? `${titel}: „${input.value.trim()}“ steht nicht in Ihrer Liste, bitte wählen`
          : `${titel}: tippen zum Suchen, nur Werte aus Ihrer Liste`;
    kopf.classList.toggle('belegtext-kost-warnung', !filter && istFremd(input));
    if (getrennt) {
      const neuLaden = document.createElement('div');
      neuLaden.className = 'belegtext-kost-neuladen';
      neuLaden.textContent = 'Belegtext wurde aktualisiert. Bitte diese Seite neu laden, damit geänderte Einstellungen gelten.';
      liste.append(neuLaden);
    }
    liste.append(kopf);

    offen.treffer.forEach((e, index) => {
      const option = document.createElement('div');
      option.className = 'belegtext-kost-option';
      option.setAttribute('role', 'option');
      option.dataset.index = String(index);
      option.setAttribute('aria-selected', String(index === offen.aktiv));
      const id = document.createElement('b');
      id.textContent = e.id;
      const name = document.createElement('span');
      name.textContent = e.name;
      option.append(id, name);
      liste.append(option);
    });
    if (!offen.treffer.length) {
      const leer = document.createElement('div');
      leer.className = 'belegtext-kost-leer';
      leer.textContent = einstellungen.freitext ? 'Kein Vorschlag, Freitext erlaubt' : 'Kein Treffer in Ihrer Liste';
      liste.append(leer);
    }
    liste.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }

  function positionieren() {
    if (!offen) return;
    const rect = offen.input.getBoundingClientRect();
    const breite = Math.max(rect.width, 280);
    const links = Math.max(4, Math.min(rect.left, window.innerWidth - breite - 4));
    liste.style.left = `${links}px`;
    liste.style.width = `${breite}px`;
    const unten = window.innerHeight - rect.bottom;
    if (unten >= 200 || unten >= rect.top) {
      liste.style.top = `${rect.bottom + 2}px`;
      liste.style.bottom = '';
      liste.style.maxHeight = `${Math.min(280, unten - 8)}px`;
    } else {
      liste.style.top = '';
      liste.style.bottom = `${window.innerHeight - rect.top + 2}px`;
      liste.style.maxHeight = `${Math.min(280, rect.top - 8)}px`;
    }
  }

  function bewegen(schritt) {
    if (!offen.treffer.length) return;
    const ziel = offen.aktiv < 0 ? (schritt > 0 ? 0 : offen.treffer.length - 1) : offen.aktiv + schritt;
    offen.aktiv = Math.min(offen.treffer.length - 1, Math.max(0, ziel));
    for (const option of liste.querySelectorAll('[data-index]')) {
      option.setAttribute('aria-selected', String(Number(option.dataset.index) === offen.aktiv));
    }
    liste.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }

  function waehlen(e) {
    if (!offen || !e) return;
    const { input } = offen;
    schliessen();
    schreiben(input, e.id);
  }

  /* ---------- Ereignisse am Feld ---------- */

  // Alle Handler hängen in der Capture-Phase am window und laufen damit vor DATEVs eigenen.
  // DATEVs Eingabefelder verarbeiten Tasten selbst (live 13.12.2026: getippter Wert landete trotz
  // abgefangenem beforeinput im Modell); deshalb erreicht ohne Freitext keine Taste, kein Einfügen
  // und kein Ziehen das Feld.

  // Diagnose für den Live-Test (vor dem Merge entfernen): zeigt in der Konsole, was Belegtext am
  // fokussierten Feld findet. Keine Feldinhalte.
  console.info(`Belegtext KOST: aktiv auf ${location.hostname}`);
  window.addEventListener('focusin', (event) => {
    const el = event.target;
    if (!(el instanceof HTMLInputElement) || !feldVonInput(el)) return;
    console.info('Belegtext KOST: Fokus', {
      host: location.hostname,
      erkannt: felder.get(el),
      listen: `${einstellungen.kost1.length}/${einstellungen.kost2.length}`,
      attribute: [...el.attributes].map((a) => a.name).filter((n) => n !== 'value'),
      eltern: [el.parentElement, el.parentElement?.parentElement, el.parentElement?.parentElement?.parentElement]
        .map((p) => p && `${p.tagName.toLowerCase()}.${p.className}`.slice(0, 60)),
    });
  }, true);
  const gemeldet = new WeakSet();
  window.addEventListener('mouseover', (event) => {
    const knopf = speicherKnopf(event.target);
    if (!knopf || gemeldet.has(knopf)) return;
    gemeldet.add(knopf);
    console.info('Belegtext KOST: Speichern-Knopf erkannt', {
      host: location.hostname, tag: knopf.tagName.toLowerCase(), text: knopfText(knopf), klasse: String(knopf.className).slice(0, 80),
    });
  }, true);

  window.addEventListener('focusin', (event) => {
    const feld = feldVonInput(event.target);
    if (feld && offen?.input !== event.target) oeffnen(event.target, feld);
  }, true);

  window.addEventListener('focusout', (event) => {
    if (offen && event.target === offen.input) schliessen();
  }, true);

  window.addEventListener('mousedown', (event) => {
    // Klick ins schon fokussierte Feld öffnet die geschlossene Liste wieder.
    const feld = feldVonInput(event.target);
    if (feld && !offen && document.activeElement === event.target) oeffnen(event.target, feld);
  }, true);

  function abfangen(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  /** Feld, in dem nur Listenwerte erlaubt sind, mit offener Liste. */
  function gesperrt(event) {
    const feld = feldVonInput(event.target);
    if (!feld || einstellungen.freitext) return null;
    if (offen?.input !== event.target) oeffnen(event.target, feld);
    return feld;
  }

  function filterErgaenzen(text) {
    offen.filter += text.replace(/[\r\n\t]+/g, ' ');
    aktualisieren();
  }

  /** Backspace/Entf: erst den Suchtext kürzen, bei leerem Suchtext das Feld leeren. */
  function loeschen(input, rueckwaerts) {
    if (offen.filter) {
      offen.filter = rueckwaerts ? offen.filter.slice(0, -1) : '';
      aktualisieren();
    } else if (input.value) {
      schreiben(input, '');
      aktualisieren();
    }
  }

  const ZEICHEN = (event) => event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
  const LOESCHEN = (event) => event.key === 'Backspace' || event.key === 'Delete';
  const AUSSCHNEIDEN = (event) => (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'x';

  window.addEventListener('keydown', (event) => {
    const feld = feldVonInput(event.target);
    if (!feld || event.isComposing) return;
    const input = event.target;
    const ohneModifikator = !event.altKey && !event.ctrlKey && !event.metaKey;
    if (ohneModifikator && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      if (!offen) oeffnen(input, feld);
      else bewegen(event.key === 'ArrowDown' ? 1 : -1);
    } else if (ohneModifikator && event.key === 'Enter' && offen) {
      if (offen.aktiv >= 0 && (offen.filter || offen.treffer[offen.aktiv].id !== input.value.trim())) {
        waehlen(offen.treffer[offen.aktiv]);
      } else {
        schliessen();
      }
    } else if (ohneModifikator && event.key === 'Escape' && offen) {
      schliessen();
    } else if (ZEICHEN(event) && gesperrt(event)) {
      filterErgaenzen(event.key);
    } else if (LOESCHEN(event) && gesperrt(event)) {
      loeschen(input, event.key === 'Backspace');
    } else if (!(AUSSCHNEIDEN(event) && gesperrt(event))) {
      return;
    }
    abfangen(event);
  }, true);

  // Zu abgefangenen Tasten auch keypress/keyup zurückhalten, falls DATEV dort liest.
  for (const art of ['keypress', 'keyup']) {
    window.addEventListener(art, (event) => {
      if (feldVonInput(event.target) && !einstellungen.freitext
        && (ZEICHEN(event) || LOESCHEN(event) || AUSSCHNEIDEN(event) || event.key === 'Enter')) abfangen(event);
    }, true);
  }

  window.addEventListener('paste', (event) => {
    if (!gesperrt(event)) return;
    abfangen(event);
    filterErgaenzen(event.clipboardData?.getData('text/plain') ?? '');
  }, true);

  window.addEventListener('drop', (event) => {
    if (!gesperrt(event)) return;
    abfangen(event);
    filterErgaenzen(event.dataTransfer?.getData('text/plain') ?? '');
  }, true);

  window.addEventListener('cut', (event) => {
    if (gesperrt(event)) abfangen(event);
  }, true);

  // Sicherheitsnetz für alle übrigen Eingabewege (Autovervollständigen, Spracheingabe, IME).
  window.addEventListener('beforeinput', (event) => {
    if (gesperrt(event)) abfangen(event);
  }, true);

  // Mit Freitext tippt man ins Feld, die Liste folgt dem Feldinhalt. DATEVs Felder melden das nicht
  // zuverlässig per input, deshalb auch nach jeder Taste.
  for (const art of ['input', 'keyup']) {
    window.addEventListener(art, (event) => {
      if (schreibt || !offen || event.target !== offen.input || !einstellungen.freitext) return;
      if (offen.filter === offen.input.value) return;
      offen.filter = offen.input.value;
      aktualisieren();
    }, true);
  }

  /* ---------- Speichern sperren ---------- */

  function knopfText(el) {
    const wert = el instanceof HTMLInputElement && ['button', 'submit'].includes(el.type) ? el.value : '';
    return vereinheitlichen([el.getAttribute('aria-label'), el.getAttribute('title'), el.textContent, wert]
      .filter(Boolean).join(' '));
  }

  /**
   * Element, das den Beleg speichert oder bereitstellt: das Ziel oder einer der nächsten
   * Vorfahren mit kurzem Text „… Speichern …“/„Bereitstellen“. DATEVs Knöpfe sind nicht
   * zwingend <button> (Handler an div oder span).
   */
  function speicherKnopf(ziel) {
    let el = ziel instanceof Element ? ziel : null;
    for (let ebene = 0; el && el !== document.body && ebene < 5; ebene++, el = el.parentElement) {
      if (el.matches(FELD) && !(el instanceof HTMLInputElement && ['button', 'submit'].includes(el.type))) return null;
      const text = knopfText(el);
      if (text.length > TEXT_MAX) return null;
      if (SPEICHERN.test(text)) return el;
    }
    return null;
  }

  function fremdeFelder(bereich) {
    return [...document.querySelectorAll(KANDIDAT)].filter((input) => istFremd(input) && (!bereich || bereich.contains(input)));
  }

  function zumFeld([erstes]) {
    markieren(erstes);
    erstes.scrollIntoView({ block: 'center' });
    erstes.focus();
    if (offen?.input !== erstes) oeffnen(erstes, feldVonInput(erstes));
  }

  // Ohne Freitext lässt sich der Beleg nicht speichern, solange KOST1/KOST2 einen Wert außerhalb
  // der Liste hat (etwa von DATEV vorbelegt oder vor Belegtext eingetragen). Abgefangen wird jedes
  // Zeigerereignis am Knopf, weil DATEV auch auf mousedown reagieren kann; ins Feld gesprungen
  // wird beim Klick.
  for (const art of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick']) {
    window.addEventListener(art, (event) => {
      if (einstellungen.freitext || !speicherKnopf(event.target)) return;
      const fremd = fremdeFelder(null);
      if (!fremd.length) return;
      abfangen(event);
      if (art === 'click') zumFeld(fremd);
    }, true);
  }

  window.addEventListener('keydown', (event) => {
    if (einstellungen.freitext || (event.key !== 'Enter' && event.key !== ' ') || !speicherKnopf(event.target)) return;
    const fremd = fremdeFelder(null);
    if (!fremd.length) return;
    abfangen(event);
    zumFeld(fremd);
  }, true);

  window.addEventListener('submit', (event) => {
    if (einstellungen.freitext) return;
    const fremd = fremdeFelder(event.target);
    if (!fremd.length) return;
    abfangen(event);
    zumFeld(fremd);
  }, true);

  window.addEventListener('scroll', positionieren, true);
  window.addEventListener('resize', positionieren);

  /* ---------- Start ---------- */

  function uebernehmen(wert) {
    einstellungen = {
      kost1: wert?.kost1 ?? [],
      kost2: wert?.kost2 ?? [],
      freitext: wert?.freitext ?? false,
    };
    schliessen();
    durchsuchen();
  }

  chrome.storage.local.get(SPEICHER).then((daten) => uebernehmen(daten[SPEICHER]));
  chrome.storage.onChanged.addListener((aenderungen, bereich) => {
    if (bereich === 'local' && aenderungen[SPEICHER]) uebernehmen(aenderungen[SPEICHER].newValue);
  });

  // DATEV setzt Feldwerte auch ohne DOM-Änderung (Vorbelegung, Belegwechsel); die rote Markierung
  // wird deshalb regelmäßig nachgezogen. Kostet nur einen Blick auf zwei Felder.
  setInterval(() => {
    if (!getrennt && !chrome.runtime?.id) {
      getrennt = true;
      if (offen) aktualisieren();
    }
    for (const input of erkannt) {
      if (input.isConnected) markieren(input);
      else erkannt.delete(input);
    }
  }, 500);

  new MutationObserver(spaeterDurchsuchen).observe(document.documentElement, { childList: true, subtree: true });
})();
