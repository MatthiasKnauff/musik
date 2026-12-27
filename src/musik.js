// Titelsuche: Deezer, bei Ausfall Apple. Deezer schaltet die offene Suche im Januar 2027 ab, die Party geht bis in den Januar.
const DEEZER = process.env.DEEZER_API || 'https://api.deezer.com';
const APPLE = process.env.APPLE_API || 'https://itunes.apple.com';

export const VORSCHLAEGE = [
  ['Dancing Queen', 'ABBA'], ['Major Tom (Völlig losgelöst)', 'Peter Schilling'], ['Mr. Brightside', 'The Killers'],
  ['99 Luftballons', 'Nena'], ['September', 'Earth, Wind & Fire'], ['I Wanna Dance with Somebody', 'Whitney Houston'],
  ['The Final Countdown', 'Europe'], ['Blinding Lights', 'The Weeknd'], ['Livin\' on a Prayer', 'Bon Jovi'],
  ['Ein Kompliment', 'Sportfreunde Stiller'], ['Uptown Funk', 'Mark Ronson'], ['Atemlos durch die Nacht', 'Helene Fischer'],
  ['Don\'t Stop Me Now', 'Queen'], ['Happy New Year', 'ABBA'], ['Murder on the Dancefloor', 'Sophie Ellis-Bextor'],
  ['Skandal im Sperrbezirk', 'Spider Murphy Gang'], ['Freed from Desire', 'Gala'], ['Wannabe', 'Spice Girls'],
  ['Sweet Caroline', 'Neil Diamond'], ['Verdammt, ich lieb\' dich', 'Matthias Reim'], ['Billie Jean', 'Michael Jackson'],
  ['Levels', 'Avicii'], ['Haus am See', 'Peter Fox'], ['Let\'s Dance', 'David Bowie'],
].map(([titel, interpret]) => ({ titel, interpret }));

const glatt = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/&/g, ' und ').replace(/[^\p{L}\p{N}]+/gu, '');

// Gleiches Lied, gleicher Schlüssel: "September", "September - Remastered" und "september (Live)" zählen zusammen.
export function schluessel(titel, interpret) {
  const kurz = titel.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\s[-–]\s.*$/, ' ').replace(/\s(feat|ft)\.?\s.*$/i, ' ');
  return `${glatt(kurz) || glatt(titel)}|${glatt(interpret.replace(/\s(feat|ft)\.?\s.*$/i, ''))}`;
}

const dauern = new Map(); // Deezer-Nummer -> Sekunden
export async function deezerDauer(nummer) {
  if (!dauern.has(nummer)) { dauern.set(nummer, Number((await deezer(`/track/${nummer}`)).duration) || null); kappen(dauern, 2000); }
  return dauern.get(nummer);
}

const zwischen = new Map(); // Suchwort -> Treffer
const bekannt = new Map(); // Deezer-Nummer -> Titel, damit Gäste keine fremden Bildadressen einschleusen können
const kappen = (map, max) => { if (map.size > max) map.delete(map.keys().next().value); };

async function json(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(4000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export async function deezer(weg) {
  const j = await json(DEEZER + weg);
  if (j.error) throw new Error(j.error.message || 'keine Antwort'); // Deezer meldet Fehler mit Status 200
  return j;
}

async function deezerSuche(q) {
  const j = await deezer(`/search/track?limit=15&q=${encodeURIComponent(q)}`);
  return j.data.map((t) => ({ titel: t.title, interpret: t.artist.name, deezer: String(t.id), cover: t.album?.cover_medium || null }));
}

async function apple(q) {
  const j = await json(`${APPLE}/search?entity=song&country=DE&limit=15&term=${encodeURIComponent(q)}`);
  return j.results.map((t) => ({ titel: t.trackName, interpret: t.artistName, deezer: null, cover: t.artworkUrl100 || null }));
}

export async function suchen(q) {
  const wort = q.toLowerCase();
  if (zwischen.has(wort)) return zwischen.get(wort);
  let treffer;
  try { treffer = await deezerSuche(q); }
  catch (e) { console.warn('Deezer-Suche:', e.message); treffer = await apple(q); }
  const gesehen = new Set();
  treffer = treffer.filter((t) => { const s = schluessel(t.titel, t.interpret); return !gesehen.has(s) && gesehen.add(s); }).slice(0, 8);
  for (const t of treffer) if (t.deezer) { bekannt.set(t.deezer, t); kappen(bekannt, 5000); }
  zwischen.set(wort, treffer); kappen(zwischen, 500);
  return treffer;
}

export const ausSuche = (nummer) => bekannt.get(String(nummer));

// Zu einem Vorschlag oder selbst eingetippten Wunsch den passenden Titel samt Cover finden.
export async function nachschlagen(titel, interpret) {
  const s = schluessel(titel, interpret);
  return (await suchen(`${titel} ${interpret}`)).find((t) => schluessel(t.titel, t.interpret) === s);
}

export const deezerLink = (s) => s.deezer ? `https://www.deezer.com/track/${s.deezer}` : `https://www.deezer.com/search/${encodeURIComponent(`${s.titel} ${s.interpret}`)}`;
