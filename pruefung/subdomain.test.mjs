// Eigene Subdomains: gegen einen nachgestellten Proxy Manager und DNS-Server.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { createSocket } from 'node:dgram';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dns = { 'musik.beispiel.de': '10.0.0.1', 'rose.beispiel.de': '10.0.0.1', 'cloud.beispiel.de': '10.0.0.1', 'alt.beispiel.de': '10.0.0.1', 'woanders.beispiel.de': '10.9.9.9' };
const namen = createSocket('udp4', (m, von) => {
  const teile = []; let i = 12; while (m[i]) { teile.push(m.toString('latin1', i + 1, i + 1 + m[i])); i += m[i] + 1; }
  const ende = i + 5, art = m.readUInt16BE(i + 1), ip = dns[teile.join('.').toLowerCase()], da = ip && art === 1;
  const kopf = Buffer.from(m.subarray(0, 12)); kopf.writeUInt16BE(ip ? 0x8180 : 0x8183, 2); kopf.writeUInt16BE(1, 4); kopf.writeUInt16BE(da ? 1 : 0, 6); kopf.writeUInt32BE(0, 8);
  namen.send(Buffer.concat([kopf, m.subarray(12, ende), ...(da ? [Buffer.from([0xc0, 12, 0, 1, 0, 1, 0, 0, 0, 1, 0, 4, ...ip.split('.').map(Number)])] : [])]), von.port, von.address);
});
await new Promise((r) => namen.bind(0, '127.0.0.1', r));

let eintraege = [{ id: 1, domain_names: ['musik.beispiel.de'], forward_scheme: 'http', forward_host: '10.0.0.3', forward_port: 8077, certificate_id: 5 }, { id: 2, domain_names: ['cloud.beispiel.de'], certificate_id: 6 }];
let zerte = [{ id: 5, domain_names: ['*.beispiel.de'] }, { id: 6, domain_names: ['cloud.beispiel.de'] }], kaputt = false, nr = 10;
const npm = createServer(async (req, res) => {
  let k = ''; for await (const t of req) k += t;
  const j = (o, s = 200) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  const [, , bereich, art, id] = req.url.split('/');
  if (bereich === 'tokens') return JSON.parse(k).secret === 'pw' ? j({ token: 't' }) : j({}, 401);
  if (req.headers.authorization !== 'Bearer t') return j({}, 401);
  if (art === 'redirection-hosts') return j([{ id: 1, domain_names: ['alt.beispiel.de'] }]);
  if (art === 'dead-hosts') return j([]);
  if (art === 'certificates') { if (req.method === 'DELETE') { zerte = zerte.filter((z) => z.id !== Number(id)); return j(true); } const z = zerte.find((x) => x.id === Number(id)); return z ? j(z) : j({}, 404); }
  if (req.method === 'DELETE') { eintraege = eintraege.filter((e) => e.id !== Number(id)); return j(true); }
  if (req.method === 'GET') return j(eintraege);
  const e = { id: ++nr, ...JSON.parse(k) };
  if (e.certificate_id === 'new') { e.certificate_id = kaputt ? 0 : ++nr; if (!kaputt) zerte.push({ id: nr, domain_names: e.domain_names }); }
  eintraege.push(e); if (kaputt) return j({ error: { message: 'Internal Error' } }, 500);
  j(e, 201);
});
await new Promise((r) => npm.listen(0, r));

Object.assign(process.env, { PORT: '0', DATEN: mkdtempSync(join(tmpdir(), 'silvester-')), ADMIN_KENNWORT: 'geheim', ADRESSE: 'https://musik.beispiel.de', PROXY_URL: `127.0.0.1:${npm.address().port}`, PROXY_EMAIL: 'a@b.de', PROXY_KENNWORT: 'pw', DNS_SERVER: `127.0.0.1:${namen.address().port}`, DEEZER_API: 'http://127.0.0.1:1', APPLE_API: 'http://127.0.0.1:1', SPOTIFY_CLIENT_ID: 'a', SPOTIFY_CLIENT_SECRET: 'b' });
const { server } = await import('../src/server.js');
if (!server.listening) await new Promise((r) => server.once('listening', r));
after(() => { server.close(); server.closeAllConnections(); npm.close(); npm.closeAllConnections(); namen.close(); });

