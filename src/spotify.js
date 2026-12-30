// Spotify: Lieder auf einem Gerät des verbundenen Kontos abspielen und die Rangliste als private Playlist speichern.
// Jede Veranstaltung verbindet ihr eigenes Konto. Gäste brauchen keins.
import { randomBytes } from 'node:crypto';
import { schluessel as schluesselVon } from './musik.js';
const KONTO = process.env.SPOTIFY_KONTO || 'https://accounts.spotify.com';
const API = process.env.SPOTIFY_API || 'https://api.spotify.com/v1';
const ID = process.env.SPOTIFY_CLIENT_ID || '';
const GEHEIM = process.env.SPOTIFY_CLIENT_SECRET || '';
export const eingerichtet = Boolean(ID && GEHEIM);
const RECHTE = 'playlist-modify-private user-read-playback-state user-modify-playback-state';
const LISTEN = 'playlist-read-private playlist-read-collaborative';
const anfragen = new Map(), zugaenge = new Map(); // offene Anmeldungen nach geheimer Kennung, Zugänge nach Veranstaltung

export function anmelden(kennung, ort, rueckweg) { // ort: Adresse der Veranstaltung, dorthin geht es nach Spotify zurück
  for (const [z, a] of anfragen) if (a.bis < Date.now()) anfragen.delete(z);
  const zustand = randomBytes(16).toString('hex');
  anfragen.set(zustand, { kennung, ort, rueckweg, bis: Date.now() + 600000 });
  return { zustand, adresse: `${KONTO}/authorize?` + new URLSearchParams({ client_id: ID, response_type: 'code', redirect_uri: rueckweg, scope: `${RECHTE} ${LISTEN}`, state: zustand, show_dialog: 'true' }) }; // immer nachfragen, sonst nimmt Spotify auf einem fremden Laptop still das falsche Konto
}
export const anfrage = (zustand) => { const a = anfragen.get(zustand); return a && a.bis > Date.now() ? a : null; };

async function schluessel(felder) {
  const r = await fetch(`${KONTO}/api/token`, {
    method: 'POST', signal: AbortSignal.timeout(10000), body: new URLSearchParams(felder),
    headers: { authorization: 'Basic ' + Buffer.from(`${ID}:${GEHEIM}`).toString('base64') },
  });
  if (!r.ok) throw new Error(`Spotify hat die Anmeldung abgelehnt (${r.status}).`);
  return r.json();
}

// Die Nummer des Kontos zeigt, ob zwei Veranstaltungen dasselbe benutzen. 403: Das Konto steht nicht in der Liste der App bei Spotify.
async function nummer(wort) {
  const r = await fetch(`${API}/me`, { signal: AbortSignal.timeout(10000), headers: { authorization: `Bearer ${wort}` } });
  if (!r.ok) throw Object.assign(new Error(`Spotify antwortet mit Fehler ${r.status}.`), { status: r.status });
  return (await r.json()).id || '';
}
export const kontonummer = (ablage) => ablage.lesen('spotify', {}).konto || '';

export async function angemeldet(ablage, zustand, code) {
  const { rueckweg } = anfragen.get(zustand); anfragen.delete(zustand);
  const j = await schluessel({ grant_type: 'authorization_code', code, redirect_uri: rueckweg });
  const konto = await nummer(j.access_token).catch((e) => { if (e.status === 403) throw e; return ''; }), bisher = ablage.lesen('spotify', {});
  if (konto !== bisher.konto) { delete bisher.playlist; delete bisher.link; } // die Wunschliste liegt im alten Konto
  ablage.merken('spotify', { ...bisher, konto, refresh: j.refresh_token, rechte: j.scope || '' });
}

// Wer sich vor dem Abspielen-Knopf verbunden hat, dem fehlen Rechte: dann einmal neu verbinden.
const darf = (ablage, rechte) => { const k = ablage.lesen('spotify', {}); return Boolean(k.refresh) && rechte.split(' ').every((r) => (k.rechte || '').split(' ').includes(r)); };
export const verbunden = (ablage) => darf(ablage, RECHTE);
export const darfListen = (ablage) => darf(ablage, LISTEN);

