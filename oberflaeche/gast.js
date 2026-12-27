import { WURZEL, $, esc, api, cover } from './gemeinsam.js';
import { themaCss, kopfbild } from './themen.js';
import { schnellkamera, geht } from './schnellkamera.js';
let stand = null, treffer = [], suchnr = 0, bilder = [], laedt = false;

let uhr;
function melden(text) { const m = $('#meldung'); m.textContent = text; m.hidden = false; clearTimeout(uhr); uhr = setTimeout(() => { m.hidden = true; }, 3500); }

// ---- Größe: stellt der DJ für alle ein. Vergrößern mit zwei Fingern geht unabhängig davon.
const GROESSE = 'groesse' + WURZEL;
function groesseSetzen(g) {
  document.body.style.zoom = g / 100; document.documentElement.style.setProperty('--groesse', g / 100);
  document.documentElement.classList.toggle('eng', g > 100 && innerWidth / g * 100 < 350); // dann rutschen die Knöpfe unter den Titel
  try { localStorage.setItem(GROESSE, g); } catch { /* ohne Speicher geht es auch */ }
}
try { groesseSetzen(Number(localStorage.getItem(GROESSE)) || 100); } catch { /* siehe oben */ }
addEventListener('resize', () => { if (stand) groesseSetzen(stand.groesse); });
addEventListener('message', (e) => { if (e.origin === location.origin) laden(); }); // die Vorschau auf der DJ-Seite folgt sofort

// ---- Bereiche
function bereich() {
  const ziel = ['wuenschen', 'rangliste', 'fotos'].find((b) => '#' + b === location.hash) || 'wuenschen';
  for (const s of document.querySelectorAll('main section')) s.hidden = s.id !== ziel;
  for (const a of document.querySelectorAll('nav a')) a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + ziel);
  scrollTo(0, 0); laden();
}
addEventListener('hashchange', bereich);

