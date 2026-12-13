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
  const KNOPF = 'button, [role="button"], input[type="submit"], input[type="button"], a';

  /** { kost1: [{ id, name }], kost2: [...], freitext: boolean } */
  let einstellungen = { kost1: [], kost2: [], freitext: false };
  /** Eingabefeld → 'kost1' | 'kost2' */
  let felder = new WeakMap();

  /** Zustand der offenen Liste */
  let offen = null; // { input, feld, filter, treffer, aktiv }
  let schreibt = false;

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
    // umgebenden Container, solange sie nur dieses eine Feld enthalten.
    let container = input.parentElement;
    for (let ebene = 0; container && ebene < 5; ebene++, container = container.parentElement) {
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
        if (feld) felder.set(input, feld);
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
    // Chromes eigene Eingabehistorie würde früher getippte Werte neben der Liste anbieten.
    if (feldVonInput(input)) input.autocomplete = 'off';
    input.classList.toggle(MARKE_FREMD, istFremd(input));
  }

  const setzeWert = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;

  /** Schreibt den Wert, als hätte man ihn getippt: DATEVs Formular hört auf input/change. */
  function schreiben(input, wert) {
    schreibt = true;
    try {
      setzeWert.call(input, wert);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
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

  // Diagnose für den Live-Test (vor dem Merge entfernen): zeigt in der Konsole, welche Beschriftungen
  // Belegtext am fokussierten Feld findet. Keine Feldinhalte.
  console.info(`Belegtext KOST: aktiv auf ${location.hostname}, Listen KOST1/KOST2: ${einstellungen.kost1.length}/${einstellungen.kost2.length} (vor dem Laden)`);
  document.addEventListener('focusin', (event) => {
    const el = event.target;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
    const texte = beschriftungen(el).filter(Boolean).map((t) => t.replace(/\s+/g, ' ').trim().slice(0, 60));
    console.info('Belegtext KOST: Fokus', {
      host: location.hostname,
      tag: el.tagName.toLowerCase(),
      type: el.getAttribute('type'),
      name: el.getAttribute('name'),
      id: el.id,
      klasse: el.className,
      erkannt: felder.get(el) ?? feldVon(el),
      listen: `${einstellungen.kost1.length}/${einstellungen.kost2.length}`,
      beschriftungen: texte,
      eltern: [el.parentElement, el.parentElement?.parentElement, el.parentElement?.parentElement?.parentElement]
        .map((p) => p && `${p.tagName.toLowerCase()}.${p.className}`.slice(0, 60)),
    });
  }, true);

  const gemeldet = new WeakSet();
  document.addEventListener('mouseover', (event) => {
    const knopf = event.target instanceof Element ? event.target.closest(KNOPF) : null;
    if (!knopf || gemeldet.has(knopf) || !SPEICHERN.test(knopfText(knopf))) return;
    gemeldet.add(knopf);
    console.info('Belegtext KOST: Speichern-Knopf erkannt', {
      host: location.hostname, tag: knopf.tagName.toLowerCase(), text: knopfText(knopf), klasse: String(knopf.className).slice(0, 80),
    });
  }, true);

  document.addEventListener('focusin', (event) => {
    const feld = feldVonInput(event.target);
    if (feld && offen?.input !== event.target) oeffnen(event.target, feld);
  }, true);

  document.addEventListener('focusout', (event) => {
    if (offen && event.target === offen.input) schliessen();
  }, true);

  document.addEventListener('mousedown', (event) => {
    // Klick ins schon fokussierte Feld öffnet die geschlossene Liste wieder.
    const feld = feldVonInput(event.target);
    if (feld && !offen && document.activeElement === event.target) oeffnen(event.target, feld);
  }, true);

  // Ohne Freitext landet nichts Getipptes oder Eingefügtes im Feld, es filtert nur die Liste.
  document.addEventListener('beforeinput', (event) => {
    const feld = feldVonInput(event.target);
    if (!feld || einstellungen.freitext || event.isComposing) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!offen) oeffnen(event.target, feld);
    const art = event.inputType;
    if (art.startsWith('insert')) {
      const text = event.data ?? event.dataTransfer?.getData('text/plain') ?? '';
      offen.filter += text.replace(/[\r\n]+/g, ' ');
    } else if (art.startsWith('delete')) {
      if (offen.filter) {
        offen.filter = art === 'deleteContentBackward' ? offen.filter.slice(0, -1) : '';
      } else if (event.target.value) {
        schreiben(event.target, '');
      }
    }
    aktualisieren();
  }, true);

  document.addEventListener('input', (event) => {
    if (schreibt || !offen || event.target !== offen.input || !einstellungen.freitext) return;
    offen.filter = offen.input.value;
    aktualisieren();
  }, true);

  document.addEventListener('keydown', (event) => {
    const feld = feldVonInput(event.target);
    if (!feld || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!offen) oeffnen(event.target, feld);
      else bewegen(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter' && offen) {
      if (offen.aktiv >= 0 && (offen.filter || offen.treffer[offen.aktiv].id !== event.target.value.trim())) {
        waehlen(offen.treffer[offen.aktiv]);
      } else {
        schliessen();
      }
    } else if (event.key === 'Escape' && offen) {
      schliessen();
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }, true);

  /* ---------- Speichern sperren ---------- */

  function knopfText(knopf) {
    return [knopf.getAttribute('aria-label'), knopf.getAttribute('title'), knopf.textContent, knopf.value]
      .filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 80);
  }

  // Ohne Freitext lässt sich der Beleg nicht speichern, solange KOST1/KOST2 einen Wert außerhalb
  // der Liste hat (etwa von DATEV vorbelegt oder vor Belegtext eingetragen). Läuft in der
  // Capture-Phase am window, also vor DATEVs eigenen Handlern am Knopf.
  function speichernPruefen(event) {
    if (einstellungen.freitext || !(event.target instanceof Element)) return;
    const bereich = event.type === 'submit' ? event.target : event.target.closest(KNOPF);
    if (!bereich || (event.type === 'click' && !SPEICHERN.test(knopfText(bereich)))) return;
    const fremd = [...document.querySelectorAll(KANDIDAT)]
      .filter((input) => istFremd(input) && (event.type === 'click' || bereich.contains(input)));
    if (!fremd.length) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    fremd.forEach(markieren);
    const [erstes] = fremd;
    erstes.scrollIntoView({ block: 'center' });
    erstes.focus();
    if (offen?.input !== erstes) oeffnen(erstes, feldVonInput(erstes));
  }
  window.addEventListener('click', speichernPruefen, true);
  window.addEventListener('submit', speichernPruefen, true);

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

  new MutationObserver(spaeterDurchsuchen).observe(document.documentElement, { childList: true, subtree: true });
})();
