import { WURZEL, $, esc, api, uhrzeit, cover } from './gemeinsam.js';
import { THEMEN, kachel } from './themen.js';
let s = null, uhr;
function melden(t, dauer = 4500) { const m = $('#meldung'); m.textContent = t; m.hidden = false; clearTimeout(uhr); uhr = setTimeout(() => { m.hidden = true; }, dauer); }
async function tun(was, daten) { try { const j = await api('admin/' + was, daten); await laden(); return j; } catch (e) { if (e.daten?.geraete) geraetWaehlen(() => tun(was, daten), e.daten.geraete, e.message); else melden(e.message); laden(); } }

async function laden() {
  try { s = await api('admin/stand'); } catch (e) {
    if (e.status !== 401) return;
    $('#seite').hidden = true; $('#anmelden').hidden = false; $('#ohne').hidden = !e.daten.kennwortFehlt; $('#mitmail').hidden = $('#vergessen').hidden = !e.daten.mitMail; return;
  }
  $('#anmelden').hidden = true; $('#seite').hidden = false;
  if ($('#wand').getAttribute('src') !== WURZEL + '/wand') { $('#wand').src = WURZEL + '/wand'; $('#wandlink').href = WURZEL + '/wand'; }
  gelesen = performance.now(); countdownStellen(); zeichnen();
}
// ---- Deezer: Eingebettet spielt Deezer jedem nur 30 Sekunden vor, auch mit Abo. Ganze Lieder laufen im Deezer-Fenster, alle in demselben.
let fenster = null;
function deezerFenster() { // gleich beim Klick öffnen, nach dem Warten auf den Server gilt es als Werbefenster
  if (!fenster || fenster.closed) fenster = open('', 'deezer');
  if (!fenster) melden('Der Browser blockiert das Deezer-Fenster. Bitte Pop-ups für diese Seite erlauben.');
  return fenster;
}
function deezerAn(j) {
  if (j) { fenster.location.href = `https://www.deezer.com/track/${j.deezer.nummer}?autoplay=true`; return; }
  try { if (fenster.location.href === 'about:blank') fenster.close(); } catch {} // spielt schon etwas, dann bleibt es offen
}

const MODI = [['wechsel', 'Beides im Wechsel', 'Wunschliste, Fotos und Top 3'], ['liste', 'Nur Wunschliste', 'bleibt fest stehen'], ['fotos', 'Nur Partyfotos', 'laufen durch'], ['countdown', 'Countdown', 'bleibt fest stehen']];
const TAKTE = [[15, '15 Sek.'], [30, '30 Sek.'], [60, '1 Min.'], [120, '2 Min.']];
const wo = { deezer: 'Deezer', spotify: 'Spotify', text: 'Text' };
const setze = (ziel, html) => { const e = $(ziel); if (e.dataset.html !== html) { e.dataset.html = html; e.innerHTML = html; } }; // nur bei Änderung, sonst verschwindet ein Knopf unter dem Finger

const setzeListe = (ziel, html) => { if (wischt === null) setze(ziel, html); }; // beim Durchwischen der Hörprobe bleibt alles stehen
const offen = (frage) => hoert === frage ? 'offen' : '', probenfrage = (t) => t.spotify ? 'spotify=' + t.spotify : 'deezer=' + t.deezer;

