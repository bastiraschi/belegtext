/*
 * Belegtext – KOST1/KOST2-Auswahl, Teil in der Seite (MAIN-World), nur bisherige Ansicht.
 *
 * Die Felder im Erfassungsformular der bisherigen Belegansicht (duo-belegebank.apps.datev.de)
 * sind Dojo-Widgets (Dijit). Sie halten den Wert im Widget und verarbeiten Tasten selbst; ein
 * Wert, den src/kostenstellen.js aus der isolierten Welt samt input/change-Ereignis ins Feld
 * schreibt, wird angezeigt, gespeichert wird aber der Wert des Widgets (live 13.12.2026). Dieses
 * Script setzt den gewählten Wert deshalb über das Widget, zu dem das Feld gehört
 * (dijit/registry, widget.set('value', …)).
 *
 * Auftrag: Ereignis „belegtext-kost-wert“ am Feld, Wert im Attribut data-belegtext-wert.
 * Liest und ändert nichts anderes als dieses eine Feld.
 *
 * Wird von src/background.js nach Zustimmung des Nutzers mit world: 'MAIN' für duo-belegebank
 * registriert.
 *
 * Lizenz: MIT
 */
(() => {
  'use strict';

  /** dijit/registry der Seite. AMD-require liefert ein schon geladenes Modul synchron und wirft sonst. */
  function registry() {
    if (window.dijit?.registry) return window.dijit.registry;
    if (typeof window.require !== 'function') return null;
    try {
      return window.require('dijit/registry');
    } catch {
      return null;
    }
  }

  function widgetVon(input) {
    return registry()?.getEnclosingWidget(input) ?? null;
  }

  // Diagnose für den Live-Test (vor dem Merge entfernen): wie DATEVs Formular am KOST-Feld
  // angebunden ist. Keine Feldinhalte.
  const gemeldet = new WeakSet();
  window.addEventListener('focusin', (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.hasAttribute('data-belegtext-kost') || gemeldet.has(input)) return;
    gemeldet.add(input);
    const widget = widgetVon(input);
    const klassen = [];
    for (let w = widget; w && klassen.length < 4; w = w.getParent?.()) klassen.push(w.declaredClass);
    console.info('Belegtext KOST (Seite): Feld', {
      feld: input.getAttribute('data-belegtext-kost'),
      dojo: window.dojo?.version?.toString() ?? null,
      amdRequire: typeof window.require === 'function',
      registry: Boolean(registry()),
      widgets: klassen,
      feldIstFocusNode: widget ? widget.focusNode === input || widget.textbox === input : null,
      widgetWertGleichFeld: widget ? String(widget.get('value') ?? '') === input.value : null,
    });
  }, true);

  document.addEventListener('belegtext-kost-wert', (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const wert = input.getAttribute('data-belegtext-wert');
    const widget = widgetVon(input);
    if (!widget) {
      console.warn('Belegtext KOST (Seite): kein Dojo-Widget am Feld gefunden, Wert nur im Feld gesetzt');
      return;
    }
    // priorityChange = true: wie eine abgeschlossene Eingabe, das Widget meldet onChange.
    widget.set('value', wert, true);
    console.info('Belegtext KOST (Seite): Widget gesetzt', {
      widget: widget.declaredClass,
      gleich: String(widget.get('value') ?? '') === wert,
    });
  }, true);
})();
