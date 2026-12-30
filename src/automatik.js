// Spotify nur die Liste spielen lassen. Ohne Aufsicht spielt Spotify nach einem Lied eigene Empfehlungen weiter.
// Startet dagegen jemand selbst etwas anderes, lässt die Automatik los, bis am Pult wieder jemand drückt.
// Kurz vor Schluss kommt das dann bestplatzierte Lied in die Warteschlange, so zählen Stimmen bis zuletzt.
import { ruf, titelFinden, abspielen, geraetMerken, erreichbar } from './spotify.js';
import { schluessel } from './musik.js';

const ANLAUF = Number(process.env.AUTOMATIK_ANLAUF ?? 8000); // so lange meldet Spotify nach einem Start noch das alte Lied
const BLENDE = Number(process.env.BLENDE ?? 1500), STUFEN = 6; // so lange dauert das Ausblenden, danach noch einmal das Einblenden
const VORLAUF = 10000, PROBE = 30000; // so früh stellt sich die Uhr für den Schnitt, so lange läuft eine Probe höchstens
const VORSCHLAG = 30000; // so lange nach dem Liedende gilt ein fremdes Lied als Vorschlag von Spotify
const NACHHOLEN = 120000; // so lange nach dem Liedende geht es noch von selbst weiter, wenn das Gerät wieder auftaucht
const warten = (ms) => new Promise((r) => setTimeout(r, ms));

