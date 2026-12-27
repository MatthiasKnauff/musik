// Mehrere Veranstaltungen in einer App. Jede hat eine eigene Datenbank und einen eigenen Fotoordner.
// Die erste liegt direkt im Datenordner (dort lag sie schon immer), alle weiteren unter "veranstaltungen/<kennung>".
import { AsyncLocalStorage } from 'node:async_hooks';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { oeffnen } from './db.js';

export const ERSTE = 'silvester';
const KENNUNG = /^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])$/;

export function veranstaltungen(daten, belegt) {
  const hier = new AsyncLocalStorage(), offen = new Map();
  const haupt = oeffnen(daten);
  const ordner = (kennung) => kennung === ERSTE ? daten : join(daten, 'veranstaltungen', kennung);
  const liste = () => haupt.lesen('veranstaltungen', [{ kennung: ERSTE, name: 'Silvesterparty', datum: '2026-12-31', beendet: false }]);
  const eintrag = (kennung) => liste().find((v) => v.kennung === kennung);
  const start = () => haupt.lesen('start', ERSTE);
  const oeffne = (kennung) => offen.set(kennung, { kennung, ordner: ordner(kennung), ...(kennung === ERSTE ? haupt : oeffnen(ordner(kennung))) });
  for (const v of liste()) oeffne(v.kennung);

  // Zeigt immer auf die Veranstaltung der laufenden Anfrage. So brauchen die Abfragen keinen Zusatz und können nichts vermischen.
  const jetzt = () => { const v = hier.getStore(); if (!v) throw new Error('Keine Veranstaltung gewählt.'); return v; };
  const ablage = {
    get db() { return jetzt().db; }, get ordner() { return jetzt().ordner; }, get kennung() { return jetzt().kennung; },
    lesen: (...a) => jetzt().lesen(...a), merken: (...a) => jetzt().merken(...a),
    konto: haupt, // das Spotify-Konto gilt für alle Veranstaltungen
  };

  return {
    haupt, ablage, liste, eintrag, start,
    in: (kennung, f) => hier.run(offen.get(kennung), f),
    alle: (f) => { for (const [kennung, v] of offen) hier.run(v, f, kennung); },
    wurzel: (kennung) => kennung === start() ? '' : '/' + kennung,
    // "/geburtstag/wand" gehört zu geburtstag, alles ohne Kennung zur Veranstaltung auf der Startadresse
    zuordnen(weg) {
      const [, erstes, rest] = /^\/([^/]+)(\/.*)?$/.exec(weg) || [];
      return offen.has(erstes) ? { kennung: erstes, weg: rest || '/' } : { kennung: start(), weg };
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
    alsStart: (kennung) => haupt.merken('start', kennung),
    loeschen(kennung) {
      haupt.merken('veranstaltungen', liste().filter((v) => v.kennung !== kennung));
      offen.get(kennung).db.close(); offen.delete(kennung);
      rmSync(ordner(kennung), { recursive: true, force: true });
    },
    schliessen() { for (const v of offen.values()) v.db.close(); },
  };
}