const PLAY = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M4 2l10 6-10 6z"/></svg>';
const bild = (d) => `<svg aria-hidden="true" width="28" height="28" viewBox="0 0 28 28" fill="currentColor"><path d="${d}"/></svg>`;
const START = bild('M7 3l17 11L7 25z'), PAUSE = bild('M6 4h6v20H6zM16 4h6v20h-6z'), VOR = bild('M4 4l15 10L4 24zM20 4h4v20h-4z');
const zeichen = (d) => `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const ALLE = zeichen('M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3'), GEMISCHT = zeichen('M17 3l4 4-4 4M17 13l4 4-4 4M3 7h4c5 0 5 10 10 10h4M3 17h4c1.5 0 2.5-.9 3.3-2M13.7 9c.8-1.1 1.8-2 3.3-2h4');
const WIEDER = { aus: ['Wiederholen ist aus', ALLE, 'alle'], alle: ['Alle wiederholen', ALLE, 'gemischt'], gemischt: ['Alle gemischt wiederholen', GEMISCHT, 'aus'] };
const OHR = '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><path d="M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z" fill="currentColor"/></svg>', STOPP = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M3 3h10v10H3z"/></svg>';
const ohr = (frage, l, an = hoert === frage) => `<button class="ohr" data-ohr="${esc(frage)}" aria-pressed="${an}" aria-label="${esc(l.titel)} ${an ? 'nicht mehr vorhören' : 'vorhören'}" title="${an ? 'Vorhören beenden' : 'Vorhören'}">${an ? STOPP : OHR}</button>`;
const GRIFF = '<span class="griff" aria-hidden="true"><svg width="14" height="20" viewBox="0 0 14 20" fill="currentColor"><circle cx="3" cy="3" r="2"/><circle cx="11" cy="3" r="2"/><circle cx="3" cy="10" r="2"/><circle cx="11" cy="10" r="2"/><circle cx="3" cy="17" r="2"/><circle cx="11" cy="17" r="2"/></svg></span>';
function zeichnen() {
  if (zug?.an || haelt) return; // nicht unter der Hand umbauen
  setze('#modi', MODI.filter(([w]) => s.mitternacht || w !== 'countdown').map(([w, n, u]) => `<button data-modus="${w}" aria-pressed="${s.modus === w}" class="${s.modus === w ? 'an' : ''}">${n}<small>${u}</small></button>`).join(''));
  ansichtenZeichnen(); countdownZeichnen(); themenZeichnen();
  setze('#fest', `${esc(s.name)}<small class="wer">Version ${esc(s.version)}</small>`);
  setze('#takte', '<b>Wechsel alle</b>' + TAKTE.map(([w, n]) => `<button data-takt="${w}" aria-pressed="${s.takt === w}" class="rand ${s.takt === w ? 'an' : ''}">${n}</button>`).join(''));
  const mitDeezer = s.dienst === 'deezer', pult = mitDeezer || s.spotify.verbunden, steht = !mitDeezer && s.pausiert;
  const taste = (a, n, bild, aus) => `<button class="taste ${a}" data-steuern="${a}" aria-label="${n}" title="${n} (${{ vor: 'Pfeil rechts', zurueck: 'Pfeil links' }[a] || 'Leertaste'})" ${aus ? 'disabled' : ''}>${bild}</button>`;
  const mitte = !s.laeuft || steht ? taste('start', 'Start', START) : mitDeezer ? '' : taste('pause', 'Pause', PAUSE); // Pause gibt es bei Deezer nur im Deezer-Fenster
  if (!zieht) setze('#jetzt', pult || s.laeuft ? `<div class="jetzt">${pult ? `<div class="tasten" role="group" aria-label="Musik steuern">${taste('zurueck', 'Zurück', VOR, !s.laeuft && !s.gespielt.length)}${mitte}${s.laeuft && !mitDeezer ? welle(s.laeuft, s.verlauf?.dauer) : ''}${taste('vor', 'Vor', VOR)}<button class="taste wieder ${s.wiederholen}" data-wiederholen="${WIEDER[s.wiederholen][2]}" aria-label="${WIEDER[s.wiederholen][0]}" title="${WIEDER[s.wiederholen][0]}. Klick: ${WIEDER[WIEDER[s.wiederholen][2]][0]}">${WIEDER[s.wiederholen][1]}</button></div>` : ''}${s.laeuft ? `<div class="lauf" title="${esc(s.laeuft.titel)}, ${esc(s.laeuft.interpret)}"><b>${esc(s.laeuft.titel)}</b><span>${s.steht ? s.steht === 'andere' ? 'Spotify spielt gerade etwas anderes' : 'Spotify spielt gerade nirgends' : (pult && steht ? 'Angehalten: ' : '') + esc(s.laeuft.interpret)}</span></div>${s.steht ? s.steht === 'andere' ? '<button id="geraetfehlt" data-steuern="start">Party fortsetzen</button>' : '<button id="geraetfehlt">Gerät wählen</button>' : ''}` : '<div class="lauf"><b>Bereit</b><span>Es läuft noch nichts</span></div>'}</div>` : '<button id="einrichten">Abspielen einrichten</button>');
  stelleZeigen();
  const spielen = (l) => mitDeezer && l.link.includes('/search/') // ohne Deezer-Nummer hilft nur die Suche bei Deezer
    ? `<a class="knopf rund" href="${esc(l.link)}" target="_blank" rel="noopener" data-song="${l.id}" data-aktion="spielen" data-halten="${esc(l.titel)}" draggable="false" aria-label="${esc(l.titel)} in Deezer suchen, drei Sekunden halten" title="In Deezer suchen: drei Sekunden halten">${PLAY}</a>`
    : `<button class="rund" data-abspielen="${l.id}" data-halten="${esc(l.titel)}" aria-label="${esc(l.titel)} sofort abspielen, drei Sekunden halten" title="Sofort abspielen: drei Sekunden halten" ${pult ? '' : 'disabled'}>${PLAY}</button>`;
  const fehlt = (l) => s.dienst === 'spotify' && l.fehlt ? ' <b>Bei Spotify nicht gefunden</b>' : '';
  const grau = s.wiederholen === 'aus', n = s.playlist.length, trenner = `<li class="trenner">${grau ? 'Schon gespielt' : 'Schon gespielt, kommt wieder dran'}</li>`;
  if (!kurz?.zieht) setzeListe('#playlist', [...s.playlist, ...s.vorbei].map((l, i) => !passt(l) ? '' : `${i >= n && !s.vorbei.slice(0, i - n).some(passt) ? trenner : ''}<li class="lied ${i >= n && grau ? 'vorbei' : ''} ${kurz?.id === l.id || hoert === 'id=' + l.id ? 'offen' : ''}" data-id="${l.id}">${GRIFF}<span class="platz">${i >= n && grau ? '<i title="Schon gespielt">✓</i>' : i + 1}${l.herkunft ? `<small title="Aus ${wo[l.herkunft]}">${wo[l.herkunft][0]}</small>` : ''}</span><div class="inhalt" title="Anklicken zum Kürzen, ziehen zum Verschieben"><div class="titel">${esc(l.titel)}</div><div class="wer">${esc(l.interpret)}${gekuerzt(l)}${fehlt(l)}</div></div>${ohr('id=' + l.id, l)}${spielen(l)}<button class="zu" data-song="${l.id}" data-aktion="herausnehmen" aria-label="${esc(l.titel)} aus der Playlist nehmen">×</button>${wischer('id=' + l.id, l)}${kurz?.id === l.id ? streifen(l) : ''}</li>`).join('') || (s.playlist.length + s.vorbei.length ? `<li class="leer">Das steht nicht in der Playlist. <button class="rand" data-wort="${esc($('#filter').value.trim())}">Überall suchen</button></li>` : '') || '<li class="leer">Noch leer. Lade unter „Playlists“ eine oder zieh Lieder aus der Suche oder den Wünschen hierher.</li>');
  setzeListe('#songs', s.songs.map((l) => `<li class="lied ${l.stelle ? 'drin' : ''} ${offen('id=' + l.id)}" data-id="${l.id}">${GRIFF}<span class="platz" title="Stimmen">${l.stimmen}</span><div class="inhalt"><div class="titel">${esc(l.titel)}</div><div class="wer">${esc(l.interpret)}${l.stelle ? `, in der Playlist auf Platz ${l.stelle}` : ''}${fehlt(l)}</div></div>${ohr('id=' + l.id, l)}<button class="rund rand" data-vorn="${l.id}" aria-label="${esc(l.titel)} als Nächstes in die Playlist" title="Als Nächstes in die Playlist">+</button><button class="zu" data-song="${l.id}" data-aktion="entfernen" data-frage="Weg?" aria-label="${esc(l.titel)} löschen">×</button>${wischer('id=' + l.id, l)}</li>`).join('') || '<li class="leer">Noch keine Wünsche.</li>');
  streifenZeigen(); trefferZeichnen(); reglerZeichnen();
  const lief = s.gespielt.filter((l) => !s.vorbei.some((v) => v.id === l.id)); // die übrigen stehen unten in der Playlist
  $('#gespieltzahl').textContent = lief.length ? lieder(lief.length) : ''; $('#gespieltteil').classList.toggle('nichts', !lief.length);
  setze('#gespielt', lief.map((l) => `<div class="zeile"><div class="inhalt"><div class="titel">${esc(l.titel)}</div><div class="wer">${esc(l.interpret)}</div></div><button class="rand" data-song="${l.id}" data-aktion="zurueck" title="Zurück auf die Liste">Zurück</button></div>`).join('') || '<p class="leer">Noch nichts. Lieder aus der Playlist stehen nach dem Spielen dort ganz unten.</p>');
  setze('#fotos', s.fotoliste.map((f) => `<div class="${f.sichtbar ? '' : 'aus'}"><img src="${WURZEL}/fotos/${f.id}.jpg" alt="Foto von ${esc(f.name || 'einem Gast')}" loading="lazy"><b>${esc(f.name || 'Ohne Namen')}, ${uhrzeit(f.zeit)}</b>${f.text ? `<span class="wer">${esc(f.text)}</span>` : ''}<button class="${f.sichtbar ? 'rand' : 'an'}" data-foto="${f.id}" data-aktion="${f.sichtbar ? 'ausblenden' : 'zeigen'}">${f.sichtbar ? 'Ausblenden' : 'Zeigen'}</button><button class="rand" data-foto="${f.id}" data-aktion="loeschen" data-frage="Wirklich löschen?">Löschen</button></div>`).join('') || '<p>Noch keine Fotos.</p>');
  const k = s.spotify, mitSpotify = s.dienst === 'spotify';
  setze('#dienst', '<b>Abspielen mit</b>' + [['deezer', 'Deezer'], ['spotify', 'Spotify']].map(([w, n]) => `<button data-dienst="${w}" aria-pressed="${s.dienst === w}" class="rand ${s.dienst === w ? 'an' : ''}">${n}</button>`).join(''));
  const weiter = `<label class="schalter"><input type="checkbox" id="automatik" ${s.automatik ? 'checked' : ''}> Automatisch weiter: erst die Playlist, dann die Wünsche nach Stimmen</label><label class="schalter"><input type="checkbox" id="blenden" ${s.blenden ? 'checked' : ''}> Beim Liedwechsel von Hand aus- und einblenden</label>`;
  setze('#spielort', !mitSpotify ? '<p class="wer">Deezer spielt ganze Lieder nur in seinem eigenen Fenster. Vor und Zurück wechseln dort das Lied, Pause drückst du im Deezer-Fenster. Alles von hier aus steuern und automatisch weiter geht nur mit Spotify.</p><div class="anleitung"><b>Bei Deezer einstellen</b><ol><li><b>Damit das richtige Lied spielt:</b> Klick im Deezer-Fenster unten rechts auf das Regler-Symbol und schalte „Synchronisierte Warteschlange“ aus. Sonst holt Deezer nach dem Wechsel das alte Lied zurück.</li><li><b>Damit Deezer nicht „Website verlassen?“ fragt:</b> Öffne <a href="https://www.deezer.com/account/share" target="_blank" rel="noopener">deine Deezer-Einstellungen, Reiter „Teilen“</a>. Nimm unter „Ich möchte“ das Häkchen „Benachrichtigt werden, wenn ich Deezer verlasse, während noch Musik abgespielt wird“ heraus.</li><li>Lade danach das Deezer-Fenster neu.</li><li><b>Damit jedes Lied von selbst losspielt:</b> Klick einmal irgendwo ins Deezer-Fenster, sobald es aufgegangen ist, und lass es offen. Vorher blockiert der Browser den Ton, und du musst selbst Play drücken. In Edge geht es auch dauerhaft: Einstellungen, „Cookies und Website-Berechtigungen“, „Alle Berechtigungen“, „Medien-Autoplay“, dort unter „Zulassen“ https://www.deezer.com hinzufügen.</li></ol></div>' : !k.eingerichtet ? '<p>In der Deploy-Automatik fehlen noch SPOTIFY_CLIENT_ID und SPOTIFY_CLIENT_SECRET.</p>'
    : !k.verbunden ? (k.https ? `<a class="knopf" href="${WURZEL}/api/spotify/verbinden">Mit Spotify verbinden</a>` : '<p>Verbinden geht nur über die https-Adresse, also auf dem Produktivserver.</p>')
    : `<button class="rand" id="geraetwahl">Musik läuft auf: ${esc(s.geraet?.name || 'automatisch')}</button>${weiter}`);
  setze('#spotify', k.verbunden ? `<div><button class="rand" id="abgleich">Rangliste als Spotify-Playlist speichern</button>${k.link ? `<a class="knopf rand" href="${esc(k.link)}" target="_blank" rel="noopener">Playlist öffnen</a>` : ''}<a class="knopf rand" href="${WURZEL}/api/spotify/verbinden">Anderes Spotify-Konto verbinden</a></div>` : '');
  setze('#ersteszeichen', k.fragen && k.eingerichtet && k.https && !k.verbunden ? `<div class="willkommen"><h2>Verbinde dein Spotify-Konto</h2><p>Die Musik läuft dann über dein eigenes Konto. Du brauchst Spotify Premium.</p><div class="reihe"><a class="knopf" href="${WURZEL}/api/spotify/verbinden">Mit Spotify verbinden</a><button class="rand" id="ohnespotify">Ohne Spotify weiter</button></div></div>` : '');
  listenZeichnen();
  $('#wuensche').checked = s.wuensche; $('#fotosoffen').checked = s.fotos; $('#freigabe').checked = s.freigabe;
  $('#version').textContent = `${s.test ? 'Testserver, ' : ''}Version ${s.version}. Der QR-Code führt zu ${s.adresse}`;
}

// ---- Größe der ganzen Seite. Wie viele Spalten passen, richtet sich danach, deshalb Klassen statt @media
// ---- Wellenform: Spotify gibt weder die Töne noch ihre Lautstärke heraus. Das Muster entsteht deshalb aus Titel und Interpret, echt sind nur Länge und Stelle.
let gelesen = 0, zieht = null, zeigt = null; // zieht: Lied und Stelle beim Ziehen, zeigt: Stelle unter dem Mauszeiger
const minuten = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
function wellenbild(l) {
  let z = 7; for (const c of l.titel + l.interpret) z = (z * 31 + c.charCodeAt(0)) >>> 0;
  const zufall = () => { z = (z + 0x6d2b79f5) >>> 0; let t = Math.imul(z ^ z >>> 15, 1 | z); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 2 ** 32; };
  const N = 96, teile = Array.from({ length: 9 }, (_, i) => (i % 8 ? 0.45 + (i % 2) * 0.2 : 0.25) + zufall() * 0.3); let d = '';
  for (let i = 0; i < N; i++) { const h = Math.max(1.5, 14 * teile[Math.floor(i / N * 9)] * (0.6 + zufall() * 0.6)); d += `M${i + 0.2} ${(14 - h).toFixed(1)}h.6V${(14 + h).toFixed(1)}h-.6z`; }
  return `<svg aria-hidden="true" viewBox="0 0 ${N} 28" preserveAspectRatio="none" fill="currentColor"><path d="${d}"/></svg>`;
}
const welle = (l, dauer = 0) => `<div class="welle">${wellenbild(l)}<div class="um">${wellenbild(l)}</div><i></i><u></u><input type="range" id="stelle" min="0" max="${dauer || 1}" step="1000" value="0" aria-label="Stelle im Lied" ${dauer ? '' : 'disabled'}></div><span class="zeit"></span>`;
function stelleJetzt() { const v = s?.verlauf; return !v ? 0 : Math.min(v.dauer || 0, v.stelle + (s.pausiert ? 0 : performance.now() - gelesen)); }
function stelleZeigen() {
  const f = $('#stelle'), dauer = s?.verlauf?.dauer; if (!f) return;
  const jetzt = zieht ? zieht.stelle : stelleJetzt(), w = f.parentElement;
  f.value = jetzt; w.classList.toggle('fest', !dauer); w.classList.toggle('zieht', Boolean(zieht));
  w.style.setProperty('--um', dauer ? jetzt / dauer * 100 + '%' : '0%');
  w.classList.toggle('zeigt', zeigt !== null); if (zeigt !== null) w.style.setProperty('--zeigt', zeigt / dauer * 100 + '%');
  f.setAttribute('aria-valuetext', dauer ? `${minuten(jetzt)} von ${minuten(dauer)}` : 'noch unbekannt');
  w.nextElementSibling.textContent = dauer ? `${minuten(zeigt ?? jetzt)} / ${minuten(dauer)}` : '';
}
setInterval(stelleZeigen, 500);
// Tippen und Ziehen mit Maus und Finger. Nicht über das Feld darunter: Auf dem iPhone ließe es sich nur an seinem Griff ziehen. Das Feld bleibt für die Tastatur.
const stelleBei = (e) => { const r = $('#jetzt .welle').getBoundingClientRect(); return Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * s.verlauf.dauer); };
function hinspringen(id, stelle) {
  if (s.laeuft?.id !== id || !s.verlauf) return zeichnen(); // inzwischen läuft ein anderes Lied
  s.verlauf.stelle = stelle; gelesen = performance.now(); stelleZeigen(); tun('springen', { id, stelle });
}
$('#jetzt').addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.welle') || e.button || zieht || !s.verlauf?.dauer) return;
  e.preventDefault(); document.activeElement?.blur(); // sonst gälten Leertaste und Pfeile weiter der Leiste statt der Musik
  zieht = { id: s.laeuft.id, stelle: stelleBei(e), zeiger: e.pointerId }; zeigt = null; stelleZeigen();
});
addEventListener('pointermove', (e) => {
  if (zieht) { if (e.pointerId === zieht.zeiger && s.verlauf?.dauer) { zieht.stelle = stelleBei(e); stelleZeigen(); } return; }
  const an = e.pointerType !== 'touch' && s?.verlauf?.dauer && e.target.closest?.('#jetzt .welle') ? stelleBei(e) : null;
  if (an !== zeigt) { zeigt = an; stelleZeigen(); }
});
for (const was of ['pointerup', 'pointercancel']) addEventListener(was, (e) => {
  if (!zieht || e.pointerId !== zieht.zeiger) return;
  const { id, stelle } = zieht; zieht = null;
  if (was === 'pointerup') hinspringen(id, stelle); else zeichnen();
});
$('#jetzt').addEventListener('change', (e) => { if (e.target.id === 'stelle') hinspringen(s.laeuft.id, Number(e.target.value)); });

let groesse = 100;
try { groesse = Number(localStorage.groesse) || 100; } catch {}
function groesseSetzen(g) {
  groesse = Math.min(200, Math.max(50, g)); try { localStorage.groesse = groesse; } catch {}
  const w = document.documentElement, breit = innerWidth / groesse * 100;
  document.body.style.zoom = groesse / 100; w.style.setProperty('--groesse', groesse / 100);
  for (const [k, an] of Object.entries({ winzig: breit <= 560, schmal: breit <= 760, mittel: breit > 760 && breit <= 1000, weit: breit > 1000, eng: breit > 1000 && breit <= 1240 })) w.classList.toggle(k, an);
  $('#seitengroesse').hidden = innerWidth <= 560 && groesse === 100; // am Handy geht das mit zwei Fingern
  $('#groesse').textContent = groesse + ' %'; $('[data-groesse="-1"]').disabled = groesse <= 50; $('[data-groesse="1"]').disabled = groesse >= 200;
}
groesseSetzen(groesse); addEventListener('resize', () => { groesseSetzen(groesse); if (!$('#pult').hidden) pultZeigen(true); });

// ---- Aussehen: Thema für Beamer und Handyseite, Hell und Dunkel für die Handyseite. Hell und Dunkel der DJ-Seite gilt nur in diesem Browser.
for (const b of document.querySelectorAll('.themen')) b.innerHTML = '<h2>Thema<small>Gilt für Beamer und Handyseite.</small></h2>' + THEMEN.map((t) => `<button data-thema="${t.id}">${kachel(t)}<span>${t.name}</span></button>`).join('');
const waehlen = (name, wert) => { for (const k of document.querySelectorAll(`[data-${name}]`)) { const an = k.dataset[name] === wert; k.classList.toggle('an', an); k.setAttribute('aria-pressed', an); } };
function themenZeichnen() { waehlen('thema', s.thema); waehlen('handyfarbe', s.handyfarbe); waehlen('djfarbe', document.documentElement.dataset.farbe); }
function djFarbe(wahl) { try { localStorage.djfarbe = wahl; } catch {} farbeSetzen(wahl); themenZeichnen(); }

// ---- Größe von Beamer und Handyseite: gilt überall, deshalb merkt sie sich der Server
const SPANNE = { beamergroesse: [70, 130], handygroesse: [80, 140] };
function reglerZeichnen() {
  for (const k of document.querySelectorAll('[data-regler]')) {
    const g = s[k.dataset.regler], [von, bis] = SPANNE[k.dataset.regler], schritt = Number(k.dataset.schritt);
    if (schritt) k.disabled = schritt < 0 ? g <= von : g >= bis; else k.textContent = g + ' %';
  }
}
const regeln = (feld, schritt) => { const [von, bis] = SPANNE[feld]; return stellen(feld, schritt ? Math.min(bis, Math.max(von, s[feld] + 10 * schritt)) : 100); };
async function stellen(feld, wert) {
  s[feld] = wert; reglerZeichnen(); themenZeichnen();
  await tun('einstellung', { [feld]: wert });
  for (const f of ['#wand', '#handy']) $(f).contentWindow.postMessage('neu', location.origin);
}
const handySeite = (b) => { $('#handy').src = `${WURZEL}/#${b}`; document.querySelectorAll('[data-handyseite]').forEach((k) => { k.classList.toggle('an', k.dataset.handyseite === b); }); };

