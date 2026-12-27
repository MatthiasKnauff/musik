// Mehrere Veranstaltungen: getrennte Daten, eigene Adressen, und die frühere feste Silvesterparty verschwindet einmalig.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { oeffnen } from '../src/db.js';
import { veranstaltungen } from '../src/veranstaltungen.js';

const spielt = {}, gestartet = []; // je Spotify-Konto, das Konto steht im Zugang
const spotify = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); let k = ''; for await (const t of req) k += t;
  const j = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  const wer = (req.headers.authorization || '').slice(7);
  if (u.pathname === '/me') { if (wer === 'fremd') { res.writeHead(403); return res.end(); } return j({ id: wer }); }
  if (u.pathname === '/api/token') { const f = new URLSearchParams(k), konto = f.get('code') || f.get('refresh_token'); return j({ access_token: konto, refresh_token: konto, expires_in: 3600, scope: 'playlist-modify-private user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative' }); }
  if (u.pathname === '/me/player/devices') return j({ devices: [{ id: 'l', name: 'Laptop', is_active: true }] });
  if (u.pathname === '/me/player/play') { const uri = JSON.parse(k).uris[0]; gestartet.push(wer + ' ' + uri.slice(14)); spielt[wer] = { is_playing: true, progress_ms: 1000, item: { uri, name: uri, artists: [], duration_ms: 200000 } }; return j({}); }
  if (u.pathname === '/me/player') return j(spielt[wer] || {});
  if (u.pathname === '/search' && !u.searchParams.has('term')) { const [name, band] = u.searchParams.get('q').split(' '); return j({ tracks: { items: [{ uri: 'spotify:track:' + name, name, artists: [{ name: band }] }] } }); }
  j({ data: [], results: [] });
});
await new Promise((r) => spotify.listen(0, r));
const dienst = `http://127.0.0.1:${spotify.address().port}`;

// Datenordner, wie ihn die Fassung mit fester Silvesterparty hinterlassen hat: ihre Daten liegen neben denen der Verwaltung, „rose“ im eigenen Ordner
const DATEN = mkdtempSync(join(tmpdir(), 'silvester-')), FOTO = '11111111-1111-1111-1111-111111111111', ROSE = { kennung: 'rose', name: 'Rose', datum: '2026-12-27', beendet: false };
for (const ordner of [DATEN, join(DATEN, 'veranstaltungen', 'rose')]) {
  const alt = oeffnen(ordner);
  alt.db.exec(`INSERT INTO song (id, schluessel, titel, interpret, angelegt) VALUES (1, 'altlied|band', 'Altlied', 'Band', 1); INSERT INTO stimme VALUES (1, 'x', 1); INSERT INTO foto VALUES ('${FOTO}', 'x', 'Lena', '', 1, 1);
    INSERT INTO playlist VALUES (1, 'text', 'x', 'Liste', 1); INSERT INTO playlisttitel (playlist, pos, schluessel, titel, interpret) VALUES (1, 1, 'a|b', 'a', 'b')`);
  alt.merken('party', { modus: 'liste' }); alt.merken('spotify', { refresh: 'uralt' });
  if (ordner === DATEN) { alt.merken('geheim', 'g'); alt.merken('adminkonto', { mail: 'chef@beispiel.de', wert: 'aa:bb' }); alt.merken('spielt', 'silvester'); alt.merken('spielt:1', 'rose'); alt.merken('veranstaltungen', [{ kennung: 'silvester', name: 'Silvesterparty', datum: '2026-12-31', beendet: false }, ROSE]); }
  alt.db.close(); writeFileSync(join(ordner, 'fotos', FOTO + '.jpg'), 'bild');
}

Object.assign(process.env, { AUTOMATIK_TAKT: '20', AUTOMATIK_ANLAUF: '40', PORT: '0', DATEN, ADMIN_KENNWORT: 'geheim', DEEZER_API: dienst, APPLE_API: dienst, SPOTIFY_KONTO: dienst, SPOTIFY_API: dienst, SPOTIFY_CLIENT_ID: 'a', SPOTIFY_CLIENT_SECRET: 'b' });
delete process.env.ADRESSE; delete process.env.MITTERNACHT;
const { server } = await import('../src/server.js');
if (!server.listening) await new Promise((r) => server.once('listening', r));
const app = `http://127.0.0.1:${server.address().port}`;
after(() => { server.close(); server.closeAllConnections(); spotify.close(); spotify.closeAllConnections(); });

