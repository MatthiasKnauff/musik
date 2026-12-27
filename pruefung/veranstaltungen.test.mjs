// Mehrere Veranstaltungen: getrennte Daten, eigene Adressen, und die Daten von vor dem Umbau bleiben.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { oeffnen } from '../src/db.js';

let spielt = {}; const gestartet = [];
const spotify = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); let k = ''; for await (const t of req) k += t;
  const j = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (u.pathname === '/api/token') return j({ access_token: 'z', refresh_token: 'r', expires_in: 3600, scope: 'playlist-modify-private user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative' });
  if (u.pathname === '/me/player/devices') return j({ devices: [{ id: 'l', name: 'Laptop', is_active: true }] });
  if (u.pathname === '/me/player/play') { const uri = JSON.parse(k).uris[0]; gestartet.push(uri); spielt = { is_playing: true, progress_ms: 1000, item: { uri, name: uri, artists: [], duration_ms: 200000 } }; return j({}); }
  if (u.pathname === '/me/player') return j(spielt);
  if (u.pathname === '/search' && !u.searchParams.has('term')) { const [name, wer] = u.searchParams.get('q').split(' '); return j({ tracks: { items: [{ uri: 'spotify:track:' + name, name, artists: [{ name: wer }] }] } }); }
  j({ data: [], results: [] });
});
await new Promise((r) => spotify.listen(0, r));
const dienst = `http://127.0.0.1:${spotify.address().port}`;

// Datenordner, wie ihn die Version ohne Veranstaltungen hinterlassen hat
const DATEN = mkdtempSync(join(tmpdir(), 'silvester-')), FOTO = '11111111-1111-1111-1111-111111111111';
const alt = oeffnen(DATEN);
alt.db.exec(`INSERT INTO song (id, schluessel, titel, interpret, angelegt) VALUES (1, 'altlied|band', 'Altlied', 'Band', 1); INSERT INTO stimme VALUES (1, 'x', 1); INSERT INTO foto VALUES ('${FOTO}', 'x', 'Lena', '', 1, 1)`);
alt.merken('playlisteingereiht', true); alt.merken('party', { modus: 'liste' }); alt.db.close();
writeFileSync(join(DATEN, 'fotos', FOTO + '.jpg'), 'bild');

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