// ---- Reiter: Beim Musikmachen steht nichts darüber oder darunter, wohin man aus Versehen scrollt
function reiter(name) {
  const da = $(`[data-reiter="${CSS.escape(name)}"]`) ? name : 'musik';
  document.querySelectorAll('[data-bereich]').forEach((b) => { b.hidden = b.dataset.bereich !== da; });
  document.querySelectorAll('[data-reiter]').forEach((k) => k.toggleAttribute('aria-current', k.dataset.reiter === da));
  if (da === 'handy' && $('#handy').getAttribute('src') === 'about:blank') handySeite('wuenschen');
  if (da === 'listen' && s) listenZeichnen();
  history.replaceState(null, '', location.pathname + location.search + (da === 'musik' ? '' : '#' + da)); scrollTo(0, 0);
}
reiter(location.hash.slice(1));

// ---- Suche: beim Tippen, mit Vorschlägen für das angefangene Wort
let fund = { lieder: [], woerter: [] }, suchuhr, suchlauf = 0, suchtext = '';
const gleiches = (a, b) => a.titel === b.titel && a.interpret === b.interpret;
function trefferZeichnen() {
  const beiSpotify = s.dienst === 'spotify' && s.spotify.verbunden;
  $('#suchort').textContent = beiSpotify ? 'In ganz Spotify. Zieh ein Lied nach links in die Playlist.' : s.dienst === 'spotify' ? 'Spotify ist noch nicht verbunden, gesucht wird so lange bei Deezer.' : 'In ganz Deezer. Zieh ein Lied nach links in die Playlist.';
  setze('#woerter', fund.woerter.map((w) => `<button class="rand" data-wort="${esc(w)}">${esc(w)}</button>`).join(''));
  setzeListe('#treffer', fund.lieder.map((l, i) => {
    const platz = [...s.playlist, ...s.vorbei].findIndex((p) => gleiches(p, l)) + 1;
    return `<li class="lied ${platz ? 'drin' : ''} ${offen(probenfrage(l))}" data-treffer="${i}">${GRIFF}${cover(l, i)}<div class="inhalt"><div class="titel">${esc(l.titel)}</div><div class="wer">${esc(l.interpret)}${platz ? `, in der Playlist auf Platz ${platz}` : ''}</div></div>${ohr(probenfrage(l), l)}<button class="rund rand" data-dazu="${i}" aria-label="${esc(l.titel)} als Nächstes in die Playlist" title="Als Nächstes in die Playlist">+</button>${wischer(probenfrage(l), l)}</li>`;
  }).join('') || `<li class="leer">${esc(suchtext || 'Tipp einen Interpreten oder ein Lied ein.')}</li>`);
}
async function suchen() {
  clearTimeout(suchuhr);
  const q = $('#suchwort').value.trim(), lauf = ++suchlauf;
  if (q.length < 2) { fund = { lieder: [], woerter: [] }; suchtext = ''; return trefferZeichnen(); }
  try {
    const j = await api('admin/suche?q=' + encodeURIComponent(q));
    if (lauf !== suchlauf) return; // inzwischen wurde weitergetippt
    fund = j; suchtext = `Nichts gefunden zu „${q}“.`;
  } catch (e) { if (lauf !== suchlauf) return; fund = { lieder: [], woerter: [] }; suchtext = e.message; }
  trefferZeichnen(); $('#treffer').scrollTop = 0;
}
$('#suchwort').addEventListener('input', () => { clearTimeout(suchuhr); suchuhr = setTimeout(suchen, 350); });
$('#suchwort').addEventListener('keydown', (e) => { if (e.key === 'Enter') suchen(); });

