import { WURZEL, $, api } from './gemeinsam.js';
// Die Kamera läuft in der Seite selbst. So fragt das Handy nur beim Start nach der Erlaubnis und nicht bei jedem Foto.
const handy = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); // iPads melden sich als Mac
let strom = null, richtung = 'environment', startet = false, offen = true;
const merke = (n, w) => { try { localStorage.setItem(n, w); } catch { /* ohne Speicher geht es auch */ } };
const gemerkt = (n) => { try { return localStorage.getItem(n) || ''; } catch { return ''; } };

let uhr;
function melden(text, { problem = false, bleibt = false } = {}) {
  const s = $('#status'); s.textContent = text; s.className = problem ? 'problem' : ''; s.hidden = false;
  clearTimeout(uhr); if (!bleibt) uhr = setTimeout(() => { s.hidden = true; }, problem ? 5000 : 1800);
}
function zeigen(was) { // 'los', 'ersatz', 'kamera', 'zu' oder 'rechner'
  for (const id of ['los', 'ersatz', 'kamera', 'zu', 'rechner']) $('#' + id).hidden = id !== was;
  $('#start').hidden = was === 'kamera';
}

// ---- Kamera
const anhalten = () => { strom?.getTracks().forEach((t) => t.stop()); strom = null; };
async function starten() {
  if (startet) return; startet = true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'Fehlt' });
    anhalten();
    strom = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: richtung, width: { ideal: 1920 }, height: { ideal: 1440 } } });
    const spur = strom.getVideoTracks()[0], v = $('#sucher');
    v.srcObject = strom; v.classList.toggle('spiegel', richtung === 'user');
    $('#licht').hidden = !spur.getCapabilities?.().torch; $('#licht').setAttribute('aria-pressed', 'false');
    zeigen(offen ? 'kamera' : 'zu'); merke('kamera', '1');
    await v.play().catch(() => {});
  } catch (e) {
    anhalten();
    $('#grund').textContent = e.name === 'NotAllowedError' ? 'Die Kamera ist für diese Seite nicht erlaubt. Erlaube sie in den Einstellungen der Webseite, oder nimm Fotos mit der Kamera-App auf. Dann musst du jedes Foto einmal bestätigen.'
      : e.name === 'Fehlt' ? 'Dieser Browser lässt die Kamera hier nicht direkt zu. Nimm Fotos mit der Kamera-App auf. Dann musst du jedes Foto einmal bestätigen.'
        : 'Die Kamera startet nicht. Vielleicht benutzt sie gerade eine andere App. Du kannst Fotos auch mit der Kamera-App aufnehmen.';
    $('#nochmal').hidden = e.name === 'Fehlt';
    zeigen(offen ? 'ersatz' : 'zu');
  } finally { startet = false; }
}
$('#los').addEventListener('submit', (e) => { e.preventDefault(); merke('name', $('#name').value.trim()); starten(); });
$('#nochmal').addEventListener('click', starten);
$('#wechseln').addEventListener('click', () => { if (startet) return; richtung = richtung === 'user' ? 'environment' : 'user'; starten(); });
$('#licht').addEventListener('click', async () => {
  const an = $('#licht').getAttribute('aria-pressed') !== 'true';
  try { await strom.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: an }] }); $('#licht').setAttribute('aria-pressed', an); } catch { melden('Das Licht geht hier nicht.', { problem: true }); }
});

// ---- Aufnehmen: verkleinern und neu speichern, damit gehen auch Standortdaten verloren
function alsJpeg(quelle, breite, hoehe) {
  const f = Math.min(1, 1920 / Math.max(breite, hoehe)), c = document.createElement('canvas');
  c.width = Math.round(breite * f); c.height = Math.round(hoehe * f);
  c.getContext('2d').drawImage(quelle, 0, 0, c.width, c.height);
  return new Promise((ja, nein) => c.toBlob((b) => b ? ja(b) : nein(new Error('Kein Bild')), 'image/jpeg', 0.88));
}
$('#ausloeser').addEventListener('click', async () => {
  const v = $('#sucher'); if (!v.videoWidth || startet) return;
  $('#blitz').animate([{ opacity: .8 }, { opacity: 0 }], 200);
  try { einreihen(await alsJpeg(v, v.videoWidth, v.videoHeight)); } catch { melden('Das Foto hat nicht geklappt. Bitte noch einmal.', { problem: true }); }
});
$('#aufnehmen').addEventListener('click', () => $('#datei').click());
$('#datei').addEventListener('change', async () => {
  const d = $('#datei').files[0]; $('#datei').value = ''; if (!d) return;
  const bild = new Image(); bild.src = URL.createObjectURL(d);
  try { await bild.decode(); einreihen(await alsJpeg(bild, bild.naturalWidth, bild.naturalHeight)); } catch { melden('Dieses Bild lässt sich nicht öffnen.', { problem: true }); }
  URL.revokeObjectURL(bild.src);
});

// ---- Abschicken: eins nach dem anderen im Hintergrund. Ohne Netz bleibt das Foto in der Reihe, bis es ankommt.
const reihe = []; let sendet = false;
function einreihen(bild) {
  reihe.push(bild);
  const l = $('#letztes'); if (l.src) URL.revokeObjectURL(l.src);
  l.src = URL.createObjectURL(bild); l.hidden = false;
  senden();
}
const warteschlange = () => reihe.length === 1 ? 'Foto wird geschickt …' : `${reihe.length} Fotos werden geschickt …`;
async function senden() {
  if (sendet) { melden(warteschlange(), { bleibt: true }); return; }
  sendet = true;
  while (reihe.length) {
    melden(warteschlange(), { bleibt: true });
    try {
      const j = await api('foto?' + new URLSearchParams({ name: gemerkt('name') || $('#name').value.trim() }), reihe[0]);
      reihe.shift();
      if (!reihe.length) melden(j.wartet ? 'Angekommen, wartet auf Freigabe' : 'Foto ist da!');
    } catch (e) {
      if (e.status && e.status < 500 || e.status === 507) { reihe.shift(); melden(e.message, { problem: true }); if (reihe.length) await new Promise((r) => setTimeout(r, 1500)); continue; } // der Server will es nicht, noch einmal hilft nicht
      melden(`Keine Verbindung. ${reihe.length === 1 ? 'Dein Foto wartet' : reihe.length + ' Fotos warten'}, lass die Seite offen.`, { problem: true, bleibt: true });
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  sendet = false;
}
addEventListener('beforeunload', (e) => { if (reihe.length) e.preventDefault(); });

// ---- Stand vom Server und Start
async function laden() {
  try {
    const s = await api('stand'); $('#testband').hidden = !s.test;
    if (s.fotosOffen === offen) return;
    offen = s.fotosOffen;
    if (!offen) { anhalten(); zeigen('zu'); } else if (gemerkt('kamera')) starten(); else zeigen('los');
  } catch { /* nächster Versuch folgt */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !handy) return;
  laden();
  if ($('#kamera').hidden) return;
  if (strom?.getVideoTracks()[0]?.readyState === 'live') $('#sucher').play().catch(() => {}); else starten(); // manche Handys beenden die Kamera im Hintergrund
});
if (!handy) { $('#qr').src = WURZEL + '/qr-kamera.svg'; zeigen('rechner'); } else {
  $('#name').value = gemerkt('name'); zeigen('los');
  await laden(); setInterval(() => { if (!document.hidden) laden(); }, 15000);
  if (offen && gemerkt('kamera')) starten(); // beim zweiten Besuch gleich in die Kamera
}