test('Bisherige Daten bleiben auf der Startadresse', async () => {
  const w = (await gast('/api/wand')).j;
  assert.equal(w.songs[0].titel, 'Altlied'); assert.equal(w.fotos[0].id, FOTO); assert.equal(w.modus, 'liste');
  assert.equal(w.mitternacht, Date.parse('2027-01-01T00:00:00+01:00'));
  assert.equal((await gast(`/fotos/${FOTO}.jpg`)).j, 'bild');
});
test('Nur mit Kennwort, Eingaben werden geprüft', async () => {
  assert.equal((await gast('/api/veranstaltungen')).status, 401);
  assert.equal((await gast('/api/veranstaltungen/neu', { name: 'X', datum: '2027-05-08', kennung: 'xx' })).status, 401);
  await admin('/api/admin/anmelden', { kennwort: 'geheim' });
  for (const kennung of ['wand', 'dj', 'admin', 'api', 'silvester', '../x', 'Groß', 'a', '', '-ab', 'a.b']) assert.equal((await tu('neu', { name: 'X', datum: '2027-05-08', kennung })).status, 400, kennung);
  assert.equal((await tu('neu', { name: '', datum: '2027-05-08', kennung: 'xx' })).status, 400);
  assert.equal((await tu('neu', { name: 'X', datum: '2027-02-31', kennung: 'xx' })).status, 400);
  assert.equal((await tu('toString', { kennung: 'silvester' })).status, 404);
  assert.equal((await admin('/api/veranstaltungen')).j.veranstaltungen.length, 1);
});
test('Neue Veranstaltung: leer, eigene Adresse, nichts vermischt sich', async () => {
  assert.equal((await tu('neu', { name: 'Annas <30.>', datum: '2027-05-08', kennung: 'geburtstag' })).status, 200);
  assert.match((await gast('/geburtstag')).j, /<title>Annas &#60;30\.&#62;/);
  for (const w of ['/geburtstag/', '/geburtstag/wand', '/geburtstag/dj', '/geburtstag/qr.svg']) assert.equal((await gast(w)).status, 200, w);
  const leer = (await gast('/geburtstag/api/wand')).j;
  assert.equal(leer.songs.length + leer.fotos.length, 0); assert.equal(leer.mitternacht, null); assert.match(leer.adresse, /\/geburtstag$/);
  await gast('/geburtstag/api/wunsch', { titel: 'Neulied', interpret: 'Band' });
  const { j } = await gast('/geburtstag/api/foto?name=Tom', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300)]), 'image/jpeg');
  assert.equal((await gast(`/geburtstag/fotos/${j.id}.jpg`)).status, 200); assert.equal((await gast(`/fotos/${j.id}.jpg`)).status, 404);
  assert.deepEqual((await gast('/api/stand')).j.songs.map((s) => s.titel), ['Altlied']);
  assert.deepEqual((await gast('/geburtstag/api/stand')).j.songs.map((s) => s.titel), ['Neulied']);
  await admin('/geburtstag/api/admin/leeren', {}); // löscht nur hier
  assert.equal((await gast('/geburtstag/api/stand')).j.songs.length, 0); assert.equal((await gast('/api/wand')).j.fotos.length, 1);
});
test('Spotify: ein Konto für alle, es steuert nur die zuletzt gestartete Veranstaltung', async () => {
  const zu = new URL((await admin('/geburtstag/api/spotify/verbinden')).ort);
  assert.equal(zu.searchParams.get('redirect_uri'), app + '/api/spotify/zurueck');
  assert.equal((await admin('/api/spotify/zurueck?code=c&state=' + zu.searchParams.get('state'))).ort, '/geburtstag/dj');
  await gast('/geburtstag/api/wunsch', { titel: 'Neulied', interpret: 'Band' });
  for (const w of ['', '/geburtstag']) await admin(w + '/api/admin/einstellung', { dienst: 'spotify' });
  await admin('/api/admin/abspielen', { id: 1 });
  const id = (await gast('/geburtstag/api/stand')).j.songs[0].id;
  assert.equal((await admin('/geburtstag/api/admin/abspielen', { id })).j.geraet, 'Laptop');
  await gast('/api/wunsch', { titel: 'Zweitlied', interpret: 'Band' });
  await new Promise((r) => setTimeout(r, 300));
  assert.deepEqual(gestartet, ['spotify:track:Altlied', 'spotify:track:Neulied']); // Silvester drängt sich nicht dazwischen
  assert.equal((await gast('/geburtstag/api/stand')).j.laeuft.titel, 'Neulied');
  assert.match((await admin('/api/admin/steuern', { aktion: 'pause' })).j.fehler, /andere Veranstaltung/); // Silvester hält nicht das fremde Lied an
  assert.equal((await admin('/api/admin/steuern', { aktion: 'start' })).status, 200); // holt Spotify zurück und setzt das eigene Lied fort
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(gestartet.length, 3); assert.equal(gestartet[2], 'spotify:track:Altlied');
});
test('Beenden, ändern, löschen', async () => {
  assert.equal((await gast('/silvester/api/stand')).j.name, 'Silvesterparty');
  assert.equal((await tu('loeschen', { kennung: 'geburtstag' })).status, 409); // erst beenden
  await tu('beenden', { kennung: 'geburtstag', an: true });
  assert.equal((await gast('/geburtstag/api/wunsch', { titel: 'x', interpret: 'y' })).status, 403);
  await tu('beenden', { kennung: 'geburtstag', an: false });
  assert.equal((await gast('/geburtstag/api/wunsch', { titel: 'x', interpret: 'y' })).status, 200);
  await tu('aendern', { kennung: 'geburtstag', name: 'Neuer Name', datum: '2027-12-31', mail: ZUGANG.mail });
  assert.equal((await gast('/geburtstag/api/wand')).j.mitternacht, Date.parse('2028-01-01T00:00:00+01:00'));
  await tu('beenden', { kennung: 'geburtstag', an: true });
  assert.equal((await tu('loeschen', { kennung: 'geburtstag' })).status, 200);
  assert.equal((await gast('/geburtstag')).status, 404); assert.deepEqual(readdirSync(join(DATEN, 'veranstaltungen')), []);
  assert.equal((await tu('loeschen', { kennung: 'silvester' })).status, 409);
  assert.ok(existsSync(join(DATEN, 'fotos', FOTO + '.jpg'))); assert.equal((await gast('/api/wand')).j.fotos.length, 1);
});
test('Ohne ADRESSE gilt die Adresse, unter der die Admin-Seite über https offen ist', async () => {
  const { hauptadresse } = await import('../src/subdomain.js'); assert.equal(hauptadresse, '');
  const lesen = (kopf) => new Promise((gut, schlecht) => request(app + '/api/veranstaltungen', { headers: { host: 'silvester.beispiel.de', 'x-forwarded-proto': 'https', ...kopf } }, async (a) => { let t = ''; for await (const s of a) t += s; gut({ status: a.statusCode, j: JSON.parse(t) }); }).on('error', schlecht).end());
  assert.equal((await lesen({ host: 'fremd.beispiel.org' })).status, 401); // nur Angemeldete bestimmen sie
  assert.equal((await import('../src/subdomain.js')).hauptadresse, '');
  assert.equal((await lesen({ cookie: `admin=${adminKeks}` })).j.grundadresse, 'silvester.beispiel.de');
  assert.equal((await import('../src/subdomain.js')).basis, 'beispiel.de');
});
