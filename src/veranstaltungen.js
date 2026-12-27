// Mehrere Veranstaltungen in einer App. Jede hat eine eigene Datenbank und einen eigenen Fotoordner.
// Sie liegen unter "veranstaltungen/<kennung>". Die Datenbank im Datenordner selbst gehört der Verwaltung: Liste, Admin-Zugang, Geheimnis.
import { AsyncLocalStorage } from 'node:async_hooks';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { oeffnen } from './db.js';

const KENNUNG = /^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])$/;

// Früher lag die erste Veranstaltung (silvester) fest im Programm und direkt im Datenordner. Sie wird genau einmal endgültig entfernt,
// samt Wünschen, Playlist und Fotos. Was der Verwaltung gehört, und alle anderen Veranstaltungen, bleibt. Eine neue darf wieder so heißen.
function neuanfang(haupt, daten) {
  if (haupt.lesen('neuanfang', false)) return;
  for (const f of readdirSync(join(daten, 'fotos'))) rmSync(join(daten, 'fotos', f), { recursive: true, force: true });
  haupt.db.exec(`BEGIN; DELETE FROM stimme; DELETE FROM song; DELETE FROM foto; DELETE FROM playlisttitel; DELETE FROM playlist;
    DELETE FROM einstellung WHERE name NOT IN ('geheim', 'adminkonto', 'adminkonten', 'hauptadresse', 'veranstaltungen') AND name NOT LIKE 'spielt%';
    DELETE FROM einstellung WHERE name LIKE 'spielt%' AND wert = '"silvester"'`);
  haupt.merken('veranstaltungen', haupt.lesen('veranstaltungen', []).filter((v) => v.kennung !== 'silvester'));
  haupt.merken('neuanfang', true);
  haupt.db.exec('COMMIT; VACUUM; PRAGMA wal_checkpoint(TRUNCATE)'); // sonst stünden die alten Zeilen noch in der Datei
}

export function veranstaltungen(daten, belegt) {
  const hier = new AsyncLocalStorage(), offen = new Map();
  const haupt = oeffnen(daten);
  neuanfang(haupt, daten);
  const ordner = (kennung) => join(daten, 'veranstaltungen', kennung);
  const liste = () => haupt.lesen('veranstaltungen', []);
  const eintrag = (kennung) => liste().find((v) => v.kennung === kennung);
  const oeffne = (kennung) => offen.set(kennung, { kennung, ordner: ordner(kennung), ...oeffnen(ordner(kennung)) });
  for (const v of liste()) oeffne(v.kennung);

  // Zeigt immer auf die Veranstaltung der laufenden Anfrage. So brauchen die Abfragen keinen Zusatz und können nichts vermischen.
  const jetzt = () => { const v = hier.getStore(); if (!v) throw new Error('Keine Veranstaltung gewählt.'); return v; };
  const ablage = {
    get db() { return jetzt().db; }, get ordner() { return jetzt().ordner; }, get kennung() { return jetzt().kennung; }, get wurzel() { return jetzt().wurzel; }, get basis() { return Boolean(jetzt().basis); },
    lesen: (...a) => jetzt().lesen(...a), merken: (...a) => jetzt().merken(...a),
  };

  return {
    haupt, ablage, liste, eintrag,
    in: (kennung, f, wurzel = '/' + kennung) => hier.run(kennung ? { ...offen.get(kennung), wurzel } : { kennung: '', wurzel: '', basis: true }, f), // ohne Kennung: die Verwaltung, sie hat keine Lieder und Fotos
    alle: (f) => { for (const v of offen.values()) hier.run(v, f); },
    // Auf ihrer Subdomain liegt eine Veranstaltung ganz oben, auf der Hauptadresse unter "/geburtstag". Alles andere ist die Verwaltung (Kennung leer).
    zuordnen(host, weg) {
      const eigene = liste().find((v) => v.host && v.host === host);
      if (eigene) return { kennung: eigene.kennung, weg, wurzel: '' };
      const [, erstes, rest] = /^\/([^/]+)(\/.*)?$/.exec(weg) || [];
      return offen.has(erstes) ? { kennung: erstes, weg: rest || '/' } : { kennung: '', weg };
    },
    pruefen(kennung) {
      if (!KENNUNG.test(kennung)) return 'Die Adresse braucht 2 bis 30 Zeichen: kleine Buchstaben ohne Umlaute, Ziffern und Bindestriche.';
      if (belegt.has(kennung) || eintrag(kennung)) return 'Diese Adresse ist schon vergeben.';
      return '';
    },
    anlegen(v) {
      if (existsSync(ordner(v.kennung))) rmSync(ordner(v.kennung), { recursive: true }); // Rest eines abgebrochenen Löschens
      oeffne(v.kennung);
      haupt.merken('veranstaltungen', [...liste(), v]);
    },
    aendern: (kennung, neu) => haupt.merken('veranstaltungen', liste().map((v) => v.kennung === kennung ? { ...v, ...neu } : v)),
    loeschen(kennung) {
      haupt.merken('veranstaltungen', liste().filter((v) => v.kennung !== kennung));
      offen.get(kennung).db.close(); offen.delete(kennung);
      rmSync(ordner(kennung), { recursive: true, force: true });
    },
    schliessen() { haupt.db.close(); for (const v of offen.values()) v.db.close(); },
  };
}
