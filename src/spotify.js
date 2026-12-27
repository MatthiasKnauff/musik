// Spotify: Lieder auf einem Gerät des verbundenen Kontos abspielen und die Rangliste als private Playlist speichern.
// Gäste brauchen kein Konto.
import { randomBytes } from 'node:crypto';
import { schluessel as schluesselVon } from './musik.js';
const KONTO = process.env.SPOTIFY_KONTO || 'https://accounts.spotify.com';
const API = process.env.SPOTIFY_API || 'https://api.spotify.com/v1';
const ID = process.env.SPOTIFY_CLIENT_ID || '';
const GEHEIM = process.env.SPOTIFY_CLIENT_SECRET || '';
export const eingerichtet = Boolean(ID && GEHEIM);
const RECHTE = 'playlist-modify-private user-read-playback-state user-modify-playback-state';
const LISTEN = 'playlist-read-private playlist-read-collaborative';
let zustand = '', zugang = null;

export function anmeldeadresse(rueckweg) {
  zustand = randomBytes(16).toString('hex');
  return `${KONTO}/authorize?` + new URLSearchParams({ client_id: ID, response_type: 'code', redirect_uri: rueckweg, scope: `${RECHTE} ${LISTEN}`, state: zustand });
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
  zugang = null;
  ablage.konto.merken('spotify', { ...ablage.konto.lesen('spotify', {}), refresh: j.refresh_token, rechte: j.scope || '' });
}

// Wer sich vor dem Abspielen-Knopf verbunden hat, dem fehlen Rechte: dann einmal neu verbinden.
const darf = (ablage, rechte) => { const k = ablage.konto.lesen('spotify', {}); return Boolean(k.refresh) && rechte.split(' ').every((r) => (k.rechte || '').split(' ').includes(r)); };
export const verbunden = (ablage) => darf(ablage, RECHTE);
export const darfListen = (ablage) => darf(ablage, LISTEN);

export async function ruf(ablage, weg, methode = 'GET', daten) {
  if (!verbunden(ablage)) throw new Error('Bitte zuerst mit Spotify verbinden.');
  if (!zugang || zugang.bis < Date.now()) {
    const konto = ablage.konto.lesen('spotify', {});
    const j = await schluessel({ grant_type: 'refresh_token', refresh_token: konto.refresh });
    if (j.refresh_token) ablage.konto.merken('spotify', { ...konto, refresh: j.refresh_token });
    zugang = { wort: j.access_token, bis: Date.now() + ((j.expires_in || 3600) - 60) * 1000 };
  }
  const r = await fetch(API + weg, {
    method: methode, signal: AbortSignal.timeout(10000), body: daten && JSON.stringify(daten),
    headers: { authorization: `Bearer ${zugang.wort}`, 'content-type': 'application/json' },
  });
  if (r.status === 401) zugang = null;
  if (!r.ok) throw Object.assign(new Error(`Spotify antwortet mit Fehler ${r.status}.`), { status: r.status });
  const text = await r.text(); // der Abspielbefehl antwortet leer oder ohne JSON
  try { return JSON.parse(text); } catch { return {}; }
}

// Nur ein Treffer, bei dem Titel und Interpret passen. Sonst käme bei unklarer Suche ein falsches Lied.
// '' heißt: gesucht und nicht gefunden.
export async function titelFinden(ablage, s) {
  if (s.spotify) return s.spotify;
  const liste = ablage.db.prepare('SELECT spotify FROM playlisttitel WHERE schluessel = ? AND spotify IS NOT NULL').get(s.schluessel);
  let adresse = liste?.spotify;
  if (!adresse) {
    const [titel, wer] = s.schluessel.split('|');
    const teile = (t) => t.artists.map((a) => schluesselVon(t.name, a.name).split('|'));
    const q = new URLSearchParams({ type: 'track', limit: '10', market: 'DE', q: `${s.titel} ${s.interpret}` });
    const da = (await ruf(ablage, `/search?${q}`)).tracks?.items?.filter(Boolean) || [];
    adresse = (da.find((t) => teile(t).some(([a, b]) => a === titel && b === wer))
      || da.find((t) => teile(t).some(([a, b]) => a === titel && b && wer && (b.includes(wer) || wer.includes(b)))))?.uri;
  }
  ablage.db.prepare('UPDATE song SET spotify = ? WHERE id = ?').run(adresse || '', s.id);
  s.spotify = adresse || '';
  return s.spotify;
}

export async function geraete(ablage) {
  const { devices = [] } = await ruf(ablage, '/me/player/devices');
  return devices.filter((g) => g.id && !g.is_restricted).map((g) => ({ id: g.id, name: g.name, aktiv: g.is_active }));
}

// Spielt auf dem gewählten Gerät, sonst auf dem gerade aktiven, sonst auf dem einzigen.
export async function abspielen(ablage, s, wunsch, stelle) {
  const da = await geraete(ablage);
  const ziel = wunsch ? da.find((g) => g.id === wunsch.id) || da.find((g) => g.name === wunsch.name) : da.find((g) => g.aktiv) || (da.length === 1 ? da[0] : null);
  if (!ziel) {
    if (wunsch) throw new Error(`„${wunsch.name}“ ist gerade nicht erreichbar. Öffne dort Spotify oder wähle ein anderes Gerät.`);
    throw new Error(da.length ? 'Bitte ein Gerät wählen, auf dem Spotify spielen soll.' : 'Spotify ist auf keinem Gerät offen. Öffne Spotify dort, wo die Musik laufen soll.');
  }
  const adresse = await titelFinden(ablage, s);
  if (!adresse) throw new Error(`Spotify findet „${s.titel}“ nicht.`);
  try { await ruf(ablage, `/me/player/play?${new URLSearchParams({ device_id: ziel.id })}`, 'PUT', { uris: [adresse], ...(stelle && { position_ms: stelle }) }); }
  catch (e) { throw e.status === 403 ? new Error('Spotify lässt das Abspielen nicht zu. Das geht nur mit einem Premium-Konto.') : e; }
  await ruf(ablage, `/me/player/repeat?${new URLSearchParams({ state: 'off', device_id: ziel.id })}`, 'PUT').catch((e) => console.warn('Wiederholen aus:', e.message)); // sonst läuft dasselbe Lied endlos
  return ziel.name;
}

export async function abgleichen(ablage, name) {
  const songs = ablage.db.prepare(`SELECT s.id, schluessel, titel, interpret, spotify FROM song s JOIN stimme t ON t.song = s.id
    WHERE status = 'offen' GROUP BY s.id ORDER BY COUNT(*) DESC, s.angelegt LIMIT 100`).all();
  const adressen = [], fehlt = [];
  for (const s of songs) { const a = await titelFinden(ablage, s); if (a) adressen.push(a); else fehlt.push(s.titel); }
  const anlegen = async () => {
    const p = await ruf(ablage, '/me/playlists', 'POST', { name: `${name} – Wunschliste`, public: false, description: 'Rangliste der Musikwünsche' });
    ablage.merken('spotify', { ...ablage.lesen('spotify', {}), playlist: p.id, link: p.external_urls?.spotify });
  };
  const schreiben = () => ruf(ablage, `/playlists/${ablage.lesen('spotify', {}).playlist}/items`, 'PUT', { uris: adressen });
  if (!ablage.lesen('spotify', {}).playlist) await anlegen();
  try { await schreiben(); } catch (e) { if (e.status !== 404) throw e; await anlegen(); await schreiben(); }
  return { anzahl: adressen.length, fehlt, link: ablage.lesen('spotify', {}).link };
}