let keks = '';
const ruf = (host, weg, daten) => new Promise((gut, schlecht) => {
  const r = request({ port: server.address().port, path: weg, method: daten ? 'POST' : 'GET', headers: { host, cookie: keks, 'content-type': 'application/json' } }, async (a) => {
    let t = ''; for await (const s of a) t += s;
    for (const k of a.headers['set-cookie'] || []) keks = [...keks.split('; ').filter((x) => x && x.split('=')[0] !== k.split('=')[0]), k.split(';')[0]].join('; ');
    let j; try { j = JSON.parse(t); } catch { j = t; }
    gut({ status: a.statusCode, j, ort: a.headers.location });
  });
  r.on('error', schlecht); r.end(daten && JSON.stringify(daten));
});
const HAUPT = 'musik.beispiel.de', ROSE = 'rose.beispiel.de';
const tu = (was, d) => ruf(HAUPT, '/api/veranstaltungen/' + was, d), frei = async (k) => (await ruf(HAUPT, '/api/veranstaltungen/frei?kennung=' + k)).j.grund;
const neu = (kennung) => tu('neu', { name: 'Rosenmontag', datum: '2027-02-08', kennung, mail: 'dj@beispiel.de', mail2: 'dj@beispiel.de', passwort: 'geheim123' });

