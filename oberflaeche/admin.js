import { $, esc, api, uhrzeit } from './gemeinsam.js';
let s = null, uhr, geraete = [], gesucht = false;
async function geraeteSuchen() {
  gesucht = true;
  try { geraete = (await api('spotify/geraete')).geraete; } catch (e) { melden(e.message); }
  zeichnen();
}
function melden(t) { const m = $('#meldung'); m.textContent = t; m.hidden = false; clearTimeout(uhr); uhr = setTimeout(() => { m.hidden = true; }, 4500); }
async function tun(was, daten) { try { const j = await api('admin/' + was, daten); await laden(); return j; } catch (e) { melden(e.message); laden(); } }

async function laden() {
  try { s = await api('admin/stand'); } catch (e) {
    if (e.status !== 401) return;
    $('#seite').hidden = true; $('#anmelden').hidden = false; $('#ohne').hidden = !e.daten.kennwortFehlt; return;
  }
  $('#anmelden').hidden = true; $('#seite').hidden = false;
  if ($('#wand').getAttribute('src') !== '/wand') $('#wand').src = '/wand';
  zeichnen();
}
const MODI = [['wechsel', 'Beides im Wechsel', 'Wunschliste, Fotos und Top 3'], ['liste', 'Nur Wunschliste', 'bleibt fest stehen'], ['fotos', 'Nur Partyfotos', 'laufen durch'], ['countdown', 'Countdown', 'ab 23:45 Uhr von selbst']];
const TAKTE = [[15, '15 Sek.'], [30, '30 Sek.'], [60, '1 Min.'], [120, '2 Min.']];
const setze = (ziel, html) => { const e = $(ziel); if (e.dataset.html !== html) { e.dataset.html = html; e.innerHTML = html; } }; // nur bei Änderung, sonst verschwindet ein Knopf unter dem Finger

function zeichnen() {
  setze('#modi', MODI.map(([w, n, u]) => `<button data-modus="${w}" aria-pressed="${s.modus === w}" class="${s.modus === w ? 'an' : ''}">${n}<small>${u}</small></button>`).join(''));
  setze('#takte', '<b>Wechsel alle</b>' + TAKTE.map(([w, n]) => `<button data-takt="${w}" aria-pressed="${s.takt === w}" class="rand ${s.takt === w ? 'an' : ''}">${n}</button>`).join(''));
  setze('#jetzt', s.laeuft ? `<div class="jetzt"><div>Läuft gerade<b>${esc(s.laeuft.titel)}</b>${esc(s.laeuft.interpret)}</div><button class="rand" data-song="${s.laeuft.id}" data-aktion="fertig">Fertig</button></div>` : '');
  setze('#songs', s.songs.map((l) => `<div class="zeile"><span class="platz">${l.platz}</span><div class="inhalt"><div class="titel">${esc(l.titel)}</div><div class="wer">${esc(l.interpret)}, ${l.stimmen} ${l.stimmen === 1 ? 'Stimme' : 'Stimmen'}</div></div>${s.dienst === 'spotify' ? `<button data-abspielen="${l.id}" ${s.spotify.verbunden ? '' : 'disabled'}>In Spotify abspielen</button>` : `<a class="knopf" href="${esc(l.link)}" target="_blank" rel="noopener" data-song="${l.id}" data-aktion="spielen">In Deezer öffnen</a>`}<button class="zu" data-song="${l.id}" data-aktion="entfernen" data-frage="Weg?" aria-label="${esc(l.titel)} entfernen">×</button></div>`).join('') || '<p>Noch keine Wünsche.</p>');
  $('#gespieltzahl').textContent = s.gespielt.length;
  setze('#gespielt', s.gespielt.map((l) => `<div class="zeile"><div class="inhalt"><div class="titel">${esc(l.titel)}</div><div class="wer">${esc(l.interpret)}</div></div><button class="rand" data-song="${l.id}" data-aktion="zurueck">Zurück auf die Liste</button></div>`).join(''));
  setze('#fotos', s.fotoliste.map((f) => `<div class="${f.sichtbar ? '' : 'aus'}"><img src="/fotos/${f.id}.jpg" alt="Foto von ${esc(f.name || 'einem Gast')}" loading="lazy"><b>${esc(f.name || 'Ohne Namen')}, ${uhrzeit(f.zeit)}</b>${f.text ? `<span class="wer">${esc(f.text)}</span>` : ''}<button class="${f.sichtbar ? 'rand' : 'an'}" data-foto="${f.id}" data-aktion="${f.sichtbar ? 'ausblenden' : 'zeigen'}">${f.sichtbar ? 'Ausblenden' : 'Zeigen'}</button><button class="rand" data-foto="${f.id}" data-aktion="loeschen" data-frage="Wirklich löschen?">Löschen</button></div>`).join('') || '<p>Noch keine Fotos.</p>');
  const k = s.spotify, mitSpotify = s.dienst === 'spotify';
  setze('#dienst', '<b>Abspielen mit</b>' + [['deezer', 'Deezer'], ['spotify', 'Spotify']].map(([w, n]) => `<button data-dienst="${w}" aria-pressed="${s.dienst === w}" class="rand ${s.dienst === w ? 'an' : ''}">${n}</button>`).join(''));
  const wahl = [...geraete]; if (s.geraet && !wahl.some((g) => g.name === s.geraet.name)) wahl.push({ ...s.geraet, fehlt: true });
  setze('#spielort', !mitSpotify ? '' : !k.eingerichtet ? '<p>In der Deploy-Automatik fehlen noch SPOTIFY_CLIENT_ID und SPOTIFY_CLIENT_SECRET.</p>'
    : !k.verbunden ? (k.https ? '<a class="knopf" href="/api/spotify/verbinden">Mit Spotify verbinden</a>' : '<p>Verbinden geht nur über die https-Adresse, also auf dem Produktivserver.</p>')
    : `<label for="geraet"><b>Gerät</b></label><div class="reihe"><select id="geraet"><option value="">Das gerade aktive</option>${wahl.map((g) => `<option value="${esc(g.name)}" ${s.geraet?.name === g.name ? 'selected' : ''}>${esc(g.name)}${g.fehlt ? ' (nicht erreichbar)' : ''}</option>`).join('')}</select><button class="rand" id="geraetesuchen">Geräte suchen</button></div>${geraete.length ? '' : '<p class="wer">Kein Gerät gefunden. Öffne Spotify dort, wo die Musik laufen soll, und such noch einmal.</p>'}`);
  setze('#spotify', k.verbunden ? `<div class="reihe"><button class="rand" id="abgleich">Rangliste als Spotify-Playlist speichern</button>${k.link ? `<a class="knopf rand" href="${esc(k.link)}" target="_blank" rel="noopener">Playlist öffnen</a>` : ''}</div>` : '');
  if (mitSpotify && k.verbunden && !gesucht) geraeteSuchen();
  $('#wuensche').checked = s.wuensche; $('#fotosoffen').checked = s.fotos; $('#freigabe').checked = s.freigabe;
  $('#version').textContent = `${s.test ? 'Testserver, ' : ''}Version ${s.version}. Der QR-Code führt zu ${s.adresse}`;
}