// Zwei Veranstaltungen können dasselbe Spotify-Konto benutzen. Dann steuert es immer die, die zuletzt ein Lied gestartet hat (dran, uebernehmen).
export function automatik({ ablage, dran, uebernehmen, an, automatisch, blenden, geraet, kandidaten, zuletzt, inListe, laeuftJetzt, alsLaufend, alsFertig, zurueckstellen }) {
  let wache = null, beschaeftigt = false, haende = 0, griffe = 0, blende = null, probe = null; // probe: das Lied, das zum Kürzen angespielt wird
  const neu = (id) => ({ id, seit: Date.now(), vor: null, pausiert: false, halt: false, stelle: 0, zeit: { stelle: 0, um: Date.now(), dauer: 0 } }); // halt: von Hand angehalten, stelle: dort geht es weiter, zeit: zuletzt gemeldete Stelle im Lied
  const gemeldet = (p) => ({ stelle: p.progress_ms || 0, um: Date.now(), dauer: p.item?.duration_ms || 0 });
  const lied = (id) => ablage.db.prepare('SELECT * FROM song WHERE id = ?').get(id);
  const gleich = (s, item) => Boolean(s && item) && ([item.uri, item.linked_from?.uri].includes(s.spotify) || item.artists?.some((a) => schluessel(item.name, a.name) === s.schluessel));

  async function starten(s, stelle = s.anfang || 0) { // gekürzte Lieder beginnen an ihrem Anfang
    const name = await abspielen(ablage, s, geraet(), stelle, wache?.andere);
    wache = neu(s.id); wache.zeit.stelle = stelle; wache.frei = Boolean(s.ende && stelle >= s.ende);
    alsLaufend(s.id);
    return name;
  }
  async function naechstes(vonSelbst) {
    for (const s of kandidaten(vonSelbst)) if (await titelFinden(ablage, s)) return lied(s.id);
    return null;
  }
  async function weiter() {
    const s = (wache?.vor && lied(wache.vor)) || await naechstes(true);
    if (!s) { const alt = wache?.id; wache = null; if (alt) alsFertig(alt); return null; }
    return starten(s);
  }

  // Handgriffe am Pult. Solange einer läuft, hält die Automatik still, sonst hielte sie das neue Lied für ein fremdes.
  const vonHand = (tun) => async (...was) => { probeVergessen(); griffe++; haende++; try { return await tun(...was); } finally { haende--; } };
  // Der erste Griff holt Spotify zu dieser Veranstaltung. Startet dann doch nichts, bekommt es die vorige zurück.
  const mitSpotify = (tun) => vonHand(async (...was) => {
    const zurueckgeben = uebernehmen(); let name;
    try { return name = await tun(...was); } finally { if (!name) zurueckgeben(); }
  });

  // Aus- und Einblenden über die Lautstärke des Geräts. Die richtige Lautstärke steht so lange in der Datenbank, damit sie auch nach einem Neustart mittendrin zurückkommt.
  const laut = (b, wert) => ruf(ablage, `/me/player/volume?${new URLSearchParams({ volume_percent: Math.round(wert), device_id: b.geraet })}`, 'PUT');
  async function rampe(b, von, bis) {
    for (let i = 1; i <= STUFEN && blende === b; i++) {
      const seit = Date.now();
      await laut(b, von + (bis - von) * i / STUFEN).catch((e) => console.warn('Blenden:', e.message));
      await warten(Math.max(0, BLENDE / STUFEN - (Date.now() - seit)));
    }
  }
  async function voll(b) {
    for (let i = 0; i < 3 && blende === b; i++) {
      try { await laut(b, b.ziel); if (blende === b) { blende = null; ablage.merken('blende', null); } return; } catch (e) { console.warn('Lautstärke zurückstellen:', e.message); await warten(BLENDE); }
    }
    if (blende === b) blende = null; // pruefen versucht es weiter
  }
  async function mitBlende(tun) {
    if (!blenden()) return tun();
    const p = await ruf(ablage, '/me/player').catch(() => ({})), g = p.device, offen = ablage.lesen('blende', null);
    const ziel = offen && offen.geraet === g?.id ? offen.ziel : g?.volume_percent; // mitten im Einblenden gilt die gemerkte Lautstärke
    if (!p.is_playing || !g?.id || !g.supports_volume || !ziel) return tun();
    const b = blende = { geraet: g.id, ziel }; ablage.merken('blende', b);
    await rampe(b, Math.min(g.volume_percent, ziel), 0);
    let name;
    try { return name = await tun(); } finally { // eingeblendet wird nebenher, sonst wartet das Pult darauf
      if (blende === b) (name === g.name ? rampe(b, 0, ziel) : Promise.resolve()).then(() => voll(b)).catch((e) => console.warn('Einblenden:', e.message));
    }
  }
  const wechseln = (s) => mitBlende(() => umschalten(s));
  async function umschalten(s) {
    if (wache?.vor) await ruf(ablage, '/me/player/next', 'POST').catch((e) => console.warn('Warteschlange leeren:', e.message)); // sonst liefe das schon eingereihte Lied später noch einmal
    return starten(s);
  }
  async function gewaehlt(s) { // erst nachsehen, sonst würde es für ein Lied leise, das es bei Spotify nicht gibt
    if (!await titelFinden(ablage, s)) throw new Error(`Spotify findet „${s.titel}“ nicht.`);
    return wechseln(lied(s.id));
  }
  async function vor() { const s = await naechstes(); return s && wechseln(s); }
  async function zurueck() {
    const jetzt = laeuftJetzt();
    for (const s of zuletzt()) if (await titelFinden(ablage, s)) {
      const name = await wechseln(s);
      if (jetzt) zurueckstellen(jetzt.id);
      return name;
    }
    return jetzt ? wechseln(jetzt) : null; // davor lief nichts: von vorn
  }
  async function pause() {
    if (!dran()) throw new Error('Spotify spielt gerade für eine andere Veranstaltung.');
    const s = laeuftJetzt(), p = await ruf(ablage, '/me/player');
    if (!s || !p.item) throw new Error('Spotify spielt gerade nichts.');
    if (p.is_playing) await ruf(ablage, '/me/player/pause', 'PUT');
    if (wache?.id !== s.id) wache = neu(s.id);
    Object.assign(wache, { seit: Date.now(), pausiert: true, halt: true, stelle: gleich(s, p.item) ? p.progress_ms || 0 : 0, ...(gleich(s, p.item) && { zeit: gemeldet(p) }) });
    return p.device?.name || 'Spotify';
  }
  async function start() {
    const s = laeuftJetzt();
    if (!s || wache?.zuende) return vor();
    const p = await ruf(ablage, '/me/player'), stelle = (wache?.id === s.id && ((wache.fremd || wache.steht) && !wache.halt ? wache.zeit.stelle : wache.stelle)) || undefined;
    if (!gleich(s, p.item) || wache?.fremd) return starten(s, stelle); // Spotify war zwischendurch zu oder spielt etwas anderes
    if (!p.is_playing) {
      try { await ruf(ablage, `/me/player/play${p.device?.id ? '?' + new URLSearchParams({ device_id: p.device.id }) : ''}`, 'PUT'); }
      catch (e) { console.warn('Weiterspielen:', e.message); return starten(s, p.progress_ms || stelle); }
    }
    if (wache?.id !== s.id) wache = neu(s.id);
    Object.assign(wache, { seit: Date.now(), pausiert: false, halt: false, zeit: gemeldet(p) });
    return p.device?.name || 'Spotify';
  }
  async function einreihen(griff) {
    if (lied(wache.id)?.ende && !wache.frei) return; // das endet mit einem Schnitt
    const s = await naechstes(true);
    if (s?.anfang && griff === griffe) { wache.schnitt = wache.zeit.dauer - 700; return; } // aus der Warteschlange finge es ganz vorn an, deshalb kurz vor Schluss von Hand hinüber
    if (s && griff === griffe) { wache.schnitt = 0; wache.vor = s.id; await ruf(ablage, `/me/player/queue?${new URLSearchParams({ uri: s.spotify })}`, 'POST'); }
  }
  // Der Schnitt: Hier endet ein gekürztes Lied. Die Uhr stellt sich kurz vorher und fragt dann noch einmal nach der Stelle.
  const bisSchnitt = (w, p) => { const bei = w.frei ? 0 : lied(w.id)?.ende || w.schnitt; return bei ? bei - (blenden() ? BLENDE : 0) - (p.progress_ms || 0) : Infinity; };
  function uhrStellen(p) {
    const w = wache, rest = bisSchnitt(w, p), griff = griffe;
    if (w.uhr || rest > VORLAUF) return;
    w.uhr = setTimeout(() => schneiden(w, griff).catch((e) => console.warn('Schnitt:', e.message)), Math.max(0, rest)); w.uhr.unref();
  }
  async function schneiden(w, griff) {
    while (beschaeftigt) await warten(50);
    w.uhr = null;
    const gilt = () => wache === w && griff === griffe && !haende && !probe;
    if (!gilt()) return;
    beschaeftigt = true;
    try {
      const p = await ruf(ablage, '/me/player'), jetzt = lied(w.id);
      if (!gilt() || !p.is_playing || !gleich(jetzt, p.item) || bisSchnitt(w, p) > 1000) return; // angehalten oder gesprungen, dann stellt pruefen die Uhr neu
      const s = automatisch() ? (w.vor && lied(w.vor)) || await naechstes(true) : null;
      if (!gilt()) return;
      if (s) { await mitBlende(() => griff === griffe ? umschalten(s) : null); return; }
      if (!jetzt.ende) return;
      await ruf(ablage, '/me/player/pause', 'PUT');
      if (!gilt()) return;
      if (automatisch()) { wache = null; alsFertig(w.id); } else Object.assign(w, { pausiert: true, halt: true, frei: true, stelle: p.progress_ms, zeit: gemeldet(p) }); // „Start“ spielt dann den Rest
    } finally { beschaeftigt = false; }
  }

  // Zum Kürzen eine Stelle anspielen. Das geht nur, solange keine Musik läuft: Ein Konto spielt immer nur an einer Stelle.
  function probeVergessen() { if (!probe) return; probe = null; if (wache) wache.fremd = Date.now(); } // fremd: Spotify steht jetzt woanders als das angehaltene Lied
  async function anspielen(id, stelle) {
    if (!dran()) throw new Error('Spotify spielt gerade für eine andere Veranstaltung.');
    const s = lied(id); if (!s) throw new Error('Dieses Lied steht nicht mehr auf der Liste.');
    haende++;
    try {
      if (!probe && (await ruf(ablage, '/me/player')).is_playing) throw Object.assign(new Error('Es läuft gerade Musik.'), { laeuft: true });
      if (!wache && laeuftJetzt()) wache = neu(laeuftJetzt().id);
      const schon = probe?.id === id && probe.an; probe = { id, um: Date.now(), an: false };
      if (schon) await ruf(ablage, `/me/player/seek?${new URLSearchParams({ position_ms: Math.round(stelle) })}`, 'PUT'); else await abspielen(ablage, s, geraet(), Math.round(stelle));
      if (probe) probe.an = true;
    } catch (e) { if (!e.laeuft) probeVergessen(); throw e; } finally { haende--; }
  }
  async function probeAus() {
    if (!probe) return;
    haende++;
    try { await ruf(ablage, '/me/player/pause', 'PUT').catch((e) => { if (e.status !== 403) throw e; }); probeVergessen(); } finally { haende--; } // 403: steht schon
  }

  // An eine Stelle im laufenden Lied springen. Angehalten bleibt angehalten.
  async function springen(id, wohin) {
    if (!dran()) throw new Error('Spotify spielt gerade für eine andere Veranstaltung.');
    const s = laeuftJetzt();
    if (s?.id !== id) return null;
    const p = await ruf(ablage, '/me/player');
    if (wache?.id !== s.id) wache = neu(s.id);
    const dauer = (gleich(s, p.item) && p.item.duration_ms) || wache.zeit.dauer, stelle = Math.max(0, Math.round(dauer ? Math.min(wohin, dauer - 1000) : wohin)); // über das Ende hinaus spränge Spotify zum nächsten Lied
    if (gleich(s, p.item)) {
      try { await ruf(ablage, `/me/player/seek?${new URLSearchParams({ position_ms: stelle, ...(p.device?.id && { device_id: p.device.id }) })}`, 'PUT'); }
      catch (e) { throw e.status === 403 ? new Error('Dieses Gerät lässt das Springen im Lied nicht zu.') : e; }
    } else if (!wache.pausiert) return starten(s, stelle); // Spotify war zwischendurch zu
    clearTimeout(wache.uhr);
    Object.assign(wache, { uhr: null, schnitt: 0, frei: Boolean(s.ende && stelle >= s.ende), stelle, zeit: { stelle, um: Date.now(), dauer, fest: Date.now() + Math.min(ANLAUF, 2500) } }); // so lange meldet Spotify noch die alte Stelle
    if (automatisch() && p.is_playing && dauer - stelle < 20000 && !wache.vor) await einreihen(griffe).catch((e) => console.warn('Warteschlange:', e.message));
    return p.device?.name || 'Spotify';
  }
  function verlauf(id) {
    if (!wache || wache.id !== id || !dran()) return null;
    const { stelle, um, dauer } = wache.zeit, jetzt = wache.pausiert || wache.steht ? stelle : stelle + Date.now() - um;
    return { stelle: dauer ? Math.min(jetzt, dauer) : jetzt, dauer };
  }

  // Wie lange müsste das Lied schon zu Ende sein? Negativ, solange es noch laufen sollte.
  const ueberfaellig = () => wache.zeit.dauer ? wache.zeit.stelle + Date.now() - wache.zeit.um - wache.zeit.dauer : -Infinity;
  // Spotifys eigene Vorschläge beginnen genau, wenn unser Lied endet, auf demselben Gerät. Alles andere hat jemand selbst gestartet, etwa am Handy.
  function vorschlag(p) {
    const letztes = ablage.lesen('letztesgeraet', null), selbst = p.context?.uri && !/:station:/.test(p.context.uri), ueber = ueberfaellig();
    return !wache.andere && !wache.pausiert && !wache.alt && !selbst && ueber > -3000 && ueber < VORSCHLAG && (!p.device?.id || !letztes || letztes.id === p.device.id);
  }
  // Spotify meldet gar kein Gerät mehr. Das Pult zeigt dann, dass die Musik steht. Ist das Lied zu Ende, geht es auf dem gewählten oder zuletzt benutzten Gerät weiter,
  // aber nie von selbst auf einem anderen: Das könnte ein Handy in der Hosentasche sein.
  async function verschwunden(griff) {
    const w = wache; if (w.pausiert || w.andere) return;
    w.weg ||= Date.now(); if (Date.now() - w.weg < ANLAUF) return;
    w.steht = true;
    const ueber = ueberfaellig();
    if (ueber < 0 || !automatisch()) return;
    w.zuende ||= Date.now();
    if (ueber < NACHHOLEN && !w.alt && await erreichbar(ablage, geraet()) && griff === griffe && wache === w) await weiter();
  }
  async function pruefen() {
    if (beschaeftigt || haende || !an()) return;
    if (probe) { if (Date.now() - probe.um > PROBE) await probeAus().catch((e) => console.warn('Probe:', e.message)); return; }
    if (!wache) { const s = laeuftJetzt(); if (!s?.spotify) return; wache = neu(s.id); wache.alt = Date.now() - s.gespielt > 1800000; } // nach einem Neustart. alt: läuft längst nicht mehr, dann fängt nichts von selbst wieder an
    const frisch = Date.now() - wache.seit < ANLAUF;
    if (frisch && wache.zeit.dauer) return;
    beschaeftigt = true; const griff = griffe;
    try {
      const p = await ruf(ablage, '/me/player'), jetzt = lied(wache.id);
      if (frisch) { if (griff === griffe && gleich(jetzt, p.item)) wache.zeit.dauer = p.item.duration_ms || 0; return; } // nur die Länge, die Stelle kann noch die alte sein
      const rest = !blende && ablage.lesen('blende', null);
      if (rest && rest.geraet === p.device?.id) await voll(blende = rest); // beim Blenden unterbrochen
      if (wache.fremd) { if (Date.now() - wache.fremd < ANLAUF || !p.is_playing) return; wache.fremd = 0; }
      if (griff !== griffe) return; // inzwischen von Hand geändert
      if (!p.item) { if (!p.is_playing) await verschwunden(griff); return; } // kein Gerät offen, sonst gerade Werbung
      if (gleich(jetzt, p.item)) {
        if (p.is_playing) { geraetMerken(ablage, p.device); Object.assign(wache, { zuende: 0, andere: false, alt: false }); }
        wache.weg = 0; if (!wache.zuende && !wache.andere) wache.steht = false;
        if (!(wache.zeit.fest > Date.now())) wache.zeit = gemeldet(p);
        wache.pausiert = !p.is_playing; if (p.is_playing) wache.halt = false;
        if (p.is_playing) uhrStellen(p);
        if (!automatisch()) return;
        if (!p.is_playing) { if (!wache.halt && !wache.andere && !wache.alt && (!p.progress_ms || p.progress_ms > p.item.duration_ms - 1000)) { wache.zuende ||= Date.now(); if (Date.now() - wache.zuende < NACHHOLEN) await weiter(); else wache.steht = true; } return; } // steht am Anfang oder am Ende: zu Ende gespielt. Sonst ist es eine Pause
        if (p.item.duration_ms - p.progress_ms < 20000 && !wache.vor) { await einreihen(griff); if (griff === griffe && wache) uhrStellen(p); }
        return;
      }
      if (!p.is_playing) return await verschwunden(griff);
      if (automatisch() && !wache.andere && wache.vor && gleich(lied(wache.vor), p.item)) {
        const id = wache.vor; wache = neu(id); wache.zeit = gemeldet(p); geraetMerken(ablage, p.device); alsLaufend(id); return;
      }
      const s = !automatisch() && inListe().find((l) => gleich(l, p.item)); // in Spotify selbst gewechselt: Steht das Lied in der Liste, zieht die Anzeige nach
      if (s) { wache = neu(s.id); wache.zeit = gemeldet(p); geraetMerken(ablage, p.device); alsLaufend(s.id); }
      else if (automatisch() && vorschlag(p)) await weiter();
      else Object.assign(wache, { andere: true, steht: true, vor: null });
    } catch (e) { if (e.geraete && wache) { if (!wache.steht) console.warn('Spotify-Automatik:', e.message); wache.steht = true; } else console.warn('Spotify-Automatik:', e.message); } finally { beschaeftigt = false; }
  }
  return { starten: mitSpotify(gewaehlt), sofort: mitSpotify(umschalten), vor: mitSpotify(vor), zurueck: mitSpotify(zurueck), pause: vonHand(pause), start: mitSpotify(start), springen: vonHand(springen), anspielen, probeAus, verlauf, pruefen, pausiert: () => Boolean(wache?.pausiert || wache?.steht), steht: () => wache?.andere ? 'andere' : Boolean(wache?.steht) };
}
