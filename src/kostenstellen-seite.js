/*
 * Belegtext – KOST1/KOST2-Auswahl, Teil in der Seite (MAIN-World), nur bisherige Ansicht.
 *
 * Das Erfassungsformular der bisherigen Belegansicht (duo-belegebank.apps.datev.de, AngularJS)
 * hält den Feldwert in seinem eigenen Modell. Ein Wert, den src/kostenstellen.js aus der
 * isolierten Welt samt input/change-Ereignis ins Feld schreibt, kommt dort nicht an (live
 * 13.12.2026: gewählter Wert angezeigt, zuvor getippter gespeichert). Dieses Script setzt den
 * gewählten Wert deshalb über den ngModel-Controller von AngularJS, der zum Feld gehört (am Feld
 * selbst oder an einem umgebenden Element), und stößt danach die Aktualisierung an.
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

  function angularVon(input) {
    const element = window.angular?.element(input);
    const modell = element?.controller('ngModel');
    return modell ? { element, modell } : null;
  }

  // Diagnose für den Live-Test (vor dem Merge entfernen): wie DATEVs Formular am KOST-Feld
  // angebunden ist. Keine Feldinhalte.
  const gemeldet = new WeakSet();
  window.addEventListener('focusin', (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.hasAttribute('data-belegtext-kost') || gemeldet.has(input)) return;
    gemeldet.add(input);
    const ng = angularVon(input);
    const ereignisse = [];
    for (let el = input, ebene = 0; el && ebene < 4; el = el.parentElement, ebene++) {
      const daten = (window.jQuery ?? window.angular?.element)?._data?.(el);
      const arten = Object.keys(daten?.events ?? {});
      if (arten.length) ereignisse.push(`${ebene}: ${arten.join(', ')}`);
    }
    console.info('Belegtext KOST (Seite): Feld', {
      feld: input.getAttribute('data-belegtext-kost'),
      angularjs: window.angular?.version?.full ?? null,
      jquery: window.jQuery?.fn?.jquery ?? null,
      ngModel: Boolean(ng),
      ngModelAmFeld: input.hasAttribute('ng-model') || input.hasAttribute('data-ng-model'),
      ereignisse,
    });
  }, true);

  document.addEventListener('belegtext-kost-wert', (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const wert = input.getAttribute('data-belegtext-wert');
    const ng = angularVon(input);
    if (!ng) {
      console.warn('Belegtext KOST (Seite): kein AngularJS-Modell am Feld gefunden, Wert nur im Feld gesetzt');
      return;
    }
    const setzen = () => {
      ng.modell.$setViewValue(wert);
      ng.modell.$render();
    };
    const rootScope = ng.element.injector()?.get('$rootScope');
    if (!rootScope || rootScope.$$phase) setzen();
    else rootScope.$apply(setzen);
    console.info('Belegtext KOST (Seite): Modell gesetzt', { gleich: ng.modell.$viewValue === wert });
  }, true);
})();