// ---- Welche Bilder im Wechsel vorkommen, jedes mit einer kleinen Skizze
const kasten = (...k) => k.map(([x, y, b, h, art = 'f', w = 0]) => `<rect class="${art}" x="${x}" y="${y}" width="${b}" height="${h}" rx="1"${w ? ` transform="rotate(${w} ${x + b / 2} ${y + h / 2})"` : ''}/>`).join('');
const UNTEN = [[3, 28, 6, 6, 'q'], [12, 30, 22, 2, 't']], RECHTS = [[48, 4, 12, 12, 'q'], [48, 19, 12, 5, 't'], [48, 27, 12, 5, 't']];
const ANSICHTEN = [
  ['liste', 'Wunschliste', [[4, 4, 30, 3], [4, 11, 24, 3], [4, 18, 18, 3], [4, 25, 12, 3], ...RECHTS]], ['top3', 'Top 3', [[4, 18, 12, 18], [18, 10, 12, 26], [32, 23, 12, 13], ...RECHTS]],
  ['grossunten', 'Große Fotos, QR unten', [[0, 0, 20.6, 26], [21.6, 0, 20.6, 26], [43.2, 0, 20.8, 26], ...UNTEN]], ['grossrechts', 'Große Fotos, QR rechts', [[0, 0, 21, 36], [22, 0, 21, 36], ...RECHTS]],
  ['polaroidunten', 'Polaroids, QR unten', [[5, 4, 14, 19, 'f', -4], [25, 4, 14, 19, 'f', 3], [45, 4, 14, 19, 'f', -3], ...UNTEN]], ['polaroidrechts', 'Polaroids, QR rechts', [[4, 6, 17, 24, 'f', -4], [25, 6, 17, 24, 'f', 3], ...RECHTS]],
  ['vieleunten', 'Groß und klein, QR unten', [[0, 0, 20, 26], ...[21, 32, 43, 54].flatMap((x) => [[x, 0, 10, 12.5], [x, 13.5, 10, 12.5]]), ...UNTEN]], ['vielerechts', 'Groß und klein, QR rechts', [[0, 0, 27, 36], [28, 0, 13, 17.5], [28, 18.5, 13, 17.5], ...RECHTS]],
];
$('#ansichten>div').innerHTML = ANSICHTEN.map(([n, name, k]) => `<label><input type="checkbox" data-ansicht="${n}"><svg aria-hidden="true" viewBox="0 0 64 36">${kasten(...k)}</svg><span>${name}</span></label>`).join('');
function ansichtenZeichnen() {
  $('#ansichten').hidden = !['wechsel', 'fotos'].includes(s.modus);
  for (const f of document.querySelectorAll('[data-ansicht]')) { f.checked = !s.ansichtenaus.includes(f.dataset.ansicht); f.parentElement.hidden = s.modus === 'fotos' && ['liste', 'top3'].includes(f.dataset.ansicht); }
}
$('#ansichten').addEventListener('change', async (e) => {
  const aus = [...document.querySelectorAll('[data-ansicht]')].filter((f) => !f.checked).map((f) => f.dataset.ansicht);
  if ([...document.querySelectorAll('[data-ansicht]')].every((f) => !f.checked || f.parentElement.hidden)) { e.target.checked = true; return melden('Eine Ansicht muss an bleiben.'); }
  s.ansichtenaus = aus; await tun('einstellung', { ansichtenaus: aus }); $('#wand').contentWindow.postMessage('neu', location.origin);
});

// ---- Countdown: Zeit, Einblenden im Wechsel und das Lied zum Ablauf
let cfund = [], cuhr, clauf = 0, ctext = '';
const trefferVon = (l) => (l.closest('#ctreffer') ? cfund : fund.lieder)[l.dataset.treffer];
function countdownZeichnen() {
  $('#countdown').hidden = !s.mitternacht; if (!s.mitternacht) return;
  $('#countdownan').checked = s.countdown; $('#countdownzwischen').checked = s.countdownzwischen;
  if (document.activeElement !== $('#countdownab')) $('#countdownab').value = s.countdownab;
  $('#countdownmal').value = s.countdownmal; $('#countdownab').disabled = !s.countdown; $('#countdownmal').disabled = !s.countdownzwischen;
  const l = s.countdownlied;
  setze('#countdownlied', l ? `${cover(l, 0)}<div class="inhalt"><div class="titel">${esc(l.titel)}</div><div class="wer">${esc(l.interpret)}</div></div><button class="zu" id="countdownliedweg" aria-label="${esc(l.titel)} nicht mehr spielen">×</button>` : '<span class="wer">Noch keins. Such unten ein Lied und zieh es hierher.</span>');
  $('#countdownhinweis').textContent = !l ? '' : !s.countdown && s.modus !== 'countdown' ? 'Der Countdown ist ausgeschaltet, deshalb spielt das Lied nicht.'
    : s.dienst === 'deezer' ? 'Mit Deezer muss diese Seite um Mitternacht offen und zu sehen sein, und das Deezer-Fenster muss von hier aus geöffnet sein.' : 'Startet um Mitternacht von selbst und löst das laufende Lied ab.';
  setzeListe('#ctreffer', cfund.map((t, i) => `<li class="lied ${offen(probenfrage(t))}" data-treffer="${i}">${GRIFF}${cover(t, i)}<div class="inhalt"><div class="titel">${esc(t.titel)}</div><div class="wer">${esc(t.interpret)}</div></div>${ohr(probenfrage(t), t)}<button class="rund rand" data-countdownlied="${i}" aria-label="${esc(t.titel)} zum Ablauf spielen" title="Zum Ablauf des Countdowns spielen">+</button>${wischer(probenfrage(t), t)}</li>`).join('') || (ctext && `<li class="leer">${esc(ctext)}</li>`));
  $('#ctreffer').hidden = !cfund.length && !ctext;
}
async function countdownSuchen() {
  clearTimeout(cuhr);
  const q = $('#cwort').value.trim(), lauf = ++clauf; let lieder = [], text = '';
  if (q.length > 1) try { lieder = (await api('admin/suche?q=' + encodeURIComponent(q))).lieder; text = `Nichts gefunden zu „${q}“.`; } catch (e) { text = e.message; }
  if (lauf !== clauf) return; // inzwischen wurde weitergetippt
  cfund = lieder; ctext = text; zeichnen(); $('#ctreffer').scrollTop = 0;
}
$('#cwort').addEventListener('input', () => { clearTimeout(cuhr); cuhr = setTimeout(countdownSuchen, 350); });
$('#cwort').addEventListener('keydown', (e) => { if (e.key === 'Enter') countdownSuchen(); });
async function countdownLied(t) {
  if (!await tun('countdownlied', t ? { spotify: t.spotify, deezer: t.deezer } : {})) return;
  if (t) { melden(`„${t.titel}“ spielt, wenn der Countdown abläuft.`); $('#cwort').value = ''; countdownSuchen(); }
}
async function countdownEinstellen(feld, wert) { await tun('einstellung', { [feld]: wert }); $('#wand').contentWindow.postMessage('neu', location.origin); }
$('#countdownan').addEventListener('change', (e) => countdownEinstellen('countdown', e.target.checked));
$('#countdownzwischen').addEventListener('change', (e) => countdownEinstellen('countdownzwischen', e.target.checked));
$('#countdownmal').addEventListener('change', (e) => countdownEinstellen('countdownmal', Number(e.target.value)));
$('#countdownab').addEventListener('blur', (e) => { if (e.target.value && e.target.value !== s.countdownab) countdownEinstellen('countdownab', e.target.value); });
$('#countdownab').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
// Deezer: Nur diese Seite kommt an das Deezer-Fenster. Ein einzelner Wecker, weil der Browser wiederholte im Hintergrund auf einen je Minute bremst.
let wecker = 0;
function countdownStellen() {
  clearTimeout(wecker);
  const rest = s.mitternacht - s.jetzt;
  if (!s.mitternacht || !s.countdownlied || s.dienst !== 'deezer' || rest < -5000 || rest > 86400000) return;
  wecker = setTimeout(async () => { if (fenster && !fenster.closed) { const j = await tun('steuern', { aktion: 'countdown' }); if (j?.deezer) deezerAn(j); } }, Math.max(0, rest) + 50);
}

const dazu = (l, vor) => tun('treffer', { spotify: l.spotify, deezer: l.deezer, vor });

// ---- Playlists
// ---- Reiter Playlists: zwei Ansichten, drei Spalten oder große Cover, das merkt sich dieser Browser
let konto = null, art = 'spalten'; // konto: { dienst, playlists } oder { dienst, html }, wenn es statt der Playlists etwas zu sagen gibt
try { if (localStorage.playlistansicht === 'kacheln') art = 'kacheln'; } catch {}
function artNehmen(a) { art = a; try { localStorage.playlistansicht = a; } catch {} listenZeichnen(); }
const lieder = (n) => `${n} ${n === 1 ? 'Lied' : 'Lieder'}`;
const plattenbild = (url) => url ? `<img class="cover" src="${esc(url)}" alt="" loading="lazy">` : '<span class="cover ohne" aria-hidden="true">♪</span>';
function listenZeichnen() {
  if ($('#listenseite').hidden) return;
  if (!konto) { let d; try { d = localStorage.konto; } catch {} return kontoZeigen(['spotify', 'deezer'].includes(d) ? d : !s.spotify.darfListen && s.deezerprofil ? 'deezer' : 'spotify'); }
  $('#listenseite').className = art; waehlen('ansichtart', art); waehlen('konto', konto.dienst);
  const alle = konto.playlists || [], q = glatt($('#kontofilter').value), da = alle.filter((p) => q.split(' ').every((w) => glatt(p.name).includes(w))), drin = (p) => s.playlists.some((x) => x.dienst === konto.dienst && x.kennung === p.kennung);
  $('#kontofilter').disabled = !alle.length;
  setze('#konto', konto.html || (da.map((p) => { const an = drin(p); return `<div class="zeile">${plattenbild(p.cover)}<div class="inhalt"><div class="titel">${esc(p.name)}</div>${p.anzahl === null ? '' : `<div class="wer">${lieder(p.anzahl)}</div>`}</div><button class="${an ? 'geladen' : 'rand'}" data-dienst2="${konto.dienst}" data-kennung="${esc(p.kennung)}" aria-label="${esc(p.name)} ${an ? 'ist geladen, noch einmal laden' : 'laden'}" title="${an ? 'Noch einmal laden, holt neue Lieder dazu' : 'Laden'}">${an ? '✓ Geladen' : 'Laden'}</button></div>`; }).join('')
    || `<p class="leer">${alle.length ? 'Keine deiner Playlists heißt so.' : 'Hier sind keine Playlists zu sehen.'}</p>`) + (konto.dienst === 'deezer' && !q ? `<details><summary>Anderes Deezer-Profil</summary>${PROFIL}</details>` : ''));
  const cover = (p) => (p.dienst === konto.dienst && alle.find((x) => x.kennung === p.kennung)?.cover) || p.cover;
  setze('#playlists', s.playlists.map((p) => `<div class="zeile">${plattenbild(cover(p))}<div class="inhalt"><div class="titel">${esc(p.name)}</div><div class="wer">${wo[p.dienst]}, ${lieder(p.anzahl)}</div></div><button class="zu" data-playlistweg="${p.id}" data-frage="Weg?" aria-label="${esc(p.name)} entfernen">×</button></div>`).join('') || '<p class="leer">Noch keine Playlist geladen. Die Lieder kommen ans Ende der Playlist, die Gäste sehen sie auch als Vorschläge.</p>');
  $('#geladenzahl').textContent = s.playlists.length ? lieder(s.playlists.reduce((n, p) => n + p.anzahl, 0)) : '';
}
$('#kontofilter').addEventListener('input', () => { $('#konto').scrollTop = 0; if (s) listenZeichnen(); });
const PROFIL = '<form id="profilform"><label for="profil"><b>Link zu deinem Deezer-Profil</b></label><input id="profil" type="text" required><p class="wer">In Deezer: Profil öffnen, Teilen, Link kopieren. Es erscheinen deine öffentlichen Playlists.</p><button>Merken</button></form>';
async function kontoZeigen(dienst) {
  const k = s.spotify, zeigen = (was) => { konto = { dienst, ...was }; listenZeichnen(); };
  try { localStorage.konto = dienst; } catch {}
  if (dienst === 'spotify' && !k.darfListen) {
    return zeigen({ html: !k.eingerichtet ? '<p class="leer">In der Deploy-Automatik fehlen noch SPOTIFY_CLIENT_ID und SPOTIFY_CLIENT_SECRET.</p>' : k.https ? `<div class="leer"><p>${k.verbunden ? 'Damit die App deine Playlists sehen darf, verbinde Spotify einmal neu.' : 'Verbinde zuerst dein Spotify-Konto.'}</p><a class="knopf" href="${WURZEL}/api/spotify/verbinden">Mit Spotify verbinden</a></div>` : '<p class="leer">Verbinden geht nur über die https-Adresse, also auf dem Produktivserver.</p>' });
  }
  if (dienst === 'deezer' && !s.deezerprofil) return zeigen({ html: PROFIL });
  zeigen({ html: '<p class="leer">Lädt …</p>' }); const meins = konto;
  let was;
  try { was = { playlists: (await api('admin/konto?dienst=' + dienst)).playlists }; } catch (e) { was = { html: `<p class="leer">${esc(e.message)}</p>` + (dienst === 'deezer' ? PROFIL : '') }; }
  if (konto === meins) zeigen(was); // inzwischen kann der andere Dienst gewählt sein
}
$('#konto').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (await tun('deezerprofil', { link: $('#profil').value })) kontoZeigen('deezer');
});
$('#link').addEventListener('input', (e) => { e.target.rows = Math.min(6, e.target.value.split('\n').length); }); // eine Liste als Text bekommt Platz
$('#linkform').addEventListener('submit', async (e) => {
  e.preventDefault(); const k = $('button', e.target); k.disabled = true; k.textContent = 'Lädt …';
  const j = await tun('playlist', { text: $('#link').value }); k.disabled = false; k.textContent = 'Laden';
  if (j) { $('#link').value = ''; $('#link').rows = 1; melden(`„${j.name}“ ist geladen, ${lieder(j.anzahl)}.`); }
});

