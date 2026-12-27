// Spotify nur die Liste spielen lassen. Ohne Aufsicht spielt Spotify nach einem Lied eigene Empfehlungen weiter.
// Kurz vor Schluss kommt das dann bestplatzierte Lied in die Warteschlange, so zählen Stimmen bis zuletzt.
import { ruf, titelFinden, abspielen } from './spotify.js';
import { schluessel } from './musik.js';

const ANLAUF = Number(process.env.AUTOMATIK_ANLAUF ?? 8000); // so lange meldet Spotify nach einem Start noch das alte Lied

// Zwei Veranstaltungen teilen sich ein Spotify-Konto. Es steuert immer die, die zuletzt ein Lied gestartet hat (uebernehmen).
export function automatik({ ablage, uebernehmen, an, geraet, kandidaten, laeuftJetzt, alsLaufend, alsFertig }) {
  let wache = null, beschaeftigt = false;
  const lied = (id) => ablage.db.prepare('SELECT * FROM song WHERE id = ?').get(id);
  const gleich = (s, item) => Boolean(s && item) && ([item.uri, item.linked_from?.uri].includes(s.spotify) || item.artists?.some((a) => schluessel(item.name, a.name) === s.schluessel));

  async function starten(s) {
    const zurueckgeben = uebernehmen();
    let name;
    try { name = await abspielen(ablage, s, geraet()); } catch (e) { zurueckgeben(); throw e; }
    wache = { id: s.id, seit: Date.now(), vor: null };
    alsLaufend(s.id);
    return name;
  }
  async function naechstes() {
    for (const s of kandidaten()) if (await titelFinden(ablage, s)) return lied(s.id);
    return null;
  }
  async function weiter() {
    const s = (wache?.vor && lied(wache.vor)) || await naechstes();
    if (!s) { const alt = wache?.id; wache = null; if (alt) alsFertig(alt); return null; }
    return starten(s);
  }
  async function pruefen() {
    if (beschaeftigt || !an()) return;
    if (!wache) { const s = laeuftJetzt(); if (!s?.spotify) return; wache = { id: s.id, seit: Date.now(), vor: null }; } // nach einem Neustart
    if (Date.now() - wache.seit < ANLAUF) return;
    beschaeftigt = true;
    try {
      const p = await ruf(ablage, '/me/player'), jetzt = lied(wache.id);
      if (!p.item) return; // kein Gerät offen oder gerade Werbung
      if (gleich(jetzt, p.item)) {
        if (!p.is_playing) { if (!p.progress_ms) await weiter(); return; } // steht am Anfang: zu Ende gespielt. Sonst ist es eine Pause
        if (p.item.duration_ms - p.progress_ms < 20000 && !wache.vor) {
          const s = await naechstes();
          if (s) { wache.vor = s.id; await ruf(ablage, `/me/player/queue?${new URLSearchParams({ uri: s.spotify })}`, 'POST'); }
        }
      } else if (wache.vor && gleich(lied(wache.vor), p.item)) {
        const id = wache.vor; wache = { id, seit: Date.now(), vor: null }; alsLaufend(id);
      } else if (p.is_playing) await weiter(); // etwas Fremdes läuft
    } catch (e) { console.warn('Spotify-Automatik:', e.message); } finally { beschaeftigt = false; }
  }
  return { starten, weiter, pruefen };
}