// ---- Stand vom Server
async function laden() {
  if (laedt) return; laedt = true;
  try { stand = await api('stand'); zeichnen(); } catch { /* nächster Versuch folgt */ } finally { laedt = false; }
}
// Zahl der Stimmen neben dem Interpreten; beim eigenen Wunsch steht sie nicht im Knopf
const stimmentext = (s) => !s.stimmen ? '' : s.meine && s.stimmen === 1 ? ' · dein Wunsch' : ` · ${s.stimmen} ${s.stimmen === 1 ? 'Stimme' : 'Stimmen'}${s.meine ? ', auch deine' : ''}`;
async function zuruecknehmen(s) {
  await api('stimme', { id: s.id, an: false });
  melden(s.stimmen > 1 ? `Deine Stimme für „${s.titel}“ ist zurückgenommen.` : `Dein Wunsch „${s.titel}“ ist zurückgenommen.`);
}
// ---- Thema und Hell/Dunkel: stellen DJ und Verwaltung für alle ein, der Server liefert die Seite schon passend aus
function aussehen() {
  const w = document.documentElement;
  if (w.dataset.thema === stand.thema && w.dataset.farbe === stand.farbe) return;
  if (w.dataset.thema !== stand.thema) { w.dataset.thema = stand.thema; $('#thema').textContent = themaCss(stand.thema); for (const n of [1, 2]) $('#kopf' + n).innerHTML = kopfbild(stand.thema, n); }
  farbeSetzen(stand.farbe);
}
function zeichnen() {
  groesseSetzen(stand.groesse); aussehen();
  $('#testband').hidden = !stand.test;
  $('#version').textContent = stand.version;
  $('#zu-wuensche').hidden = stand.wuenscheOffen;
  if (!stand.fotosOffen) kameraZu(); $('#zu-fotos').hidden = stand.fotosOffen; $('#fotoform').hidden = !stand.fotosOffen;
  const l = stand.laeuft, max = stand.songs[0]?.stimmen || 1;
  $('#laeuft').innerHTML = l ? `<div class="jetzt">Läuft gerade<b>${esc(l.titel)}</b>${esc(l.interpret)}</div>` : '';
  $('#liste').innerHTML = stand.songs.map((s, i) => `<li class="zeile"><span class="platz">${s.platz}</span><div class="inhalt"><div class="titel">${esc(s.titel)}</div><div class="wer">${esc(s.interpret)}${s.meine ? stimmentext(s) : ''}</div><div class="balken" style="width:${Math.round(s.stimmen / max * 100)}%;background:var(--b${Math.min(i + 1, 4)})"></div></div>
    ${s.meine
    ? `<button class="zurueck" data-id="${s.id}" aria-label="${s.stimmen > 1 ? 'Stimme' : 'Wunsch'} zurücknehmen: ${esc(s.titel)}" ${stand.wuenscheOffen ? '' : 'disabled'}>Zurücknehmen</button>`
    : `<button class="stimme" data-id="${s.id}" aria-label="Stimme für ${esc(s.titel)}, ${s.stimmen} Stimmen" ${stand.wuenscheOffen ? '' : 'disabled'}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 14V3M3 8l5-5 5 5"/></svg>${s.stimmen}</button>`}</li>`).join('')
    || '<li>Noch keine Wünsche. Der erste Platz ist frei: <a href="#wuenschen">Lied wünschen</a></li>';
  $('#gespielt').innerHTML = stand.gespielt.length ? `<h2 class="klein">Schon gespielt</h2>${stand.gespielt.map((s) => `<div class="zeile"><div class="inhalt"><div class="titel">${esc(s.titel)}</div><div class="wer">${esc(s.interpret)}</div></div></div>`).join('')}` : '';
  $('#zuletztkopf').hidden = !stand.fotos.length;
  $('#zuletzt').innerHTML = stand.fotos.map((f) => `<img src="${WURZEL}/fotos/${f.id}.jpg" alt="Foto von ${esc(f.name || 'einem Gast')}" loading="lazy">`).join('');
}

// ---- Suche mit Vorschlägen
let warten;
$('#suche').addEventListener('input', () => { clearTimeout(warten); warten = setTimeout(suchen, 350); });
$('#suche').addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(warten); suchen(); e.target.blur(); } });
async function suchen() {
  const nr = ++suchnr, q = $('#suche').value.trim();
  try {
    const j = await api('suche?q=' + encodeURIComponent(q));
    if (nr !== suchnr) return; // eine neuere Suche ist unterwegs
    treffer = j.treffer; woerterZeichnen(j.woerter); trefferZeichnen(q.length > 1, j.ausfall);
  } catch (e) { if (nr === suchnr) { treffer = []; woerterZeichnen(); trefferZeichnen(true); melden(e.message); } }
}
function woerterZeichnen(woerter = []) { $('#woerter').innerHTML = woerter.map((w) => `<button type="button" class="rand" data-wort="${esc(w)}">${esc(w)}</button>`).join(''); }
$('#woerter').addEventListener('click', (e) => {
  const k = e.target.closest('button'); if (!k) return;
  clearTimeout(warten); $('#suche').value = k.dataset.wort; $('#suche').focus(); suchen();
});
function trefferZeichnen(gesucht, ausfall) {
  $('#trefferkopf').textContent = gesucht ? 'Treffer' : 'Vorschläge';
  $('#treffer').innerHTML = treffer.map((t, i) => {
    const wort = t.status === 'laeuft' ? 'Läuft' : t.status === 'gespielt' ? 'Lief schon' : t.meine ? 'Gewünscht' : t.stimmen ? 'Mitstimmen' : 'Wünschen';
    return `<div class="zeile">${cover(t, i)}<div class="inhalt"><div class="titel">${esc(t.titel)}</div><div class="wer">${esc(t.interpret)}${stimmentext(t)}</div></div>
      <button data-nr="${i}" class="${t.meine ? 'an' : ''}" aria-label="${esc(t.titel)}: ${wort}" ${t.meine || ['laeuft', 'gespielt'].includes(t.status) ? 'disabled' : ''}>${wort}</button></div>`;
  }).join('') || `<p>${ausfall ? 'Die Musiksuche ist gerade nicht erreichbar.' : 'Nichts gefunden.'} Trag dein Lied unten selbst ein.</p>`;
  $('#selbst').hidden = !gesucht && treffer.length > 0; // erst nach einer Suche, nicht unter den Vorschlägen
  $('#selbst').open = !treffer.length;
}
$('#treffer').addEventListener('click', async (e) => {
  const k = e.target.closest('button'); if (!k) return;
  const t = treffer[k.dataset.nr]; k.disabled = true;
  try {
    await api('wunsch', { titel: t.titel, interpret: t.interpret, deezer: t.deezer }); melden(`„${t.titel}“ hat deine Stimme.`); // steht es schon drin, zählt es als weitere Stimme
  } catch (f) { melden(f.message); }
  suchen(); laden();
});
$('#selbstform').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await api('wunsch', { titel: $('#s-titel').value, interpret: $('#s-wer').value }); melden(`„${$('#s-titel').value}“ steht auf der Liste.`); e.target.reset(); $('#selbst').open = false; suchen(); laden(); }
  catch (f) { melden(f.message); }
});
$('#liste').addEventListener('click', async (e) => {
  const k = e.target.closest('button'); if (!k) return;
  k.disabled = true;
  const s = stand.songs.find((x) => x.id === Number(k.dataset.id));
  try { if (s.meine) await zuruecknehmen(s); else await api('stimme', { id: s.id, an: true }); } catch (f) { melden(f.message); }
  laden(); suchen();
});