// ---- Suche in der Playlist: zeigt nur passende Lieder, die Nummern bleiben die echten Plätze
const glatt = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function passt(l) { const q = glatt($('#filter').value), t = glatt(`${l.titel} ${l.interpret}`); return q.split(' ').every((w) => t.includes(w)); }
$('#filter').addEventListener('input', () => { $('#playlist').scrollTop = 0; if (s) zeichnen(); });

// ---- Ziehen mit Maus und Finger: Treffer und Wünsche in die Playlist, und die Playlist umsortieren
let zug = null, gezogen = -1e9; // gezogen: wann zuletzt, der Klick danach zählt nicht
function strichSetzen(x, y) {
  const liste = $('#playlist'), r = liste.getBoundingClientRect(), drin = x > r.left && x < r.right && y > r.top - 30 && y < r.bottom + 30;
  liste.classList.toggle('ziel', drin); zug.drin = drin;
  const c = $('#countdownlied'), k = c.getBoundingClientRect();
  zug.zumCountdown = Boolean(zug.treffer) && x > k.left && x < k.right && y > k.top - 20 && y < k.bottom + 20; c.classList.toggle('ziel', zug.zumCountdown);
  if (!drin) return zug.strich.remove();
  const danach = [...liste.querySelectorAll('.lied')].find((l) => { const b = l.getBoundingClientRect(); return y < b.top + b.height / 2; });
  zug.vor = danach ? Number(danach.dataset.id) : hinterLetztem(liste);
  if (danach) danach.before(zug.strich); else liste.append(zug.strich);
}
function hinterLetztem(liste) { // sind Lieder ausgeblendet, heißt „ganz unten“: gleich hinter dem letzten sichtbaren
  const letztes = [...liste.querySelectorAll('.lied')].filter((l) => Number(l.dataset.id) !== zug.id).at(-1), rest = [...s.playlist, ...s.vorbei].filter((l) => l.id !== zug.id);
  return letztes ? rest[rest.findIndex((l) => l.id === Number(letztes.dataset.id)) + 1]?.id ?? null : null;
}
function rollen() {
  if (!zug?.an) return;
  const r = $('#playlist').getBoundingClientRect(), rand = 50;
  if (zug.drin) $('#playlist').scrollTop += zug.y < r.top + rand ? -9 : zug.y > r.bottom - rand ? 9 : 0;
  if (zug.y < 40) scrollBy(0, -9); else if (zug.y > innerHeight - 40) scrollBy(0, 9);
  strichSetzen(zug.x, zug.y); requestAnimationFrame(rollen);
}
addEventListener('pointerdown', (e) => {
  const l = e.target.closest('.liste .lied'); if (!l || e.button || e.target.closest('button,a,.kurz')) return;
  if (e.pointerType !== 'mouse' && !e.target.closest('.griff')) return; // mit dem Finger am Griff, sonst ließe sich die Liste nicht rollen
  e.preventDefault(); document.activeElement?.blur(); // sonst landet die Leertaste danach noch im Suchfeld
  zug = { id: Number(l.dataset.id), treffer: trefferVon(l), l, x0: e.clientX, y0: e.clientY, an: false, zeiger: e.pointerId };
});
addEventListener('pointermove', (e) => {
  if (!zug || e.pointerId !== zug.zeiger) return;
  zug.x = e.clientX; zug.y = e.clientY;
  if (!zug.an) {
    if (Math.hypot(zug.x - zug.x0, zug.y - zug.y0) < 6) return;
    const r = zug.l.getBoundingClientRect(); zug.an = true; zug.dx = zug.x0 - r.left; zug.dy = zug.y0 - r.top;
    zug.schatten = zug.l.cloneNode(true); zug.schatten.classList.add('schatten'); zug.schatten.style.width = r.width / groesse * 100 + 'px'; document.body.append(zug.schatten);
    zug.strich = document.createElement('li'); zug.strich.className = 'strich'; zug.l.classList.add('gezogen'); document.body.classList.add('zieht'); requestAnimationFrame(rollen);
  }
  zug.schatten.style.left = (zug.x - zug.dx) / groesse * 100 + 'px'; zug.schatten.style.top = (zug.y - zug.dy) / groesse * 100 + 'px';
});
function ablegen(gilt) {
  if (!zug) return;
  const z = zug; zug = null; if (!z.an) return;
  gezogen = performance.now();
  z.schatten.remove(); z.strich.remove(); z.l.classList.remove('gezogen'); document.body.classList.remove('zieht'); $('#playlist').classList.remove('ziel'); $('#countdownlied').classList.remove('ziel');
  if (gilt && z.zumCountdown) return countdownLied(z.treffer);
  if (gilt && z.drin && z.treffer) dazu(z.treffer, z.vor);
  else if (gilt && z.drin && z.vor !== z.id) tun('song', { id: z.id, aktion: 'einreihen', vor: z.vor }); else zeichnen();
}
addEventListener('pointerup', () => ablegen(true)); addEventListener('pointercancel', () => ablegen(false));
addEventListener('keydown', (e) => { if (e.key === 'Escape') ablegen(false); });

// ---- Sofort abspielen: erst nach drei Sekunden Halten, damit niemand aus Versehen das laufende Lied abwürgt. Der Ring läuft in admin.css genauso lang.
const HALTEZEIT = 3000;
let haelt = null, frei = null, schlucken = false; // frei: dieser Klick gilt, schlucken: der Klick beim Loslassen zählt nicht mehr
const druecken = (k) => { frei = k; k.click(); };
function halten(k, zeiger) {
  haelt = { k, zeiger, voll: false }; schlucken = false; k.classList.add('haelt');
  haelt.uhr = setTimeout(() => {
    haelt.voll = true; if (s.dienst !== 'deezer') return loslassen(true);
    melden('Jetzt loslassen.'); // ein Deezer-Fenster darf der Browser nur beim Loslassen öffnen
  }, HALTEZEIT);
}
function loslassen(gilt) {
  if (!haelt) return;
  const { k, uhr, voll } = haelt; haelt = null; clearTimeout(uhr); k.classList.remove('haelt'); schlucken = true;
  if (gilt && voll) druecken(k); else if (gilt) melden(`Halt den Knopf drei Sekunden gedrückt, dann startet „${k.dataset.halten}“ sofort.`, 3000);
  zeichnen();
}
addEventListener('pointerdown', (e) => { schlucken = false; const k = e.target.closest('[data-halten]'); if (k && !k.disabled && !e.button && !haelt) halten(k, e.pointerId); });
addEventListener('pointermove', (e) => {
  if (haelt?.zeiger !== e.pointerId) return;
  const r = haelt.k.getBoundingClientRect(), rand = 24; if (e.clientX < r.left - rand || e.clientX > r.right + rand || e.clientY < r.top - rand || e.clientY > r.bottom + rand) loslassen();
});
addEventListener('pointerup', (e) => { if (haelt?.zeiger === e.pointerId) loslassen(true); }); addEventListener('pointercancel', (e) => { if (haelt?.zeiger === e.pointerId) loslassen(); });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') return loslassen();
  const k = e.key === 'Enter' && e.target.closest?.('[data-halten]'); if (!k) return;
  e.preventDefault(); if (!e.repeat && !haelt) halten(k, 'Enter');
});
addEventListener('keyup', (e) => { if (e.key === 'Enter' && haelt?.zeiger === 'Enter') loslassen(true); });
addEventListener('blur', () => loslassen());

