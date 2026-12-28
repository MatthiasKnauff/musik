import { createServer } from 'node:http';
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFileSync, readdirSync, existsSync, createReadStream, statSync, writeFileSync, rmSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import qrcode from 'qrcode-generator';
import { veranstaltungen } from './veranstaltungen.js';
import { VORSCHLAEGE, deezer, schluessel, suchen, ausSuche, nachschlagen, appleProbe, deezerLink } from './musik.js';
import * as spotify from './spotify.js';
import * as subdomain from './subdomain.js';
import * as mail from './mail.js';
import { zugangAus, anmeldenBei, finden, neuesPasswort, mailForm } from './zugang.js';
import * as playlists from './playlists.js';
import { automatik } from './automatik.js';
import { THEMEN, themaCss, kopfbild } from '../oberflaeche/themen.js';

const DATEN = process.env.DATEN || './daten';
const VERSION = process.env.APP_VERSION || 'Entwicklung';
const TEST = process.env.APP_ENV === 'test';
const KENNWORT = process.env.ADMIN_KENNWORT || '';
const WEGE = { '/': '/index.html', '/wand': '/wand.html', '/dj': '/admin.html', '/kamera': '/kamera.html', '/admin': '/veranstaltungen.html' };
const feste = veranstaltungen(DATEN, new Set(['api', 'fotos', 'schrift', 'gesund', 'wand', 'dj', 'admin', 'kamera']));
const { ablage, haupt } = feste;
const { lesen, merken } = ablage;
const db = { prepare: (q) => ablage.db.prepare(q), exec: (q) => ablage.db.exec(q) }; // immer die Veranstaltung der laufenden Anfrage
if (!process.env.ADRESSE) subdomain.setzeHauptadresse(haupt.lesen('hauptadresse', ''));
if (!haupt.lesen('geheim')) haupt.merken('geheim', randomBytes(32).toString('hex'));

const VORGABE = { modus: 'wechsel', takt: 30, wuensche: true, fotos: true, freigabe: false, dienst: 'deezer', geraet: null, automatik: true, wiederholen: 'aus', blenden: true, beamergroesse: 100, handygroesse: 100, thema: 'feuerwerk', handyfarbe: 'auto', countdown: true, countdownab: '23:45', ansichtenaus: [], countdownzwischen: true, countdownmal: 2, countdownlied: null };
const einstellungen = () => ({ ...VORGABE, ...lesen('party', {}) });

class Fehler extends Error { constructor(status, text, mehr) { super(text); this.status = status; this.mehr = mehr; } }
const vonSpotify = (e) => new Fehler(502, e.message, e.geraete && { geraete: e.geraete }); // mit den Geräten zur Auswahl, wenn keins feststeht

// ---------------------------------------------------------------- Dateien der Oberfläche
const TYP = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const SEITEN = join(dirname(fileURLToPath(import.meta.url)), '..', 'oberflaeche');
const dateien = new Map();
for (const n of readdirSync(SEITEN, { recursive: true })) {
  const typ = TYP[extname(n)];
  if (typ) dateien.set('/' + n.replaceAll('\\', '/'), { typ, inhalt: readFileSync(join(SEITEN, n)) });
}

