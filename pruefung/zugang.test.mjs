// Zugang je Veranstaltung: E-Mail und Passwort, neues Passwort per Mail, nichts gilt für eine andere Veranstaltung.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const mails = [];
const smtp = createServer((c) => { // nimmt jede Mail an
  let text = '', inhalt = false; c.on('error', () => {}); c.write('220 da\r\n');
  c.on('data', (t) => {
    text += t;
    for (let i; (i = text.indexOf(inhalt ? '\r\n.\r\n' : '\r\n')) >= 0;) {
      const z = text.slice(0, i); text = text.slice(i + (inhalt ? 5 : 2));
      if (inhalt) { mails.push(z); inhalt = false; c.write('250 ok\r\n'); } else if (z === 'DATA') { inhalt = true; c.write('354 los\r\n'); } else if (z === 'QUIT') c.end('221 weg\r\n'); else c.write('250 ok\r\n');
    }
  });
});
await new Promise((r) => smtp.listen(0, '127.0.0.1', r));
const DATEN = mkdtempSync(join(tmpdir(), 'silvester-'));
Object.assign(process.env, { PORT: '0', DATEN, ADMIN_KENNWORT: 'geheim', MAIL_SERVER: '127.0.0.1', MAIL_PORT: String(smtp.address().port), MAIL_ABSENDER: 'party@beispiel.de', ADRESSE: 'https://musik.beispiel.de' });
for (const n of ['MAIL_BENUTZER', 'MAIL_KENNWORT', 'PROXY_URL']) delete process.env[n];
const { server } = await import('../src/server.js');
if (!server.listening) await new Promise((r) => server.once('listening', r));
const app = `http://127.0.0.1:${server.address().port}`;
after(() => { server.close(); server.closeAllConnections(); smtp.close(); });