let adminKeks = '';
function handy() {
  let keks = '';
  return async (weg, daten, typ = 'application/json') => {
    const r = await fetch(app + weg, { redirect: 'manual', headers: { cookie: keks, ...(daten !== undefined && { 'content-type': typ }) }, ...(daten !== undefined && { method: 'POST', body: Buffer.isBuffer(daten) ? daten : JSON.stringify(daten) }) });
    for (const k of r.headers.getSetCookie()) keks = [...keks.split('; ').filter((x) => x && x.split('=')[0] !== k.split('=')[0]), k.split(';')[0]].join('; ');
    adminKeks = /admin=([^;]+)/.exec(keks)?.[1] || adminKeks;
    const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
    return { status: r.status, j, ort: r.headers.get('location') };
  };
}
const gast = handy(), admin = handy();
const ZUGANG = { mail: 'dj@beispiel.de', mail2: 'dj@beispiel.de', passwort: 'geheim123' };
const tu = (was, d) => admin('/api/veranstaltungen/' + was, was === 'neu' ? { ...ZUGANG, ...d } : d);

test('Die feste Silvesterparty ist endgültig weg, alles andere bleibt', async () => {
  const haupt = oeffnen(DATEN), anzahl = (tab) => haupt.db.prepare('SELECT COUNT(*) AS n FROM ' + tab).get().n;
  assert.deepEqual(['song', 'stimme', 'foto', 'playlist', 'playlisttitel'].map(anzahl), [0, 0, 0, 0, 0]); assert.deepEqual(readdirSync(join(DATEN, 'fotos')), []);
  assert.deepEqual(['party', 'spotify', 'spielt'].map((n) => haupt.lesen(n, null)), [null, null, null]);
  assert.deepEqual(['geheim', 'spielt:1', 'veranstaltungen'].map((n) => haupt.lesen(n)), ['g', 'rose', [ROSE]]); assert.equal(haupt.lesen('adminkonto').mail, 'chef@beispiel.de'); haupt.db.close();
  for (const f of readdirSync(DATEN).filter((n) => n.startsWith('silvester.db'))) assert.ok(!readFileSync(join(DATEN, f)).includes('Altlied'), f);
  const w = (await gast('/rose/api/wand')).j; assert.equal(w.songs[0].titel, 'Altlied'); assert.equal(w.fotos[0].id, FOTO); assert.equal(w.modus, 'liste');
  assert.equal((await gast(`/rose/fotos/${FOTO}.jpg`)).j, 'bild');
});
test('Entfernt wird nur einmal: eine neue Veranstaltung darf wieder silvester heißen und übersteht den Neustart', () => {
  const ordner = mkdtempSync(join(tmpdir(), 'silvester-')), start = () => veranstaltungen(ordner, new Set());
  let f = start(); assert.deepEqual(f.liste(), []); assert.equal(f.pruefen('silvester'), ''); f.anlegen({ kennung: 'silvester', name: 'S', datum: '2027-12-31' });
  f.in('silvester', () => f.ablage.merken('party', { modus: 'fotos' })); f.schliessen();
  f = start(); assert.equal(f.liste().length, 1); assert.equal(f.in('silvester', () => f.ablage.lesen('party').modus), 'fotos'); f.schliessen();
});
test('Ohne Veranstaltung gibt es nur die Verwaltung', async () => {
  for (const w of ['/', '/dj', '/wand', '/kamera', '/index.html', '/admin.html']) assert.equal((await gast(w)).ort, '/admin', w);
  for (const w of ['/admin', '/gesund', '/robots.txt', '/stil.css', '/veranstaltungen.js']) assert.equal((await gast(w)).status, 200, w);
  for (const w of ['/api/stand', '/api/wand', '/api/admin/stand', '/api/suche?q=abc', '/qr.svg', `/fotos/${FOTO}.jpg`, '/api/spotify/verbinden', '/silvester/api/stand']) assert.equal((await gast(w)).status, 404, w);
  for (const w of ['/api/wunsch', '/api/foto', '/api/admin/leeren']) assert.equal((await gast(w, {})).status, 404, w);
  assert.equal((await gast('/rose/admin')).ort, app + '/admin');
});
test('Nur mit Kennwort, Eingaben werden geprüft', async () => {
  assert.equal((await gast('/api/veranstaltungen')).status, 401);
  assert.equal((await gast('/api/veranstaltungen/neu', { name: 'X', datum: '2027-05-08', kennung: 'xx' })).status, 401);
  await admin('/api/admin/anmelden', { kennwort: 'geheim' });
  for (const kennung of ['wand', 'dj', 'admin', 'api', 'rose', '../x', 'Groß', 'a', '', '-ab', 'a.b']) assert.equal((await tu('neu', { name: 'X', datum: '2027-05-08', kennung })).status, 400, kennung);
  assert.equal((await tu('neu', { name: '', datum: '2027-05-08', kennung: 'xx' })).status, 400);
  assert.equal((await tu('neu', { name: 'X', datum: '2027-02-31', kennung: 'xx' })).status, 400);
  assert.equal((await tu('toString', { kennung: 'rose' })).status, 404);
  assert.equal((await admin('/api/veranstaltungen')).j.veranstaltungen.length, 1);
});
test('Neue Veranstaltung: leer, eigene Adresse, nichts vermischt sich', async () => {
  assert.equal((await tu('neu', { name: 'Annas <30.>', datum: '2027-05-08', kennung: 'geburtstag' })).status, 200);
  assert.match((await gast('/geburtstag')).j, /<title>Annas &#60;30\.&#62;/);
  for (const w of ['/geburtstag/', '/geburtstag/wand', '/geburtstag/dj', '/geburtstag/kamera', '/geburtstag/qr.svg', '/geburtstag/qr-kamera.svg']) assert.equal((await gast(w)).status, 200, w);
  const leer = (await gast('/geburtstag/api/wand')).j;
  assert.equal(leer.songs.length + leer.fotos.length, 0); assert.equal(leer.mitternacht, null); assert.match(leer.adresse, /\/geburtstag$/);
  await gast('/geburtstag/api/wunsch', { titel: 'Neulied', interpret: 'Band' });
  const { j } = await gast('/geburtstag/api/foto?name=Tom', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300)]), 'image/jpeg');
  assert.equal((await gast(`/geburtstag/fotos/${j.id}.jpg`)).status, 200); assert.equal((await gast(`/rose/fotos/${j.id}.jpg`)).status, 404);
  assert.deepEqual((await gast('/rose/api/stand')).j.songs.map((s) => s.titel), ['Altlied']);
  assert.deepEqual((await gast('/geburtstag/api/stand')).j.songs.map((s) => s.titel), ['Neulied']);
  await admin('/geburtstag/api/admin/leeren', {}); // löscht nur hier
  assert.equal((await gast('/geburtstag/api/stand')).j.songs.length, 0); assert.equal((await gast('/rose/api/wand')).j.fotos.length, 1);
});
const verbinden = async (wo, konto) => {
  const zu = new URL((await admin(wo + '/api/spotify/verbinden')).ort);
  assert.equal(zu.searchParams.get('redirect_uri'), app + '/api/spotify/zurueck'); assert.equal(zu.searchParams.get('show_dialog'), 'true');
  const zurueck = (await admin(`/api/spotify/zurueck?code=${konto}&state=${zu.searchParams.get('state')}`)).ort;
  return (zurueck.includes('code=') ? (await admin(zurueck.slice(app.length))).ort : zurueck).slice(app.length);
};
const spotifyStand = async (wo) => (await admin(wo + '/api/admin/stand')).j.spotify;
const ruhe = () => new Promise((r) => setTimeout(r, 300));
test('Spotify: jede Veranstaltung verbindet ihr eigenes Konto, beide spielen gleichzeitig', async () => {
  assert.equal(await verbinden('/rose', 'matthias'), '/rose/dj'); assert.equal((await spotifyStand('/rose')).fragen, false);
  const vorher = await spotifyStand('/geburtstag'); assert.equal(vorher.verbunden, false); assert.equal(vorher.fragen, true); // nicht das Konto von Rose
  assert.equal(await verbinden('/geburtstag', 'fremd'), '/geburtstag/dj?spotify=freischalten'); assert.equal((await spotifyStand('/geburtstag')).verbunden, false);
  assert.equal(await verbinden('/geburtstag', 'anna'), '/geburtstag/dj');
  assert.equal((await admin('/geburtstag/api/admin/stand')).j.dienst, 'spotify');
  await gast('/geburtstag/api/wunsch', { titel: 'Neulied', interpret: 'Band' });
  await admin('/rose/api/admin/abspielen', { id: 1 });
  const id = (await gast('/geburtstag/api/stand')).j.songs[0].id;
  assert.equal((await admin('/geburtstag/api/admin/abspielen', { id })).j.geraet, 'Laptop');
  await ruhe(); assert.deepEqual(gestartet, ['matthias Altlied', 'anna Neulied']);
  assert.equal((await gast('/rose/api/stand')).j.laeuft.titel, 'Altlied'); assert.equal((await gast('/geburtstag/api/stand')).j.laeuft.titel, 'Neulied');
});
test('Spotify: teilen sich zwei doch ein Konto, steuert nur die zuletzt gestartete', async () => {
  assert.equal(await verbinden('/geburtstag', 'matthias'), '/geburtstag/dj');
  await gast('/geburtstag/api/wunsch', { titel: 'Drittlied', interpret: 'Band' }); await gast('/rose/api/wunsch', { titel: 'Zweitlied', interpret: 'Band' });
  const id = (await gast('/geburtstag/api/stand')).j.songs[0].id; gestartet.length = 0;
  await admin('/geburtstag/api/admin/abspielen', { id }); await ruhe();
  assert.deepEqual(gestartet, ['matthias Drittlied']); // Rose drängt sich nicht dazwischen
  assert.match((await admin('/rose/api/admin/steuern', { aktion: 'pause' })).j.fehler, /andere Veranstaltung/); // Rose hält nicht das fremde Lied an
  assert.equal((await admin('/rose/api/admin/steuern', { aktion: 'start' })).status, 200); // holt Spotify zurück und setzt das eigene Lied fort
  await ruhe(); assert.deepEqual(gestartet, ['matthias Drittlied', 'matthias Altlied']);
});
test('Adresse unter dem QR-Code: aus, bis sie für eine Veranstaltung eingeschaltet wird', async () => {
  const zeigt = async (wo) => (await gast(wo + '/api/wand')).j.adresseZeigen;
  assert.equal(await zeigt('/rose'), false); assert.equal(await zeigt('/geburtstag'), false);
  assert.equal((await gast('/api/veranstaltungen/adresszeile', { kennung: 'geburtstag', an: true })).status, 401);
  assert.equal((await tu('adresszeile', { kennung: 'geburtstag', an: true })).j.veranstaltungen[1].adresseZeigen, true);
  assert.equal(await zeigt('/rose'), false); assert.equal(await zeigt('/geburtstag'), true);
  await tu('adresszeile', { kennung: 'geburtstag', an: false }); assert.equal(await zeigt('/geburtstag'), false);
});
test('Beenden, ändern, löschen', async () => {
  assert.equal((await gast('/rose/api/stand')).j.name, 'Rose');
  assert.equal((await tu('loeschen', { kennung: 'geburtstag' })).status, 409); // erst beenden
  await tu('beenden', { kennung: 'geburtstag', an: true });
  assert.equal((await gast('/geburtstag/api/wunsch', { titel: 'x', interpret: 'y' })).status, 403);
  await tu('beenden', { kennung: 'geburtstag', an: false });
  assert.equal((await gast('/geburtstag/api/wunsch', { titel: 'x', interpret: 'y' })).status, 200);
  await tu('aendern', { kennung: 'geburtstag', name: 'Neuer Name', datum: '2027-12-31', mail: ZUGANG.mail });
  assert.equal((await gast('/geburtstag/api/wand')).j.mitternacht, Date.parse('2028-01-01T00:00:00+01:00'));
  await tu('beenden', { kennung: 'geburtstag', an: true });
  assert.equal((await tu('loeschen', { kennung: 'geburtstag' })).status, 200);
  assert.equal((await gast('/geburtstag')).status, 404); assert.deepEqual(readdirSync(join(DATEN, 'veranstaltungen')), ['rose']); assert.equal((await gast('/rose/api/wand')).j.fotos.length, 1);
  await tu('beenden', { kennung: 'rose', an: true }); assert.deepEqual((await tu('loeschen', { kennung: 'rose' })).j.veranstaltungen, []); // auch die letzte darf weg
  assert.deepEqual(readdirSync(join(DATEN, 'veranstaltungen')), []); assert.equal((await gast('/')).ort, '/admin');
});
test('Ohne ADRESSE gilt die Adresse, unter der die Admin-Seite über https offen ist', async () => {
  const { hauptadresse } = await import('../src/subdomain.js'); assert.equal(hauptadresse, '');
  const lesen = (kopf) => new Promise((gut, schlecht) => request(app + '/api/veranstaltungen', { headers: { host: 'musik.beispiel.de', 'x-forwarded-proto': 'https', ...kopf } }, async (a) => { let t = ''; for await (const s of a) t += s; gut({ status: a.statusCode, j: JSON.parse(t) }); }).on('error', schlecht).end());
  assert.equal((await lesen({ host: 'fremd.beispiel.org' })).status, 401); // nur Angemeldete bestimmen sie
  assert.equal((await import('../src/subdomain.js')).hauptadresse, '');
  assert.equal((await lesen({ cookie: `admin=${adminKeks}` })).j.grundadresse, 'musik.beispiel.de');
  assert.equal((await import('../src/subdomain.js')).basis, 'beispiel.de');
});
