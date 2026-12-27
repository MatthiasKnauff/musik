import { WURZEL, $, api } from './gemeinsam.js';
import { schnellkamera, geht } from './schnellkamera.js';
const handy = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); // iPads melden sich als Mac
const merke = (n, w) => { try { localStorage.setItem(n, w); } catch { /* ohne Speicher geht es auch */ } };
const gemerkt = (n) => { try { return localStorage.getItem(n) || ''; } catch { return ''; } };
const kamera = schnellkamera({ name: () => $('#name').value.trim(), ausfall: (grund) => ersatz(grund) });
let offen = true;

function zeigen(was) { // 'los', 'ersatz', 'zu', 'rechner' oder '' für die Kamera
  for (const id of ['los', 'ersatz', 'zu', 'rechner']) $('#' + id).hidden = id !== was;
  $('#start').hidden = !was;
}
async function starten() {
  let grund = 'Dieser Browser lässt die Kamera hier nicht direkt zu.';
  try { if (geht()) { await kamera.oeffnen(); merke('kamera', '1'); return zeigen(offen ? '' : 'zu'); } } catch (e) { grund = e.message; }
  ersatz(grund);
}
function ersatz(grund) {
  $('#grund').textContent = grund + ' Du kannst Fotos auch mit der Kamera-App aufnehmen. Dann musst du jedes Foto einmal bestätigen.';
  $('#nochmal').hidden = !geht();
  zeigen(offen ? 'ersatz' : 'zu');
}
$('#los').addEventListener('submit', (e) => { e.preventDefault(); merke('name', $('#name').value.trim()); starten(); });
$('#nochmal').addEventListener('click', starten);
$('#aufnehmen').addEventListener('click', () => $('#datei').click());
$('#datei').addEventListener('change', () => { const d = $('#datei').files[0]; $('#datei').value = ''; if (d) kamera.hochladen(d); });

// ---- Stand vom Server und Start
async function laden() {
  try {
    const s = await api('stand'); $('#testband').hidden = !s.test;
    if (s.fotosOffen === offen) return;
    offen = s.fotosOffen;
    if (!offen) { kamera.schliessen(); zeigen('zu'); } else if (gemerkt('kamera')) starten(); else zeigen('los');
  } catch { /* nächster Versuch folgt */ }
}
if (!handy) { $('#qr').src = WURZEL + '/qr-kamera.svg'; zeigen('rechner'); } else {
  $('#name').value = gemerkt('name'); zeigen('los');
  await laden(); setInterval(() => { if (!document.hidden) laden(); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) laden(); });
  if (offen && gemerkt('kamera')) starten(); // beim zweiten Besuch gleich in die Kamera
}