// ---- Rechte Maustaste auf einem Lied: auf Position 1, 2 oder 3 oder entfernen
let menue = null; // das Lied, zu dem das Menü gehört
function menueZu() { if (!menue) return; const { fokus } = menue; menue = null; $('#menue').hidden = true; if (fokus?.isConnected) fokus.focus({ preventScroll: true }); }
addEventListener('contextmenu', (e) => {
  if (haelt) return e.preventDefault(); // langes Drücken mit dem Finger
  if (e.target.closest('#menue')) return e.preventDefault();
  const l = e.target.closest('.liste .lied'); if (!l) return menueZu();
  e.preventDefault(); ablegen(false); menueZu();
  const treffer = trefferVon(l), inListe = [...s.playlist, ...s.vorbei].find((p) => treffer ? gleiches(p, treffer) : p.id === Number(l.dataset.id)), wunsch = Boolean(l.closest('#songs'));
  const id = treffer ? inListe?.id : Number(l.dataset.id), titel = l.querySelector('.titel').textContent, m = $('#menue');
  menue = { id, treffer, titel, fokus: e.target.closest('button,a') };
  m.innerHTML = `<b>${esc(titel)}</b>` + [1, 2, 3].map((n) => `<button role="menuitem" data-position="${n}">Auf Position ${n}</button>`).join('')
    + (inListe ? `${l.closest('#playlist') ? '<button role="menuitem" data-kurzauf="1">Kürzen</button>' : ''}<button role="menuitem" data-raus="herausnehmen">Aus der Playlist entfernen</button>` : '') + (wunsch ? '<button role="menuitem" data-raus="entfernen" data-frage="Wirklich löschen?">Wunsch löschen</button>' : '');
  m.setAttribute('aria-label', titel); m.hidden = false;
  const r = l.getBoundingClientRect(), x = e.clientX || r.left + 40, y = e.clientY || r.top + 20, g = m.getBoundingClientRect(); // über die Tastatur kommt es ohne Stelle
  m.style.left = Math.max(8, Math.min(x, innerWidth - g.width - 8)) / groesse * 100 + 'px'; m.style.top = Math.max(8, Math.min(y, innerHeight - g.height - 8)) / groesse * 100 + 'px';
  m.querySelector('button').focus({ preventScroll: true });
});
async function menueWahl(d) {
  const { id, treffer, titel } = menue, position = Number(d.position); menueZu();
  if (d.kurzauf) return kurz?.id === id ? null : streifenAuf(id);
  if (d.raus) return tun('song', { id, aktion: d.raus });
  const j = await tun(...(treffer ? ['treffer', { spotify: treffer.spotify, deezer: treffer.deezer, position }] : ['song', { id, aktion: 'hoch', position }]));
  if (j) melden(`„${titel}“ steht auf Position ${Math.min(position, s.playlist.length)}.${s.dienst === 'spotify' && s.automatik ? ' Von selbst startet es frühestens in einer Minute.' : ''}`);
}
addEventListener('pointerdown', (e) => { if (!e.target.closest('#menue')) menueZu(); });
addEventListener('wheel', (e) => { if (!e.target.closest('#menue')) menueZu(); }, { passive: true });
addEventListener('resize', menueZu);
addEventListener('keydown', (e) => {
  if (!menue) return;
  if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); return menueZu(); }
  const k = [...$('#menue').querySelectorAll('button')], hin = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (hin) { e.preventDefault(); k[(k.indexOf(document.activeElement) + hin + k.length) % k.length].focus(); }
});

// ---- Auf welchem Gerät Spotify spielt: ein Tipp genügt. Das Fenster kommt von selbst, wenn beim Start keins feststeht, und startet dann gleich.
let nochmal = null, funde = [], geraeteuhr = 0;
function geraeteZeichnen() {
  setze('#geraeteliste', funde.map((g, i) => `<button class="${s.geraet?.name === g.name || (!s.geraet && g.aktiv) ? 'an' : 'rand'}" data-geraet="${i}"><b>${esc(g.name)}</b>${g.art ? `<small>${g.art}</small>` : ''}</button>`).join('')
    || '<p>Spotify ist gerade nirgends offen. Öffne Spotify auf dem Gerät, das an der Anlage hängt. Es erscheint dann hier von selbst.</p>');
  $('#geraetauto').hidden = !s.geraet || Boolean(nochmal);
}
async function geraetWaehlen(danach = null, da = null, hinweis = '') {
  nochmal = danach; if (da) funde = da;
  $('#geraethinweis').textContent = hinweis; $('#geraethinweis').hidden = !hinweis || hinweis.startsWith('Bitte') || !funde.length;
  geraeteZeichnen(); if (!$('#geraete').open) $('#geraete').showModal();
  clearInterval(geraeteuhr); geraeteuhr = setInterval(geraeteSuchen, 3000); if (!da) geraeteSuchen();
}
async function geraeteSuchen() {
  if (document.hidden) return;
  try { funde = (await api('spotify/geraete')).geraete; if ($('#geraete').open) geraeteZeichnen(); } catch (e) { $('#geraete').close(); melden(e.message); }
}
$('#geraete').addEventListener('close', () => { clearInterval(geraeteuhr); nochmal = null; });
async function geraetNehmen(i) {
  const g = funde[i], danach = nochmal; $('#geraete').close();
  if (!await tun('einstellung', { geraet: g ? { id: g.id, name: g.name } : null })) return;
  if (danach) { const j = await danach(); if (j?.geraet) melden(`Läuft auf „${j.geraet}“.`); } else melden(`${musikAn() ? 'Ab dem nächsten Lied spielt' : 'Es spielt'} ${g ? `„${g.name}“` : 'das zuletzt benutzte Gerät'}.`);
}

// ---- Vorhören: eine Hörprobe in diesem Browser, auf einem eigenen Ausgang neben der Musik für die Gäste
const probe = new Audio(), waehlbar = Boolean(probe.setSinkId && navigator.mediaDevices); // nur über https, und nicht auf Android
let hoert = '', wartet = '', ausgang = null, apple = ''; // apple: Link zum Lied, wenn die Hörprobe von Apple kommt, das verlangt Apple
try { ausgang = JSON.parse(localStorage.ausgang || 'null'); } catch {}
// Läuft eine Probe, beendet sie dieser Knopf: Ihr Lied kann inzwischen aus der Liste verschwunden sein.
const ohrwahlZeichnen = () => { $('#ohraus').hidden = !hoert; $('#ohrwahl').textContent = `Vorhören über: ${ausgang?.name || (waehlbar ? 'noch nicht gewählt' : 'dieses Gerät')}`; };
ohrwahlZeichnen();
let proben = 'deezer'; try { if (localStorage.proben === 'apple') proben = 'apple'; } catch {}
const probenZeichnen = () => document.querySelectorAll('[data-proben]').forEach((k) => { const an = k.dataset.proben === proben; k.classList.toggle('an', an); k.setAttribute('aria-pressed', an); });
probenZeichnen();
function probenNehmen(dienst) {
  proben = dienst; try { localStorage.proben = dienst; } catch {}
  probenZeichnen(); const f = hoert; if (f) { probeAus(); vorhoeren(f); }
}
function probeAus() { hoert = ''; probe.pause(); probe.removeAttribute('src'); ohrwahlZeichnen(); if (s) zeichnen(); }
const alsAnfrage = (frage) => frage.replace(/=(.*)/, (_, w) => '=' + encodeURIComponent(w));
probe.addEventListener('loadedmetadata', async () => { const frage = hoert; try { const j = await api('admin/probenquelle?' + alsAnfrage(frage)); if (hoert === frage && j.apple) { apple = j.apple; zeichnen(); } } catch {} });
async function vorhoeren(frage) {
  if (hoert === frage) return probeAus();
  if (waehlbar && !ausgang) { wartet = frage; return ausgangWaehlen(); } // sonst käme die Probe womöglich laut aus der Anlage
  try {
    if (waehlbar && probe.sinkId !== ausgang.id) await probe.setSinkId(ausgang.id);
  } catch { probeAus(); wartet = frage; return ausgangWaehlen(`„${ausgang.name}“ ist gerade nicht da. Wähl den Ausgang noch einmal.`); }
  hoert = frage; apple = ''; ohrwahlZeichnen(); zeichnen();
  probe.src = `${WURZEL}/api/admin/vorhoeren?${alsAnfrage(frage)}&quelle=${proben}`;
  probe.play().catch((e) => { if (e.name === 'NotAllowedError') { probeAus(); melden('Der Browser hat den Ton blockiert. Drück noch einmal.'); } });
}
probe.addEventListener('ended', () => { if (wischt === null) probeAus(); }); probe.addEventListener('timeupdate', () => streifenZeigen());
probe.addEventListener('error', () => { if (hoert) { probeAus(); melden('Zu diesem Lied gibt es gerade keine Hörprobe.'); } });
// Kopfhörer abgezogen: lieber still als über die Anlage
navigator.mediaDevices?.addEventListener?.('devicechange', async () => {
  if (hoert && ausgang?.id && !(await navigator.mediaDevices.enumerateDevices()).some((g) => g.deviceId === ausgang.id)) { probeAus(); melden(`„${ausgang.name}“ ist weg, das Vorhören ist aus.`); }
});
function ausgangNehmen(id, name) {
  ausgang = { id, name }; try { localStorage.ausgang = JSON.stringify(ausgang); } catch {}
  ohrwahlZeichnen(); $('#ausgang').close();
  const f = wartet; wartet = ''; probeAus(); if (f) vorhoeren(f);
}
async function ausgangWaehlen(hinweis = '') { // der Hinweis steht im Fenster, eine Meldung läge dahinter
  const da = waehlbar ? (await navigator.mediaDevices.enumerateDevices()).filter((g) => g.kind === 'audiooutput' && g.label && !['default', 'communications', ''].includes(g.deviceId)) : [];
  const normal = '<button class="rand" data-ausgang="" data-name="Normaler Ausgang">Normaler Ausgang dieses Geräts</button>';
  $('#ausgaenge').innerHTML = (hinweis && `<p role="alert"><b>${esc(hinweis)}</b></p>`) + (!waehlbar ? `<p>${isSecureContext ? 'Dieser Browser kann den Ausgang nicht wählen.' : 'Den Ausgang wählen geht nur über die https-Adresse, also auf dem Produktivserver.'} Die Hörprobe kommt aus dem normalen Ausgang dieses Geräts.</p>`
    : navigator.mediaDevices.selectAudioOutput ? '<button id="ausgangfragen">Ausgang auswählen</button>' + normal
    : da.length ? da.map((g) => `<button class="${ausgang?.id === g.deviceId ? 'an' : 'rand'}" data-ausgang="${esc(g.deviceId)}" data-name="${esc(g.label)}">${esc(g.label)}</button>`).join('') + normal
    : '<button id="ausgangfragen">Ausgänge anzeigen</button><p class="wer">Der Browser fragt dafür nach dem Mikrofon. Die App nimmt nichts auf, ohne die Erlaubnis verrät er nur die Ausgänge nicht.</p>' + normal);
  $('#ausgangzu').textContent = waehlbar ? 'Abbrechen' : 'Schließen';
  if (!$('#ausgang').open) $('#ausgang').showModal();
}
async function ausgangFragen() {
  try {
    if (navigator.mediaDevices.selectAudioOutput) { const g = await navigator.mediaDevices.selectAudioOutput(); return ausgangNehmen(g.deviceId, g.label); }
    const strom = await navigator.mediaDevices.getUserMedia({ audio: true }), liste = ausgangWaehlen(); // die Namen gibt es nur, solange die Erlaubnis gilt
    await liste; strom.getTracks().forEach((t) => t.stop());
    if ($('#ausgangfragen')) ausgangWaehlen('Der Browser zeigt keine weiteren Ausgänge.');
  } catch { ausgangWaehlen('Ohne die Erlaubnis zeigt der Browser die Ausgänge nicht.'); }
}
$('#ausgang').addEventListener('cancel', () => { wartet = ''; });

