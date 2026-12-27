// Spielt die App gegen nachgestellte Dienste (Deezer, Apple, Spotify) durch.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let deezerAus = false; const spotifyRufe = []; let geraete = [];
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
  if (u.pathname === '/user/9/playlists') return j({ data: [{ id: 42, title: 'Deezer-Hits', nb_tracks: 120 }] });
  if (u.pathname.startsWith('/playlist/')) return j({ error: { code: 800, message: 'no data' } });
  if (u.pathname === '/search' && u.searchParams.has('term')) return j({ results: [{ trackName: 'Apfellied', artistName: 'Apple', artworkUrl100: 'https://is1-ssl.mzstatic.com/a.jpg' }] });
  spotifyRufe.push([req.method, u.pathname, k]);
  if (u.pathname === '/api/token') return j({ access_token: 'z', refresh_token: 'r', expires_in: 3600, scope: 'playlist-modify-private user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative' });
  if (u.pathname === '/me/playlists' && req.method === 'GET') return j({ items: [{ id: 'spotifyliste1', name: 'Meine Party', items: { total: 2 } }], next: null });
  if (u.pathname === '/playlists/spotifyliste1') return j({ name: 'Meine Party' });
  if (u.pathname === '/playlists/spotifyliste1/items') return j({ next: null, items: [{ item: { type: 'track', name: 'Spotifylied', uri: 'spotify:track:77', artists: [{ name: 'Band' }], album: { images: [{ url: 'https://i.scdn.co/image/a' }] } } }, { item: null }, { item: { type: 'track', is_local: true, name: 'x', artists: [{ name: 'y' }] } }] });
  if (u.pathname === '/me/player/devices') return j({ devices: geraete });
  if (u.pathname === '/me/player/play') { spotifyRufe.at(-1)[1] += u.search; res.writeHead(204); return res.end(); }
  if (u.pathname === '/search') return j({ tracks: { items: [{ uri: 'spotify:track:' + u.searchParams.get('q').length }] } });
  if (u.pathname === '/me/playlists') return j({ id: 'liste', external_urls: { spotify: 'https://open.spotify.com/playlist/liste' } }, 201);
  if (u.pathname === '/playlists/liste/items') return j({ snapshot_id: 'x' });
  j({}, 404);
});
await new Promise((r) => dienste.listen(0, r));
const basis = `http://127.0.0.1:${dienste.address().port}`;
Object.assign(process.env, { PORT: '0', DATEN: mkdtempSync(join(tmpdir(), 'silvester-')), ADMIN_KENNWORT: 'geheim', DEEZER_API: basis, APPLE_API: basis, SPOTIFY_KONTO: basis, SPOTIFY_API: basis, SPOTIFY_CLIENT_ID: 'a', SPOTIFY_CLIENT_SECRET: 'b' });
const { server } = await import('../src/server.js');
if (!server.listening) await new Promise((r) => server.once('listening', r));
const app = `http://127.0.0.1:${server.address().port}`;
after(() => { server.close(); server.closeAllConnections(); dienste.close(); dienste.closeAllConnections(); });

function handy() {
  let keks = '';
  return async (weg, daten, typ = 'application/json') => {
    const r = await fetch(app + weg, { redirect: 'manual', headers: { cookie: keks, ...(daten !== undefined && { 'content-type': typ }) }, ...(daten !== undefined && { method: 'POST', body: Buffer.isBuffer(daten) ? daten : JSON.stringify(daten) }) });
    for (const k of r.headers.getSetCookie()) keks = [...keks.split('; ').filter((x) => x && x.split('=')[0] !== k.split('=')[0]), k.split(';')[0]].join('; ');
    const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
    return { status: r.status, j, ort: r.headers.get('location') };
  };
}
const a = handy(), b = handy(), admin = handy();
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300)]);

