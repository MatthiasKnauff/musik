// Mehrere Veranstaltungen in einer App. Jede hat eine eigene Datenbank und einen eigenen Fotoordner.
// Die erste liegt direkt im Datenordner (dort lag sie schon immer), alle weiteren unter "veranstaltungen/<kennung>".
import { AsyncLocalStorage } from 'node:async_hooks';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { oeffnen } from './db.js';

export const ERSTE = 'silvester';
const KENNUNG = /^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])$/;

export function veranstaltungen(daten, belegt, adressen) { // adressen: Hauptadresse und eigene Adresse der ersten Veranstaltung
  const hier = new AsyncLocalStorage(), offen = new Map();
  const haupt = oeffnen(daten);
  const ordner = (kennung) => kennung === ERSTE ? daten : join(daten, 'veranstaltungen', kennung);
  const gespeichert = () => haupt.lesen('veranstaltungen', [{ kennung: ERSTE, name: 'Silvesterparty', datum: '2026-12-31', beendet: false }]);
  const liste = () => gespeichert().map((v) => v.kennung === ERSTE && adressen().erste ? { ...v, host: adressen().erste } : v);
  const eintrag = (kennung) => liste().find((v) => v.kennung === kennung);
  const oeffne = (kennung) => offen.set(kennung, { kennung, ordner: ordner(kennung), ...(kennung === ERSTE ? haupt : oeffnen(ordner(kennung))) });
  for (const v of liste()) oeffne(v.kennung);

  // Zeigt immer auf die Veranstaltung der laufenden Anfrage. So brauchen die Abfragen keinen Zusatz und können nichts vermischen.
  const jetzt = () => { const v = hier.getStore(); if (!v) throw new Error('Keine Veranstaltung gewählt.'); return v; };
  const ablage = {
    get db() { return jetzt().db; }, get ordner() { return jetzt().ordner; }, get kennung() { return jetzt().kennung; }, get wurzel() { return jetzt().wurzel; }, get basis() { return Boolean(jetzt().basis); },
    lesen: (...a) => jetzt().lesen(...a), merken: (...a) => jetzt().merken(...a),
  };

  return {
    haupt, ablage, liste, eintrag,
    in: (kennung, f, wurzel = kennung === ERSTE ? '' : '/' + kennung, basis = false) => hier.run({ ...offen.get(kennung), wurzel, basis }, f),
    alle: (f) => { for (const v of offen.values()) hier.run(v, f); },
    // Auf ihrer Subdomain liegt eine Veranstaltung ganz oben, auf der Hauptadresse unter "/geburtstag". Alles andere gehört zur ersten.
    // Hat die erste eine eigene Subdomain, ist die Hauptadresse nur noch Basis: Dort liegt die Admin-Seite und keine Veranstaltung.
    zuordnen(host, weg) {
      const eigene = liste().find((v) => v.host && v.host === host);
      if (eigene && eigene.kennung !== ERSTE) return { kennung: eigene.kennung, weg, wurzel: '' };
      const [, erstes, rest] = /^\/([^/]+)(\/.*)?$/.exec(weg) || [];
      const v = offen.has(erstes) ? { kennung: erstes, weg: rest || '/' } : { kennung: ERSTE, weg };
      return { ...v, basis: v.kennung === ERSTE && Boolean(adressen().erste) && host === adressen().haupt };
    },
    pruefen(kennung) {
      if (!KENNUNG.test(kennung)) return 'Die Adresse braucht 2 bis 30 Zeichen: kleine Buchstaben ohne Umlaute, Ziffern und Bindestriche.';
      if (belegt.has(kennung) || eintrag(kennung)) return 'Diese Adresse ist schon vergeben.';
      return '';
    },
    anlegen(v) {
      if (existsSync(ordner(v.kennung))) rmSync(ordner(v.kennung), { recursive: true }); // Rest eines abgebrochenen Löschens
      oeffne(v.kennung);
      haupt.merken('veranstaltungen', [...gespeichert(), v]);
    },
    aendern: (kennung, neu) => haupt.merken('veranstaltungen', gespeichert().map((v) => v.kennung === kennung ? { ...v, ...neu } : v)),
    loeschen(kennung) {
      haupt.merken('veranstaltungen', gespeichert().filter((v) => v.kennung !== kennung));
      offen.get(kennung).db.close(); offen.delete(kennung);
      rmSync(ordner(kennung), { recursive: true, force: true });
    },
    schliessen() { for (const v of offen.values()) v.db.close(); },
  };
}