// ---- Unter einem Lied: Der Kopfhörer zeigt in jeder Liste die Hörprobe zum Durchwischen, ein Klick auf ein Lied der Playlist die Griffe zum Kürzen. Beides ist voneinander unabhängig.
// Die Hörprobe ist nur ein Ausschnitt, ihre Stellen sagen nichts über das ganze Lied. Beim Kürzen spielt deshalb Spotify die Stelle an, und das geht nur, solange keine Musik läuft.
let wischt = null, kurz = null; // wischt: { zeiger, welle } beim Durchwischen der Hörprobe. kurz: { id, zieht: { was, stelle, zeiger, stumm } }
const KUERZESTES = 10000;
const kuerzbar = () => s.dienst === 'spotify' && s.spotify.verbunden, musikAn = () => Boolean(s.laeuft && !s.pausiert);
const kurzlied = () => kurz && [...s.playlist, ...s.vorbei].find((l) => l.id === kurz.id);
const gekuerzt = (l) => s.dienst === 'spotify' && (l.anfang || l.ende) ? ` <b>${l.anfang ? 'ab ' + minuten(l.anfang) : ''}${l.anfang && l.ende ? ' ' : ''}${l.ende ? 'bis ' + minuten(l.ende) : ''}</b>` : '';
const wischer = (frage, l) => { if (hoert !== frage) return ''; const bild = wellenbild(l); return `<div class="kurz probe"><div class="welle">${bild}<div class="um">${bild}</div><u class="a"></u></div><div class="kurzzeile"><span class="zeit"></span><span class="wer">Hörprobe: Wisch zu der Stelle, die du hören willst.${apple ? ` Bereitgestellt von iTunes. <a href="${esc(apple)}" target="_blank" rel="noopener">Bei Apple Music ansehen</a>` : ''}</span></div></div>`; };
function streifen(l) {
  const warum = s.dienst !== 'spotify' ? 'Kürzen geht nur mit Spotify.' : !kuerzbar() ? 'Zum Kürzen verbinde zuerst Spotify.' : l.fehlt ? 'Spotify kennt dieses Lied nicht, deshalb lässt es sich nicht kürzen.' : kurz.fehler ? 'Die Länge des Lieds ist nicht angekommen. Klick es noch einmal an.' : !l.dauer ? 'Einen Moment, die Länge fehlt noch.' : '';
  if (warum) return `<div class="kurz ganz"><div class="wer">${warum}</div></div>`;
  const bild = wellenbild(l), feld = (was, n) => `<input type="range" data-kurz="${was}" min="0" max="${l.dauer}" step="1000" aria-label="${n}">`;
  return `<div class="kurz ganz"><div class="welle">${bild}<div class="um">${bild}</div><u class="a"></u><u class="e"></u>${feld('anfang', 'Anfang des Lieds')}${feld('ende', 'Ende des Lieds')}</div><div class="kurzzeile"><span class="zeit"></span><span class="wer">Kürzen: Zieh den Anfang oder das Ende. ${musikAn() ? 'Hören kannst du die Stelle nur, wenn keine Musik läuft.' : `Solange du festhältst, spielt Spotify${s.geraet ? ` auf „${esc(s.geraet.name)}“` : ''} die Stelle.`}</span>${l.anfang || l.ende ? `<button class="rand" data-ganzeslied="${l.id}">Wieder ganz</button>` : ''}</div></div>`;
}
function streifenZeigen() {
  const l = kurzlied(), w = $('.kurz.ganz .welle'), setzen = (e, werte) => { for (const [n, v] of Object.entries(werte)) e.style.setProperty(n, v * 100 + '%'); };
  for (const h of document.querySelectorAll('.kurz.probe')) { // dasselbe Lied kann in zwei Listen stehen
    const dauer = probe.duration || 30, jetzt = probe.currentTime || 0;
    setzen(h, { '--bis': jetzt / dauer, '--a': jetzt / dauer }); h.querySelector('.welle').classList.toggle('zieht', wischt !== null); h.querySelector('.zeit').textContent = `${minuten(jetzt * 1000)} / ${minuten(dauer * 1000)}`;
  }
  if (!w || !l?.dauer) return;
  const z = kurz.zieht, a = z?.was === 'anfang' ? z.stelle : l.anfang || 0, b = z?.was === 'ende' ? z.stelle : l.ende || l.dauer;
  setzen(w, { '--von': a / l.dauer, '--a': a / l.dauer, '--bis': b / l.dauer, '--e': b / l.dauer }); w.classList.toggle('zieht', Boolean(z));
  $('.kurz.ganz .zeit').textContent = `${minuten(a)} bis ${minuten(b)}`;
  for (const [n, v] of [['anfang', a], ['ende', b]]) { const f = w.querySelector(`[data-kurz="${n}"]`); f.value = v; f.setAttribute('aria-valuetext', minuten(v)); }
}
async function streifenAuf(id) {
  const k = kurz = kurz?.id === id ? null : { id, zieht: null }; zeichnen();
  if (k && kuerzbar() && !kurzlied()?.dauer && !kurzlied()?.fehlt && !await tun('laenge', { id }) && kurz === k) { k.fehler = true; zeichnen(); }
}
$('#playlist').addEventListener('click', (e) => {
  const l = e.target.closest('.lied'); if (l && !e.target.closest('button,a,.kurz,.griff') && performance.now() - gezogen > 300) streifenAuf(Number(l.dataset.id));
});
const wischen = (e) => { const r = wischt.welle.getBoundingClientRect(); if (r.width && probe.duration) { probe.currentTime = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (probe.duration - 0.3); if (probe.paused && hoert) probe.play().catch(() => {}); } streifenZeigen(); };
function kuerzen(id, anfang, ende) {
  const l = [...s.playlist, ...s.vorbei].find((x) => x.id === id); if (!l) return zeichnen();
  l.anfang = anfang && anfang >= 1000 ? Math.round(anfang) : null; l.ende = ende && ende <= l.dauer - 1000 ? Math.round(ende) : null;
  zeichnen(); return tun('song', { id, aktion: 'kuerzen', anfang: l.anfang, ende: l.ende });
}
// Anspielen über den Server: immer nur ein Befehl unterwegs, danach zählt der neueste.
let tonWill = null, tonGeht = false, tonUhr;
async function ton(will) {
  clearTimeout(tonUhr); tonWill = will; if (tonGeht) return;
  tonGeht = true;
  while (tonWill) {
    const w = tonWill; tonWill = null;
    try {
      await api('admin/anspielen', w);
      if (w.bis && !tonWill) tonUhr = setTimeout(() => ton({ aus: true }), w.bis); // am Ende hört man, womit das Lied aufhört
    } catch (e) { if (kurz?.zieht) kurz.zieht.stumm = true; melden(e.message); }
    await new Promise((r) => setTimeout(r, 250));
  }
  tonGeht = false;
}
function streifenZug(e) {
  const l = kurzlied(), z = kurz.zieht, r = $('.kurz.ganz .welle')?.getBoundingClientRect(); if (!l || !r) return;
  const teil = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  const alt = z.stelle; z.stelle = Math.round(z.was === 'anfang' ? Math.min(teil * l.dauer, (l.ende || l.dauer) - KUERZESTES) : Math.max(teil * l.dauer, (l.anfang || 0) + KUERZESTES));
  streifenZeigen(); if (z.stumm || Math.abs(z.stelle - (alt ?? -1e9)) < 300) return;
  const ab = z.was === 'ende' ? Math.max(0, z.stelle - 4000) : z.stelle; ton({ id: l.id, stelle: ab, ...(z.was === 'ende' && { bis: z.stelle - ab }) });
}
$('#seite').addEventListener('pointerdown', (e) => {
  const w = e.target.closest('.kurz .welle'), l = kurzlied(); if (!w || e.button || wischt !== null || kurz?.zieht) return;
  if (w.closest('.probe')) { e.preventDefault(); document.activeElement?.blur(); wischt = { zeiger: e.pointerId, welle: w }; return wischen(e); }
  if (!l?.dauer) return;
  e.preventDefault(); document.activeElement?.blur();
  const r = w.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, beiA = Math.abs(x - (l.anfang || 0) / l.dauer), beiE = Math.abs(x - (l.ende || l.dauer) / l.dauer);
  kurz.zieht = { was: beiE < beiA && beiE * r.width < 30 ? 'ende' : 'anfang', zeiger: e.pointerId, stumm: musikAn() };
  if (hoert && !kurz.zieht.stumm) probe.pause(); // sonst hörte man beides durcheinander, danach geht die Hörprobe weiter
  streifenZug(e);
});
addEventListener('pointermove', (e) => { if (wischt?.zeiger === e.pointerId) wischen(e); else if (kurz?.zieht?.zeiger === e.pointerId) streifenZug(e); });
for (const was of ['pointerup', 'pointercancel']) addEventListener(was, (e) => {
  if (wischt?.zeiger === e.pointerId) { wischt = null; return probe.ended ? probeAus() : zeichnen(); }
  if (kurz?.zieht?.zeiger !== e.pointerId) return;
  const z = kurz.zieht, l = kurzlied(); kurz.zieht = null;
  if (!z.stumm) ton({ aus: true });
  if (hoert && probe.paused) probe.play().catch(() => {});
  if (was === 'pointercancel' || !l) return zeichnen();
  kuerzen(l.id, z.was === 'anfang' ? z.stelle : l.anfang, z.was === 'ende' ? z.stelle : l.ende);
});
$('#playlist').addEventListener('change', (e) => { // mit der Tastatur
  const was = e.target.dataset.kurz, l = kurzlied(), v = Number(e.target.value); if (!was || !l) return;
  if (was === 'anfang') kuerzen(l.id, Math.min(v, (l.ende || l.dauer) - KUERZESTES), l.ende); else kuerzen(l.id, l.anfang, Math.max(v, (l.anfang || 0) + KUERZESTES));
  $(`[data-kurz="${was}"]`)?.focus();
});