test('Seiten, Vorschläge und Suche', async () => {
  for (const w of ['/', '/wand', '/admin', '/gast.js', '/wand.js', '/admin.js', '/stil.css', '/qr.svg']) assert.equal((await a(w)).status, 200, w);
  assert.ok((await a('/api/suche?q=')).j.treffer.length > 15);
  const { treffer } = (await a('/api/suche?q=september')).j;
  assert.equal(treffer.length, 1); // dasselbe Lied aus Vorschlägen und Deezer erscheint nur einmal
  assert.equal((await a('/api/suche?q=dancing')).j.treffer[0].titel, 'Dancing Queen');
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
test('Spotify: verbinden und Rangliste schreiben', async () => {
  assert.equal((await a('/api/spotify/verbinden')).status, 401);
  const zu = new URL((await admin('/api/spotify/verbinden')).ort);
  assert.equal(zu.searchParams.get('redirect_uri'), app + '/api/spotify/zurueck');
  assert.equal((await admin('/api/spotify/zurueck?code=c&state=' + zu.searchParams.get('state'))).ort, '/admin');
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
  assert.match((await admin('/api/admin/abspielen', { id })).j.fehler, /Gerät wählen/);
  assert.equal((await admin('/api/admin/einstellung', { dienst: 'spotify', geraet: { id: 'alt', name: 'Laptop' } })).status, 200);
  assert.equal((await admin('/api/admin/abspielen', { id })).j.geraet, 'Laptop'); // Kennung hat gewechselt, Name passt
  assert.equal(spotifyRufe.at(-1)[1], '/me/player/play?device_id=l'); assert.match(spotifyRufe.at(-1)[2], /"uris":\["spotify:track/);
  assert.equal((await lied()).laeuft.id, id);
  await admin('/api/admin/song', { id, aktion: 'zurueck' });
  await admin('/api/admin/einstellung', { geraet: { id: 'weg', name: 'Box' } });
  assert.match((await admin('/api/admin/abspielen', { id })).j.fehler, /nicht erreichbar/);
});
test('Playlists: Link, Konto, Textliste, Vorschläge für Gäste', async () => {
  const lade = (d) => admin('/api/admin/playlist', d);
  assert.equal((await a('/api/admin/playlist', { text: 'https://www.deezer.com/de/playlist/42' })).status, 401);
  assert.deepEqual((await lade({ text: 'Hör mal: https://www.deezer.com/de/playlist/42?utm=1' })).j, { name: 'Deezer-Hits', anzahl: 120 });
  await lade({ text: 'https://www.deezer.com/playlist/42' }); // nochmal laden verdoppelt nichts
  assert.equal((await admin('/api/admin/stand')).j.playlists.length, 1);
  assert.match((await lade({ text: 'https://www.deezer.com/playlist/43' })).j.fehler, /öffentlich/);
  for (const t of ['https://example.org/playlist/1', 'https://127.0.0.1/x', 'nur Text']) assert.equal((await lade({ text: t })).status, 502, t);
  const spotifyKonto = (await admin('/api/admin/konto?dienst=spotify')).j.playlists;
  assert.deepEqual(spotifyKonto, [{ kennung: 'spotifyliste1', name: 'Meine Party', anzahl: 2 }]);
  assert.equal((await lade({ dienst: 'spotify', kennung: 'spotifyliste1' })).j.anzahl, 1);
  assert.equal((await admin('/api/admin/deezerprofil', { link: 'https://www.deezer.com/de/profile/9' })).status, 200);
  assert.equal((await admin('/api/admin/konto?dienst=deezer')).j.playlists[0].kennung, '42');
  assert.equal((await lade({ text: '1. ABBA - Waterloo\nNena – Irgendwie, irgendwo, irgendwann' })).j.anzahl, 2);
  const v = (await b('/api/suche?q=')).j.treffer; assert.equal(v[0].titel, 'Hit 0'); assert.ok(v.some((t) => t.titel === 'Spotifylied'));
  assert.equal((await b('/api/suche?q=spotifyl')).j.treffer[0].titel, 'Spotifylied');
  await b('/api/wunsch', { titel: 'Spotifylied', interpret: 'Band' });
  assert.match((await b('/api/stand')).j.songs.find((s) => s.titel === 'Spotifylied').cover, /scdn/);
  await admin('/api/admin/einstellung', { geraet: null }); geraete = [{ id: 'l', name: 'Laptop', is_active: true }];
  const p = (await admin('/api/admin/stand')).j.playlists.find((x) => x.dienst === 'spotify');
  const t = (await admin('/api/admin/playlisttitel?id=' + p.id)).j.titel[0];
  assert.equal((await admin('/api/admin/abspielen', { titel: t.id })).j.geraet, 'Laptop');
  assert.match(spotifyRufe.at(-1)[2], /spotify:track:77/);
  await admin('/api/admin/playlistweg', { id: p.id });
  assert.equal((await admin('/api/admin/stand')).j.playlists.length, 2);
});
test('Alles löschen', async () => {
  await admin('/api/admin/leeren', {});
  const w = (await a('/api/wand')).j; assert.equal(w.songs.length + w.fotos.length, 0);
});
