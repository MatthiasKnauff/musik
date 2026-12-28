// Playlists übernehmen: per Link, aus dem eigenen Konto oder als Textliste. Die Titel werden Vorschläge für die Gäste.
import { deezer, schluessel } from './musik.js';
import { ruf } from './spotify.js';
const MAX = 500;

const EIGENE_SEITEN = /(^|\.)(deezer\.com|deezer\.page\.link|spotify\.com|spotify\.link)$/;
function erkennen(t) {
  const s = /spotify\.com\/(?:[a-z-]+\/)?playlist\/([A-Za-z0-9]{10,40})|spotify:playlist:([A-Za-z0-9]{10,40})/.exec(t);
  if (s) return { dienst: 'spotify', kennung: s[1] || s[2] };
  const d = /deezer\.com\/(?:[a-z-]+\/)?(playlist|profile)\/(\d{1,20})/.exec(t);
  return d && { dienst: 'deezer', kennung: d[2], profil: d[1] === 'profile' };
}
// Teilen-Links vom Handy sind Kurzlinks: der Weiterleitung folgen, aber nur auf Seiten von Deezer und Spotify.
export async function linkLesen(eingabe) {
  let t = (/https:\/\/\S+|spotify:playlist:\w+/.exec(eingabe) || [''])[0];
  for (let i = 0; i < 5 && t; i++) {
    const treffer = erkennen(t); if (treffer) return treffer;
    const u = new URL(t);
    if (u.protocol !== 'https:' || !EIGENE_SEITEN.test(u.hostname)) break;
    const weiter = (await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(6000) })).headers.get('location');
    t = weiter ? new URL(weiter, u).href : '';
  }
  throw new Error('Das ist kein Link zu einer Playlist von Deezer oder Spotify.');
}

const ausDeezer = async (id) => {
  let kopf;
  try { kopf = await deezer(`/playlist/${id}?limit=1`); } catch { throw new Error('Deezer gibt diese Playlist nicht heraus. Sie muss öffentlich sein.'); }
  const titel = [];
  for (let ab = 0; ab < MAX; ab += 100) {
    const j = await deezer(`/playlist/${id}/tracks?limit=100&index=${ab}`);
    titel.push(...j.data.map((t) => ({ titel: t.title, interpret: t.artist.name, deezer: String(t.id), cover: t.album?.cover_medium })));
    if (!j.next || !j.data.length) break;
  }
  return { name: kopf.title, titel };
};
const ausSpotify = async (ablage, id) => {
  try {
    const { name } = await ruf(ablage, `/playlists/${id}?fields=name`), titel = [];
    for (let ab = 0; ab < MAX; ab += 100) {
      const j = await ruf(ablage, `/playlists/${id}/items?limit=100&offset=${ab}`);
      titel.push(...j.items.map((e) => e.item || e.track).filter((t) => t?.type === 'track' && !t.is_local)
        .map((t) => ({ titel: t.name, interpret: t.artists[0].name, spotify: t.uri, cover: t.album?.images?.at(-2)?.url || t.album?.images?.[0]?.url })));
      if (!j.next) break;
    }
    return { name, titel };
  } catch (e) {
    if (e.status === 404) throw new Error('Spotify gibt diese Playlist nicht heraus. Von Spotify selbst erstellte Playlists sind gesperrt, kopierte in deinem Konto gehen.');
    if (e.status === 403) throw new Error('Spotify erlaubt den Zugriff auf diese Playlist nicht. Verbinde Spotify einmal neu oder kopiere sie in dein Konto.');
    throw e;
  }
};

// Textliste, je Zeile "Interpret - Titel"
function ausText(text) {
  const titel = text.split('\n').map((z) => /^\s*(?:\d+[.)]\s*)?(.+?)\s+[-–]\s+(.+?)\s*$/.exec(z)).filter(Boolean).map((m) => ({ interpret: m[1], titel: m[2] }));
  if (!titel.length) throw new Error('Bitte einen Playlist-Link einfügen oder je Zeile „Interpret - Titel“.');
  return { name: 'Eigene Liste', titel };
}

export async function laden(ablage, d) {
  let quelle, liste;
  if (d.dienst && /^[A-Za-z0-9]{1,40}$/.test(d.kennung || '')) quelle = { dienst: d.dienst, kennung: d.kennung };
  else if (/https?:\/\/|spotify:/.test(d.text || '')) quelle = await linkLesen(d.text);
  if (quelle?.profil) throw new Error('Das ist ein Profil. Trag es unter „Meine Playlists“ bei Deezer ein.');
  if (!quelle) { liste = ausText(String(d.text || '')); quelle = { dienst: 'text', kennung: String(Date.now()) }; }
  else liste = quelle.dienst === 'spotify' ? await ausSpotify(ablage, quelle.kennung) : await ausDeezer(quelle.kennung);
  if (!liste.titel.length) throw new Error('In dieser Playlist sind keine Lieder.');
  const { db } = ablage;
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM playlist WHERE dienst = ? AND kennung = ?').run(quelle.dienst, quelle.kennung); // erneut laden = auffrischen
    const { id } = db.prepare('INSERT INTO playlist (dienst, kennung, name, zeit) VALUES (?, ?, ?, ?) RETURNING id').get(quelle.dienst, quelle.kennung, liste.name.slice(0, 120), Date.now());
    const rein = db.prepare('INSERT OR IGNORE INTO playlisttitel (playlist, pos, schluessel, titel, interpret, deezer, spotify, cover) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    liste.titel.slice(0, MAX).forEach((t, i) => rein.run(id, i, schluessel(t.titel, t.interpret), t.titel.slice(0, 120), t.interpret.slice(0, 120), t.deezer ?? null, t.spotify ?? null, t.cover ?? null));
    db.exec('COMMIT');
    return { id, name: liste.name, anzahl: db.prepare('SELECT COUNT(*) AS n FROM playlisttitel WHERE playlist = ?').get(id).n };
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}

export async function ausKonto(ablage, dienst) {
  if (dienst === 'spotify') {
    const alle = [];
    for (let ab = 0; ab < 200; ab += 50) {
      const j = await ruf(ablage, `/me/playlists?limit=50&offset=${ab}`);
      alle.push(...j.items.filter(Boolean).map((p) => ({ kennung: p.id, name: p.name, anzahl: p.items?.total ?? p.tracks?.total ?? null, cover: p.images?.at(-2)?.url || p.images?.[0]?.url || null })));
      if (!j.next) break;
    }
    return alle;
  }
  const profil = ablage.lesen('deezerprofil', '');
  if (!profil) return [];
  let j;
  try { j = await deezer(`/user/${profil}/playlists?limit=200`); } catch { throw new Error('Deezer antwortet nicht oder das Profil ist privat.'); }
  return j.data.map((p) => ({ kennung: String(p.id), name: p.title, anzahl: p.nb_tracks ?? null, cover: p.picture_medium || null }));
}
