// Spotify: Rangliste als private Playlist ins eigene Konto schreiben. Gäste brauchen kein Konto.
import { randomBytes } from 'node:crypto';
const KONTO = process.env.SPOTIFY_KONTO || 'https://accounts.spotify.com';
const API = process.env.SPOTIFY_API || 'https://api.spotify.com/v1';
const ID = process.env.SPOTIFY_CLIENT_ID || '';
const GEHEIM = process.env.SPOTIFY_CLIENT_SECRET || '';
export const eingerichtet = Boolean(ID && GEHEIM);
let zustand = '';

export function anmeldeadresse(rueckweg) {
  zustand = randomBytes(16).toString('hex');
  return `${KONTO}/authorize?` + new URLSearchParams({ client_id: ID, response_type: 'code', redirect_uri: rueckweg, scope: 'playlist-modify-private', state: zustand });
}

async function schluessel(felder) {
  const r = await fetch(`${KONTO}/api/token`, {
    method: 'POST', signal: AbortSignal.timeout(10000), body: new URLSearchParams(felder),
    headers: { authorization: 'Basic ' + Buffer.from(`${ID}:${GEHEIM}`).toString('base64') },
  });
  if (!r.ok) throw new Error(`Spotify hat die Anmeldung abgelehnt (${r.status}).`);
  return r.json();
}

export async function angemeldet(ablage, code, state, rueckweg) {
  if (!zustand || state !== zustand) throw new Error('Die Anmeldung passt nicht zu dieser Sitzung. Bitte neu verbinden.');
  zustand = '';
  const j = await schluessel({ grant_type: 'authorization_code', code, redirect_uri: rueckweg });
  ablage.merken('spotify', { ...ablage.lesen('spotify', {}), refresh: j.refresh_token });
}

export async function abgleichen(ablage) {
  const konto = ablage.lesen('spotify', {});
  if (!konto.refresh) throw new Error('Spotify ist noch nicht verbunden.');
  const j = await schluessel({ grant_type: 'refresh_token', refresh_token: konto.refresh });
  if (j.refresh_token) { konto.refresh = j.refresh_token; ablage.merken('spotify', konto); }
  const ruf = async (weg, methode = 'GET', daten) => {
    const r = await fetch(API + weg, {
      method: methode, signal: AbortSignal.timeout(10000), body: daten && JSON.stringify(daten),
      headers: { authorization: `Bearer ${j.access_token}`, 'content-type': 'application/json' },
    });
    if (!r.ok) throw Object.assign(new Error(`Spotify antwortet mit Fehler ${r.status}.`), { status: r.status });
    return r.json();
  };
  const songs = ablage.db.prepare(`SELECT s.id, titel, interpret, spotify FROM song s JOIN stimme t ON t.song = s.id
    WHERE status = 'offen' GROUP BY s.id ORDER BY COUNT(*) DESC, s.angelegt LIMIT 100`).all();
  const adressen = [], fehlt = [];
  for (const s of songs) {
    if (!s.spotify) {
      const q = new URLSearchParams({ type: 'track', limit: '1', market: 'DE', q: `${s.titel} ${s.interpret}` });
      s.spotify = (await ruf(`/search?${q}`)).tracks?.items?.[0]?.uri;
      if (s.spotify) ablage.db.prepare('UPDATE song SET spotify = ? WHERE id = ?').run(s.spotify, s.id);
    }
    if (s.spotify) adressen.push(s.spotify); else fehlt.push(s.titel);
  }
  const anlegen = async () => {
    const p = await ruf('/me/playlists', 'POST', { name: 'Silvester – Wunschliste', public: false, description: 'Rangliste der Musikwünsche' });
    Object.assign(konto, { playlist: p.id, link: p.external_urls?.spotify }); ablage.merken('spotify', konto);
  };
  if (!konto.playlist) await anlegen();
  try { await ruf(`/playlists/${konto.playlist}/items`, 'PUT', { uris: adressen }); }
  catch (e) { if (e.status !== 404) throw e; await anlegen(); await ruf(`/playlists/${konto.playlist}/items`, 'PUT', { uris: adressen }); }
  return { anzahl: adressen.length, fehlt, link: konto.link };
}
