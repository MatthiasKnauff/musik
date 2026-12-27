// Hell oder dunkel: läuft vor dem ersten Zeichnen, damit nichts aufblitzt. Auf der Handyseite gibt der Server den Wunsch vor (data-farbe), auf der DJ-Seite merkt ihn sich der Browser.
(() => {
  const w = document.documentElement, geraet = matchMedia('(prefers-color-scheme: dark)');
  const anwenden = () => {
    w.classList.toggle('dunkel', w.dataset.farbe === 'dunkel' || w.dataset.farbe === 'auto' && geraet.matches);
    const leiste = document.querySelector('meta[name=theme-color]'), kopf = getComputedStyle(w).getPropertyValue('--kopf1');
    if (leiste && kopf) leiste.content = kopf;
  };
  window.farbeSetzen = (wahl) => { w.dataset.farbe = ['hell', 'dunkel'].includes(wahl) ? wahl : 'auto'; anwenden(); };
  let gemerkt = ''; try { gemerkt = localStorage.djfarbe; } catch { /* ohne Speicher geht es auch */ }
  window.farbeSetzen(w.dataset.farbe || gemerkt);
  geraet.addEventListener?.('change', anwenden);
})();
