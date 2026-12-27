// Datenablage: eine SQLite-Datei plus Ordner "fotos" im Datenordner.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function oeffnen(ordner) {
  mkdirSync(join(ordner, 'fotos'), { recursive: true });
  const db = new DatabaseSync(join(ordner, 'silvester.db'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS song (
      id INTEGER PRIMARY KEY, schluessel TEXT NOT NULL UNIQUE, titel TEXT NOT NULL, interpret TEXT NOT NULL,
      deezer TEXT, cover TEXT, spotify TEXT, status TEXT NOT NULL DEFAULT 'offen', angelegt INTEGER NOT NULL, gespielt INTEGER);
    CREATE TABLE IF NOT EXISTS stimme (
      song INTEGER NOT NULL REFERENCES song(id) ON DELETE CASCADE, gast TEXT NOT NULL, zeit INTEGER NOT NULL, PRIMARY KEY (song, gast));
    CREATE TABLE IF NOT EXISTS foto (
      id TEXT PRIMARY KEY, gast TEXT NOT NULL, name TEXT NOT NULL, text TEXT NOT NULL, sichtbar INTEGER NOT NULL, zeit INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS playlist (
      id INTEGER PRIMARY KEY, dienst TEXT NOT NULL, kennung TEXT NOT NULL, name TEXT NOT NULL, zeit INTEGER NOT NULL, UNIQUE (dienst, kennung));
    CREATE TABLE IF NOT EXISTS playlisttitel (
      id INTEGER PRIMARY KEY, playlist INTEGER NOT NULL REFERENCES playlist(id) ON DELETE CASCADE, pos INTEGER NOT NULL, schluessel TEXT NOT NULL,
      titel TEXT NOT NULL, interpret TEXT NOT NULL, deezer TEXT, spotify TEXT, cover TEXT, UNIQUE (playlist, schluessel));
    CREATE INDEX IF NOT EXISTS playlisttitel_schluessel ON playlisttitel (schluessel);
    CREATE TABLE IF NOT EXISTS einstellung (name TEXT PRIMARY KEY, wert TEXT NOT NULL);
  `);
  if (db.prepare('PRAGMA user_version').get().user_version < 1) db.exec('UPDATE song SET spotify = NULL; PRAGMA user_version = 1'); // früher wurde ungeprüft der erste Suchtreffer gemerkt
  if (db.prepare('PRAGMA user_version').get().user_version < 2) db.exec('ALTER TABLE song ADD COLUMN platz INTEGER; PRAGMA user_version = 2'); // Platz in der Playlist, leer = nur ein Wunsch
  if (db.prepare('PRAGMA user_version').get().user_version < 3) db.exec(`ALTER TABLE song ADD COLUMN herkunft TEXT; -- 'deezer' oder 'spotify': woher das Lied kam, egal womit es gespielt wird
    UPDATE song SET herkunft = (SELECT CASE WHEN t.spotify IS NOT NULL THEN 'spotify' WHEN t.deezer IS NOT NULL THEN 'deezer' END FROM playlisttitel t WHERE t.schluessel = song.schluessel ORDER BY t.id LIMIT 1);
    UPDATE song SET herkunft = 'deezer' WHERE deezer IS NOT NULL AND schluessel NOT IN (SELECT schluessel FROM playlisttitel); PRAGMA user_version = 3`);
  if (db.prepare('PRAGMA user_version').get().user_version < 4) db.exec('ALTER TABLE song ADD COLUMN misch REAL; PRAGMA user_version = 4'); // Reihenfolge beim gemischten Wiederholen, platz bleibt dabei erhalten
  if (db.prepare('PRAGMA user_version').get().user_version < 5) db.exec('ALTER TABLE song ADD COLUMN anfang INTEGER; ALTER TABLE song ADD COLUMN ende INTEGER; ALTER TABLE song ADD COLUMN dauer INTEGER; PRAGMA user_version = 5'); // gekürzt: von hier bis da, in Millisekunden, leer = ganz
  const holen = db.prepare('SELECT wert FROM einstellung WHERE name = ?');
  const setzen = db.prepare('INSERT INTO einstellung VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET wert = excluded.wert');
  return {
    db,
    lesen: (name, vorgabe) => { const z = holen.get(name); return z ? JSON.parse(z.wert) : vorgabe; },
    merken: (name, wert) => setzen.run(name, JSON.stringify(wert)),
  };
}