// ---- Fotos: im Handy verkleinern und neu speichern, damit gehen auch Standortdaten aus dem Bild verloren
const waehlen = () => $('#datei').click();
$('#waehlen').addEventListener('click', waehlen); $('#anderes').addEventListener('click', waehlen);
async function verkleinern(datei) {
  const quelle = new Image(); quelle.src = URL.createObjectURL(datei);
  try {
    await quelle.decode();
    const f = Math.min(1, 1920 / Math.max(quelle.naturalWidth, quelle.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(quelle.naturalWidth * f); c.height = Math.round(quelle.naturalHeight * f);
    c.getContext('2d').drawImage(quelle, 0, 0, c.width, c.height);
    const bild = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
    c.width = c.height = 0; // das iPhone gibt den Speicher sonst erst spät frei
    if (!bild) throw new Error();
    return bild;
  } finally { URL.revokeObjectURL(quelle.src); }
}
const anzahl = (n) => n === 1 ? 'Foto' : `${n} Fotos`;
let adressen = [];
function auswahlZeigen() { // ein Foto als Polaroid, mehrere als kleine Bilder
  for (const a of adressen) URL.revokeObjectURL(a);
  adressen = bilder.map((b) => URL.createObjectURL(b));
  const n = bilder.length;
  $('#polaroid').hidden = n !== 1; if (n === 1) $('#vorschau').src = adressen[0];
  $('#auswahl').hidden = n < 2; $('#auswahl').innerHTML = n < 2 ? '' : adressen.map((a, i) => `<img src="${a}" alt="Gewähltes Foto ${i + 1}">`).join('');
  $('#schnell').hidden = $('#waehlen').hidden = n > 0; $('#anderes').hidden = !n;
  $('#senden').disabled = !n; $('#senden').textContent = `${anzahl(n || 1)} abschicken`;
}
$('#datei').addEventListener('change', async () => {
  const dateien = [...$('#datei').files]; $('#datei').value = ''; if (!dateien.length) return;
  const neu = []; let kaputt = 0;
  for (const k of ['#senden', '#waehlen', '#anderes']) $(k).disabled = true;
  for (const [i, d] of dateien.entries()) { // nacheinander, sonst geht dem Handy bei vielen Fotos der Speicher aus
    if (dateien.length > 1) $('#senden').textContent = `Foto ${i + 1} von ${dateien.length} wird vorbereitet …`;
    try { neu.push(await verkleinern(d)); } catch { kaputt++; }
  }
  for (const k of ['#waehlen', '#anderes']) $(k).disabled = false;
  if (neu.length) bilder = neu;
  auswahlZeigen();
  if (kaputt) melden(dateien.length === 1 ? 'Dieses Bild lässt sich nicht öffnen.' : `${kaputt} von ${dateien.length} Fotos ${kaputt === 1 ? 'lässt' : 'lassen'} sich nicht öffnen.`);
});
$('#f-text').addEventListener('input', () => { $('#vorschautext').textContent = $('#f-text').value; });
// Schnell fotografieren: Kamera in der Seite, jedes Foto geht ohne Nachfrage hoch. Ohne https bleibt nur die Kamera-App.
const kameraZu = () => { if (history.state?.kamera) history.back(); else kamera.schliessen(); };
const kamera = schnellkamera({ name: () => $('#f-name').value, zu: kameraZu, ausfall: kameraZu, angekommen: laden });
$('#schnell').addEventListener('click', async () => {
  try { localStorage.setItem('name', $('#f-name').value); } catch { /* siehe unten */ }
  if (!geht()) return $('#sofortdatei').click();
  if (!history.state?.kamera) history.pushState({ kamera: true }, ''); // die Zurück-Taste schließt dann nur die Kamera
  try { await kamera.oeffnen(); } catch (e) { kameraZu(); melden(e.message + ' „Fotos auswählen“ geht trotzdem.'); }
});
$('#sofortdatei').addEventListener('change', () => { const d = $('#sofortdatei').files[0]; $('#sofortdatei').value = ''; if (d) kamera.hochladen(d); });
addEventListener('popstate', () => { if (!history.state?.kamera) kamera.schliessen(); });
if (history.state?.kamera) history.replaceState(null, ''); // Seite bei offener Kamera neu geladen
try { $('#f-name').value = localStorage.getItem('name') || ''; } catch { /* ohne Speicher geht es auch */ }
$('#fotoform').addEventListener('submit', async (e) => {
  e.preventDefault(); if (!bilder.length) return;
  const alle = bilder.length, angaben = new URLSearchParams({ name: $('#f-name').value, text: $('#f-text').value }); let j;
  for (const k of ['#senden', '#anderes']) $(k).disabled = true;
  try {
    while (bilder.length) {
      $('#senden').textContent = alle === 1 ? 'Wird geschickt …' : `Foto ${alle - bilder.length + 1} von ${alle} wird geschickt …`;
      j = await api('foto?' + angaben, bilder[0]); bilder.shift(); // was angekommen ist, geht bei einem neuen Versuch nicht doppelt raus
    }
    try { localStorage.setItem('name', $('#f-name').value); } catch { /* siehe oben */ }
    melden(alle === 1 ? (j.wartet ? 'Angekommen. Es erscheint nach der Freigabe.' : 'Dein Foto kommt gleich an die Wand!') : j.wartet ? `${alle} Fotos angekommen. Sie erscheinen nach der Freigabe.` : `Deine ${alle} Fotos kommen gleich an die Wand!`);
    $('#f-text').value = ''; $('#vorschautext').textContent = '';
  } catch (f) { melden(bilder.length < alle ? `${alle - bilder.length} von ${alle} Fotos sind angekommen. ${f.status ? f.message : 'Keine Verbindung.'}` : f.status ? f.message : 'Keine Verbindung.'); }
  $('#anderes').disabled = false; auswahlZeigen(); laden();
});

bereich(); suchen();
setInterval(() => { if (!document.hidden) laden(); }, 8000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) laden(); });
