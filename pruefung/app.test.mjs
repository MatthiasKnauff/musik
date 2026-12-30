// Spielt die App gegen nachgestellte Dienste (Deezer, Apple, Spotify) durch.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let deezerAus = false, appleRufe = 0; const spotifyRufe = []; let geraete = [], spielt = {}; const schlange = [], lautstaerken = [];
const katalog = [['September', 'Earth, Wind & Fire'], ['Waterloo', 'ABBA'], ['Fernando', 'ABBA']].map(([name, wer]) => ({ uri: 'spotify:track:' + name, name, artists: [{ name: wer }], duration_ms: 200000 }));
const dienste = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); let k = ''; for await (const t of req) k += t;
  const j = (o, s = 200) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (u.pathname === '/search/track') {
    if (deezerAus) return j({ error: { code: 4, message: 'Quota' } });
    const alle = [{ id: 1, title: 'September', artist: { name: 'Earth, Wind & Fire' }, album: { cover_medium: 'https://cdn-images.dzcdn.net/a.jpg' } }, { id: 2, title: 'September - Remastered', artist: { name: 'Earth, Wind & Fire' }, album: {} }, { id: 3, title: 'Dancing Queen', artist: { name: 'ABBA' }, album: { cover_medium: 'https://cdn-images.dzcdn.net/b.jpg' } }];
    const q = u.searchParams.get('q').toLowerCase();
    return j({ data: alle.filter((t) => q.includes(t.title.slice(0, 5).toLowerCase())) });
  }
  if (u.pathname === '/playlist/42') return j({ title: 'Deezer-Hits' });
  if (u.pathname === '/playlist/42/tracks') { const ab = Number(u.searchParams.get('index')); return j({ next: ab ? undefined : 'x', data: Array.from({ length: ab ? 20 : 100 }, (_, i) => ({ id: 1000 + ab + i, title: `Hit ${ab + i}`, artist: { name: 'Star' }, album: { cover_medium: 'https://cdn-images.dzcdn.net/h.jpg' } })) }); }
  if (u.pathname === '/track/1' || u.pathname === '/track/3') return j({ id: 1, preview: `https://cdnt-preview.dzcdn.net/${u.pathname.slice(7)}.mp3` });
  if (u.pathname.startsWith('/track/')) return j({ id: 2, preview: '' });
  if (u.pathname === '/user/9/playlists') return j({ data: [{ id: 42, title: 'Deezer-Hits', nb_tracks: 120, picture_medium: 'https://cdn-images.dzcdn.net/p.jpg' }] });
  if (u.pathname.startsWith('/playlist/')) return j({ error: { code: 800, message: 'no data' } });
  if (u.pathname === '/search' && u.searchParams.has('term')) { appleRufe++; return j({ results: [{ trackName: 'Apfellied', artistName: 'Apple', artworkUrl100: 'https://is1-ssl.mzstatic.com/a.jpg', previewUrl: 'https://audio-ssl.itunes.apple.com/a.m4a', trackViewUrl: 'https://music.apple.com/de/album/1?i=2' }, { trackName: 'Dancing Queen', artistName: 'ABBA', previewUrl: 'https://audio-ssl.itunes.apple.com/dq.m4a', trackViewUrl: 'https://music.apple.com/de/album/3?i=4' }, { trackName: 'Boeses', artistName: 'Apple', previewUrl: 'https://fremd.example/a.m4a' }] }); }
  spotifyRufe.push([req.method, u.pathname, k]);
  if (u.pathname === '/api/token') return j({ access_token: 'z', refresh_token: 'r', expires_in: 3600, scope: 'playlist-modify-private user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative' });
  if (u.pathname === '/me/playlists' && req.method === 'GET') return j({ items: [{ id: 'spotifyliste1', name: 'Meine Party', items: { total: 2 }, images: [{ url: 'https://mosaic.scdn.co/640/a' }, { url: 'https://mosaic.scdn.co/300/a' }, { url: 'https://mosaic.scdn.co/60/a' }] }], next: null });
  if (u.pathname === '/playlists/spotifyliste1') return j({ name: 'Meine Party' });
  if (u.pathname === '/playlists/spotifyliste1/items') return j({ next: null, items: [{ item: { type: 'track', name: 'Spotifylied', uri: 'spotify:track:77', artists: [{ name: 'Band' }], album: { images: [{ url: 'https://i.scdn.co/image/a' }] } } }, { item: null }, { item: { type: 'track', is_local: true, name: 'x', artists: [{ name: 'y' }] } }] });
  if (u.pathname === '/me/player/devices') return j({ devices: geraete });
  if (u.pathname === '/me/player/play') { spotifyRufe.at(-1)[1] += u.search; res.writeHead(204); return res.end(); }
  if (u.pathname === '/search' && u.searchParams.get('type') === 'track,artist') return j({ artists: { items: [{ name: 'ABBA' }] }, tracks: { items: katalog.filter((t) => (t.name + t.artists[0].name).toLowerCase().includes(u.searchParams.get('q').toLowerCase())) } });
  if (u.pathname === '/search') { const q = u.searchParams.get('q'); return j({ tracks: { items: [{ uri: 'spotify:track:falsch', name: 'Karaoke Hits', artists: [{ name: 'Andere' }] }, ...katalog.filter((t) => q.includes(t.name)).map((t) => ({ ...t, name: t.name + ' - Remastered 2011' }))] } }); }
  if (u.pathname.startsWith('/tracks/')) return j({ duration_ms: 200000 });
  if (u.pathname === '/me/player') return j(spielt);
  if (u.pathname === '/me/player/seek') { spielt = { ...spielt, progress_ms: Number(u.searchParams.get('position_ms')) }; res.writeHead(204); return res.end(); }
  if (u.pathname === '/me/player/queue') { schlange.push(u.searchParams.get('uri')); res.writeHead(204); return res.end(); }
  if (u.pathname === '/me/player/pause') { spielt = { ...spielt, is_playing: false }; res.writeHead(204); return res.end(); }
  if (u.pathname === '/me/player/volume') { lautstaerken.push(Number(u.searchParams.get('volume_percent'))); spielt.device.volume_percent = lautstaerken.at(-1); res.writeHead(204); return res.end(); }
  if (u.pathname === '/me/player/next') { schlange.shift(); res.writeHead(204); return res.end(); }
  if (u.pathname === '/me/player/repeat') { spotifyRufe.pop(); res.writeHead(204); return res.end(); }
  if (u.pathname === '/me/playlists') return j({ id: 'liste', external_urls: { spotify: 'https://open.spotify.com/playlist/liste' } }, 201);
  if (u.pathname === '/playlists/liste/items') return j({ snapshot_id: 'x' });
  j({}, 404);
});
await new Promise((r) => dienste.listen(0, r));
const basis = `http://127.0.0.1:${dienste.address().port}`;
Object.assign(process.env, { SCHONFRIST: '600', AUTOMATIK_TAKT: '20', AUTOMATIK_ANLAUF: '40', BLENDE: '60', PORT: '0', DATEN: mkdtempSync(join(tmpdir(), 'silvester-')), ADMIN_KENNWORT: 'geheim', DEEZER_API: basis, APPLE_API: basis, SPOTIFY_KONTO: basis, SPOTIFY_API: basis, SPOTIFY_CLIENT_ID: 'a', SPOTIFY_CLIENT_SECRET: 'b' });
const { server } = await import('../src/server.js');
if (!server.listening) await new Promise((r) => server.once('listening', r));
const app = `http://127.0.0.1:${server.address().port}`;
after(() => { server.close(); server.closeAllConnections(); dienste.close(); dienste.closeAllConnections(); });

const WO = '/party'; // alles hier spielt in einer Veranstaltung
function handy() {
  let keks = '';
  return async (weg, daten, typ = 'application/json') => {
    const r = await fetch(app + WO + weg, { redirect: 'manual', headers: { cookie: keks, ...(daten !== undefined && { 'content-type': typ }) }, ...(daten !== undefined && { method: 'POST', body: Buffer.isBuffer(daten) ? daten : JSON.stringify(daten) }) });
    for (const k of r.headers.getSetCookie()) keks = [...keks.split('; ').filter((x) => x && x.split('=')[0] !== k.split('=')[0]), k.split(';')[0]].join('; ');
    const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
    return { status: r.status, j, ort: r.headers.get('location') };
  };
}
const a = handy(), b = handy(), admin = handy();
{ // die App startet leer
  const r = await fetch(app + '/api/admin/anmelden', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ seite: 'admin', kennwort: 'geheim' }) });
  const neu = await fetch(app + '/api/veranstaltungen/neu', { method: 'POST', headers: { 'content-type': 'application/json', cookie: r.headers.getSetCookie()[0].split(';')[0] }, body: JSON.stringify({ name: 'Party', datum: '2026-12-31', kennung: 'party', mail: 'dj@beispiel.de', mail2: 'dj@beispiel.de', passwort: 'geheim123' }) });
  assert.equal(neu.status, 200);
}
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300)]);