// Endgültiges braucht einen zweiten Druck
function bestaetigt(k, frage) {
  if (k.dataset.sicher) return true;
  const alt = k.textContent; k.dataset.sicher = 1; k.textContent = frage; k.style.width = 'auto';
  setTimeout(() => { delete k.dataset.sicher; k.textContent = alt; k.style.width = ''; }, 3000);
  return false;
}
document.addEventListener('click', async (e) => {
  const k = e.target.closest('button,a'); if (!k) return;
  const d = k.dataset;
  if (d.frage && !bestaetigt(k, d.frage)) return;
  if (d.modus) return tun('einstellung', { modus: d.modus });
  if (d.takt) return tun('einstellung', { takt: Number(d.takt) });
  if (d.dienst) return tun('einstellung', { dienst: d.dienst });
  if (d.abspielen) { k.disabled = true; const j = await tun('abspielen', { id: Number(d.abspielen) }); k.disabled = false; if (j) melden(`Läuft auf „${j.geraet}“.`); return; }
  if (k.id === 'geraetesuchen') return geraeteSuchen();
  if (d.song) return tun('song', { id: Number(d.song), aktion: d.aktion });
  if (d.foto) return tun('foto', { id: d.foto, aktion: d.aktion });
  if (k.id === 'abgleich') { k.disabled = true; const j = await tun('spotify', {}); k.disabled = false; if (j) melden(`${j.anzahl} Lieder sind in der Spotify-Playlist.${j.fehlt.length ? ` Nicht gefunden: ${j.fehlt.join(', ')}` : ''}`); }
  if (k.id === 'kopieren') navigator.clipboard.writeText(s.songs.map((l) => `${l.interpret} - ${l.titel}`).join('\n')).then(() => melden('Die Liste ist kopiert.'), () => melden('Kopieren geht nur über https.'));
  if (k.id === 'leeren' && bestaetigt(k, 'Wirklich alles löschen?')) { if (await tun('leeren', {})) melden('Alles ist leer.'); }
});
$('#spielort').addEventListener('change', (e) => { const g = geraete.find((x) => x.name === e.target.value); tun('einstellung', { geraet: g ? { id: g.id, name: g.name } : null }); });
$('#wuensche').addEventListener('change', (e) => tun('einstellung', { wuensche: e.target.checked }));
$('#fotosoffen').addEventListener('change', (e) => tun('einstellung', { fotos: e.target.checked }));
$('#freigabe').addEventListener('change', (e) => tun('einstellung', { freigabe: e.target.checked }));
$('#anmelden').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await api('admin/anmelden', { kennwort: $('#kennwort').value }); $('#kennwort').value = ''; laden(); } catch (f) { melden(f.message); }
});
laden(); setInterval(() => { if (!document.hidden && !$('#seite').hidden) laden(); }, 5000);