test('Prüft, ob der Name frei ist', async () => {
  assert.equal((await ruf(HAUPT, '/api/veranstaltungen/frei?kennung=rose')).status, 401);
  await ruf(HAUPT, '/'); await ruf(HAUPT, '/api/admin/anmelden', { kennwort: 'geheim' });
  assert.equal(await frei('rose'), '');
  assert.match(await frei('cloud'), /schon vergeben/); assert.match(await frei('alt'), /schon vergeben/); // anderer Dienst, Weiterleitung
  assert.match(await frei('woanders'), /anderen Server/); assert.match(await frei('nichts'), /keinen DNS-Eintrag/);
  assert.match(await frei('musik'), /vergeben/);
  assert.equal((await neu('cloud')).status, 400); assert.equal(eintraege.length, 2);
});
test('Sagt genau, woran der Zugang scheitert', async () => {
  const zugang = async () => { const { mail, ...z } = (await ruf(HAUPT, '/api/veranstaltungen/zugang')).j; return z; };
  assert.deepEqual(await zugang(), { hinweis: '', fehler: '' });
  const frisch = async (env) => { // eigener Prozess, die Werte werden beim Start gelesen
    const { stdout } = await promisify(execFile)(process.execPath, ['--input-type=module', '-e', "const s = await import('./src/subdomain.js'); console.log(s.hindernis() || await s.zugang())"], { env: { ...process.env, ...env } });
    return stdout.trim();
  };
  const [ohne, test, adresse, falsch, weg, gut, blind, kurz] = await Promise.all([frisch({ PROXY_EMAIL: '', PROXY_KENNWORT: '' }), frisch({ APP_ENV: 'test' }), frisch({ ADRESSE: '' }), frisch({ PROXY_KENNWORT: 'x' }), frisch({ PROXY_URL: '127.0.0.1:1' }), frisch({}), frisch({ ADRESSE: 'https://fehlt.beispiel.de' }), frisch({ ADRESSE: 'Musik.beispiel.de/' })]);
  assert.match(ohne, /noch PROXY_EMAIL, PROXY_KENNWORT\.$/); assert.match(test, /Testserver/); assert.match(adresse, /ADRESSE/);
  assert.match(falsch, /nimmt die Anmeldung nicht an/); assert.match(weg, /antwortet nicht unter http:\/\/127\.0\.0\.1:1/); assert.equal(gut, ''); assert.equal(kurz, ''); assert.match(blind, /keinen Eintrag/);
});
test('Subdomain einrichten: Eintrag wie die Hauptadresse, eigene Daten', async () => {
  assert.equal((await neu('rose')).status, 200);
  const e = eintraege.at(-1);
  assert.deepEqual([e.domain_names, e.forward_host, e.forward_port, e.certificate_id], [[ROSE], '10.0.0.3', 8077, 5]);
  assert.match((await ruf(ROSE, '/')).j, /<title>Rosenmontag/);
  await ruf(ROSE, '/api/wunsch', { titel: 'Rosenlied', interpret: 'Band' });
  assert.equal((await ruf(ROSE, '/api/stand')).j.songs.length, 1); assert.equal((await ruf(HAUPT, '/api/stand')).status, 404);
  assert.equal((await ruf(ROSE, '/api/wand')).j.adresse, ROSE);
  assert.equal((await ruf(ROSE, '/admin')).ort, 'https://musik.beispiel.de/admin');
  assert.equal((await ruf(ROSE, '/api/veranstaltungen')).status, 404);
  assert.match(await frei('rose'), /vergeben/);
});
test('Spotify verbinden läuft über die Hauptadresse und führt zurück', async () => {
  const zu = new URL((await ruf(ROSE, '/api/spotify/verbinden')).ort);
  assert.equal(zu.searchParams.get('redirect_uri'), 'https://musik.beispiel.de/api/spotify/zurueck');
  const angemeldet = keks; keks = ''; // auf der Hauptadresse nicht angemeldet
  assert.equal((await ruf(HAUPT, '/api/spotify/zurueck?code=c&state=falsch')).status, 400);
  const weg = '/api/spotify/zurueck?error=access_denied&state=' + zu.searchParams.get('state');
  assert.equal((await ruf(HAUPT, weg)).ort, 'https://rose.beispiel.de' + weg);
  assert.equal((await ruf(ROSE, weg)).status, 403);
  keks = angemeldet.replace(/spotify=\w+/, 'spotify=andere'); assert.equal((await ruf(ROSE, weg)).status, 403); // ein zugeschickter Link verbindet nichts
  keks = angemeldet; assert.equal((await ruf(ROSE, weg)).ort, 'https://rose.beispiel.de/dj?spotify=abgelehnt');
});
test('Löschen nimmt nur den eigenen Eintrag mit', async () => {
  await tu('beenden', { kennung: 'rose', an: true });
  assert.equal((await tu('loeschen', { kennung: 'rose' })).status, 200);
  assert.deepEqual(eintraege.map((e) => e.id), [1, 2]); assert.equal(zerte.length, 2); assert.equal(await frei('rose'), '');
});
test('Ohne gemeinsames Zertifikat: eigenes anfordern, bei Fehler nichts zurücklassen', async () => {
  zerte[0].domain_names = [HAUPT]; kaputt = true;
  assert.equal((await neu('rose')).status, 502); assert.equal(eintraege.length, 2);
  assert.equal((await tu('neu', { name: 'x', datum: '2027-02-08', kennung: 'cloud', mail: 'dj@beispiel.de', mail2: 'dj@beispiel.de', passwort: 'geheim123' })).status, 400);
  kaputt = false; assert.equal((await neu('rose')).status, 200); assert.equal(zerte.length, 3);
  await tu('beenden', { kennung: 'rose', an: true }); await tu('loeschen', { kennung: 'rose' });
  assert.equal(zerte.length, 2); assert.equal(eintraege.length, 2);
});
test('Auf der Hauptadresse liegt nur die Verwaltung', async () => {
  for (const w of ['/', '/dj', '/wand', '/kamera']) assert.equal((await ruf(HAUPT, w)).ort, '/admin', w);
  assert.equal((await ruf(HAUPT, '/admin')).status, 200); assert.equal((await ruf(HAUPT, '/api/wand')).status, 404);
  assert.deepEqual((await ruf(HAUPT, '/api/veranstaltungen')).j.veranstaltungen, []); assert.equal(await frei('musik'), 'musik.beispiel.de ist schon vergeben.');
  const { setzeHauptadresse } = await import('../src/subdomain.js'); setzeHauptadresse(''); // ältere Veranstaltung ohne Subdomain
  try { assert.equal((await tu('neu', { name: 'Pfad', datum: '2027-02-08', kennung: 'pfad', mail: 'dj@beispiel.de', mail2: 'dj@beispiel.de', passwort: 'geheim123' })).status, 200); } finally { setzeHauptadresse('https://' + HAUPT); }
  assert.match((await ruf(HAUPT, '/pfad/dj')).j, /<title>Pfad/);
  dns['pfad.beispiel.de'] = '10.0.0.1'; assert.equal((await tu('subdomain', { kennung: 'pfad' })).status, 200);
  assert.match((await ruf('pfad.beispiel.de', '/')).j, /<title>Pfad/);
});