test('Seiten, Vorschläge und Suche', async () => {
  for (const w of ['/', '/wand', '/dj', '/gast.js', '/wand.js', '/admin.js', '/stil.css', '/qr.svg']) assert.equal((await a(w)).status, 200, w);
  assert.ok((await a('/api/suche?q=')).j.treffer.length > 15);
  const { treffer } = (await a('/api/suche?q=september')).j;
  assert.equal(treffer.length, 1); // dasselbe Lied aus Vorschlägen und Deezer erscheint nur einmal
  assert.equal((await a('/api/suche?q=dancing')).j.treffer[0].titel, 'Dancing Queen');
  assert.equal((await a('/api/suche?q=danc')).j.woerter[0], 'Dancing Queen'); // Titel
  assert.ok((await a('/api/suche?q=abb')).j.woerter.includes('ABBA')); // Interpret
  assert.equal((await a('/../src/server.js')).status, 404);
});
test('20-mal drücken bleibt eine Stimme, zwei Handys sind zwei', async () => {
  await b('/');
  for (let i = 0; i < 20; i++) assert.equal((await a('/api/wunsch', { titel: 'x', interpret: 'y', deezer: '1' })).status, 200);
  await b('/api/wunsch', { titel: 'september (Live)', interpret: 'Earth, Wind and Fire'.replace('and', '&') });
  await a('/api/wunsch', { titel: 'Dancing Queen', interpret: 'ABBA' });
  await new Promise((r) => setTimeout(r, 100));
  const { songs } = (await a('/api/stand')).j;
  assert.deepEqual(songs.map((s) => [s.titel, s.stimmen, s.meine]), [['September', 2, true], ['Dancing Queen', 1, true]]);
  assert.match(songs[1].cover, /b\.jpg/); // Cover wurde nachgeschlagen
  await a('/api/stimme', { id: songs[1].id, an: false });
  assert.equal((await a('/api/stand')).j.version, 'Entwicklung');
  assert.equal((await a('/api/stand')).j.songs.length, 1);
  assert.equal((await handy()('/api/wunsch', { titel: 'q', interpret: 'w' })).status, 403);
  assert.equal((await a('/api/wunsch', { titel: '!!', interpret: '' })).status, 400);
});
test('Deezer fällt aus: Apple springt ein', async () => {
  deezerAus = true;
  assert.equal((await a('/api/suche?q=apfel')).j.treffer[0].titel, 'Apfellied');
  deezerAus = false;
});
test('Admin: nur mit Kennwort, steuert Wand und Lieder', async () => {
  assert.equal((await admin('/api/admin/stand')).status, 401);
  assert.equal((await admin('/api/admin/einstellung', { modus: 'liste' })).status, 401);
  assert.equal((await admin('/api/admin/anmelden', { kennwort: 'falsch' })).status, 401);
  assert.equal((await admin('/api/admin/anmelden', { kennwort: 'geheim' })).status, 200);
  await admin('/api/admin/einstellung', { modus: 'liste', takt: 60 });
  assert.equal((await admin('/api/admin/einstellung', { modus: 'quatsch' })).status, 400);
  assert.equal((await admin('/api/admin/einstellung', { __proto__x: 1 })).status, 400);
  const w = (await a('/api/wand')).j; assert.equal(w.modus, 'liste'); assert.equal(w.takt, 60);
  const l = (await admin('/api/admin/stand')).j.songs[0]; assert.equal(l.link, 'https://www.deezer.com/track/1');
  await admin('/api/admin/song', { id: l.id, aktion: 'spielen' });
  assert.equal((await a('/api/wand')).j.laeuft.titel, 'September');
  assert.equal((await a('/api/wunsch', { titel: 'September', interpret: 'Earth, Wind & Fire' })).status, 409);
  await admin('/api/admin/song', { id: l.id, aktion: 'zurueck' });
  assert.equal((await a('/api/stand')).j.songs[0].stimmen, 2);
});
test('Fotos: sofort sichtbar, ausblenden, Freigabe, nur Bilder', async () => {
  const { j } = await a('/api/foto?name=Lena&text=' + encodeURIComponent('<b>Hallo</b>'), JPEG, 'image/jpeg');
  assert.equal((await b('/api/wand')).j.fotos[0].id, j.id);
  assert.equal((await b(`/fotos/${j.id}.jpg`)).status, 200);
  await admin('/api/admin/foto', { id: j.id, aktion: 'ausblenden' });
  assert.equal((await b('/api/wand')).j.fotos.length, 0);
  assert.equal((await b(`/fotos/${j.id}.jpg`)).status, 404);
  assert.equal((await a('/api/foto', Buffer.from('<script>'.repeat(50)), 'image/jpeg')).status, 415);
  assert.equal((await a('/api/foto', Buffer.alloc(9 * 1024 * 1024, 255), 'image/jpeg').catch(() => ({ status: 413 }))).status, 413);
  await admin('/api/admin/einstellung', { freigabe: true });
  assert.equal((await a('/api/foto', JPEG, 'image/jpeg')).j.wartet, true);
  assert.equal((await b('/api/wand')).j.fotos.length, 0);
  await admin('/api/admin/einstellung', { fotos: false, freigabe: false });
  assert.equal((await a('/api/foto', JPEG, 'image/jpeg')).status, 403);
});
test('Partykamera: wer nur /kamera öffnet, kann sofort Fotos schicken', async () => {
  await admin('/api/admin/einstellung', { fotos: true });
  const c = handy();
  assert.equal((await c('/kamera')).status, 200);
  const { status, j } = await c('/api/foto?name=Mia', JPEG, 'image/jpeg');
  assert.equal(status, 200); assert.equal((await b('/api/wand')).j.fotos[0].id, j.id);
  assert.notEqual((await b('/qr-kamera.svg')).j, (await b('/qr.svg')).j);
  await admin('/api/admin/foto', { id: j.id, aktion: 'loeschen' });
  await admin('/api/admin/einstellung', { fotos: false });
});
test('Spotify: verbinden und Rangliste schreiben', async () => {
  assert.equal((await a('/api/spotify/verbinden')).status, 401);
  const zu = new URL((await admin('/api/spotify/verbinden')).ort);
  assert.equal(zu.searchParams.get('redirect_uri'), app + '/api/spotify/zurueck');
  assert.equal((await admin('/api/spotify/zurueck?code=c&state=' + zu.searchParams.get('state'))).ort, app + '/party/dj');
  const r = await admin('/api/admin/spotify', {});
  assert.equal(r.j.anzahl, 1);
  assert.equal(spotifyRufe.at(-1)[1], '/playlists/liste/items'); assert.match(spotifyRufe.at(-1)[2], /spotify:track/);
});
test('Spotify: Lied auf einem Gerät abspielen', async () => {
  const lied = async () => (await a('/api/stand')).j;
  const { id } = (await lied()).songs[0];
  assert.equal((await a('/api/admin/abspielen', { id })).status, 401);
  assert.match((await admin('/api/admin/abspielen', { id })).j.fehler, /keinem Gerät/);
  assert.equal((await lied()).laeuft, null); // ohne Ton bleibt das Lied auf der Liste
  geraete = [{ id: 'l', name: 'Laptop', is_active: false }, { id: 'h', name: 'Handy', is_active: false }, { id: 'x', name: 'Gesperrt', is_restricted: true, is_active: true }];
  assert.deepEqual((await admin('/api/spotify/geraete')).j.geraete.map((g) => g.name), ['Laptop', 'Handy']);
  const ohne = (await admin('/api/admin/abspielen', { id })).j; assert.match(ohne.fehler, /Gerät wählen/); assert.deepEqual(ohne.geraete.map((g) => [g.id, g.name]), [['l', 'Laptop'], ['h', 'Handy']]); // zum Antippen
  assert.equal((await admin('/api/admin/einstellung', { dienst: 'spotify', geraet: { id: 'alt', name: 'Laptop' } })).status, 200);
  assert.equal((await admin('/api/admin/abspielen', { id })).j.geraet, 'Laptop'); // Kennung hat gewechselt, Name passt
  assert.equal(spotifyRufe.at(-1)[1], '/me/player/play?device_id=l'); assert.match(spotifyRufe.at(-1)[2], /"uris":\["spotify:track/);
  assert.equal((await lied()).laeuft.id, id);
  await admin('/api/admin/song', { id, aktion: 'zurueck' });
  await admin('/api/admin/einstellung', { geraet: { id: 'weg', name: 'Box' } });
  assert.match((await admin('/api/admin/abspielen', { id })).j.fehler, /nicht erreichbar/);
  await admin('/api/admin/einstellung', { geraet: null }); assert.equal((await admin('/api/admin/abspielen', { id })).j.geraet, 'Laptop'); // keins aktiv: das zuletzt benutzte
  await admin('/api/admin/song', { id, aktion: 'zurueck' }); await admin('/api/admin/einstellung', { geraet: { id: 'weg', name: 'Box' } });
});
test('Spotify: Das Gerät verschwindet am Liedende, danach geht es dort von selbst weiter', async () => {
  const st = async () => (await admin('/api/admin/stand')).j, warte = async (was, f) => { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 20)); } assert.fail(was); };
  const alt = geraete, laptop = { id: 'l', name: 'Laptop' }, gestartet = () => spotifyRufe.filter((r) => r[1].startsWith('/me/player/play')).length;
  await admin('/api/admin/playlist', { text: 'ABBA - Waterloo\nABBA - Fernando' }); await admin('/api/admin/einstellung', { geraet: null, blenden: false, automatik: false });
  spielt = {}; geraete = [{ ...laptop, is_active: true }]; const w = (await st()).playlist.find((l) => l.titel === 'Waterloo'); await admin('/api/admin/abspielen', { id: w.id });
  spielt = { is_playing: true, progress_ms: 199700, item: { ...katalog[1], duration_ms: 200000 }, device: laptop };
  await warte('Stelle', async () => (await st()).verlauf?.stelle >= 199700); assert.equal((await st()).steht, false);
  geraete = [{ id: 'h', name: 'Handy' }, { id: 't', name: 'Tablet' }]; spielt = {}; await admin('/api/admin/einstellung', { automatik: true });
  await warte('Musik steht', async () => (await st()).steht); const n = gestartet(); assert.equal((await st()).pausiert, true);
  await new Promise((r) => setTimeout(r, 500)); assert.equal(gestartet(), n); assert.equal((await st()).laeuft.titel, 'Waterloo'); // nicht auf einem fremden Gerät
  assert.deepEqual((await admin('/api/admin/steuern', { aktion: 'start' })).j.geraete.map((g) => g.name), ['Handy', 'Tablet']);
  geraete = [{ id: 'h', name: 'Handy' }, laptop];
  await warte('geht weiter', async () => (await st()).laeuft?.titel === 'Fernando'); assert.match(spotifyRufe.filter((r) => r[1].startsWith('/me/player/play')).at(-1)[1], /device_id=l/); assert.equal((await st()).steht, false);
  geraete = alt; await admin('/api/admin/einstellung', { dienst: 'deezer' });
  for (const l of [(await st()).laeuft, ...(await st()).playlist, ...(await st()).vorbei]) if (l && ['Waterloo', 'Fernando'].includes(l.titel)) await admin('/api/admin/song', { id: l.id, aktion: 'entfernen' });
  for (const p of (await st()).playlists) await admin('/api/admin/playlistweg', { id: p.id });
  await admin('/api/admin/einstellung', { dienst: 'spotify', geraet: { id: 'weg', name: 'Box' }, blenden: true });
});
test('Playlists: Link, Konto, Textliste, Vorschläge für Gäste', async () => {
  const lade = (d) => admin('/api/admin/playlist', d);
  assert.equal((await a('/api/admin/playlist', { text: 'https://www.deezer.com/de/playlist/42' })).status, 401);
  assert.equal((await lade({ text: 'Hör mal: https://www.deezer.com/de/playlist/42?utm=1' })).j.anzahl, 120);
  await lade({ text: 'https://www.deezer.com/playlist/42' }); // nochmal laden verdoppelt nichts
  assert.equal((await admin('/api/admin/stand')).j.playlists.length, 1);
  assert.match((await lade({ text: 'https://www.deezer.com/playlist/43' })).j.fehler, /öffentlich/);
  for (const t of ['https://example.org/playlist/1', 'https://127.0.0.1/x', 'nur Text']) assert.equal((await lade({ text: t })).status, 502, t);
  const spotifyKonto = (await admin('/api/admin/konto?dienst=spotify')).j.playlists;
  assert.deepEqual(spotifyKonto, [{ kennung: 'spotifyliste1', name: 'Meine Party', anzahl: 2, cover: 'https://mosaic.scdn.co/300/a' }]);
  assert.equal((await lade({ dienst: 'spotify', kennung: 'spotifyliste1' })).j.anzahl, 1);
  assert.equal((await admin('/api/admin/deezerprofil', { link: 'https://www.deezer.com/de/profile/9' })).status, 200);
  assert.equal((await admin('/api/admin/konto?dienst=deezer')).j.playlists[0].cover, 'https://cdn-images.dzcdn.net/p.jpg');
  assert.equal((await lade({ text: '1. ABBA - Waterloo\nNena – Irgendwie, irgendwo, irgendwann' })).j.anzahl, 2);
  const v = (await b('/api/suche?q=')).j.treffer; assert.equal(v[0].titel, 'Hit 0'); assert.ok(v.some((t) => t.titel === 'Spotifylied'));
  assert.equal((await b('/api/suche?q=spotifyl')).j.treffer[0].titel, 'Spotifylied');
  await b('/api/wunsch', { titel: 'Spotifylied', interpret: 'Band' });
  assert.match((await b('/api/stand')).j.songs.find((s) => s.titel === 'Spotifylied').cover, /scdn/);
  await admin('/api/admin/einstellung', { geraet: null }); geraete = [{ id: 'l', name: 'Laptop', is_active: true }];
  const p = (await admin('/api/admin/stand')).j.playlists.find((x) => x.dienst === 'spotify'); assert.equal(p.kennung, 'spotifyliste1'); assert.match(p.cover, /scdn/); // daran erkennt die Seite, was geladen ist
  const reihe = async () => (await admin('/api/admin/stand')).j.playlist;
  assert.equal((await reihe()).length, 123); assert.equal((await reihe())[120].titel, 'Spotifylied');
  assert.equal((await admin('/api/admin/abspielen', { id: (await reihe())[120].id })).j.geraet, 'Laptop');
  assert.match(spotifyRufe.filter((r) => r[1].startsWith('/me/player/play')).at(-1)[2], /spotify:track:77/); // die Automatik fragt nebenher den Stand ab
  await admin('/api/admin/playlistweg', { id: p.id });
  assert.equal((await admin('/api/admin/stand')).j.playlists.length, 2);
});
test('Spotify spielt nur die Liste: richtiger Titel, automatisch weiter, nichts Fremdes', async () => {
  const warte = async (was, f) => { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 20)); } assert.fail(was); };
  const laeuft = async () => (await a('/api/stand')).j.laeuft?.titel;
  const zuletzt = () => spotifyRufe.filter((r) => r[1].startsWith('/me/player/play')).at(-1)[2];
  await admin('/api/admin/leeren', {});
  for (const p of (await admin('/api/admin/stand')).j.playlists) await admin('/api/admin/playlistweg', { id: p.id });
  for (const h of [a, b]) await h('/api/wunsch', { titel: 'September', interpret: 'Earth, Wind & Fire' });
  await a('/api/wunsch', { titel: 'Gibt es nicht', interpret: 'Niemand' });
  await a('/api/wunsch', { titel: 'Waterloo', interpret: 'ABBA' });
  await a('/api/wunsch', { titel: 'Fernando', interpret: 'ABBA' });
  const songs = (await admin('/api/admin/stand')).j.songs;
  assert.match((await admin('/api/admin/abspielen', { id: songs[1].id })).j.fehler, /findet „Gibt es nicht“ nicht/); // kein falsches Lied
  assert.equal((await admin('/api/admin/stand')).j.songs[1].fehlt, true);
  spielt = { is_playing: true, progress_ms: 1000, item: katalog[0] };
  await admin('/api/admin/abspielen', { id: songs[0].id });
  assert.match(zuletzt(), /spotify:track:September/);
  await new Promise((r) => setTimeout(r, 150)); assert.equal(schlange.length, 0);
  spielt = { ...spielt, progress_ms: 190000 };
  await warte('Warteschlange', () => schlange.length === 1); assert.equal(schlange[0], 'spotify:track:Waterloo'); // das unauffindbare wird übersprungen
  spielt = { is_playing: true, progress_ms: 500, item: katalog[1] };
  await warte('nächstes Lied', async () => await laeuft() === 'Waterloo'); assert.equal(schlange.length, 1);
  const fremd = { uri: 'spotify:track:empfehlung', name: 'Irgendwas', artists: [{ name: 'Fremd' }], duration_ms: 200000 }, starts = () => spotifyRufe.filter((r) => r[1].startsWith('/me/player/play')).length, steht = async () => (await admin('/api/admin/stand')).j.steht;
  spielt = { is_playing: true, progress_ms: 60000, item: katalog[1], device: { id: 'l', name: 'Laptop' } }; await warte('Waterloo läuft', async () => (await admin('/api/admin/stand')).j.verlauf?.stelle >= 60000); const vorher = starts();
  spielt = { is_playing: true, progress_ms: 3000, item: fremd, device: { id: 'h', name: 'Handy' } }; // jemand hört am Handy selbst etwas: loslassen
  await warte('losgelassen', async () => await steht() === 'andere'); await new Promise((r) => setTimeout(r, 300)); assert.equal(starts(), vorher); assert.equal(await laeuft(), 'Waterloo');
  spielt = { ...spielt, is_playing: false }; await new Promise((r) => setTimeout(r, 200)); spielt = {}; await new Promise((r) => setTimeout(r, 200)); assert.equal(starts(), vorher); assert.equal(await steht(), 'andere'); // auch wenn dort Pause ist
  geraete = [{ id: 'h', name: 'Handy', is_active: true }, { id: 'l', name: 'Laptop' }]; await admin('/api/admin/einstellung', { geraet: null });
  await admin('/api/admin/steuern', { aktion: 'start' }); assert.match(zuletzt(), /Waterloo.*"position_ms":\d{5}/); assert.match(spotifyRufe.filter((r) => r[1].startsWith('/me/player/play')).at(-1)[1], /device_id=l/); // „Party fortsetzen“: dort, wo die Party lief, nicht am Handy
  const amEnde = { is_playing: true, progress_ms: katalog[1].duration_ms - 300, item: katalog[1], device: { id: 'l', name: 'Laptop' } };
  spielt = amEnde; schlange.length = 0; await warte('steht bereit', () => schlange.length === 1); assert.equal(await steht(), false);
  spielt = { is_playing: true, progress_ms: 100, item: fremd, device: { id: 'l', name: 'Laptop' } }; // Spotifys eigener Vorschlag am Liedende
  await warte('Vorschlag ersetzen', async () => await laeuft() === 'Fernando'); assert.match(zuletzt(), /Fernando/);
  spielt = { is_playing: false, progress_ms: 60000, item: katalog[2] };
  const n = spotifyRufe.filter((r) => r[1].startsWith('/me/player/play')).length;
  await new Promise((r) => setTimeout(r, 200)); assert.equal(spotifyRufe.filter((r) => r[1].startsWith('/me/player/play')).length, n); // Pause bleibt Pause
  await admin('/api/admin/einstellung', { automatik: false });
  spielt = { is_playing: true, progress_ms: 3000, item: katalog[0] }; // in Spotify selbst gewechselt: Beamer und DJ-Seite ziehen nach, ohne einzugreifen
  await warte('Anzeige folgt Spotify', async () => await laeuft() === 'September');
  spielt = { is_playing: true, progress_ms: 3000, item: { uri: 'spotify:track:x', name: 'Irgendwas', artists: [{ name: 'Fremd' }], duration_ms: 200000 } };
  await new Promise((r) => setTimeout(r, 150)); assert.equal(await laeuft(), 'September');
  assert.equal(spotifyRufe.filter((r) => r[1].startsWith('/me/player/play')).length, n);
});
test('DJ: Start, Pause, Vor und Zurück', async () => {
  const st = async () => (await admin('/api/admin/stand')).j, tu = (aktion) => admin('/api/admin/steuern', { aktion });
  const warte = async (was, f) => { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 20)); } assert.fail(was); };
  const gestartet = () => spotifyRufe.filter((r) => r[1].startsWith('/me/player/play')).at(-1)[2];
  const jetzt = async () => { const s = await st(); return [s.laeuft?.titel, s.playlist.map((l) => l.titel).join(',')]; };
  assert.equal((await a('/api/admin/steuern', { aktion: 'pause' })).status, 401);
  assert.equal((await tu('pruefen')).status, 400);
  await admin('/api/admin/leeren', {});
  const alt = (await st()).laeuft; if (alt) await admin('/api/admin/song', { id: alt.id, aktion: 'entfernen' });
  for (const g of (await st()).gespielt) await admin('/api/admin/song', { id: g.id, aktion: 'entfernen' });
  for (const l of (await st()).playlist) await admin('/api/admin/song', { id: l.id, aktion: 'entfernen' });
  assert.equal((await tu('zurueck')).status, 409); assert.equal((await tu('vor')).status, 409);
  await admin('/api/admin/playlist', { text: 'ABBA - Waterloo\nABBA - Fernando' });
  await a('/api/wunsch', { titel: 'September', interpret: 'Earth, Wind & Fire' });

  spielt = { is_playing: true, progress_ms: 50000, item: katalog[1], device: { id: 'l', name: 'Laptop' } };
  assert.equal((await tu('start')).status, 200); assert.deepEqual(await jetzt(), ['Waterloo', 'Fernando']); // Start ohne Lied beginnt die Playlist
  assert.equal((await tu('pause')).status, 200); assert.equal(spielt.is_playing, false); assert.equal((await st()).pausiert, true);
  spielt = { ...spielt, progress_ms: 0 };
  await new Promise((r) => setTimeout(r, 150)); assert.deepEqual(await jetzt(), ['Waterloo', 'Fernando']); // von Hand angehalten bleibt angehalten
  await tu('start'); assert.equal(gestartet(), ''); assert.equal((await st()).pausiert, false); // spielt weiter, statt neu zu beginnen
  spielt = { ...spielt, is_playing: true, progress_ms: 50000 }; await tu('pause'); spielt = {};
  await tu('start'); assert.match(gestartet(), /Waterloo.*"position_ms":50000/); // Spotify war zwischendurch zu

  spielt = { is_playing: true, progress_ms: 100, item: katalog[2] };
  await tu('vor'); assert.deepEqual(await jetzt(), ['Fernando', '']);
  spielt = { is_playing: true, progress_ms: 100, item: katalog[0] };
  await tu('vor'); assert.deepEqual(await jetzt(), ['September', '']); // Playlist leer: die Wünsche
  assert.match((await tu('vor')).j.fehler, /kein Lied mehr/); assert.deepEqual(await jetzt(), ['September', '']); // am Ende läuft das Lied weiter
  spielt = { is_playing: true, progress_ms: 100, item: katalog[2] };
  await tu('zurueck'); assert.deepEqual(await jetzt(), ['Fernando', 'September']); assert.match(gestartet(), /Fernando/);
  spielt = { is_playing: true, progress_ms: 100, item: katalog[1] };
  await tu('zurueck'); assert.deepEqual(await jetzt(), ['Waterloo', 'Fernando,September']);
  await tu('zurueck'); assert.deepEqual(await jetzt(), ['Waterloo', 'Fernando,September']); // davor lief nichts: von vorn

  await admin('/api/admin/einstellung', { automatik: true }); schlange.length = 0;
  spielt = { is_playing: true, progress_ms: 190000, item: katalog[1] };
  await warte('Warteschlange', () => schlange.length === 1);
  await tu('vor'); assert.equal(schlange.length, 0); assert.match(gestartet(), /Fernando/); // das eingereihte Lied läuft nicht doppelt

  // Frisch auf Position 1 geschoben und das laufende Lied endet gleich: es kommt erst das andere dran
  schlange.length = 0; const oben = (await st()).playlist[0], unten = (await st()).vorbei.find((l) => l.titel === 'Waterloo'); assert.equal(oben.titel, 'September');
  spielt = { is_playing: true, progress_ms: 100, item: katalog[2] }; await new Promise((r) => setTimeout(r, 100));
  await admin('/api/admin/song', { id: unten.id, aktion: 'hoch', position: 1 }); assert.equal((await st()).playlist[0].id, unten.id);
  spielt = { ...spielt, progress_ms: 190000 };
  await warte('Warteschlange', () => schlange.length === 1); assert.equal(schlange[0], 'spotify:track:' + oben.titel);
  const lied = { is_playing: true, progress_ms: 100, item: katalog.find((k) => k.name === unten.titel) }; spielt = lied;
  await tu('vor'); assert.equal((await st()).laeuft.id, unten.id); spielt = lied; // von Hand geht es sofort
  await admin('/api/admin/song', { id: oben.id, aktion: 'hoch', position: 1 }); schlange.length = 0;
  await new Promise((r) => setTimeout(r, 700)); spielt = { ...lied, progress_ms: 190000 };
  await warte('nach der Frist', () => schlange.length === 1); assert.equal(schlange[0], 'spotify:track:' + oben.titel);
  spielt = { is_playing: true, progress_ms: 100, item: katalog[2] };
  await admin('/api/admin/abspielen', { id: (await st()).vorbei.find((l) => l.titel === 'Fernando').id });
  await admin('/api/admin/einstellung', { automatik: false });
  spielt = { is_playing: false, progress_ms: 60000, item: katalog[2] };
  await warte('Pause direkt in Spotify', async () => (await st()).pausiert);
  await admin('/api/admin/song', { id: (await st()).laeuft.id, aktion: 'entfernen' });
  for (const l of (await st()).playlist) await admin('/api/admin/song', { id: l.id, aktion: 'entfernen' });
  for (const p of (await st()).playlists) await admin('/api/admin/playlistweg', { id: p.id });
});
test('DJ: an eine Stelle im Lied springen', async () => {
  const st = async () => (await admin('/api/admin/stand')).j, hin = (id, stelle) => admin('/api/admin/springen', { id, stelle });
  const warte = async (was, f) => { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 20)); } assert.fail(was); };
  await admin('/api/admin/leeren', {}); await admin('/api/admin/playlist', { text: 'ABBA - Waterloo\nABBA - Fernando' });
  await admin('/api/admin/einstellung', { blenden: false, automatik: false });
  spielt = {}; await admin('/api/admin/steuern', { aktion: 'vor' }); // liefe Waterloo schon vorher, zöge die Anzeige womöglich zuerst nach und „Vor“ spielte Fernando
  spielt = { is_playing: true, progress_ms: 50000, item: katalog[1], device: { id: 'l', name: 'Laptop' } };
  await warte('Länge und Stelle', async () => (await st()).verlauf?.stelle >= 50000);
  const { laeuft, verlauf } = await st(); assert.equal(laeuft.titel, 'Waterloo'); assert.equal(verlauf.dauer, katalog[1].duration_ms);
  assert.equal((await a('/api/admin/springen', { id: laeuft.id, stelle: 1 })).status, 401);
  assert.equal((await hin(laeuft.id, 'x')).status, 400); assert.equal((await hin(laeuft.id + 999, 5)).status, 409);
  assert.equal((await hin(laeuft.id, 120000)).status, 200); assert.equal(spielt.progress_ms, 120000); assert.ok((await st()).verlauf.stelle >= 120000);
  await admin('/api/admin/steuern', { aktion: 'pause' });
  await hin(laeuft.id, 30000); assert.equal(spielt.is_playing, false); assert.equal((await st()).verlauf.stelle, 30000); // angehalten bleibt angehalten
  spielt = {}; await hin(laeuft.id, 70000); await admin('/api/admin/steuern', { aktion: 'start' });
  assert.match(spotifyRufe.filter((r) => r[1].startsWith('/me/player/play')).at(-1)[2], /Waterloo.*"position_ms":70000/); // Spotify war zwischendurch zu
  schlange.length = 0; await admin('/api/admin/einstellung', { automatik: true }); spielt = { is_playing: true, progress_ms: 70000, item: katalog[1] };
  await hin(laeuft.id, 9e9); assert.equal(spielt.progress_ms, katalog[1].duration_ms - 1000); assert.equal(schlange.length, 1); // nicht über das Ende, und das nächste Lied steht bereit
  await admin('/api/admin/einstellung', { automatik: false, blenden: true });
  spielt = { ...spielt, is_playing: false };
  for (const l of [laeuft, ...(await st()).playlist, ...(await st()).gespielt]) await admin('/api/admin/song', { id: l.id, aktion: 'entfernen' });
  for (const p of (await st()).playlists) await admin('/api/admin/playlistweg', { id: p.id });
});
test('Gespielte Lieder bleiben unten stehen und kommen nur beim Wiederholen noch einmal', async () => {
  const { DatabaseSync } = await import('node:sqlite'), { readdirSync } = await import('node:fs');
  const datei = readdirSync(process.env.DATEN, { recursive: true }).find((x) => String(x).endsWith(join('party', 'silvester.db')));
  const nummer = (id) => { const db = new DatabaseSync(join(process.env.DATEN, datei)); db.prepare('UPDATE song SET deezer = ? WHERE id = ?').run(String(id), id); db.close(); };
  const st = async () => (await admin('/api/admin/stand')).j, tu = (aktion, id) => admin('/api/admin/steuern', { aktion, id }), modus = (wiederholen) => admin('/api/admin/einstellung', { wiederholen });
  const bild = async () => { const s = await st(); return [s.laeuft?.titel, s.playlist.map((l) => l.titel).join(''), s.vorbei.map((l) => l.titel).join('')].join('|'); };
  const lauf = async (n) => { let t = ''; for (let i = 0; i < n; i++) { assert.equal((await tu('vor')).status, 200); t += (await st()).laeuft.titel; await new Promise((r) => setTimeout(r, 2)); } return t; };
  await admin('/api/admin/leeren', {}); for (const l of (await st()).playlist) await admin('/api/admin/song', { id: l.id, aktion: 'entfernen' });
  const namen = [...'ABCDEF']; await admin('/api/admin/playlist', { text: namen.map((x) => 'Band ' + x + ' - ' + x).join('\n') });
  for (const l of (await st()).playlist) nummer(l.id);
  await admin('/api/admin/einstellung', { dienst: 'deezer' });
  assert.equal(await lauf(6), 'ABCDEF'); assert.equal(await bild(), 'F||ABCDE');
  assert.equal((await tu('vor')).status, 409); // aus: nichts startet von selbst
  assert.equal((await modus('immer')).status, 400);
  await modus('alle'); assert.deepEqual((await a('/api/wand')).j.gleich.map((l) => l.titel), ['A', 'B', 'C']);
  assert.equal(await lauf(8), 'ABCDEFAB');
  assert.equal((await a('/api/wunsch', { titel: 'September', interpret: 'Earth, Wind & Fire' })).status, 200);
  const w = (await st()).songs.find((l) => l.titel === 'September'); nummer(w.id);
  assert.equal(await lauf(2), 'SeptemberC'); // Wünsche gehen vor
  assert.equal((await st()).vorbei.length, 5); // der Wunsch gehört nicht zur Playlist
  await tu('zurueck'); await tu('zurueck'); assert.equal((await st()).laeuft.titel, 'B'); await admin('/api/admin/song', { id: w.id, aktion: 'entfernen' });

  await admin('/api/admin/leeren', {}); await modus('gemischt'); const runden = [await lauf(6), await lauf(6)];
  for (const x of runden.slice(0, 1)) assert.ok(new Set(x).size >= 5);
  const alles = runden.join(''); for (let i = 1; i < alles.length; i++) assert.notEqual(alles[i], alles[i - 1]);
  await modus('aus'); assert.equal((await tu('vor')).status, 409);
  const { vorbei } = await st(); assert.equal(vorbei.length, 5);
  await admin('/api/admin/song', { id: vorbei[3].id, aktion: 'einreihen', vor: vorbei[0].id }); // nach ganz oben gezogen: kommt wieder dran
  assert.deepEqual((await st()).playlist.map((l) => l.id), [vorbei[3].id]); assert.equal((await st()).vorbei.length, 4);
  await admin('/api/admin/song', { id: vorbei[0].id, aktion: 'einreihen', vor: null }); assert.equal((await st()).vorbei.at(-1).id, vorbei[0].id); // unter den gespielten bleibt es gespielt
  await admin('/api/admin/song', { id: vorbei[1].id, aktion: 'einreihen', vor: vorbei[3].id }); assert.deepEqual((await st()).playlist.map((l) => l.id), [vorbei[1].id, vorbei[3].id]);
  await admin('/api/admin/leeren', {}); assert.equal((await st()).vorbei.length, 0);
  for (const p of (await st()).playlists) await admin('/api/admin/playlistweg', { id: p.id });
  const { laeuft } = await st(); if (laeuft) await admin('/api/admin/song', { id: laeuft.id, aktion: 'entfernen' });
  for (const l of (await st()).playlist) await admin('/api/admin/song', { id: l.id, aktion: 'entfernen' });
  await admin('/api/admin/einstellung', { dienst: 'spotify' });
});
test('Lieder kürzen: anspielen, eigener Anfang, eigenes Ende', async () => {
  const st = async () => (await admin('/api/admin/stand')).j, kurz = (id, anfang, ende) => admin('/api/admin/song', { id, aktion: 'kuerzen', anfang, ende }), probe = (d) => admin('/api/admin/anspielen', d);
  const warte = async (was, f) => { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 20)); } assert.fail(was); };
  const gestartet = () => spotifyRufe.filter((r) => r[1].startsWith('/me/player/play')).map((r) => r[2]), laeuft = async () => (await st()).laeuft?.titel;
  await admin('/api/admin/leeren', {}); for (const l of (await st()).playlist) await admin('/api/admin/song', { id: l.id, aktion: 'entfernen' });
  await admin('/api/admin/einstellung', { dienst: 'spotify', blenden: false, automatik: true, wiederholen: 'aus' });
  spielt = {}; schlange.length = 0;
  await admin('/api/admin/playlist', { text: 'ABBA - Waterloo\nABBA - Fernando\nEarth, Wind & Fire - September' });
  const [w, f, x] = (await st()).playlist;
  for (const l of [w, f]) assert.equal((await admin('/api/admin/laenge', { id: l.id })).status, 200);
  assert.equal((await st()).playlist[0].dauer, 200000);
  for (const [von, bis] of [[195000, null], [5000, 9000], [null, 200001], [-1, null], ['5', null]]) assert.equal((await kurz(w.id, von, bis)).status, 400);
  assert.equal((await kurz(999999, null, null)).status, 404);
  assert.equal((await kurz(w.id, 30000, 90000)).status, 200); assert.equal((await kurz(f.id, 20000, null)).status, 200);
  assert.deepEqual((({ anfang, ende }) => [anfang, ende])((await st()).playlist[0]), [30000, 90000]);

  assert.equal((await probe({ id: w.id, stelle: 42000 })).status, 200); assert.match(gestartet().at(-1), /Waterloo.*"position_ms":42000/);
  spielt = { is_playing: true, progress_ms: 42000, item: katalog[1], device: { id: 'l', name: 'Laptop' } };
  await probe({ id: w.id, stelle: 50000 }); assert.equal(spielt.progress_ms, 50000); // dasselbe Lied: nur springen
  await new Promise((r) => setTimeout(r, 100)); assert.equal(await laeuft(), undefined); // die Automatik hält still
  await probe({ aus: true }); assert.equal(spielt.is_playing, false);

  await admin('/api/admin/steuern', { aktion: 'vor' }); assert.match(gestartet().at(-1), /Waterloo.*"position_ms":30000/); // beginnt am eigenen Anfang
  spielt = { ...spielt, is_playing: true, progress_ms: 40000 };
  assert.equal((await probe({ id: f.id, stelle: 1000 })).status, 409); // nicht in die laufende Musik hinein
  await admin('/api/admin/steuern', { aktion: 'pause' }); assert.equal((await probe({ id: f.id, stelle: 1000 })).status, 200);
  spielt = { ...spielt, is_playing: true, item: katalog[2] }; await probe({ aus: true }); await new Promise((r) => setTimeout(r, 120)); assert.equal(await laeuft(), 'Waterloo');
  await admin('/api/admin/steuern', { aktion: 'start' }); assert.match(gestartet().at(-1), /Waterloo.*"position_ms":40000/); // nach dem Anspielen geht das angehaltene Lied dort weiter, wo es war
  spielt = { is_playing: true, progress_ms: 60000, item: katalog[1], device: { id: 'l', name: 'Laptop' } }; await new Promise((r) => setTimeout(r, 150)); assert.equal(await laeuft(), 'Waterloo');
  spielt = { ...spielt, progress_ms: 89900 };
  await warte('Schnitt', async () => await laeuft() === 'Fernando'); assert.equal(schlange.length, 0); assert.match(gestartet().at(-1), /Fernando.*"position_ms":20000/);
  assert.equal((await kurz(x.id, 15000, null)).status, 200); // das nächste hat einen Anfang: nicht in die Warteschlange, sondern von Hand hinüber
  spielt = { ...spielt, item: katalog[2], progress_ms: 185000 }; await new Promise((r) => setTimeout(r, 200)); assert.equal(schlange.length, 0); assert.equal(await laeuft(), 'Fernando');
  spielt = { ...spielt, progress_ms: 199400 }; await new Promise((r) => setTimeout(r, 0));
  await admin('/api/admin/springen', { id: f.id, stelle: 199000 }); spielt = { ...spielt, progress_ms: 199400 };
  await warte('Übergang', async () => await laeuft() === 'September'); assert.match(gestartet().at(-1), /September.*"position_ms":15000/);

  // Automatik aus: am Ende steht die Musik, Start spielt den Rest
  await kurz(x.id, null, 100000); await admin('/api/admin/einstellung', { automatik: false }); spielt = { ...spielt, item: katalog[0], progress_ms: 99900 };
  await warte('Halt am Ende', async () => !spielt.is_playing && (await st()).pausiert); assert.equal(await laeuft(), 'September');
  await admin('/api/admin/steuern', { aktion: 'start' }); spielt = { ...spielt, is_playing: true, progress_ms: 101000 }; await new Promise((r) => setTimeout(r, 200)); assert.equal(spielt.is_playing, true);
  await admin('/api/admin/einstellung', { blenden: true }); spielt = { ...spielt, is_playing: false };
  for (const l of [(await st()).laeuft, ...(await st()).playlist, ...(await st()).vorbei]) if (l) await admin('/api/admin/song', { id: l.id, aktion: 'entfernen' });
  for (const p of (await st()).playlists) await admin('/api/admin/playlistweg', { id: p.id });
});
test('Spotify: beim Wechsel aus- und einblenden, die Lautstärke kommt immer zurück', async () => {
  const st = async () => (await admin('/api/admin/stand')).j, tu = (aktion) => admin('/api/admin/steuern', { aktion });
  const warte = async (was, f) => { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 20)); } assert.fail(was + ' ' + lautstaerken); };
  await admin('/api/admin/leeren', {}); await admin('/api/admin/playlist', { text: 'ABBA - Waterloo\nABBA - Fernando' });
  await admin('/api/admin/einstellung', { geraet: null }); geraete = [{ id: 'l', name: 'Laptop', is_active: true }];
  const box = { id: 'l', name: 'Laptop', supports_volume: true, volume_percent: 60 };
  spielt = { is_playing: true, progress_ms: 50000, item: { uri: 'spotify:track:fremd', name: 'Fremd', artists: [{ name: 'Fremd' }], duration_ms: 200000 }, device: box }; // keins aus der Liste, sonst zöge die Anzeige von selbst nach und ein Lied fehlte
  assert.equal((await tu('vor')).status, 200); assert.deepEqual(lautstaerken.slice(0, 6), [50, 40, 30, 20, 10, 0]); // das neue Lied beginnt leise
  assert.ok(lautstaerken.length < 12); // die Antwort wartet nicht auf das Einblenden
  assert.equal((await tu('vor')).status, 200); // mitten im Einblenden noch einmal: 60 bleibt das Ziel
  await warte('wieder laut', () => lautstaerken.at(-1) === 60); assert.equal(Math.max(...lautstaerken), 60);
  await new Promise((r) => setTimeout(r, 100));
  // Ein Lied aus der Playlist sofort spielen: ebenso, und für ein unauffindbares wird es gar nicht erst leise
  await admin('/api/admin/playlist', { text: 'Niemand - Gibtsnicht' }); const wahl = [...(await st()).playlist, ...(await st()).vorbei];
  const fort = wahl.find((l) => l.titel === 'Gibtsnicht').id;
  lautstaerken.length = 0; assert.equal((await admin('/api/admin/abspielen', { id: fort })).status, 502); assert.deepEqual(lautstaerken, []);
  await admin('/api/admin/song', { id: fort, aktion: 'herausnehmen' });
  assert.equal((await admin('/api/admin/abspielen', { id: wahl.find((l) => l.titel !== 'Gibtsnicht').id })).status, 200); assert.deepEqual(lautstaerken.slice(0, 6), [50, 40, 30, 20, 10, 0]);
  await warte('nach dem Halten laut', () => lautstaerken.at(-1) === 60); await new Promise((r) => setTimeout(r, 100));
  lautstaerken.length = 0; geraete = []; assert.equal((await tu('zurueck')).status, 502); // Start misslingt: das alte Lied wird wieder laut
  await warte('nach Fehler laut', () => lautstaerken.at(-1) === 60 && lautstaerken.includes(0));
  geraete = [{ id: 'l', name: 'Laptop', is_active: true }]; await new Promise((r) => setTimeout(r, 100));
  lautstaerken.length = 0; spielt = { ...spielt, device: { ...box, supports_volume: false } }; await tu('zurueck');
  await admin('/api/admin/einstellung', { blenden: false }); spielt = { ...spielt, device: box }; await tu('zurueck');
  assert.equal(lautstaerken.length, 0); // Gerät ohne Lautstärke, und abgeschaltet
  await admin('/api/admin/einstellung', { blenden: true });
  const { laeuft } = await st(); if (laeuft) await admin('/api/admin/song', { id: laeuft.id, aktion: 'entfernen' });
  for (const l of [...(await st()).playlist, ...(await st()).gespielt]) await admin('/api/admin/song', { id: l.id, aktion: 'entfernen' });
  for (const p of (await st()).playlists) await admin('/api/admin/playlistweg', { id: p.id });
});
test('DJ: Vor und Zurück mit Deezer', async () => {
  const st = async () => (await admin('/api/admin/stand')).j, tu = (aktion, id) => admin('/api/admin/steuern', { aktion, id });
  spielt = {}; // Spotify ist aus, sonst zöge die Anzeige ihm später nach
  await admin('/api/admin/leeren', {}); await admin('/api/admin/einstellung', { dienst: 'deezer' });
  for (const g of (await st()).gespielt) await admin('/api/admin/song', { id: g.id, aktion: 'entfernen' });
  await admin('/api/admin/playlist', { text: 'Niemand - Unauffindbar\nEarth, Wind & Fire - September\nABBA - Dancing Queen' });
  const [weg, september, queen] = (await st()).playlist;
  assert.deepEqual((await tu('start')).j.deezer, { id: september.id, nummer: '1' }); // das unauffindbare wird übersprungen
  assert.equal((await st()).laeuft.id, september.id);
  assert.equal((await tu('vor')).j.deezer.nummer, '3');
  assert.equal((await tu('vor')).status, 409); assert.equal((await st()).laeuft.id, queen.id);
  assert.equal((await tu('zurueck')).j.deezer.id, september.id); assert.equal((await st()).playlist[0].id, queen.id);
  assert.match((await tu('spielen', weg.id)).j.fehler, /findet „Unauffindbar“ nicht/);
  assert.equal((await tu('pause')).status, 400);
  await admin('/api/admin/song', { id: september.id, aktion: 'entfernen' });
  for (const l of (await st()).playlist) await admin('/api/admin/song', { id: l.id, aktion: 'entfernen' });
  for (const p of (await st()).playlists) await admin('/api/admin/playlistweg', { id: p.id });
});
test('Playlist: Wünsche hineinziehen, umsortieren, herausnehmen', async () => {
  const st = async () => (await admin('/api/admin/stand')).j, namen = async () => (await st()).playlist.map((s) => s.titel).join(',');
  const tu = (id, aktion, vor) => admin('/api/admin/song', { id, aktion, vor });
  await admin('/api/admin/leeren', {}); await admin('/api/admin/playlist', { text: 'A - Eins\nB - Zwei\nC - Drei' });
  await a('/api/wunsch', { titel: 'Wunsch', interpret: 'Gast' });
  let s = await st(); const [eins, zwei, drei] = s.playlist, w = s.songs[0];
  assert.equal(w.stelle, null);
  await tu(w.id, 'einreihen', zwei.id); assert.equal(await namen(), 'Eins,Wunsch,Zwei,Drei'); assert.equal((await st()).songs[0].stelle, 2);
  await tu(drei.id, 'einreihen', eins.id); assert.equal(await namen(), 'Drei,Eins,Wunsch,Zwei');
  await tu(drei.id, 'einreihen', null); assert.equal(await namen(), 'Eins,Wunsch,Zwei,Drei');
  const hoch = (id, position) => admin('/api/admin/song', { id, aktion: 'hoch', position });
  await hoch(drei.id, 1); assert.equal(await namen(), 'Drei,Eins,Wunsch,Zwei'); await hoch(drei.id, 2); assert.equal(await namen(), 'Eins,Drei,Wunsch,Zwei');
  await hoch(eins.id, 3); assert.equal(await namen(), 'Drei,Wunsch,Eins,Zwei'); await hoch(eins.id, 1); await hoch(drei.id, 3); assert.equal(await namen(), 'Eins,Wunsch,Drei,Zwei');
  await tu(zwei.id, 'einreihen', drei.id); assert.equal((await hoch(eins.id, 4)).status, 400); assert.equal((await hoch(999999, 1)).status, 404);
  await tu(zwei.id, 'fertig'); await hoch(zwei.id, 2); assert.equal(await namen(), 'Eins,Zwei,Wunsch,Drei'); // auch ein schon gespieltes
  await tu(w.id, 'herausnehmen'); assert.equal(await namen(), 'Eins,Zwei,Drei'); assert.equal((await st()).songs.length, 1);
  await a('/api/wunsch', { titel: 'Zwei', interpret: 'B' }); await a('/api/stimme', { id: zwei.id, an: false }); assert.equal(await namen(), 'Eins,Zwei,Drei');
  const wand = async () => (await a('/api/wand')).j.gleich.map((x) => x.titel).join(); assert.equal(await wand(), 'Eins,Zwei,Drei'); assert.ok('cover' in (await a('/api/wand')).j.gleich[0]);
  await tu(eins.id, 'spielen'); assert.equal(await namen(), 'Zwei,Drei'); assert.equal(await wand(), 'Zwei,Drei');
  await admin('/api/admin/playlistweg', { id: (await st()).playlists[0].id }); assert.equal(await namen(), '');
  assert.equal((await tu(999999, 'einreihen')).status, 404);
});
test('DJ-Suche: vervollständigt, und Treffer kommen an die gewünschte Stelle der Playlist', async () => {
  const stand = async () => (await admin('/api/admin/stand')).j;
  assert.equal((await a('/api/admin/suche?q=abb')).status, 401);
  assert.deepEqual((await admin('/api/admin/suche?q=a')).j, { lieder: [], woerter: [] });
  await admin('/api/admin/einstellung', { dienst: 'spotify' });
  const gefragt = () => spotifyRufe.filter((r) => r[1] === '/search').length, ohne = gefragt(); await a('/api/suche?q=abb'); assert.equal(gefragt(), ohne); // Gäste fragen nie bei Spotify
  const vorher = spotifyRufe.length, { j } = await admin('/api/admin/suche?q=abb');
  assert.equal(j.quelle, 'spotify'); assert.deepEqual(j.woerter, ['ABBA']); assert.deepEqual(j.lieder.map((l) => l.titel), ['Waterloo', 'Fernando']);
  await admin('/api/admin/suche?q=ABB'); assert.equal(spotifyRufe.slice(vorher).filter((r) => r[1] === '/search').length, 1); // zweimal gesucht, einmal gefragt
  const [w, f] = j.lieder, titel = async () => (await stand()).playlist.map((l) => l.titel);
  await admin('/api/admin/treffer', { spotify: w.spotify, vor: null }); assert.equal((await titel()).at(-1), 'Waterloo');
  const ziel = (await stand()).playlist.at(-1).id;
  await admin('/api/admin/treffer', { spotify: f.spotify, vor: ziel }); assert.deepEqual((await titel()).slice(-2), ['Fernando', 'Waterloo']);
  const id = (await stand()).playlist.at(-2).id;
  await admin('/api/admin/treffer', { spotify: f.spotify, vor: id }); assert.deepEqual((await titel()).slice(-2), ['Fernando', 'Waterloo']);
  await admin('/api/admin/song', { id, aktion: 'fertig' }); assert.ok(!(await titel()).slice(-2).includes('Fernando'));
  await admin('/api/admin/treffer', { spotify: f.spotify, vor: ziel }); assert.deepEqual((await titel()).slice(-2), ['Fernando', 'Waterloo']); // Gespieltes darf noch einmal
  assert.equal((await admin('/api/admin/treffer', { spotify: 'spotify:track:fremd' })).status, 404);
  await admin('/api/admin/einstellung', { dienst: 'deezer' });
  const d = (await admin('/api/admin/suche?q=dancing')).j; assert.equal(d.quelle, 'deezer'); assert.deepEqual(d.woerter, ['Dancing Queen']);
  await admin('/api/admin/treffer', { deezer: d.lieder[0].deezer, vor: null }); assert.equal((await titel()).at(-1), 'Dancing Queen');
  const woher = Object.fromEntries((await stand()).playlist.map((l) => [l.titel, l.herkunft])); assert.equal(woher['Dancing Queen'], 'deezer'); assert.equal(woher.Fernando, 'spotify');
  for (const l of (await stand()).playlist.filter((l) => ['Fernando', 'Waterloo', 'Dancing Queen'].includes(l.titel))) await admin('/api/admin/song', { id: l.id, aktion: 'herausnehmen' });
});
test('Vorhören: Hörprobe von Deezer, auch für Lieder ohne Deezer-Nummer', async () => {
  const hoeren = (f) => admin('/api/admin/vorhoeren?' + f), ort = 'https://cdnt-preview.dzcdn.net/';
  assert.equal((await a('/api/admin/vorhoeren?id=1')).status, 401);
  await admin('/api/admin/playlist', { text: 'ABBA - Dancing Queen\nNiemand - Gibtsnicht' });
  const [q, n] = ['Dancing Queen', 'Gibtsnicht'].map((x) => (l) => l.titel === x), liste = (await admin('/api/admin/stand')).j.playlist;
  assert.equal((await hoeren('id=' + liste.find(q).id)).ort, ort + '3.mp3');
  assert.equal((await hoeren('id=' + liste.find(n).id)).status, 404); assert.equal((await hoeren('id=99999')).status, 404); assert.equal((await hoeren('')).status, 404);
  await admin('/api/admin/suche?q=dancing'); assert.equal((await hoeren('deezer=3')).ort, ort + '3.mp3');
  // Hat Deezer keine Hörprobe oder ist es gestört, kommt sie von Apple, mit Link zum Lied
  await admin('/api/admin/playlist', { text: 'Apple - Apfellied\nApple - Boeses' });
  const apfel = (await admin('/api/admin/stand')).j.playlist.filter((l) => l.interpret === 'Apple'), quelle = async (id) => (await admin('/api/admin/probenquelle?id=' + id)).j.apple;
  assert.equal((await hoeren('id=' + apfel[0].id)).ort, 'https://audio-ssl.itunes.apple.com/a.m4a'); assert.equal(await quelle(apfel[0].id), 'https://music.apple.com/de/album/1?i=2');
  assert.equal((await hoeren('id=' + apfel[1].id)).status, 404); assert.equal(await quelle(liste.find(q).id), null); assert.equal((await a('/api/admin/probenquelle?id=1')).status, 401);
  const rufe = appleRufe; deezerAus = true; assert.equal((await hoeren('id=' + apfel[0].id)).status, 302); deezerAus = false; assert.equal(appleRufe, rufe); // gemerkt, Apple erlaubt nur wenige Abrufe
  // In den Einstellungen gewählt: zuerst Apple, sonst Deezer
  const dq = liste.find(q).id; assert.equal((await hoeren(`id=${dq}&quelle=apple`)).ort, 'https://audio-ssl.itunes.apple.com/dq.m4a'); assert.equal(await quelle(dq), 'https://music.apple.com/de/album/3?i=4');
  assert.equal((await hoeren(`id=${dq}&quelle=deezer`)).ort, ort + '3.mp3'); assert.equal(await quelle(dq), null);
  await admin('/api/admin/suche?q=september'); assert.equal((await hoeren('deezer=1&quelle=apple')).ort, ort + '1.mp3');
  for (const l of [liste.find(q), liste.find(n), ...apfel]) await admin('/api/admin/song', { id: l.id, aktion: 'herausnehmen' });
});
test('Wand: Cover von Spotify werden durch das von Deezer ersetzt, wenn Titel und Interpret passen', async () => {
  await admin('/api/admin/leeren', {});
  await admin('/api/admin/playlist', { text: 'Earth, Wind & Fire - September\nNiemand - September' });
  const { DatabaseSync } = await import('node:sqlite'), { readdirSync } = await import('node:fs');
  const datei = readdirSync(process.env.DATEN, { recursive: true }).find((x) => x.endsWith(join('party', 'silvester.db')));
  const db = new DatabaseSync(join(process.env.DATEN, datei)); db.exec("UPDATE song SET cover = 'https://i.scdn.co/image/a'"); db.close();
  const cover = async () => (await a('/api/wand')).j.gleich.map((x) => x.cover);
  assert.match((await cover())[0], /scdn/);
  for (let i = 0; i < 50 && /scdn/.test((await cover())[0]); i++) await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(await cover(), ['https://cdn-images.dzcdn.net/a.jpg', 'https://i.scdn.co/image/a']);
});
test('Beamer: der DJ schaltet einzelne Ansichten ab', async () => {
  const wand = async () => (await a('/api/wand')).j.ansichtenAus, stelle = (w) => admin('/api/admin/einstellung', { ansichtenaus: w });
  assert.deepEqual(await wand(), []); await stelle(['top3', 'vieleunten']); assert.deepEqual(await wand(), ['top3', 'vieleunten']);
  for (const falsch of ['top3', ['gibtsnicht'], ['top3', 'top3'], null]) assert.equal((await stelle(falsch)).status, 400);
  await stelle([]);
});
test('Größe von Beamer und Handyseite stellt der DJ ein', async () => {
  const wert = async () => [(await a('/api/wand')).j.groesse, (await a('/api/stand')).j.groesse];
  assert.deepEqual(await wert(), [100, 100]);
  await admin('/api/admin/einstellung', { beamergroesse: 120, handygroesse: 90 }); assert.deepEqual(await wert(), [120, 90]);
  for (const falsch of [60, 140, '100', 100.5]) assert.equal((await admin('/api/admin/einstellung', { beamergroesse: falsch })).status, 400);
  assert.deepEqual(await wert(), [120, 90]); await admin('/api/admin/einstellung', { beamergroesse: 100, handygroesse: 100 });
});
test('Thema und Hell/Dunkel stellt der DJ ein, die Seiten kommen schon passend an', async () => {
  const s = async () => [(await a('/api/wand')).j.thema, (await a('/api/stand')).j.thema, (await a('/api/stand')).j.farbe];
  assert.deepEqual(await s(), ['feuerwerk', 'feuerwerk', 'auto']);
  assert.equal((await admin('/api/admin/einstellung', { thema: 'hochzeit', handyfarbe: 'dunkel' })).status, 200); assert.deepEqual(await s(), ['hochzeit', 'hochzeit', 'dunkel']);
  for (const w of ['/', '/wand']) assert.match((await a(w)).j, /<html data-thema="hochzeit" data-farbe="dunkel" [^]*<style id="thema">:root\{/);
  assert.match((await a('/')).j, /<svg id="kopf1"[^>]*><circle/); assert.doesNotMatch((await admin('/dj')).j, /data-farbe=/);
  for (const falsch of [{ thema: 'quatsch' }, { thema: null }, { handyfarbe: 'bunt' }]) assert.equal((await admin('/api/admin/einstellung', falsch)).status, 400);
  assert.equal((await a('/api/admin/einstellung', { thema: 'disco' })).status, 401);
  await admin('/api/admin/einstellung', { thema: 'feuerwerk', handyfarbe: 'auto' });
});
test('Countdown: Zeit, Einblenden und das Lied zum Ablauf', async () => {
  const vorher = process.env.MITTERNACHT, wand = async () => (await a('/api/wand')).j, stelle = (was) => admin('/api/admin/einstellung', was);
  const warte = async (was, f) => { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 20)); } assert.fail(was); };
  const starts = () => spotifyRufe.filter((r) => r[1].startsWith('/me/player/play')).length, stellen = (ms) => { process.env.MITTERNACHT = new Date(Date.now() + ms).toISOString(); };
  stellen(3600000); let w = await wand();
  assert.deepEqual([w.countdownAn, w.mitternacht - w.countdownAb, w.countdownMal], [true, 900000, 2]);
  await stelle({ countdownab: '22:30', countdownmal: 5 }); w = await wand(); assert.deepEqual([w.mitternacht - w.countdownAb, w.countdownMal], [5400000, 5]);
  await stelle({ countdown: false, countdownzwischen: false }); w = await wand(); assert.deepEqual([w.countdownAn, w.countdownAb, w.countdownMal], [false, null, 0]);
  await stelle({ modus: 'countdown' }); assert.equal((await wand()).countdownAn, true); await stelle({ modus: 'wechsel' });
  for (const falsch of [{ countdownab: '24:00' }, { countdownab: 2345 }, { countdownmal: 3 }, { countdown: 1 }, { countdownlied: { titel: 'x' } }]) assert.equal((await stelle(falsch)).status, 400);
  await stelle({ dienst: 'spotify' });
  const treffer = (await admin('/api/admin/suche?q=Waterloo')).j.lieder[0];
  assert.equal((await admin('/api/admin/countdownlied', { spotify: 'spotify:track:unbekannt' })).status, 404);
  await admin('/api/admin/countdownlied', { spotify: treffer.spotify }); assert.equal((await admin('/api/admin/stand')).j.countdownlied.titel, 'Waterloo');
  let n = starts(); stellen(200); await new Promise((r) => setTimeout(r, 700)); assert.equal(starts(), n); // ausgeschaltet: kein Lied
  await stelle({ countdown: true }); stellen(300);
  await warte('Lied zum Ablauf', async () => (await wand()).laeuft?.titel === 'Waterloo'); assert.ok(Date.now() >= Date.parse(process.env.MITTERNACHT));
  await new Promise((r) => setTimeout(r, 600)); assert.equal(starts(), n + 1); // genau einmal
  await stelle({ dienst: 'deezer' });
  await admin('/api/admin/countdownlied', { deezer: (await admin('/api/admin/suche?q=September')).j.lieder[0].deezer });
  stellen(60000); assert.equal((await admin('/api/admin/steuern', { aktion: 'countdown' })).j.deezer, null);
  stellen(-10); const j = (await admin('/api/admin/steuern', { aktion: 'countdown' })).j; assert.equal(j.deezer.nummer, '1');
  assert.equal((await admin('/api/admin/steuern', { aktion: 'countdown' })).j.deezer, null); assert.equal((await wand()).laeuft.titel, 'September');
  await admin('/api/admin/countdownlied', {}); assert.equal((await admin('/api/admin/stand')).j.countdownlied, null);
  await stelle({ countdownab: '23:45', countdownmal: 2, countdownzwischen: true });
  if (vorher === undefined) delete process.env.MITTERNACHT; else process.env.MITTERNACHT = vorher;
});
test('Alles löschen', async () => {
  await admin('/api/admin/leeren', {});
  const w = (await a('/api/wand')).j; assert.equal(w.songs.length + w.fotos.length, 0);
});
