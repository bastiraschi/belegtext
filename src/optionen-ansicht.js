/*
 * Belegtext – Optionen: Schalter für Drehung, Zoom und Tastenkürzel (src/einstellungen.js).
 * Jeder Schalter gilt sofort, auch in geöffneten DUo-Tabs.
 *
 * Lizenz: MIT
 */
(() => {
  'use strict';

  const { lesen, aendern, drehungenVergessen, beobachten } = BelegtextEinstellungen;
  const schalter = [...document.querySelectorAll('[data-schalter]')];
  const vergessen = document.getElementById('vergessen');

  function anzeigen(einstellungen) {
    for (const el of schalter) el.checked = einstellungen[el.dataset.schalter];
    const n = einstellungen.gemerkt;
    vergessen.disabled = !n;
    vergessen.textContent = n ? `${n} gemerkte ${n === 1 ? 'Drehung' : 'Drehungen'} löschen` : 'Noch keine Drehung gemerkt';
  }

  for (const el of schalter) {
    el.addEventListener('change', () => aendern({ [el.dataset.schalter]: el.checked }));
  }
  vergessen.addEventListener('click', () => drehungenVergessen());

  lesen().then(anzeigen);
  beobachten(anzeigen);
})();
