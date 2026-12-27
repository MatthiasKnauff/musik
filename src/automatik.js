// Spotify nur die Liste spielen lassen. Ohne Aufsicht spielt Spotify nach einem Lied eigene Empfehlungen weiter.
// Kurz vor Schluss kommt das dann bestplatzierte Lied in die Warteschlange, so zählen Stimmen bis zuletzt.
import { ruf, titelFinden, abspielen } from './spotify.js';
import { schluessel } from './musik.js';

const ANLAUF = Number(process.env.AUTOMATIK_ANLAUF ?? 8000); // so lange meldet Spotify nach einem Start noch das alte Lied
const BLENDE = Number(process.env.BLENDE ?? 1500), STUFEN = 6; // so lange dauert das Ausblenden, danach noch einmal das Einblenden
const warten = (ms) => new Promise((r) => setTimeout(r, ms));

// Zwei Veranstaltungen können dasselbe Spotify-Konto benutzen. Dann steuert es immer die, die zuletzt ein Lied gestartet hat (dran, uebernehmen).
export function automatik({ ablage, dran, uebernehmen, an, automatisch, blenden, geraet, kandidaten, zuletzt, laeuftJetzt, alsLaufend, alsFertig, zurueckstellen }) {
  let wache = null, beschaeftigt = false, haende = 0, griffe = 0, blende = null;
  const neu = (id) => ({ id, seit: Date.now(), vor: null, pausiert: false, halt: false, stelle: 0 }); // halt: von Hand angehalten, stelle: dort geht es weiter
  const lied = (id) => ablage.db.prepare('SELECT * FROM song WHERE id = ?').get(id);
  const gleich = (s, item) => Boolean(s && item) && ([item.uri, item.linked_from?.uri].includes(s.spotify) || item.artists?.some((a) => schluessel(item.name, a.name) === s.schluessel));

  async function starten(s, stelle) {
    const name = await abspielen(ablage, s, geraet(), stelle);
    wache = neu(s.id);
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

  // Handgriffe am Pult. Solange einer läuft, hält die Automatik still, sonst hielte sie das neue Lied für ein fremdes.
  const vonHand = (tun) => async (...was) => { griffe++; haende++; try { return await tun(...was); } finally { haende--; } };
  // Der erste Griff holt Spotify zu dieser Veranstaltung. Startet dann doch nichts, bekommt es die vorige zurück.
  const mitSpotify = (tun) => vonHand(async (...was) => {
    const zurueckgeben = uebernehmen(); let name;
    try { return name = await tun(...was); } finally { if (!name) zurueckgeben(); }
  });

  // Aus- und Einblenden über die Lautstärke des Geräts. Die richtige Lautstärke steht so lange in der Datenbank, damit sie auch nach einem Neustart mittendrin zurückkommt.
  const laut = (b, wert) => ruf(ablage, `/me/player/volume?${new URLSearchParams({ volume_percent: Math.round(wert), device_id: b.geraet })}`, 'PUT');
  async function rampe(b, von, bis) {
    for (let i = 1; i <= STUFEN && blende === b; i++) {
      const seit = Date.now();
      await laut(b, von + (bis - von) * i / STUFEN).catch((e) => console.warn('Blenden:', e.message));
      await warten(Math.max(0, BLENDE / STUFEN - (Date.now() - seit)));
    }
  }
  async function voll(b) {
    for (let i = 0; i < 3 && blende === b; i++) {
      try { await laut(b, b.ziel); if (blende === b) { blende = null; ablage.merken('blende', null); } return; } catch (e) { console.warn('Lautstärke zurückstellen:', e.message); await warten(BLENDE); }
    }
    if (blende === b) blende = null; // pruefen versucht es weiter
  }
  async function mitBlende(tun) {
    if (!blenden()) return tun();
    const p = await ruf(ablage, '/me/player').catch(() => ({})), g = p.device, offen = ablage.lesen('blende', null);
    const ziel = offen && offen.geraet === g?.id ? offen.ziel : g?.volume_percent; // mitten im Einblenden gilt die gemerkte Lautstärke
    if (!p.is_playing || !g?.id || !g.supports_volume || !ziel) return tun();
    const b = blende = { geraet: g.id, ziel }; ablage.merken('blende', b);
    await rampe(b, Math.min(g.volume_percent, ziel), 0);
    let name;
    try { return name = await tun(); } finally { // eingeblendet wird nebenher, sonst wartet das Pult darauf
      if (blende === b) (name === g.name ? rampe(b, 0, ziel) : Promise.resolve()).then(() => voll(b)).catch((e) => console.warn('Einblenden:', e.message));
    }
  }
  const wechseln = (s) => mitBlende(() => umschalten(s));
  async function umschalten(s) {
    if (wache?.vor) await ruf(ablage, '/me/player/next', 'POST').catch((e) => console.warn('Warteschlange leeren:', e.message)); // sonst liefe das schon eingereihte Lied später noch einmal
    return starten(s);
  }
  async function vor() { const s = await naechstes(); return s && wechseln(s); }
  async function zurueck() {
    const jetzt = laeuftJetzt();
    for (const s of zuletzt()) if (await titelFinden(ablage, s)) {
      const name = await wechseln(s);
      if (jetzt) zurueckstellen(jetzt.id);
      return name;
    }
    return jetzt ? wechseln(jetzt) : null; // davor lief nichts: von vorn
  }
  async function pause() {
    if (!dran()) throw new Error('Spotify spielt gerade für eine andere Veranstaltung.');
    const s = laeuftJetzt(), p = await ruf(ablage, '/me/player');
    if (!s || !p.item) throw new Error('Spotify spielt gerade nichts.');
    if (p.is_playing) await ruf(ablage, '/me/player/pause', 'PUT');
    if (wache?.id !== s.id) wache = neu(s.id);
    Object.assign(wache, { seit: Date.now(), pausiert: true, halt: true, stelle: gleich(s, p.item) ? p.progress_ms || 0 : 0 });
    return p.device?.name || 'Spotify';
  }
  async function start() {
    const s = laeuftJetzt();
    if (!s) return vor();
    const p = await ruf(ablage, '/me/player'), stelle = wache?.id === s.id ? wache.stelle : 0;
    if (!gleich(s, p.item)) return starten(s, stelle); // Spotify war zwischendurch zu oder spielt etwas anderes
    if (!p.is_playing) {
      try { await ruf(ablage, `/me/player/play${p.device?.id ? '?' + new URLSearchParams({ device_id: p.device.id }) : ''}`, 'PUT'); }
      catch (e) { console.warn('Weiterspielen:', e.message); return starten(s, p.progress_ms || stelle); }
    }
    if (wache?.id !== s.id) wache = neu(s.id);
    Object.assign(wache, { seit: Date.now(), pausiert: false, halt: false });
    return p.device?.name || 'Spotify';
  }

  async function pruefen() {
    if (beschaeftigt || haende || !an()) return;
    if (!wache) { const s = laeuftJetzt(); if (!s?.spotify) return; wache = neu(s.id); } // nach einem Neustart
    if (Date.now() - wache.seit < ANLAUF) return;
    beschaeftigt = true; const griff = griffe;
    try {
      const p = await ruf(ablage, '/me/player'), jetzt = lied(wache.id);
      const rest = !blende && ablage.lesen('blende', null);
      if (rest && rest.geraet === p.device?.id) await voll(blende = rest); // beim Blenden unterbrochen
      if (griff !== griffe || !p.item) return; // inzwischen von Hand geändert, kein Gerät offen oder gerade Werbung
      if (gleich(jetzt, p.item)) {
        wache.pausiert = !p.is_playing; if (p.is_playing) wache.halt = false;
        if (!automatisch()) return;
        if (!p.is_playing) { if (!p.progress_ms && !wache.halt) await weiter(); return; } // steht am Anfang: zu Ende gespielt. Sonst ist es eine Pause
        if (p.item.duration_ms - p.progress_ms < 20000 && !wache.vor) {
          const s = await naechstes();
          if (s && griff === griffe) { wache.vor = s.id; await ruf(ablage, `/me/player/queue?${new URLSearchParams({ uri: s.spotify })}`, 'POST'); }
        }
      } else if (!automatisch()) return;
      else if (wache.vor && gleich(lied(wache.vor), p.item)) {
        const id = wache.vor; wache = neu(id); alsLaufend(id);
      } else if (p.is_playing) await weiter(); // etwas Fremdes läuft
    } catch (e) { console.warn('Spotify-Automatik:', e.message); } finally { beschaeftigt = false; }
  }
  return { starten: mitSpotify(wechseln), vor: mitSpotify(vor), zurueck: mitSpotify(zurueck), pause: vonHand(pause), start: mitSpotify(start), pruefen, pausiert: () => Boolean(wache?.pausiert) };
}