// ---------------------------------------------------------------- Hilfen
const kekse = (req) => Object.fromEntries((req.headers.cookie || '').split(';').map((k) => k.trim().split('=')).filter((k) => k.length === 2));
const sicher = (req) => req.headers['x-forwarded-proto'] === 'https';
const grundadresse = (req) => (subdomain.hauptadresse || `${sicher(req) ? 'https' : 'http'}://${req.headers.host}`).replace(/\/$/, '');
const hostVon = (req) => (req.headers.host || '').toLowerCase().replace(/:\d+$/, '');
const eigenerHost = () => feste.eintrag(ablage.kennung)?.host || '';
const eigeneAdresse = (req) => eigenerHost() ? 'https://' + eigenerHost() : grundadresse(req) + ablage.wurzel;
const html = (t) => t.replace(/[&<>"]/g, (z) => `&#${z.charCodeAt(0)};`);
const text = (wert, max) => String(wert ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// Name und Thema stehen schon in der ausgelieferten Seite, sonst blitzt beim Öffnen kurz das Standardthema auf
function seite(t) {
  const p = einstellungen(), name = html(feste.eintrag(ablage.kennung).name);
  t = t.replace('<title>Party', () => '<title>' + name);
  if (!t.includes('<style id="thema">')) return t;
  t = t.replace('<html ', `<html data-thema="${p.thema}" data-farbe="${p.handyfarbe}" `).replace('<style id="thema">', () => '<style id="thema">' + themaCss(p.thema));
  return t.replace(/(<svg id="kopf([12])"[^>]*>)/g, (_, svg, nr) => svg + kopfbild(p.thema, Number(nr)));
}

async function koerper(req, max) {
  const teile = []; let groesse = 0;
  for await (const t of req) { groesse += t.length; if (groesse > max) throw new Fehler(413, 'Das ist zu groß.'); teile.push(t); }
  return Buffer.concat(teile);
}
async function daten(req) {
  if (!(req.headers['content-type'] || '').startsWith('application/json')) throw new Fehler(415, 'JSON erwartet.');
  try { return JSON.parse(await koerper(req, 20000)) || {}; } catch (e) { throw e instanceof Fehler ? e : new Fehler(400, 'Die Anfrage ist unlesbar.'); }
}
function antwort(res, wert, status = 200) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(wert));
}

// Jedes Handy bekommt beim ersten Öffnen eine Kennung. Darüber zählt je Lied nur eine Stimme.
const GAST = /^[0-9a-f-]{36}$/;
function gastHolen(req, res) {
  let g = kekse(req).gast;
  if (!GAST.test(g || '')) {
    g = randomUUID();
    res.setHeader('set-cookie', `gast=${g}; Path=/; Max-Age=15552000; HttpOnly; SameSite=Lax${sicher(req) ? '; Secure' : ''}`);
  }
  return g;
}
function gastPflicht(req) {
  const g = kekse(req).gast;
  if (!GAST.test(g || '')) throw new Fehler(403, 'Bitte die Seite neu laden und Cookies erlauben.');
  return g;
}

const adminMarke = () => createHmac('sha256', haupt.lesen('geheim')).update('admin|' + KENNWORT).digest('hex');
const gleich = (a, b) => { const h = (x) => createHmac('sha256', 'v').update(String(x)).digest(); return timingSafeEqual(h(a), h(b)); };
// Admins melden sich mit E-Mail und Passwort an. ADMIN_KENNWORT gilt, bis der erste angelegt ist, und danach als Notschlüssel, damit sich niemand aussperrt.
// Früher gab es genau einen Admin (adminkonto) und je Veranstaltung genau einen Zugang (zugang). Die gelten weiter, bis die Liste das erste Mal gespeichert wird.
const admins = () => haupt.lesen('adminkonten', null) || [haupt.lesen('adminkonto', null)].filter(Boolean);
const adminsMerken = (nutzer) => { haupt.merken('adminkonten', nutzer); haupt.merken('adminkonto', null); };
const djs = (v) => v?.zugaenge || [v?.zugang].filter(Boolean);
const djsMerken = (kennung, nutzer) => feste.aendern(kennung, { zugaenge: nutzer, zugang: undefined });
const ersetzt = (nutzer, alt, neu) => nutzer.map((z) => z.mail === alt.mail && z.wert === alt.wert ? neu : z); // hat inzwischen jemand das Passwort geändert, bleibt das
// Legt einen Nutzer an oder ändert den mit der Adresse d.alt. Die Liste wird erst nach dem Rechnen gelesen, damit zwei gleichzeitige Änderungen sich nicht überschreiben.
async function nutzerSpeichern(d, lesen, speichern) {
  const bisher = d.alt ? finden(lesen(), d.alt) : null;
  if (d.alt && !bisher) throw new Fehler(404, 'Diesen Nutzer gibt es nicht mehr.');
  const z = await zugangAus(d, bisher, klage), nutzer = lesen();
  if (z.mail !== bisher?.mail && finden(nutzer, z.mail)) throw new Fehler(409, 'Diese E-Mail-Adresse hat hier schon einen Zugang.');
  if (bisher && !finden(nutzer, bisher.mail)) throw new Fehler(404, 'Diesen Nutzer gibt es nicht mehr.');
  speichern(bisher ? nutzer.map((x) => x.mail === bisher.mail ? z : x) : [...nutzer, z]);
  return z;
}
const kontoMarke = (z) => createHmac('sha256', haupt.lesen('geheim')).update(`adminkonto|${z.mail}|${z.wert}`).digest('hex');
const adminVon = (req) => { const k = kekse(req).admin || ''; return admins().find((z) => gleich(k, kontoMarke(z))); };
const istAdmin = (req) => Boolean(KENNWORT) && gleich(kekse(req).admin || '', adminMarke()) || Boolean(adminVon(req));
const kennwortFehlt = () => !KENNWORT && !admins().length;
// Wer eine Veranstaltung ausrichtet, darf mit E-Mail und Passwort auf ihre DJ-Seite, aber nicht auf andere und nicht auf die Admin-Seite.
const djKeks = () => 'dj_' + ablage.kennung;
const djMarke = (z) => createHmac('sha256', haupt.lesen('geheim')).update(`dj|${ablage.kennung}|${z.mail}|${z.wert}`).digest('hex');
const istDj = (req) => { const k = kekse(req)[djKeks()] || ''; return istAdmin(req) || djs(feste.eintrag(ablage.kennung)).some((z) => gleich(k, djMarke(z))); };
const fehlversuche = new Map(), verschickt = new Map(); // Zeitpunkte je Veranstaltung (Verwaltung: ''), verschickte Mails je Nutzer
const zuOft = (wo, anzahl, spanne, wer = ablage.kennung) => { const z = (wo.get(wer) || []).filter((t) => Date.now() - t < spanne); wo.set(wer, z); return z.length >= anzahl; };

// ---------------------------------------------------------------- Lieder
const RANG = `SELECT s.*, COUNT(t.gast) AS stimmen, MAX(t.gast = ?) AS meine FROM song s JOIN stimme t ON t.song = s.id
  WHERE s.status = 'offen' GROUP BY s.id ORDER BY stimmen DESC, s.angelegt, s.id`;
const rangliste = (gast = '') => db.prepare(RANG).all(gast).map((s, i) => ({ id: s.id, platz: i + 1, titel: s.titel, interpret: s.interpret, cover: s.cover, stimmen: s.stimmen, meine: Boolean(s.meine), fehlt: s.spotify === '' }));
const mitStatus = (status) => db.prepare('SELECT id, titel, interpret, cover, deezer, gespielt FROM song WHERE status = ? ORDER BY gespielt DESC').all(status);

function stimmen(id, gast, an) {
  const s = db.prepare('SELECT status FROM song WHERE id = ?').get(id);
  if (!s) throw new Fehler(404, 'Dieses Lied steht nicht mehr auf der Liste.');
  if (s.status !== 'offen') throw new Fehler(409, s.status === 'laeuft' ? 'Das läuft gerade.' : 'Das lief schon.');
  if (an) db.prepare('INSERT OR IGNORE INTO stimme VALUES (?, ?, ?)').run(id, gast, Date.now());
  else {
    db.prepare('DELETE FROM stimme WHERE song = ? AND gast = ?').run(id, gast);
    db.prepare('DELETE FROM song WHERE id = ? AND platz IS NULL AND NOT EXISTS (SELECT 1 FROM stimme WHERE song = ?)').run(id, id);
  }
}

function markieren(treffer, gast) {
  const suche = db.prepare('SELECT s.id, s.status, COUNT(t.gast) AS stimmen, MAX(t.gast = ?) AS meine FROM song s LEFT JOIN stimme t ON t.song = s.id WHERE schluessel = ? GROUP BY s.id');
  return treffer.map((t) => {
    const s = suche.get(gast, schluessel(t.titel, t.interpret));
    return { ...t, id: s?.id ?? null, status: s?.status ?? 'neu', stimmen: s?.stimmen ?? 0, meine: Boolean(s?.meine) };
  });
}

const herkunft = (t) => t.spotify ? 'spotify' : t.deezer ? 'deezer' : null;
function aufnehmen(titel, interpret, bekannt = {}) {
  const s = schluessel(titel, interpret);
  db.prepare('INSERT OR IGNORE INTO song (schluessel, titel, interpret, deezer, spotify, cover, angelegt) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(s, titel, interpret, bekannt.deezer ?? null, bekannt.spotify ?? null, bekannt.cover ?? null, Date.now());
  db.prepare('UPDATE song SET herkunft = ? WHERE schluessel = ? AND herkunft IS NULL').run(herkunft(bekannt), s);
  return db.prepare('SELECT id FROM song WHERE schluessel = ?').get(s).id;
}

// Die Playlist: Lieder mit einem Platz, von oben nach unten gespielt.
const gemischt = () => einstellungen().wiederholen === 'gemischt';
const playlist = () => db.prepare(`SELECT * FROM song WHERE platz IS NOT NULL AND status = 'offen' ORDER BY ${gemischt() ? 'misch, platz' : 'platz'}, id`).all();
// Gespielte Lieder bleiben unten stehen. Von selbst laufen sie nur beim Wiederholen noch einmal, das älteste zuerst.
const vorbei = () => db.prepare(`SELECT * FROM song WHERE platz IS NOT NULL AND status = 'gespielt' ORDER BY ${gemischt() ? 'misch, ' : ''}gespielt, id`).all();
const nochmal = () => einstellungen().wiederholen === 'aus' ? [] : vorbei();
const spaeter = (n) => Date.now() + Math.random() * n / 2 * 210000; // gemischt: irgendwo in der hinteren Hälfte der nächsten Runde, damit nichts gleich noch einmal kommt
function mischen() {
  const setzen = db.prepare('UPDATE song SET misch = ? WHERE id = ?'), alt = vorbei();
  db.exec('BEGIN'); for (const s of playlist()) setzen.run(Math.random(), s.id); for (const s of alt) setzen.run(s.gespielt + Math.random() * alt.length / 2 * 210000, s.id); db.exec('COMMIT');
}
// Für die Wand: was als Nächstes aus der Playlist kommt. Was Spotify nicht findet, überspringt die Automatik.
const alsNaechstes = (anzahl) => { const p = einstellungen(); return [...playlist(), ...(db.prepare(RANG).all('').length ? [] : nochmal())].filter((s) => !(p.dienst === 'spotify' && s.spotify === '')).slice(0, anzahl).map((s) => ({ id: s.id, titel: s.titel, interpret: s.interpret, cover: s.cover })); };
// Spotify verbietet, seine Cover abzudunkeln. Für die Wand kommt deshalb das Cover desselben Lieds von Deezer.
const coverVersuch = new Map(); let coverSuche = false;
async function coverTauschen(lieder) {
  if (coverSuche) return;
  coverSuche = true; let n = 0;
  try {
    for (const s of lieder) {
      const wer = `${ablage.kennung}|${s.titel}|${s.interpret}`; // Nummern werden nach dem Leeren wieder vergeben
      if (s.cover && new URL(s.cover).hostname.endsWith('.dzcdn.net') || Date.now() < (coverVersuch.get(wer) || 0)) continue;
      if (++n > 3) return; // der Beamer fragt alle vier Sekunden, dann kommt ein neues laufendes Lied zuerst dran
      coverVersuch.set(wer, Date.now() + 600000); // gibt es keins, erst in zehn Minuten wieder
      try {
        const { deezer: nummer } = db.prepare('SELECT deezer FROM song WHERE id = ?').get(s.id) || {};
        let neu = nummer && (await deezer('/track/' + nummer).catch(() => null))?.album?.cover_medium;
        if (!neu) { const t = await nachschlagen(s.titel, s.interpret); neu = t?.deezer && t.cover; }
        if (neu) db.prepare('UPDATE song SET cover = ? WHERE id = ?').run(neu, s.id);
      } catch (e) { console.warn('Cover:', e.message); coverVersuch.set(wer, Date.now() + 15000); }
    }
  } finally { coverSuche = false; }
}
function ordnen(ids) {
  const setzen = db.prepare('UPDATE song SET platz = ? WHERE id = ?');
  db.exec('BEGIN'); ids.forEach((id, i) => setzen.run(i + 1, id)); db.exec('COMMIT');
}
function einreihen(id, vor) {
  if (!db.prepare("SELECT 1 FROM song WHERE id = ? AND status = 'offen'").get(id)) throw new Fehler(404, 'Dieses Lied steht nicht mehr auf der Liste.');
  const ids = playlist().map((s) => s.id).filter((x) => x !== id), stelle = ids.indexOf(vor);
  ids.splice(stelle < 0 ? ids.length : stelle, 0, id);
  if (!gemischt()) return ordnen(ids);
  const setzen = db.prepare('UPDATE song SET misch = ?, platz = COALESCE(platz, (SELECT MAX(platz) + 1 FROM song), 1) WHERE id = ?'); // die eigentliche Reihenfolge bleibt für später
  db.exec('BEGIN'); ids.forEach((x, i) => setzen.run(i + 1, x)); db.exec('COMMIT');
}
// Über das Menü auf Position 1 bis 3. Endet gerade zufällig das laufende Lied, startet das frisch hochgeschobene nicht sofort von selbst:
// Es wird geschont, die Automatik nimmt so lange das nächste andere. Von Hand (Vor, Abspielen) geht es jederzeit.
const SCHONFRIST = Number(process.env.SCHONFRIST ?? 60000), geschont = new Map();
const schont = (id) => geschont.get(ablage.kennung + '|' + id) > Date.now();
function hochschieben(id, position) {
  if (![1, 2, 3].includes(position)) throw new Fehler(400, 'Diese Position gibt es nicht.');
  const s = db.prepare('SELECT status FROM song WHERE id = ?').get(id);
  if (s?.status === 'laeuft') throw new Fehler(409, 'Das läuft gerade.');
  if (s?.status === 'gespielt') ADMIN.song({ id, aktion: 'zurueck' });
  einreihen(id, playlist().filter((x) => x.id !== id)[position - 1]?.id);
  for (const [k, bis] of geschont) if (bis < Date.now()) geschont.delete(k);
  geschont.set(ablage.kennung + '|' + id, Date.now() + SCHONFRIST);
}
// Ein gespieltes Lied nach oben ziehen holt es zurück. Unter den gespielten ändert es nur seinen Platz.
function verschieben(id, vor) {
  const alle = [...playlist(), ...vorbei()].filter((s) => s.id !== id), s = db.prepare('SELECT * FROM song WHERE id = ?').get(id), i = alle.findIndex((x) => x.id === vor);
  if (s?.status !== 'gespielt') return einreihen(id, vor);
  const danach = alle[i], davor = i < 0 ? alle.at(-1) : alle[i - 1];
  if (danach?.status === 'offen' || (davor?.status !== 'gespielt' && (danach || davor))) { ADMIN.song({ id, aktion: 'zurueck' }); return einreihen(id, vor); }
  const feld = gemischt() ? 'misch' : 'gespielt', a = davor?.[feld], b = danach?.[feld];
  if (a ?? b) db.prepare(`UPDATE song SET ${feld} = ? WHERE id = ?`).run(a == null ? b - 1 : b == null ? a + 1 : (a + b) / 2, id);
}
// Vorschläge, wie das angefangene Wort weitergeht: Interpreten und Titel. Für die Suche der Gäste und der DJ-Seite.
function vervollstaendigen(q, lieder, namen = []) {
  const klein = q.toLowerCase(), woerter = new Map();
  for (const n of [...namen, ...lieder.map((l) => l.interpret), ...lieder.map((l) => l.titel.replace(/ [-(\[].*/, ''))]) {
    const k = n.toLowerCase();
    if (k !== klein && (k.startsWith(klein) || k.includes(' ' + klein)) && !woerter.has(k)) woerter.set(k, n);
  }
  const vorn = (n) => n.toLowerCase().startsWith(klein) ? 0 : 1;
  return [...woerter.values()].sort((a, b) => vorn(a) - vorn(b)).slice(0, 5);
}
async function djSuche(q) {
  const beiSpotify = einstellungen().dienst === 'spotify' && spotify.verbunden(ablage);
  const { lieder, namen } = beiSpotify ? await spotify.suchen(ablage, q) : { lieder: await suchen(q), namen: [] };
  return { quelle: beiSpotify ? 'spotify' : 'deezer', lieder, woerter: vervollstaendigen(q, lieder, namen) };
}
// Hörprobe (30 Sekunden) von Deezer, sonst von Apple, egal womit gespielt wird: Spotify kann nur auf einem Gerät zugleich spielen. Die Adresse gilt nur kurz.
const probenlied = (d) => d.get('id') ? db.prepare('SELECT id, titel, interpret, deezer FROM song WHERE id = ?').get(Number(d.get('id'))) : d.get('spotify') ? spotify.ausSuche(d.get('spotify')) : ausSuche(d.get('deezer'));
const probenquelle = new Map(); // Lied -> Link zu Apple, wenn die letzte Hörprobe von dort kam
async function hoerprobe(d) {
  const s = probenlied(d);
  if (!s) throw new Fehler(404, 'Dieses Lied steht nicht mehr auf der Liste.');
  const probe = async (nr) => { const url = nr && /^\d+$/.test(nr) ? (await deezer('/track/' + nr)).preview : ''; return url && new URL(url).protocol === 'https:' ? url : ''; };
  const wer = schluessel(s.titel, s.interpret); let url = '', gestoert = null;
  probenquelle.delete(wer);
  const vonApple = async () => {
    const apple = await appleProbe(s.titel, s.interpret).catch((e) => { gestoert = e; });
    if (apple) { probenquelle.set(wer, apple.link); if (probenquelle.size > 500) probenquelle.delete(probenquelle.keys().next().value); }
    return apple?.url;
  };
  const zuerstApple = d.get('quelle') === 'apple'; // so in den Einstellungen gewählt, der andere Dienst springt jeweils ein
  if (zuerstApple && (url = await vonApple())) return url;
  url = await probe(s.deezer).catch(() => '');
  if (!url) try {
    const t = await nachschlagen(s.titel, s.interpret);
    if (t?.deezer && t.deezer !== s.deezer) url = await probe(t.deezer);
    if (url && s.id && !s.deezer) db.prepare('UPDATE song SET deezer = ? WHERE id = ? AND deezer IS NULL').run(t.deezer, s.id);
  } catch (e) { gestoert = e; }
  if (url || (!zuerstApple && (url = await vonApple()))) return url;
  if (gestoert) throw gestoert;
  throw new Fehler(404, 'Zu diesem Lied gibt es keine Hörprobe.');
}
function trefferLesen(d) {
  const t = d.spotify ? spotify.ausSuche(d.spotify) : ausSuche(d.deezer);
  if (!t) throw new Fehler(404, 'Bitte such das Lied noch einmal.');
  return { titel: text(t.titel, 120), interpret: text(t.interpret, 120), spotify: t.spotify ?? null, deezer: t.deezer ?? null, cover: t.cover ?? null };
}
function trefferEinreihen(d) {
  const t = trefferLesen(d), id = aufnehmen(t.titel, t.interpret, t);
  if (db.prepare('SELECT status FROM song WHERE id = ?').get(id).status === 'laeuft') throw new Fehler(409, 'Das läuft gerade.');
  fassung(id, t);
  if (d.position) return hochschieben(id, d.position);
  if (d.vor !== id || !playlist().some((s) => s.id === id)) einreihen(id, d.vor); // sonst steht es schon genau dort
}
function fassung(id, t) {
  if (t.spotify) db.prepare('UPDATE song SET anfang = NULL, ende = NULL, dauer = NULL WHERE id = ? AND spotify IS NOT ?').run(id, t.spotify); // eine andere Aufnahme: die gekürzten Stellen passen nicht mehr
  // Gab es das Lied schon, gilt jetzt genau die gewählte Fassung. Schon Gespieltes darf noch einmal kommen.
  db.prepare("UPDATE song SET status = 'offen', gespielt = NULL, spotify = COALESCE(?, spotify), deezer = COALESCE(?, deezer), cover = COALESCE(cover, ?), herkunft = COALESCE(?, herkunft) WHERE id = ?").run(t.spotify, t.deezer, t.cover, herkunft(t), id);
}
function anhaengen(nummer) {
  const da = new Set(playlist().map((s) => s.id)), neu = [];
  for (const t of db.prepare('SELECT * FROM playlisttitel WHERE playlist = ? ORDER BY pos').all(nummer)) {
    const id = aufnehmen(t.titel, t.interpret, t);
    if (!da.has(id) && db.prepare("SELECT 1 FROM song WHERE id = ? AND status = 'offen'").get(id)) neu.push(id);
  }
  const n = db.prepare('SELECT COALESCE(MAX(platz), 0) AS n FROM song').get().n, setzen = db.prepare('UPDATE song SET platz = ?, misch = ? WHERE id = ?'), misch = gemischt() ? da.size + neu.length : 1;
  db.exec('BEGIN'); neu.forEach((id, i) => setzen.run(n + i + 1, Math.random() * misch, id)); db.exec('COMMIT');
}

function wuenschen(d, gast) {
  const quelle = (d.deezer && ausSuche(d.deezer)) || d;
  const titel = text(quelle.titel, 120), interpret = text(quelle.interpret, 120);
  if (!titel || !interpret) throw new Fehler(400, 'Bitte Titel und Interpret angeben.');
  const s = schluessel(titel, interpret);
  if (s === '|') throw new Fehler(400, 'Bitte Titel und Interpret angeben.');
  const bekannt = db.prepare('SELECT deezer, spotify, cover FROM playlisttitel WHERE schluessel = ? ORDER BY deezer IS NULL').get(s) || (quelle === d ? {} : quelle);
  const id = aufnehmen(titel, interpret, bekannt);
  stimmen(id, gast, true);
  if (!bekannt.deezer) nachschlagen(titel, interpret).then((t) => {
    if (t) db.prepare('UPDATE song SET deezer = COALESCE(deezer, ?), cover = COALESCE(cover, ?) WHERE id = ?').run(t.deezer, t.cover, id);
  }).catch((e) => console.warn('Nachschlagen:', e.message));
  return id;
}

// Vorschläge für die Gäste: zuerst die Playlists der Admins, bei mehreren reihum gemischt, dann die eingebauten Partyhits.
const vorschlaege = () => [...db.prepare('SELECT titel, interpret, deezer, cover FROM playlisttitel ORDER BY pos, playlist').all(), ...VORSCHLAEGE];
const einmal = (treffer) => { const da = new Set(); return treffer.filter((t) => { const s = schluessel(t.titel, t.interpret); return !da.has(s) && da.add(s); }); };

// ---------------------------------------------------------------- Fotos
const fotoWeg = (id) => join(ablage.ordner, 'fotos', `${id}.jpg`);
const fotos = (anzahl) => db.prepare('SELECT id, name, text, zeit FROM foto WHERE sichtbar = 1 ORDER BY zeit DESC LIMIT ?').all(anzahl);

async function fotoAnnehmen(req, url, gast) {
  const p = einstellungen();
  if (!p.fotos) throw new Fehler(403, 'Fotos sind gerade geschlossen.');
  if (db.prepare('SELECT COUNT(*) AS n FROM foto WHERE gast = ?').get(gast).n >= 100) throw new Fehler(429, 'Von diesem Handy sind schon 100 Fotos da.');
  if (db.prepare('SELECT COUNT(*) AS n FROM foto').get().n >= 3000) throw new Fehler(507, 'Der Fotospeicher ist voll.');
  const bild = await koerper(req, 8 * 1024 * 1024);
  if (bild.length < 100 || bild[0] !== 0xff || bild[1] !== 0xd8 || bild[2] !== 0xff) throw new Fehler(415, 'Das ist kein Foto.');
  const id = randomUUID();
  writeFileSync(fotoWeg(id), bild);
  db.prepare('INSERT INTO foto VALUES (?, ?, ?, ?, ?, ?)').run(id, gast, text(url.searchParams.get('name'), 30), text(url.searchParams.get('text'), 40), p.freigabe ? 0 : 1, Date.now());
  return { id, wartet: p.freigabe };
}

function fotoZeigen(req, res, id) {
  const f = db.prepare('SELECT sichtbar, gast FROM foto WHERE id = ?').get(id);
  if (!f || !(f.sichtbar || f.gast === kekse(req).gast || istDj(req)) || !existsSync(fotoWeg(id))) throw new Fehler(404, 'Dieses Foto gibt es nicht.');
  res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': statSync(fotoWeg(id)).size, 'cache-control': 'private, max-age=3600' });
  createReadStream(fotoWeg(id)).pipe(res);
}

// ---------------------------------------------------------------- Admin
function adminStand(req) {
  const reihe = playlist(), stelle = new Map(reihe.map((s, i) => [s.id, i + 1]));
  return {
    ...einstellungen(), name: feste.eintrag(ablage.kennung).name, mitternacht: mitternacht(), jetzt: Date.now(), version: VERSION, test: TEST, adresse: eigeneAdresse(req),
    songs: rangliste().map((s) => ({ ...s, stelle: stelle.get(s.id) ?? null, link: deezerLink({ ...s, deezer: db.prepare('SELECT deezer FROM song WHERE id = ?').get(s.id).deezer }) })),
    playlist: reihe.map((s) => ({ id: s.id, titel: s.titel, interpret: s.interpret, fehlt: s.spotify === '', herkunft: s.herkunft, anfang: s.anfang, ende: s.ende, dauer: s.dauer, link: deezerLink(s) })),
    vorbei: vorbei().map((s) => ({ id: s.id, titel: s.titel, interpret: s.interpret, fehlt: s.spotify === '', herkunft: s.herkunft, anfang: s.anfang, ende: s.ende, dauer: s.dauer, link: deezerLink(s) })),
    laeuft: mitStatus('laeuft')[0] || null, pausiert: spieler().pausiert(), steht: einstellungen().dienst === 'spotify' && spieler().steht(), verlauf: einstellungen().dienst === 'spotify' ? spieler().verlauf(mitStatus('laeuft')[0]?.id) : null, gespielt: mitStatus('gespielt'),
    playlists: db.prepare('SELECT p.id, p.dienst, p.kennung, p.name, COUNT(t.id) AS anzahl, (SELECT cover FROM playlisttitel WHERE playlist = p.id AND cover IS NOT NULL ORDER BY pos LIMIT 1) AS cover FROM playlist p JOIN playlisttitel t ON t.playlist = p.id GROUP BY p.id ORDER BY p.zeit').all(), deezerprofil: Boolean(lesen('deezerprofil', '')),
    fotoliste: db.prepare('SELECT id, name, text, sichtbar, zeit FROM foto ORDER BY zeit DESC').all(),
    spotify: { eingerichtet: spotify.eingerichtet, verbunden: spotify.verbunden(ablage), darfListen: spotify.darfListen(ablage), https: eigeneAdresse(req).startsWith('https://'), fragen: !lesen('spotifygefragt', false), link: lesen('spotify', {}).link || null },
  };
}

const ANSICHTEN = ['liste', 'top3', 'grossunten', 'grossrechts', 'polaroidunten', 'polaroidrechts', 'vieleunten', 'vielerechts'];
const PRUEFEN = {
  modus: (w) => ['wechsel', 'liste', 'fotos', 'countdown'].includes(w), takt: (w) => [15, 30, 60, 120].includes(w),
  wuensche: (w) => typeof w === 'boolean', automatik: (w) => typeof w === 'boolean', wiederholen: (w) => ['aus', 'alle', 'gemischt'].includes(w), blenden: (w) => typeof w === 'boolean', fotos: (w) => typeof w === 'boolean', dienst: (w) => ['deezer', 'spotify'].includes(w),
  geraet: (w) => w === null || (typeof w?.id === 'string' && typeof w?.name === 'string' && w.id.length < 200 && w.name.length < 200), freigabe: (w) => typeof w === 'boolean',
  beamergroesse: (w) => Number.isInteger(w) && w >= 70 && w <= 130, handygroesse: (w) => Number.isInteger(w) && w >= 80 && w <= 140,
  thema: (w) => THEMEN.some((t) => t.id === w), handyfarbe: (w) => ['auto', 'hell', 'dunkel'].includes(w),
  ansichtenaus: (w) => Array.isArray(w) && new Set(w).size === w.length && w.every((n) => ANSICHTEN.includes(n)),
  countdown: (w) => typeof w === 'boolean', countdownab: (w) => /^([01]\d|2[0-3]):[0-5]\d$/.test(w), countdownzwischen: (w) => typeof w === 'boolean', countdownmal: (w) => [1, 2, 5, 10, 15, 30].includes(w),
};
const KUERZESTES = 10000;
const ADMIN = {
  einstellung(d) {
    const neu = Object.entries(d);
    if (!neu.length || neu.some(([n, w]) => !Object.hasOwn(PRUEFEN, n) || !PRUEFEN[n](w))) throw new Fehler(400, 'Diese Einstellung gibt es nicht.');
    if (d.wiederholen === 'gemischt' && !gemischt()) mischen();
    merken('party', { ...einstellungen(), ...d });
  },
  song(d) {
    if (d.aktion === 'spielen') {
      db.prepare("UPDATE song SET status = 'gespielt' WHERE status = 'laeuft' AND id <> ?").run(d.id);
      db.prepare("UPDATE song SET status = 'laeuft', gespielt = ?, misch = ? WHERE id = ?").run(Date.now(), spaeter(playlist().length + vorbei().length), d.id);
    } else if (d.aktion === 'fertig') db.prepare("UPDATE song SET status = 'gespielt' WHERE id = ?").run(d.id);
    else if (d.aktion === 'zurueck') {
      db.prepare("UPDATE song SET status = 'offen', gespielt = NULL WHERE id = ?").run(d.id);
      if (db.prepare('SELECT 1 FROM song WHERE id = ? AND (platz IS NOT NULL OR NOT EXISTS (SELECT 1 FROM stimme WHERE song = song.id))').get(d.id)) einreihen(d.id); // ohne Stimmen gehört es in die Playlist
    } else if (d.aktion === 'einreihen') verschieben(d.id, d.vor);
    else if (d.aktion === 'hoch') hochschieben(d.id, d.position);
    else if (d.aktion === 'kuerzen') { // null = ganz vom Anfang oder bis zum Schluss
      const gut = (w) => w === null || (Number.isInteger(w) && w > 0), s = db.prepare('SELECT dauer FROM song WHERE id = ?').get(d.id);
      if (!s) throw new Fehler(404, 'Dieses Lied steht nicht mehr auf der Liste.');
      if (!gut(d.anfang) || !gut(d.ende) || (d.ende ?? s.dauer ?? Infinity) - (d.anfang || 0) < KUERZESTES || d.ende > (s.dauer || Infinity)) throw new Fehler(400, 'So kurz darf das Lied nicht werden.');
      db.prepare('UPDATE song SET anfang = ?, ende = ? WHERE id = ?').run(d.anfang, d.ende, d.id);
    }
    else if (d.aktion === 'herausnehmen') {
      db.prepare('UPDATE song SET platz = NULL WHERE id = ?').run(d.id);
      db.prepare('DELETE FROM song WHERE id = ? AND NOT EXISTS (SELECT 1 FROM stimme WHERE song = ?)').run(d.id, d.id);
    }
    else if (d.aktion === 'entfernen') db.prepare('DELETE FROM song WHERE id = ?').run(d.id);
    else throw new Fehler(400, 'Unbekannte Aktion.');
  },
  treffer: trefferEinreihen,
  countdownlied(d) { merken('party', { ...einstellungen(), countdownlied: d.spotify || d.deezer ? trefferLesen(d) : null }); },
  foto(d) {
    if (d.aktion === 'zeigen' || d.aktion === 'ausblenden') db.prepare('UPDATE foto SET sichtbar = ? WHERE id = ?').run(d.aktion === 'zeigen' ? 1 : 0, d.id);
    else if (d.aktion === 'loeschen') { if (db.prepare('DELETE FROM foto WHERE id = ?').run(d.id).changes) rmSync(fotoWeg(d.id), { force: true }); }
    else throw new Fehler(400, 'Unbekannte Aktion.');
  },
  playlistweg(d) { // gewünschte Lieder bleiben in der Playlist
    db.prepare("DELETE FROM song WHERE status = 'offen' AND schluessel IN (SELECT schluessel FROM playlisttitel WHERE playlist = ?) AND NOT EXISTS (SELECT 1 FROM stimme WHERE song = song.id)").run(d.id);
    db.prepare("UPDATE song SET platz = NULL WHERE status <> 'offen' AND schluessel IN (SELECT schluessel FROM playlisttitel WHERE playlist = ?) AND NOT EXISTS (SELECT 1 FROM stimme WHERE song = song.id)").run(d.id);
    db.prepare('DELETE FROM playlist WHERE id = ?').run(d.id);
  },
  leeren() {
    db.exec("DELETE FROM stimme; DELETE FROM song WHERE platz IS NULL; UPDATE song SET status = 'offen', gespielt = NULL WHERE status = 'gespielt'"); // die Playlist beginnt von vorn
    for (const f of db.prepare('SELECT id FROM foto').all()) rmSync(fotoWeg(f.id), { force: true });
    db.exec('DELETE FROM foto');
  },
};

// Als Nächstes: die Playlist von oben. Ist sie leer, die Wünsche nach Stimmen, beim Wiederholen danach die Playlist noch einmal.
const naechste = () => [...playlist(), ...db.prepare(RANG).all(''), ...nochmal()];
const kandidaten = (vonSelbst) => {
  const alle = naechste().filter((s) => s.spotify !== ''); if (!vonSelbst) return alle;
  const rang = (s) => s.status === 'gespielt' ? 2 : schont(s.id) ? 1 : 0; // gibt es sonst nichts Neues, kommt das geschonte doch: besser als Stille
  return alle.sort((a, b) => rang(a) - rang(b));
};
const zurueckstellen = (id) => { ADMIN.song({ id, aktion: 'zurueck' }); einreihen(id, playlist().find((s) => s.id !== id)?.id); }; // ganz nach vorn, damit „Vor“ wieder dort landet
// Benutzen zwei Veranstaltungen dasselbe Spotify-Konto, steuert es die, die zuletzt ein Lied gestartet hat. Mit eigenen Konten stören sie sich nicht.
const spielt = () => { const nr = spotify.kontonummer(ablage); return nr ? 'spielt:' + nr : 'spielt'; };
const uebernehmen = (kennung) => { const wo = spielt(), vorher = haupt.lesen(wo, null); haupt.merken(wo, kennung); return vorher; };
const dran = () => [null, ablage.kennung].includes(haupt.lesen(spielt(), null));
const neuerSpieler = () => automatik({
  ablage, dran, uebernehmen: () => { const vorher = uebernehmen(ablage.kennung); return () => uebernehmen(vorher); }, kandidaten, geraet: () => einstellungen().geraet,
  an: () => { const p = einstellungen(); return dran() && p.dienst === 'spotify' && spotify.verbunden(ablage); }, automatisch: () => einstellungen().automatik, blenden: () => einstellungen().blenden,
  zuletzt: () => db.prepare("SELECT * FROM song WHERE status = 'gespielt' AND spotify IS NOT '' ORDER BY gespielt DESC LIMIT 20").all(),
  laeuftJetzt: () => db.prepare("SELECT * FROM song WHERE status = 'laeuft'").get(),
  alsLaufend: (id) => ADMIN.song({ id, aktion: 'spielen' }), alsFertig: (id) => ADMIN.song({ id, aktion: 'fertig' }),
  zurueckstellen, inListe: () => db.prepare('SELECT * FROM song').all(),
});
const alleSpieler = new Map();
const spieler = () => { const k = ablage.kennung; if (!alleSpieler.has(k)) alleSpieler.set(k, neuerSpieler()); return alleSpieler.get(k); };
setInterval(() => feste.alle(() => spieler().pruefen()), Number(process.env.AUTOMATIK_TAKT ?? 4000)).unref();

// ---------------------------------------------------------------- Countdown
// Läuft der Countdown auf der Wand ab, spielt das eingestellte Lied, ohne Ausblenden und genau einmal. Bei Deezer holt es sich die DJ-Seite, nur sie kommt an das Deezer-Fenster.
const countdownAn = () => { const p = einstellungen(); return Boolean(mitternacht()) && (p.countdown || p.modus === 'countdown'); };
const countdownAb = () => { const p = einstellungen(), [h, m] = p.countdownab.split(':').map(Number); return p.countdown && mitternacht() ? mitternacht() - (1440 - h * 60 - m) * 60000 : null; };
function countdownDran() {
  const { countdownlied } = einstellungen(), seit = Date.now() - mitternacht();
  if (!countdownlied || !countdownAn() || seit < 0 || seit > 60000 || lesen('countdownlief', null) === mitternacht()) return null;
  const id = aufnehmen(countdownlied.titel, countdownlied.interpret, countdownlied);
  merken('countdownlief', mitternacht()); fassung(id, countdownlied);
  return id;
}
async function countdownSpielen() {
  if (!einstellungen().countdownlied || einstellungen().dienst !== 'spotify' || !spotify.verbunden(ablage)) return;
  const id = countdownDran(); if (!id) return;
  for (let i = 0; i < 4; i++) {
    try { await spieler().sofort(db.prepare('SELECT * FROM song WHERE id = ?').get(id)); return; } catch (e) { console.warn('Countdown-Lied:', e.message); await new Promise((r) => setTimeout(r, 3000)); }
  }
}
setInterval(() => feste.alle(() => countdownSpielen().catch((e) => console.warn('Countdown-Lied:', e.message))), 250).unref();

// ---------------------------------------------------------------- Veranstaltungen
// Countdown und Neujahrsgruß gibt es nur an einem 31. Dezember.
function mitternacht() {
  if (process.env.MITTERNACHT) return Date.parse(process.env.MITTERNACHT);
  const [jahr, tag] = [feste.eintrag(ablage.kennung).datum.slice(0, 4), feste.eintrag(ablage.kennung).datum.slice(5)];
  return tag === '12-31' ? Date.parse(`${Number(jahr) + 1}-01-01T00:00:00+01:00`) : null;
}
const angaben = (d) => {
  const name = text(d.name, 60), datum = String(d.datum || '');
  if (!name) throw new Fehler(400, 'Bitte einen Namen angeben.');
  if (!/^20\d\d-\d\d-\d\d$/.test(datum) || !Date.parse(datum) || new Date(datum).toISOString().slice(0, 10) !== datum) throw new Fehler(400, 'Bitte ein Datum angeben.');
  return { name, datum };
};
const uebersicht = (req) => feste.liste().map(({ zugang, zugaenge, ...v }) => feste.in(v.kennung, () => ({
  ...v, thema: einstellungen().thema, nutzer: djs({ zugang, zugaenge }).map((z) => z.mail), wurzel: ablage.wurzel, adresse: eigeneAdresse(req),
  wuensche: db.prepare('SELECT COUNT(DISTINCT song) AS n FROM stimme').get().n, fotos: db.prepare('SELECT COUNT(*) AS n FROM foto').get().n,
  gaeste: db.prepare('SELECT COUNT(*) AS n FROM (SELECT gast FROM stimme UNION SELECT gast FROM foto)').get().n,
})));
const proxy = (versprechen) => versprechen.catch((e) => { throw new Fehler(502, e.message); });
const belegt = async (kennung) => feste.pruefen(kennung) || (subdomain.eingerichtet() ? proxy(subdomain.belegt(kennung)) : '');
const inArbeit = new Set(); // ein Zertifikat dauert bis zu einer Minute, ein zweiter Druck darf nichts doppelt anlegen
async function allein(kennung, tun) {
  if (inArbeit.has(kennung)) throw new Fehler(409, 'Diese Veranstaltung wird gerade eingerichtet.');
  inArbeit.add(kennung);
  try { return await tun(); } finally { inArbeit.delete(kennung); }
}
const mitThema = (d) => { if (d.thema !== undefined && !PRUEFEN.thema(d.thema)) throw new Fehler(400, 'Dieses Thema gibt es nicht.'); return (kennung) => { if (d.thema) feste.in(kennung, () => ADMIN.einstellung({ thema: d.thema })); }; };
const klage = (t) => { throw new Fehler(400, t); };
// Wer einen Zugang bekommt, erhält Benutzername, Passwort und Links per Mail. Das Ergebnis steht auf der Admin-Seite.
async function zugangSchicken(an, betreff, text) {
  if (!mail.eingerichtet) return { ok: false, text: `Keine Mail an ${an}: Der Mailversand ist noch nicht eingerichtet. Bitte gib die Zugangsdaten selbst weiter.` };
  try { await mail.senden(an, betreff, text); return { ok: true, text: `Die Zugangsdaten sind per Mail an ${an} unterwegs.` }; } catch (e) {
    console.error('Mail:', e.message); return { ok: false, text: `Die Mail an ${an} ging nicht raus. Bitte gib die Zugangsdaten selbst weiter.` };
  }
}
const zugangsdaten = (an, passwort) => `Benutzername: ${an}\nPasswort: ${passwort}\n`;
const VERANSTALTUNG = {
  async neu(d) {
    const kennung = String(d.kennung || ''), v = { ...angaben(d), zugaenge: [await zugangAus(d, null, klage)] }, fehler = await belegt(kennung), themaSetzen = mitThema(d);
    if (fehler) throw new Fehler(400, fehler);
    await allein(kennung, async () => { if (feste.eintrag(kennung)) throw new Fehler(409, 'Diese Adresse ist schon vergeben.'); feste.anlegen({ kennung, ...v, beendet: false, ...(subdomain.eingerichtet() && await proxy(subdomain.einrichten(kennung))) }); themaSetzen(kennung); });
  },
  async subdomain(d, v) { // für Veranstaltungen, die noch auf der Hauptadresse liegen
    if (v.host || !subdomain.eingerichtet()) throw new Fehler(409, 'Hier geht keine eigene Subdomain.');
    const fehler = await proxy(subdomain.belegt(v.kennung)); if (fehler) throw new Fehler(409, fehler);
    await allein(v.kennung, async () => { feste.aendern(v.kennung, await proxy(subdomain.einrichten(v.kennung))); });
  },
  aendern(d, v) { const neu = angaben(d), themaSetzen = mitThema(d); feste.aendern(v.kennung, neu); themaSetzen(v.kennung); },
  async nutzer(d, v) { await nutzerSpeichern(d, () => djs(feste.eintrag(v.kennung)), (nutzer) => djsMerken(v.kennung, nutzer)); },
  nutzerweg: (d, v) => djsMerken(v.kennung, djs(v).filter((z) => z.mail !== mailForm(d.mail))), // auch der letzte darf weg, Admins kommen immer auf die DJ-Seite
  adresszeile: (d, v) => feste.aendern(v.kennung, { adresseZeigen: d.an === true }), // Adresse unter dem QR-Code auf dem Beamer
  beenden(d, v) { // schließt Wünsche und Fotos, alles bleibt gespeichert
    feste.in(v.kennung, () => ADMIN.einstellung({ wuensche: d.an !== true, fotos: d.an !== true }));
    feste.aendern(v.kennung, { beendet: d.an === true });
    if (d.an === true) feste.in(v.kennung, () => { if (dran()) uebernehmen(''); }); // Spotify nicht weiter steuern
  },
  async loeschen(d, v) {
    if (!v.beendet) throw new Fehler(409, 'Bitte die Veranstaltung zuerst beenden.');
    await allein(v.kennung, async () => { if (v.host && subdomain.eingerichtet()) await proxy(subdomain.entfernen(v)); });
    feste.loeschen(v.kennung); for (const m of [alleSpieler, fehlversuche]) m.delete(v.kennung);
    for (const k of verschickt.keys()) if (k.startsWith(v.kennung + '|')) verschickt.delete(k);
  },
};

// Deezer spielt in einem eigenen Browserfenster. Der Server sucht nur das Lied aus und merkt sich, was läuft.
async function deezerNummer(s) {
  if (s.deezer) return s.deezer;
  const t = await nachschlagen(s.titel, s.interpret).catch(() => null);
  if (t?.deezer) db.prepare('UPDATE song SET deezer = ? WHERE id = ?').run(t.deezer, s.id);
  return t?.deezer || null;
}
async function deezerSteuern(aktion, id) {
  const jetzt = db.prepare("SELECT * FROM song WHERE status = 'laeuft'").get();
  const davor = () => db.prepare("SELECT * FROM song WHERE status = 'gespielt' ORDER BY gespielt DESC LIMIT 20").all();
  const wahl = { spielen: () => db.prepare('SELECT * FROM song WHERE id = ?').all(Number(id) || 0), start: () => jetzt ? [jetzt] : naechste(), vor: naechste, zurueck: () => [...davor(), ...(jetzt ? [jetzt] : [])] }[aktion]();
  for (const s of wahl.slice(0, 20)) {
    const nummer = await deezerNummer(s); if (!nummer) continue; // bei Deezer nicht zu finden: überspringen
    ADMIN.song({ id: s.id, aktion: 'spielen' });
    if (aktion === 'zurueck' && jetzt && jetzt.id !== s.id) zurueckstellen(jetzt.id);
    return { id: s.id, nummer };
  }
  if (aktion === 'spielen' && wahl.length) throw new Fehler(404, `Deezer findet „${wahl[0].titel}“ nicht.`);
  return null;
}

// ---------------------------------------------------------------- Wege
const suchzaehler = new Map();
setInterval(() => suchzaehler.clear(), 60000).unref();

// Was es auf der Hauptadresse außer /api/veranstaltungen und den Dateien der Oberfläche gibt
const VERWALTUNG = new Set(['/admin', '/gesund', '/robots.txt', '/api/admin/anmelden', '/api/admin/vergessen', '/api/admin/abmelden', '/api/spotify/zurueck']);
async function bearbeiten(req, res, url, weg) {
  const post = req.method === 'POST';
  if (!post && req.method !== 'GET' && req.method !== 'HEAD') throw new Fehler(405, 'Das geht hier nicht.');
  if (ablage.basis && (WEGE[weg] || weg.endsWith('.html')) && weg !== '/admin') { res.writeHead(302, { location: '/admin' }); return res.end(); } // Wand, DJ- und Handyseite gibt es nur bei einer Veranstaltung
  if (ablage.basis && !(weg.startsWith('/api/veranstaltungen') || VERWALTUNG.has(weg) || !post && dateien.has(weg))) throw new Fehler(404, 'Diese Seite gibt es nicht.');
  if (weg.startsWith('/api/veranstaltungen') && !ablage.basis) throw new Fehler(404, 'Diese Seite gibt es nicht.');
  if (weg.startsWith('/api/veranstaltungen') && !process.env.ADRESSE && sicher(req) && istAdmin(req)) { // ohne ADRESSE gilt die, unter der die Admin-Seite offen ist
    const hier = `https://${req.headers.host}`;
    if (hier !== haupt.lesen('hauptadresse', '')) { haupt.merken('hauptadresse', hier); subdomain.setzeHauptadresse(hier); }
  }

  if (!post) {
    if (weg === '/gesund') return antwort(res, { ok: true, version: VERSION });
    if (weg === '/robots.txt') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('User-agent: *\nDisallow: /\n'); }
    if (weg === '/qr.svg' || weg === '/qr-kamera.svg') {
      const q = qrcode(0, 'M'); q.addData(eigeneAdresse(req) + (weg === '/qr-kamera.svg' ? '/kamera' : '')); q.make();
      const n = q.getModuleCount(); let d = '';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
      res.writeHead(200, { 'content-type': TYP['.svg'], 'cache-control': 'no-cache' });
      return res.end(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><path fill="#2b0d26" d="${d}"/></svg>`);
    }
    if (weg === '/admin' && !ablage.basis) { res.writeHead(302, { location: grundadresse(req) + '/admin' }); return res.end(); }
    const f = dateien.get(WEGE[weg] || weg);
    if (f) {
      if (weg === '/' || weg === '/kamera') gastHolen(req, res);
      res.writeHead(200, { 'content-type': f.typ, 'cache-control': weg.startsWith('/schrift/') ? 'public, max-age=604800' : 'no-cache' });
      return res.end(f.typ.startsWith('text/html') && !ablage.basis ? seite(String(f.inhalt)) : f.inhalt);
    }
    const foto = /^\/fotos\/([0-9a-f-]{36})\.jpg$/.exec(weg);
    if (foto) return fotoZeigen(req, res, foto[1]);

    if (weg === '/api/stand') {
      const gast = gastHolen(req, res), p = einstellungen();
      return antwort(res, { version: VERSION, name: feste.eintrag(ablage.kennung).name, songs: rangliste(gast), laeuft: mitStatus('laeuft')[0] || null, gespielt: mitStatus('gespielt').slice(0, 30), fotos: fotos(6), wuenscheOffen: p.wuensche, fotosOffen: p.fotos, freigabe: p.freigabe, groesse: p.handygroesse, thema: p.thema, farbe: p.handyfarbe, test: TEST });
    }
    if (weg === '/api/suche') {
      const gast = gastHolen(req, res), q = text(url.searchParams.get('q'), 80);
      if (q.length < 2) return antwort(res, { treffer: markieren(einmal(vorschlaege()).slice(0, 150), gast).filter((t) => t.status === 'neu' || t.status === 'offen').slice(0, 60) });
      const n = (suchzaehler.get(gast) || 0) + 1; suchzaehler.set(gast, n);
      if (n > 60) throw new Fehler(429, 'Kurz durchatmen, gleich geht die Suche weiter.');
      const wort = q.toLowerCase(), da = markieren([...rangliste(), ...vorschlaege()].filter((s) => `${s.titel} ${s.interpret}`.toLowerCase().includes(wort)).slice(0, 40), gast);
      let neu = [], ausfall = false; // Gäste suchen nie bei Spotify: Tippen viele zugleich, sperrt Spotify sonst auch das Abspielen
      try { neu = markieren(await suchen(q), gast); } catch (e) { console.warn('Suche:', e.message); ausfall = true; }
      const treffer = einmal([...da.slice(0, 8), ...neu]).slice(0, 14);
      return antwort(res, { treffer, woerter: vervollstaendigen(q, treffer), ausfall });
    }
    if (weg === '/api/wand') {
      const p = einstellungen(), songs = rangliste(), laeuft = mitStatus('laeuft')[0] || null, gleich = alsNaechstes(3);
      coverTauschen([laeuft, ...gleich, ...songs.slice(0, 11)].filter(Boolean)).catch((e) => console.warn('Cover:', e.message));
      return antwort(res, { version: VERSION, modus: p.modus, takt: p.takt, ansichtenAus: p.ansichtenaus, countdownAn: countdownAn(), countdownAb: countdownAb(), countdownMal: p.countdownzwischen ? p.countdownmal : 0, groesse: p.beamergroesse, thema: p.thema, jetzt: Date.now(), name: feste.eintrag(ablage.kennung).name, mitternacht: mitternacht(), adresse: eigeneAdresse(req).replace(/^https?:\/\//, ''), adresseZeigen: feste.eintrag(ablage.kennung).adresseZeigen === true, songs: songs.slice(0, 11), stimmen: songs.reduce((n, s) => n + s.stimmen, 0), laeuft, gleich, fotos: fotos(60) });
    }
    if (weg === '/api/admin/stand') {
      const mitMail = djs(feste.eintrag(ablage.kennung)).length + admins().length > 0;
      if (!istDj(req)) return antwort(res, { angemeldet: false, kennwortFehlt: !mitMail && kennwortFehlt(), mitMail }, 401);
      return antwort(res, { angemeldet: true, ...adminStand(req) });
    }
    if (weg === '/api/veranstaltungen/zugang') {
      if (!istAdmin(req)) throw new Fehler(401, 'Bitte anmelden.');
      const [fehler, post] = await Promise.all([subdomain.eingerichtet() ? subdomain.zugang() : '', mail.problem()]);
      return antwort(res, { hinweis: subdomain.hindernis(), fehler, mail: post });
    }
    if (weg === '/api/veranstaltungen/frei') {
      if (!istAdmin(req)) throw new Fehler(401, 'Bitte anmelden.');
      return antwort(res, { grund: await belegt(url.searchParams.get('kennung') || '') });
    }
    if (weg === '/api/veranstaltungen') {
      if (!istAdmin(req)) return antwort(res, { angemeldet: false, kennwortFehlt: kennwortFehlt(), mitMail: admins().length > 0 }, 401);
      return antwort(res, { admins: admins().map((z) => z.mail), ich: adminVon(req)?.mail || '', veranstaltungen: uebersicht(req), grundadresse: grundadresse(req).replace(/^https?:\/\//, ''), basis: subdomain.eingerichtet() ? subdomain.basis : '', version: VERSION, test: TEST });
    }
    if (weg === '/api/admin/konto') {
      if (!istDj(req)) throw new Fehler(401, 'Bitte anmelden.');
      try { return antwort(res, { playlists: await playlists.ausKonto(ablage, url.searchParams.get('dienst')) }); } catch (e) { throw new Fehler(502, e.message); }
    }
    if (weg === '/api/admin/vorhoeren') { // als Weiterleitung, damit der Browser das Lied noch im selben Klick starten darf
      if (!istDj(req)) throw new Fehler(401, 'Bitte anmelden.');
      let ziel;
      try { ziel = await hoerprobe(url.searchParams); } catch (e) { if (e instanceof Fehler) throw e; console.warn('Hörprobe:', e.message); throw new Fehler(502, 'Die Hörprobe klappt gerade nicht.'); }
      res.writeHead(302, { location: ziel, 'cache-control': 'no-store' }); return res.end();
    }
    if (weg === '/api/admin/probenquelle') { // null: von Deezer
      if (!istDj(req)) throw new Fehler(401, 'Bitte anmelden.');
      const s = probenlied(url.searchParams); return antwort(res, { apple: s ? probenquelle.get(schluessel(s.titel, s.interpret)) ?? null : null });
    }
    if (weg === '/api/admin/suche') {
      if (!istDj(req)) throw new Fehler(401, 'Bitte anmelden.');
      const q = text(url.searchParams.get('q'), 80);
      if (q.length < 2) return antwort(res, { lieder: [], woerter: [] });
      try { return antwort(res, await djSuche(q)); } catch (e) {
        console.warn('DJ-Suche:', e.message);
        throw new Fehler(502, e.status === 429 ? 'Spotify macht gerade Pause mit der Suche. Bitte gleich noch einmal versuchen.' : 'Die Suche klappt gerade nicht. Bitte gleich noch einmal versuchen.');
      }
    }
    if (weg === '/api/spotify/zurueck') { // Bei Spotify ist nur die Hauptadresse eingetragen. Von dort geht es zur Veranstaltung, die gefragt hat.
      const code = url.searchParams.get('code'), zustand = url.searchParams.get('state') || '', a = spotify.anfrage(zustand);
      if (!a) throw new Fehler(400, 'Diese Anmeldung bei Spotify ist abgelaufen. Bitte auf der DJ-Seite neu verbinden.');
      const nach = (ort) => { res.writeHead(302, { location: a.ort + ort }); res.end(); };
      if (a.kennung !== ablage.kennung) return nach('/api/spotify/zurueck' + url.search);
      if (!istDj(req) || !gleich(kekse(req).spotify || '', zustand)) throw new Fehler(403, 'Bitte im selben Browser auf der DJ-Seite neu verbinden.'); // sonst verbände ein zugeschickter Link ein fremdes Konto
      if (!code) return nach('/dj?spotify=abgelehnt');
      try { await spotify.angemeldet(ablage, zustand, code); } catch (e) { console.warn('Spotify-Anmeldung:', e.message); return nach('/dj?spotify=' + (e.status === 403 ? 'freischalten' : 'fehler')); }
      merken('spotifygefragt', true); ADMIN.einstellung({ dienst: 'spotify', geraet: null });
      return nach('/dj');
    }
    if (weg.startsWith('/api/spotify/')) {
      if (!istDj(req)) throw new Fehler(401, 'Bitte anmelden.');
      if (weg === '/api/spotify/geraete') {
        try { return antwort(res, { geraete: await spotify.geraete(ablage) }); } catch (e) { throw new Fehler(502, e.message); }
      }
      if (weg === '/api/spotify/verbinden' && spotify.eingerichtet) {
        const { zustand, adresse } = spotify.anmelden(ablage.kennung, eigeneAdresse(req), grundadresse(req) + '/api/spotify/zurueck');
        res.writeHead(302, { location: adresse, 'set-cookie': `spotify=${zustand}; Path=/; Max-Age=600; HttpOnly; SameSite=Lax${sicher(req) ? '; Secure' : ''}` }); return res.end();
      }
    }
    throw new Fehler(404, 'Diese Seite gibt es nicht.');
  }

  if (weg === '/api/wunsch' || weg === '/api/stimme') {
    const gast = gastPflicht(req), d = await daten(req);
    if (!einstellungen().wuensche) throw new Fehler(403, 'Musikwünsche sind gerade geschlossen.');
    if (weg === '/api/wunsch') return antwort(res, { id: wuenschen(d, gast) });
    stimmen(Number(d.id) || 0, gast, d.an === true);
    return antwort(res, { ok: true });
  }
  if (weg === '/api/foto') return antwort(res, await fotoAnnehmen(req, url, gastPflicht(req)));

  const keks = (name, wert, dauer = 1209600) => res.setHeader('set-cookie', `${name}=${wert}; Path=/; Max-Age=${dauer}; HttpOnly; SameSite=Lax${sicher(req) ? '; Secure' : ''}`);
  if (weg === '/api/admin/anmelden') { // seite 'admin': Dort hilft der Zugang einer Veranstaltung nicht
    const d = await daten(req), v = feste.eintrag(ablage.kennung), chefs = admins(), eigene = d.seite === 'admin' ? [] : djs(v);
    if (zuOft(fehlversuche, 10, 60000)) throw new Fehler(429, 'Zu viele Versuche. Bitte eine Minute warten.');
    if (KENNWORT && gleich(d.kennwort || '', KENNWORT)) { keks('admin', adminMarke()); return antwort(res, { ok: true }); }
    fehlversuche.get(ablage.kennung).push(Date.now()); // vor dem Rechnen, sonst hilft gleichzeitiges Probieren
    const a = await anmeldenBei(chefs, d.mail, d.kennwort), z = !a && await anmeldenBei(eigene, d.mail, d.kennwort);
    if (!a && !z) throw new Fehler(401, chefs.length || eigene.length ? 'E-Mail-Adresse oder Passwort stimmt nicht.' : 'Das Passwort stimmt nicht.');
    fehlversuche.get(ablage.kennung).pop();
    if (a) { if (a.neu !== a.alt) adminsMerken(ersetzt(admins(), a.alt, a.neu)); keks('admin', kontoMarke(a.neu)); }
    else { if (z.neu !== z.alt) djsMerken(v.kennung, ersetzt(djs(feste.eintrag(v.kennung)), z.alt, z.neu)); keks(djKeks(), djMarke(z.neu)); }
    return antwort(res, { ok: true });
  }
  if (weg === '/api/admin/vergessen') {
    const d = await daten(req), v = feste.eintrag(ablage.kennung), chefs = admins(), eigene = d.seite === 'admin' ? [] : djs(v);
    if (!chefs.length && !eigene.length) throw new Fehler(404, 'Hier gibt es noch keinen Zugang mit E-Mail-Adresse.');
    if (!mail.eingerichtet) throw new Fehler(503, 'Der Mailversand ist noch nicht eingerichtet.');
    const schicken = async (bereich, alt, speichern, name, ort) => {
      const wer = `${bereich}|${alt?.mail}`;
      if (!alt || zuOft(verschickt, 3, 3600000, wer)) return;
      verschickt.get(wer).push(Date.now());
      const { passwort, zugang } = await neuesPasswort(alt), wo = ort ? `Anmelden: ${ort}\n\n` : '';
      speichern(zugang);
      mail.senden(zugang.mail, `Neues Passwort für ${name}`, `Hallo,\n\ndein neues Passwort für „${name}“ lautet:\n\n${passwort}\n\n${wo}Es gilt ab deiner ersten Anmeldung damit und muss innerhalb von 24 Stunden benutzt werden. Bis dahin gilt auch das alte.\n\nHast du kein neues Passwort angefordert, dann kannst du diese Mail ignorieren.\n`)
        .catch((e) => { verschickt.get(wer)?.pop(); console.error('Mail:', e.message); });
    }; // nie eine Adresse aus der Anfrage verschicken
    const eigener = finden(eigene, d.mail), chef = finden(chefs, d.mail);
    if (eigener) await schicken(v.kennung, eigener, (z) => djsMerken(v.kennung, ersetzt(djs(feste.eintrag(v.kennung)), eigener, z)), v.name, eigenerHost() || subdomain.hauptadresse ? eigeneAdresse(req) + '/dj' : '');
    else await schicken('', chef, (z) => adminsMerken(ersetzt(admins(), chef, z)), 'Knauff Party Hub', subdomain.hauptadresse && subdomain.hauptadresse + '/admin');
    return antwort(res, { ok: true }); // dieselbe Antwort, ob die Adresse stimmt oder nicht
  }
  if (weg === '/api/admin/abmelden') { await daten(req); keks('admin', '', 0); return antwort(res, { ok: true }); }
  if (weg === '/api/veranstaltungen/konto') {
    if (!istAdmin(req)) throw new Fehler(401, 'Bitte anmelden.');
    const d = await daten(req), ich = adminVon(req)?.mail, z = await nutzerSpeichern(d, admins, adminsMerken), selbst = Boolean(ich) && mailForm(d.alt) === ich;
    if (selbst || admins().length === 1) keks('admin', kontoMarke(z)); // andere Geräte melden sich damit neu an
    const post = selbst || !d.passwort ? null : await zugangSchicken(z.mail, 'Dein Zugang zum Knauff Party Hub', `Hallo,\n\ndein Benutzer für die Admin-Seite ist eingerichtet.\n\n${zugangsdaten(z.mail, d.passwort)}\nAdmin-Seite: ${grundadresse(req)}/admin\n\nDamit kommst du auch auf jede DJ-Seite. Dein Passwort kannst du auf der Admin-Seite unter „Zugang ändern“ ändern.\n`);
    return antwort(res, { admins: admins().map((x) => x.mail), ich: selbst || admins().length === 1 ? z.mail : ich || '', post });
  }
  if (weg === '/api/veranstaltungen/kontoweg') {
    if (!istAdmin(req)) throw new Fehler(401, 'Bitte anmelden.');
    const wen = mailForm((await daten(req)).mail), ich = adminVon(req)?.mail || '';
    if (wen === ich) throw new Fehler(409, 'Dich selbst kannst du nicht entfernen.'); // so bleibt immer einer übrig
    adminsMerken(admins().filter((z) => z.mail !== wen));
    return antwort(res, { admins: admins().map((z) => z.mail), ich });
  }
  if (weg.startsWith('/api/veranstaltungen/')) {
    if (!istAdmin(req)) throw new Fehler(401, 'Bitte anmelden.');
    const was = weg.slice(21), d = await daten(req), v = feste.eintrag(d.kennung);
    if (!Object.hasOwn(VERANSTALTUNG, was)) throw new Fehler(404, 'Diese Aktion gibt es nicht.');
    if (was !== 'neu' && !v) throw new Fehler(404, 'Diese Veranstaltung gibt es nicht.');
    await VERANSTALTUNG[was](d, v);
    const veranstaltungen = uebersicht(req), n = (was === 'neu' || was === 'nutzer') && d.passwort && veranstaltungen.find((x) => x.kennung === d.kennung); // ohne neues Passwort gibt es nichts zu verschicken
    const post = n ? await zugangSchicken(mailForm(d.mail), `Dein Zugang zu ${n.name}`, `Hallo,\n\ndein Zugang für „${n.name}“ am ${n.datum.split('-').reverse().join('.')} ist eingerichtet.\n\n${zugangsdaten(mailForm(d.mail), d.passwort)}\nDJ-Seite, hier meldest du dich an: ${n.adresse}/dj\nBeamer: ${n.adresse}/wand\nFür deine Gäste: ${n.adresse}\n\nHast du das Passwort vergessen, bekommst du auf der DJ-Seite ein neues per Mail.\n`) : null;
    return antwort(res, { veranstaltungen, post });
  }
  if (weg.startsWith('/api/admin/')) {
    if (!istDj(req)) throw new Fehler(401, 'Bitte anmelden.');
    const was = weg.slice(11), d = await daten(req);
    if (was === 'spotify') {
      try { return antwort(res, await spotify.abgleichen(ablage, feste.eintrag(ablage.kennung).name)); } catch (e) { throw new Fehler(502, e.message); }
    }
    if (was === 'ohnespotify') { merken('spotifygefragt', true); return antwort(res, { ok: true }); }
    if (was === 'playlist') {
      let neu;
      try { neu = await playlists.laden(ablage, d); } catch (e) { throw new Fehler(502, e.message); }
      anhaengen(neu.id);
      return antwort(res, neu);
    }
    if (was === 'deezerprofil') {
      let p;
      try { p = await playlists.linkLesen(String(d.link || '')); } catch { p = null; }
      if (!p?.profil) throw new Fehler(400, 'Das ist kein Link zu einem Deezer-Profil.');
      merken('deezerprofil', p.kennung);
      return antwort(res, { ok: true });
    }
    if (was === 'steuern') {
      const mitDeezer = einstellungen().dienst === 'deezer';
      if (!['start', 'vor', 'zurueck', ...(mitDeezer ? ['spielen', 'countdown'] : ['pause'])].includes(d.aktion)) throw new Fehler(400, 'Unbekannte Aktion.');
      const keins = d.aktion === 'zurueck' ? 'Davor lief noch kein Lied.' : 'Es steht kein Lied mehr bereit.';
      if (mitDeezer) {
        const lied = d.aktion === 'countdown' && countdownDran();
        if (d.aktion === 'countdown' && !lied) return antwort(res, { deezer: null }); // lief schon, oder es ist noch nicht so weit
        const deezer = lied ? await deezerSteuern('spielen', lied) : await deezerSteuern(d.aktion, d.id);
        if (!deezer) throw new Fehler(409, keins);
        return antwort(res, { deezer });
      }
      let geraet;
      try { geraet = await spieler()[d.aktion](); } catch (e) { throw vonSpotify(e); }
      if (!geraet) throw new Fehler(409, keins);
      return antwort(res, { geraet });
    }
    if (was === 'springen') {
      const stelle = Number(d.stelle);
      if (!Number.isFinite(stelle) || stelle < 0) throw new Fehler(400, 'Diese Stelle gibt es nicht.');
      if (einstellungen().dienst === 'deezer') throw new Fehler(409, 'Springen im Lied geht nur mit Spotify.');
      let geraet;
      try { geraet = await spieler().springen(Number(d.id), stelle); } catch (e) { throw vonSpotify(e); }
      if (!geraet) throw new Fehler(409, 'Inzwischen läuft ein anderes Lied.');
      return antwort(res, { geraet });
    }
    if (was === 'laenge' || was === 'anspielen') { // zum Kürzen: wie lang ist das Lied, und wie klingt es ab dieser Stelle
      if (einstellungen().dienst === 'deezer') throw new Fehler(409, 'Kürzen geht nur mit Spotify.');
      try {
        if (d.aus) { await spieler().probeAus(); return antwort(res, { ok: true }); }
        const lied = db.prepare('SELECT * FROM song WHERE id = ?').get(Number(d.id) || 0);
        if (!lied) throw new Error('Dieses Lied steht nicht mehr auf der Liste.');
        if (was === 'laenge') { db.prepare('UPDATE song SET dauer = ? WHERE id = ?').run(await spotify.laenge(ablage, lied) || null, lied.id); return antwort(res, { ok: true }); }
        if (!Number.isFinite(d.stelle) || d.stelle < 0) throw new Error('Diese Stelle gibt es nicht.');
        await spieler().anspielen(lied.id, d.stelle);
      } catch (e) { throw new Fehler(e.laeuft ? 409 : 502, e.message); }
      return antwort(res, { ok: true });
    }
    if (was === 'abspielen') {
      const lied = db.prepare('SELECT * FROM song WHERE id = ?').get(Number(d.id) || 0);
      if (!lied) throw new Fehler(404, 'Dieses Lied steht nicht mehr auf der Liste.');
      let geraet;
      try { geraet = await spieler().starten(lied); } catch (e) { throw vonSpotify(e); } // erst wenn es wirklich läuft, verschwindet es aus der Rangliste
      return antwort(res, { geraet });
    }
    if (!Object.hasOwn(ADMIN, was)) throw new Fehler(404, 'Diese Aktion gibt es nicht.');
    ADMIN[was](d);
    return antwort(res, { ok: true });
  }
  throw new Fehler(404, 'Diese Aktion gibt es nicht.');
}

export const server = createServer((req, res) => {
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('x-frame-options', 'SAMEORIGIN');
  res.setHeader('referrer-policy', 'same-origin');
  res.setHeader('content-security-policy', "default-src 'self'; media-src 'self' https://*.dzcdn.net https://*.itunes.apple.com; img-src 'self' blob: https://*.dzcdn.net https://*.mzstatic.com https://*.scdn.co https://*.spotifycdn.com; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'");
  const url = new URL(req.url.replace(/^\/+/, '/'), 'http://x'), { kennung, weg, wurzel } = feste.zuordnen(hostVon(req), url.pathname);
  feste.in(kennung, () => bearbeiten(req, res, url, weg), wurzel).catch((e) => {
    if (!e.status) console.error(e);
    if (res.headersSent) return res.destroy();
    if (e.status === 413) res.setHeader('connection', 'close');
    antwort(res, { fehler: e.status ? e.message : 'Da ist etwas schiefgegangen.', ...e.mehr }, e.status || 500);
  });
});
server.listen(Number(process.env.PORT ?? 8080), () => console.log(`Knauff Party Hub ${VERSION} läuft auf Port ${server.address().port}`));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(); server.closeAllConnections(); feste.schliessen(); process.exit(0); });