export async function ruf(ablage, weg, methode = 'GET', daten) {
  if (!verbunden(ablage)) throw new Error('Bitte zuerst mit Spotify verbinden.');
  const konto = ablage.lesen('spotify', {});
  let zugang = zugaenge.get(ablage.kennung);
  if (zugang?.refresh !== konto.refresh || zugang.bis < Date.now()) {
    const j = await schluessel({ grant_type: 'refresh_token', refresh_token: konto.refresh });
    const nr = konto.konto || await nummer(j.access_token).catch(() => ''), refresh = j.refresh_token || konto.refresh; // Verbindungen von früher haben noch keine Nummer
    ablage.merken('spotify', { ...ablage.lesen('spotify', {}), refresh, ...(nr && { konto: nr }) });
    zugang = { refresh, wort: j.access_token, bis: Date.now() + ((j.expires_in || 3600) - 60) * 1000 };
    zugaenge.set(ablage.kennung, zugang);
  }
  const r = await fetch(API + weg, {
    method: methode, signal: AbortSignal.timeout(10000), body: daten && JSON.stringify(daten),
    headers: { authorization: `Bearer ${zugang.wort}`, 'content-type': 'application/json' },
  });
  if (r.status === 401) zugaenge.delete(ablage.kennung);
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

export async function laenge(ablage, s) {
  const adresse = await titelFinden(ablage, s);
  if (!adresse) throw new Error(`Spotify findet „${s.titel}“ nicht.`);
  return (await ruf(ablage, '/tracks/' + adresse.split(':').at(-1))).duration_ms || 0;
}

// Freie Suche für die DJ-Seite. Spotify gibt höchstens zehn Treffer her und zählt jeden Abruf, deshalb der Zwischenspeicher.
const gesucht = new Map(), treffer = new Map();
const kappen = (m, n) => { while (m.size > n) m.delete(m.keys().next().value); };
export const ausSuche = (uri) => treffer.get(uri);
export async function suchen(ablage, q) {
  const wort = q.toLowerCase();
  if (gesucht.has(wort)) return gesucht.get(wort);
  const j = await ruf(ablage, `/search?${new URLSearchParams({ type: 'track,artist', limit: '10', market: 'DE', q })}`);
  const lieder = (j.tracks?.items || []).filter((t) => t?.uri && t.artists?.length)
    .map((t) => ({ titel: t.name, interpret: t.artists[0].name, spotify: t.uri, cover: t.album?.images?.at(-2)?.url || t.album?.images?.[0]?.url || null }));
  for (const t of lieder) treffer.set(t.spotify, t);
  const ergebnis = { lieder, namen: (j.artists?.items || []).filter(Boolean).map((a) => a.name) };
  gesucht.set(wort, ergebnis); kappen(gesucht, 300); kappen(treffer, 5000);
  return ergebnis;
}

const ART = { computer: 'Computer', smartphone: 'Handy', tablet: 'Tablet', speaker: 'Lautsprecher', tv: 'Fernseher', avr: 'Verstärker', stb: 'Fernsehbox', audiodongle: 'Streaming-Stick', castaudio: 'Lautsprecher', castvideo: 'Fernseher', gameconsole: 'Spielkonsole', automobile: 'Auto' };
export async function geraete(ablage) {
  const { devices = [] } = await ruf(ablage, '/me/player/devices');
  return devices.filter((g) => g.id && !g.is_restricted).map((g) => ({ id: g.id, name: g.name, aktiv: g.is_active, art: ART[String(g.type || '').toLowerCase()] || '' }));
}

// Das zuletzt benutzte Gerät: Nach einer Stille meldet Spotify oft keins mehr als aktiv, die Musik soll trotzdem dort weitergehen.
export const geraetMerken = (ablage, g) => { const alt = ablage.lesen('letztesgeraet', null); if (g?.id && (alt?.id !== g.id || alt.name !== g.name)) ablage.merken('letztesgeraet', { id: g.id, name: g.name }); };
const dabei = (da, g) => g && (da.find((x) => x.id === g.id) || da.find((x) => x.name === g.name));
export const erreichbar = async (ablage, wunsch) => Boolean(dabei(await geraete(ablage), wunsch || ablage.lesen('letztesgeraet', null)));

// Spielt auf dem gewählten Gerät, sonst auf dem gerade aktiven, dem zuletzt benutzten oder dem einzigen. Die Geräte im Fehler zeigt die DJ-Seite zum Antippen.
export async function abspielen(ablage, s, wunsch, stelle, zurueck) { // zurueck: aktiv ist gerade ein Gerät, auf dem jemand etwas anderes hört
  const da = await geraete(ablage), letztes = dabei(da, ablage.lesen('letztesgeraet', null));
  const ziel = wunsch ? dabei(da, wunsch) : (zurueck && letztes) || da.find((g) => g.aktiv) || letztes || (da.length === 1 ? da[0] : null);
  if (!ziel) {
    const fehler = (text) => Object.assign(new Error(text), { geraete: da });
    if (wunsch) throw fehler(`„${wunsch.name}“ ist gerade nicht erreichbar. Öffne dort Spotify oder wähle ein anderes Gerät.`);
    throw fehler(da.length ? 'Bitte ein Gerät wählen, auf dem Spotify spielen soll.' : 'Spotify ist auf keinem Gerät offen. Öffne Spotify dort, wo die Musik laufen soll.');
  }
  const adresse = await titelFinden(ablage, s);
  if (!adresse) throw new Error(`Spotify findet „${s.titel}“ nicht.`);
  try { await ruf(ablage, `/me/player/play?${new URLSearchParams({ device_id: ziel.id })}`, 'PUT', { uris: [adresse], ...(stelle && { position_ms: stelle }) }); }
  catch (e) { throw e.status === 403 ? new Error('Spotify lässt das Abspielen nicht zu. Das geht nur mit einem Premium-Konto.') : e; }
  await ruf(ablage, `/me/player/repeat?${new URLSearchParams({ state: 'off', device_id: ziel.id })}`, 'PUT').catch((e) => console.warn('Wiederholen aus:', e.message)); // sonst läuft dasselbe Lied endlos
  geraetMerken(ablage, ziel);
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