// ---- Tasten: Leertaste für Start und Pause, Pfeile für Vor und Zurück. In Feldern und Schaltern bleiben sie, was sie sind.
// Auf einem Knopf gilt die Leertaste auch der Musik, sonst drückte sie den zuletzt angeklickten noch einmal. Knöpfe gehen mit Enter.
const TASTEN = { ' ': 'start', ArrowRight: 'vor', ArrowLeft: 'zurueck' };
const musiktaste = (e) => !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && !zug && !menue && !$('dialog[open]') && $('.tasten') && !$('#seite').hidden && !e.target.closest?.('input,textarea,select,summary') && TASTEN[e.key];
addEventListener('keydown', (e) => {
  const a = musiktaste(e); if (!a) return;
  e.preventDefault(); if (e.repeat) return;
  const k = $(a === 'start' ? '[data-steuern="start"],[data-steuern="pause"]' : `[data-steuern="${a}"]`);
  if (k) k.click(); else melden('Pause geht bei Deezer nur im Deezer-Fenster.');
});
addEventListener('keyup', (e) => { if (e.key === ' ' && musiktaste(e)) e.preventDefault(); }); // Firefox drückt Knöpfe erst beim Loslassen

// ---- Einstellungen für die Musik: klappen unter der Leiste auf, damit die Listen den Platz haben
function pultZeigen(an) { if (an) $('#pult').style.setProperty('--oben', $('#reiter').getBoundingClientRect().bottom / groesse * 100 + 4 + 'px'); $('#pult').hidden = !an; $('#mehr').setAttribute('aria-expanded', an); }
addEventListener('pointerdown', (e) => { if (!$('#pult').hidden && !e.target.closest('#pult,#mehr,#einrichten,dialog')) pultZeigen(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('dialog[open]')) pultZeigen(false); });

// Endgültiges braucht einen zweiten Druck
function bestaetigt(k, frage) {
  if (k.dataset.sicher) return true;
  const alt = k.textContent; k.dataset.sicher = 1; k.textContent = frage; k.style.width = 'auto';
  setTimeout(() => { delete k.dataset.sicher; k.textContent = alt; k.style.width = ''; }, 3000);
  return false;
}
document.addEventListener('click', async (e) => {
  const k = e.target.closest('button,a'); if (!k) return;
  if (k.dataset.halten && frei !== k) { e.preventDefault(); if (!schlucken) melden('Halt den Knopf drei Sekunden gedrückt.', 3000); return; }
  frei = null;
  const d = k.dataset;
  if (d.frage && !bestaetigt(k, d.frage)) return;
  if (menue && (d.position || d.raus || d.kurzauf)) return menueWahl(d);
  if (d.ohr) return vorhoeren(d.ohr);
  if (k.id === 'ohraus') return probeAus();
  if (d.ganzeslied) return kuerzen(Number(d.ganzeslied), null, null);
  if (k.id === 'ohrwahl') return ausgangWaehlen();
  if (d.proben) return probenNehmen(d.proben);
  if (k.id === 'mehr' || k.id === 'einrichten') return pultZeigen($('#pult').hidden);
  if (k.id === 'ausgangfragen') return ausgangFragen();
  if (k.id === 'ausgangzu') { wartet = ''; return $('#ausgang').close(); }
  if (d.ausgang !== undefined) return ausgangNehmen(d.ausgang, d.name);
  if (d.groesse) { groesseSetzen(Number(d.groesse) ? groesse + 10 * Number(d.groesse) : 100); return pultZeigen(true); }
  if (d.regler) return regeln(d.regler, Number(d.schritt));
  if (d.thema) return stellen('thema', d.thema);
  if (d.handyfarbe) return stellen('handyfarbe', d.handyfarbe);
  if (d.djfarbe) return djFarbe(d.djfarbe);
  if (d.handyseite) return handySeite(d.handyseite);
  if (d.reiter) return reiter(d.reiter);
  if (d.modus) return tun('einstellung', { modus: d.modus });
  if (d.wiederholen) { if (await tun('einstellung', { wiederholen: d.wiederholen })) melden(WIEDER[d.wiederholen][0] + '.', 2500); $('.wieder')?.focus({ preventScroll: true }); return; }
  if (d.takt) return tun('einstellung', { takt: Number(d.takt) });
  if (d.dienst) return tun('einstellung', { dienst: d.dienst });
  if (d.abspielen && s.dienst === 'deezer') { if (deezerFenster()) deezerAn(await tun('steuern', { aktion: 'spielen', id: Number(d.abspielen) })); return; }
  if (d.abspielen) { k.disabled = true; if (s.blenden && s.laeuft && !s.pausiert) melden(`„${d.halten}“ wird eingeblendet …`); const j = await tun('abspielen', { id: Number(d.abspielen) }); k.disabled = false; if (j) melden(`Läuft auf „${j.geraet}“.`); return; }
  if (d.steuern) {
    const mitDeezer = s.dienst === 'deezer'; if (mitDeezer && !deezerFenster()) return;
    const tasten = [...k.parentElement.children]; tasten.forEach((t) => { t.disabled = true; });
    const j = await tun('steuern', { aktion: d.steuern });
    if (mitDeezer) deezerAn(j);
    if (!j) { $('#jetzt').dataset.html = ''; zeichnen(); }
    $(`[data-steuern="${{ pause: 'start', start: 'pause' }[d.steuern] || d.steuern}"]`)?.focus({ preventScroll: true }); return;
  }
  if (k.id === 'geraetwahl') return geraetWaehlen();
  if (k.id === 'geraetfehlt' && !d.steuern) return geraetWaehlen(() => tun('steuern', { aktion: 'start' }));
  if (d.geraet !== undefined) return geraetNehmen(d.geraet);
  if (k.id === 'geraetzu') return $('#geraete').close();
  if (d.konto) return kontoZeigen(d.konto);
  if (d.ansichtart) return artNehmen(d.ansichtart);
  if (d.kennung) { const alt = k.textContent; k.disabled = true; k.textContent = 'Lädt …'; const j = await tun('playlist', { dienst: d.dienst2, kennung: d.kennung }); k.disabled = false; k.textContent = alt; if (j) melden(`„${j.name}“ ist geladen, ${lieder(j.anzahl)}.`); return; }
  if (d.playlistweg) return tun('playlistweg', { id: Number(d.playlistweg) });
  if (d.wort) { $('#suchwort').value = d.wort; $('#suchwort').focus(); return suchen(); }
  if (d.dazu) return dazu(fund.lieder[d.dazu], s.playlist[0]?.id ?? null);
  if (d.countdownlied) return countdownLied(cfund[d.countdownlied]);
  if (k.id === 'countdownliedweg') return countdownLied(null);
  if (d.vorn) return tun('song', { id: Number(d.vorn), aktion: 'einreihen', vor: s.playlist[0]?.id ?? null });
  if (d.song) return tun('song', { id: Number(d.song), aktion: d.aktion });
  if (d.foto) return tun('foto', { id: d.foto, aktion: d.aktion });
  if (k.id === 'ohnespotify') return tun('ohnespotify', {});
  if (k.id === 'abgleich') { k.disabled = true; const j = await tun('spotify', {}); k.disabled = false; if (j) melden(`${j.anzahl} Lieder sind in der Spotify-Playlist.${j.fehlt.length ? ` Nicht gefunden: ${j.fehlt.join(', ')}` : ''}`); }
  if (k.id === 'kopieren') navigator.clipboard.writeText(s.songs.map((l) => `${l.interpret} - ${l.titel}`).join('\n')).then(() => melden('Die Liste ist kopiert.'), () => melden('Kopieren geht nur über https.'));
  if (k.id === 'leeren' && bestaetigt(k, 'Wirklich alles löschen?')) { if (await tun('leeren', {})) melden('Alles ist leer.'); }
});
$('#spielort').addEventListener('change', (e) => { if (['automatik', 'blenden'].includes(e.target.id)) tun('einstellung', { [e.target.id]: e.target.checked }); });
$('#wuensche').addEventListener('change', (e) => tun('einstellung', { wuensche: e.target.checked }));
$('#fotosoffen').addEventListener('change', (e) => tun('einstellung', { fotos: e.target.checked }));
$('#freigabe').addEventListener('change', (e) => tun('einstellung', { freigabe: e.target.checked }));
$('#anmelden').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await api('admin/anmelden', { mail: $('#mail').value, kennwort: $('#kennwort').value }); $('#kennwort').value = ''; laden(); } catch (f) { melden(f.message); }
});
$('#vergessen').addEventListener('click', async (e) => {
  const m = $('#mail'); if (!m.value.trim() || !m.reportValidity()) { m.focus(); return melden('Bitte zuerst deine E-Mail-Adresse eintragen.'); }
  e.target.disabled = true;
  try { await api('admin/vergessen', { mail: m.value }); melden('Stimmt die Adresse, kommt gleich ein neues Passwort per Mail. Schau auch im Spam-Ordner nach.'); } catch (f) { melden(f.message); }
  e.target.disabled = false;
});
const nach = { abgelehnt: 'Spotify wurde nicht verbunden.', fehler: 'Die Verbindung mit Spotify hat nicht geklappt. Bitte noch einmal versuchen.', freischalten: 'Dieses Spotify-Konto ist für die Party-App noch nicht freigeschaltet. Bitte dem Admin die E-Mail-Adresse deines Spotify-Kontos nennen.' }[new URLSearchParams(location.search).get('spotify')];
if (nach) { melden(nach, 15000); history.replaceState(null, '', location.pathname); }
laden(); setInterval(() => { if (!document.hidden && !$('#seite').hidden) laden(); }, 5000);