function handy() {
  const kekse = new Map();
  return async (weg, daten) => {
    const r = await fetch(app + weg, { redirect: 'manual', headers: { cookie: [...kekse].map((k) => k.join('=')).join('; '), ...(daten && { 'content-type': 'application/json' }) }, ...(daten && { method: 'POST', body: JSON.stringify(daten) }) });
    for (const k of r.headers.getSetCookie()) kekse.set(...k.split(';')[0].split('='));
    return { status: r.status, j: await r.json().catch(() => null) };
  };
}
const admin = handy(), dj = handy(), A = 'Anna@Beispiel.de';
const neu = (d) => admin('/api/veranstaltungen/neu', { name: 'Rose', datum: '2027-05-08', kennung: 'rose', mail: A, mail2: A, passwort: 'rosenrot1', ...d });
const rein = (wer, mail, kennwort, wo = '/rose') => wer(wo + '/api/admin/anmelden', { mail, kennwort }).then((a) => a.status);
const stand = (wer, wo = '/rose') => wer(wo + '/api/admin/stand').then((a) => a.status);
const warten = async (n) => { for (let i = 0; i < 100 && mails.length < n; i++) await new Promise((r) => setTimeout(r, 20)); assert.equal(mails.length, n); };
const klartext = (m) => m.includes('quoted-printable') ? Buffer.from(m.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString() : m.includes('base64') ? Buffer.from(m.split('\r\n\r\n')[1], 'base64').toString() : m;

test('Neue Veranstaltung nur mit E-Mail (zweimal gleich) und Passwort', async () => {
  await admin('/api/admin/anmelden', { kennwort: 'geheim' });
  for (const d of [{ mail: '' }, { mail: 'anna', mail2: 'anna' }, { mail: 'a@b.de,c@d.de', mail2: 'a@b.de,c@d.de' }, { mail2: 'ana@beispiel.de' }, { mail2: undefined }, { passwort: 'kurz' }, { passwort: undefined }]) assert.equal((await neu(d)).status, 400, JSON.stringify(d));
  const { status, j } = await neu({}); assert.equal(status, 200);
  assert.equal(j.veranstaltungen[0].mail, 'anna@beispiel.de'); assert.doesNotMatch(JSON.stringify(j.veranstaltungen), /zugang|wert|rosenrot/); assert.doesNotMatch(JSON.stringify(j.post), /rosenrot/);
  assert.equal((await neu({ kennung: 'tulpe', mail: 'tom@beispiel.de', mail2: 'tom@beispiel.de' })).status, 200);
  for (const f of readdirSync(DATEN).filter((n) => n.startsWith('silvester.db'))) assert.ok(!readFileSync(join(DATEN, f)).includes('rosenrot1'), 'Passwort steht im Klartext in ' + f);
});
test('Nach dem Einrichten kommen Benutzername, Passwort und Links per Mail', async () => {
  await warten(2); const t = klartext(mails[0]);
  assert.match(mails[0], /^To: <?anna@beispiel\.de>?/m); assert.match(mails[1], /^To: <?tom@beispiel\.de>?/m);
  for (const x of ['Benutzername: anna@beispiel.de', 'Passwort: rosenrot1', '08.05.2027', 'https://musik.beispiel.de/rose/dj', 'https://musik.beispiel.de/rose/wand', 'https://musik.beispiel.de/rose\r\n']) assert.ok(t.includes(x), x);
  mails.length = 0;
});
test('Der Zugang gilt nur für die eigene DJ-Seite', async () => {
  assert.deepEqual((await dj('/rose/api/admin/stand')).j, { angemeldet: false, kennwortFehlt: false, mitMail: true });
  assert.equal(await rein(dj, A, 'falsch123'), 401); assert.equal(await rein(dj, 'tom@beispiel.de', 'rosenrot1'), 401);
  assert.equal(await rein(dj, ' anna@beispiel.de ', 'rosenrot1'), 200); assert.equal(await stand(dj), 200);
  assert.equal((await dj('/rose/api/admin/einstellung', { takt: 60 })).status, 200);
  assert.equal(await stand(dj, '/tulpe'), 401); assert.equal(await stand(dj, ''), 404);
  assert.equal((await dj('/api/veranstaltungen')).status, 401); assert.equal((await dj('/api/veranstaltungen/loeschen', { kennung: 'rose' })).status, 401);
  assert.equal(await rein(dj, A, 'rosenrot1', '/tulpe'), 401); assert.equal(await rein(dj, A, 'rosenrot1', ''), 401);
  assert.equal(await rein(handy(), '', 'geheim'), 200); // das Admin-Kennwort öffnet jede DJ-Seite
});
test('Passwort vergessen: neues kommt per Mail, das alte gilt bis zur ersten Anmeldung', async () => {
  assert.equal((await dj('/rose/api/admin/vergessen', { mail: 'fremd@beispiel.de' })).status, 200);
  assert.equal((await dj('/api/admin/vergessen', { mail: A })).status, 404); // die Verwaltung hat noch keinen Zugang
  assert.equal((await handy()('/rose/api/admin/vergessen', { mail: A })).status, 200);
  await warten(1); // an die fremde Adresse ging nichts
  const t = klartext(mails[0]); assert.match(mails[0], /^To: <?anna@beispiel\.de>?/m); assert.match(t, /https:\/\/musik\.beispiel\.de\/rose\/dj/);
  const [passwort] = /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}\r?$/m.exec(t);
  assert.equal(await rein(handy(), A, 'rosenrot1'), 200); assert.equal(await stand(dj), 200);
  assert.equal(await rein(handy(), 'tom@beispiel.de', passwort), 401);
  const frisch = handy(); assert.equal(await rein(frisch, A, passwort.trim()), 200); assert.equal(await stand(frisch), 200);
  assert.equal(await rein(handy(), A, 'rosenrot1'), 401); assert.equal(await stand(dj), 401); // alte Anmeldungen sind beendet
  for (let i = 0; i < 4; i++) assert.equal((await dj('/rose/api/admin/vergessen', { mail: A })).status, 200);
  await warten(3); await new Promise((r) => setTimeout(r, 150)); assert.equal(mails.length, 3); // höchstens drei in der Stunde
});
test('Der Admin ändert den Zugang, ältere Veranstaltungen gehen ohne', async () => {
  const m = mails.length, aendern = (d) => admin('/api/veranstaltungen/aendern', { kennung: 'tulpe', name: 'Tulpe', datum: '2027-05-08', mail: 'tom@beispiel.de', ...d }).then((a) => a.status);
  assert.equal(await aendern({}), 200); assert.equal(await rein(handy(), 'tom@beispiel.de', 'rosenrot1', '/tulpe'), 200);
  assert.equal(await aendern({ mail: 'tim@beispiel.de' }), 400); assert.equal(await aendern({ mail: '' }), 400);
  assert.equal(await aendern({ mail: 'tim@beispiel.de', mail2: 'tim@beispiel.de', passwort: 'tulpengelb' }), 200);
  assert.equal(await rein(handy(), 'tim@beispiel.de', 'tulpengelb', '/tulpe'), 200);
  await warten(m + 1); assert.match(mails[m], /^To: <?tim@beispiel\.de>?/m); assert.match(klartext(mails[m]), /Passwort: tulpengelb/); // nur das neue Passwort wird verschickt
  const { oeffnen } = await import('../src/db.js'), db = oeffnen(DATEN), ohne = (v) => v.kennung === 'tulpe' ? { ...v, zugang: undefined } : v, vorher = db.lesen('veranstaltungen');
  db.merken('veranstaltungen', vorher.map(ohne)); assert.equal(await aendern({ mail: '' }), 200); db.merken('veranstaltungen', vorher); db.db.close();
  assert.equal((await admin('/api/veranstaltungen/zugang')).j.mail, '');
});
test('Admin: legt E-Mail und Passwort an, ADMIN_KENNWORT bleibt Notschlüssel', async () => {
  const M = 'Chef@beispiel.de', konto = (wer, d) => wer('/api/veranstaltungen/konto', d).then((a) => a.status), seite = (wer) => wer('/api/veranstaltungen').then((a) => a.status);
  const hin = (wer, mail, kennwort) => wer('/api/admin/anmelden', { seite: 'admin', mail, kennwort }).then((a) => a.status);
  assert.equal((await handy()('/api/veranstaltungen')).j.mitMail, false);
  const tim = handy(); await rein(tim, 'tim@beispiel.de', 'tulpengelb', '/tulpe');
  for (const wer of [handy(), tim]) assert.equal(await konto(wer, { mail: M, mail2: M, passwort: 'chefsache1' }), 401); // Veranstalter machen sich nicht zum Admin
  assert.equal(await konto(admin, { mail: M, mail2: 'x@beispiel.de', passwort: 'chefsache1' }), 400); assert.equal(await konto(admin, { mail: M, mail2: M, passwort: 'kurz' }), 400);
  const alt = handy(); assert.equal(await hin(alt, '', 'geheim'), 200);
  const m = mails.length, a = await admin('/api/veranstaltungen/konto', { mail: M, mail2: M, passwort: 'chefsache1' }); assert.equal(a.status, 200); assert.equal(a.j.post.ok, true);
  await warten(m + 1); for (const x of ['Benutzername: chef@beispiel.de', 'Passwort: chefsache1', 'https://musik.beispiel.de/admin']) assert.ok(klartext(mails[m]).includes(x), x);
  assert.equal(await seite(admin), 200); assert.equal(await seite(alt), 200); // niemand fliegt beim Umstieg heraus
  assert.equal((await admin('/api/veranstaltungen')).j.konto, 'chef@beispiel.de'); assert.doesNotMatch(JSON.stringify((await admin('/api/veranstaltungen')).j), /chefsache|wert/);
  assert.deepEqual((await handy()('/api/veranstaltungen')).j, { angemeldet: false, kennwortFehlt: false, mitMail: true });
  const chef = handy(); assert.equal(await hin(chef, M, 'falsch123'), 401); assert.equal(await hin(chef, 'tim@beispiel.de', 'chefsache1'), 401); assert.equal(await hin(chef, 'tim@beispiel.de', 'tulpengelb'), 401);
  assert.equal(await hin(chef, M, 'chefsache1'), 200); assert.equal(await seite(chef), 200); assert.equal(await stand(chef, '/tulpe'), 200);
  const amPult = handy(); assert.equal(await rein(amPult, M, 'chefsache1', '/tulpe'), 200); assert.equal(await seite(amPult), 200);
  assert.equal(await rein(handy(), 'tim@beispiel.de', 'tulpengelb', '/tulpe'), 200);
  // Passwort vergessen
  const n = mails.length; assert.equal((await handy()('/api/admin/vergessen', { seite: 'admin', mail: 'tim@beispiel.de' })).status, 200);
  assert.equal((await handy()('/api/admin/vergessen', { seite: 'admin', mail: M })).status, 200); await warten(n + 1);
  const t = klartext(mails[n]); assert.match(mails[n], /^To: <?chef@beispiel\.de>?/m); assert.match(t, /https:\/\/musik\.beispiel\.de\/admin/);
  const passwort = /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}\r?$/m.exec(t)[0].trim(), neu = handy();
  assert.equal(await seite(chef), 200); assert.equal(await hin(neu, M, passwort), 200); assert.equal(await seite(neu), 200); assert.equal(await seite(chef), 401); assert.equal(await hin(handy(), M, 'chefsache1'), 401);
  // ändern, Notschlüssel, abmelden
  assert.equal(await konto(neu, { mail: M, passwort: 'chefsache2' }), 200); assert.equal(await seite(neu), 200); assert.equal(await hin(chef, M, 'chefsache2'), 200);
  assert.equal(await hin(handy(), '', 'geheim'), 200);
  assert.equal((await neu('/api/admin/abmelden', {})).status, 200); assert.equal(await seite(neu), 401);
});
test('Geht die Mail nicht raus, ist der Zugang trotzdem da und die Seite sagt es', async () => {
  await admin('/api/admin/anmelden', { kennwort: 'geheim' });
  const { post } = await import('../src/mail.js'), alt = post.sendMail; post.sendMail = async () => { throw new Error('weg'); };
  const { status, j } = await neu({ kennung: 'nelke' }).finally(() => { post.sendMail = alt; });
  assert.equal(status, 200); assert.equal(j.post.ok, false); assert.match(j.post.text, /anna@beispiel\.de ging nicht raus/); assert.equal(await rein(handy(), A, 'rosenrot1', '/nelke'), 200);
});
test('Nach zehn falschen Versuchen ist eine Minute Pause, aber nur für diese Veranstaltung', async () => {
  const s = await Promise.all(Array.from({ length: 14 }, () => rein(handy(), A, 'geraten12')));
  assert.ok(s.includes(429)); assert.equal(await rein(handy(), 'tim@beispiel.de', 'tulpengelb', '/tulpe'), 200);
});
test('Gmail: ohne Portangabe, App-Passwort auch mit Leerzeichen', async () => {
  const alt = { ...process.env };
  Object.assign(process.env, { MAIL_SERVER: 'smtp.gmail.com', MAIL_BENUTZER: 'party@gmail.com', MAIL_KENNWORT: 'abcd efgh ijkl mnop' }); delete process.env.MAIL_PORT; delete process.env.MAIL_ABSENDER;
  const { post } = await import('../src/mail.js?gmail'); Object.assign(process.env, alt); delete process.env.MAIL_BENUTZER; delete process.env.MAIL_KENNWORT;
  const o = post.options; assert.deepEqual([o.port, o.secure, o.requireTLS, o.auth.pass], [587, false, true, 'abcdefghijklmnop']);
});
