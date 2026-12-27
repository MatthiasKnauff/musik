import { $, api } from './gemeinsam.js';
// Die Kamera läuft in der Seite selbst. So fragt das Handy nur beim Start nach der Erlaubnis und nicht bei jedem Foto.
// Handyseite und /kamera benutzen dieselbe. "name" liefert den Namen zum Foto, "zu" macht einen Knopf zum Schließen, "angekommen" läuft nach jedem Foto, "ausfall", wenn die laufende Kamera ausfällt.
export const geht = () => Boolean(navigator.mediaDevices?.getUserMedia); // nur mit https

const HTML = `<section id="kamera" aria-label="Kamera" hidden>
  <video id="sucher" autoplay playsinline muted></video>
  <div id="blitz"></div>
  <button type="button" id="zuklappen" class="rund" aria-label="Kamera schließen" hidden><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 5l14 14M19 5 5 19"/></svg></button>
  <div id="leiste">
    <img id="letztes" alt="Dein letztes Foto" hidden>
    <button type="button" id="ausloeser" aria-label="Foto aufnehmen und abschicken"></button>
    <div id="rechts">
      <button type="button" id="licht" class="rund" aria-label="Licht" aria-pressed="false" hidden><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M13 2 5 14h6l-1 8 8-12h-6z"/></svg></button>
      <button type="button" id="wechseln" class="rund" aria-label="Kamera wechseln"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 11a8 8 0 0 1 14-5l2 2M20 3v5h-5M20 13a8 8 0 0 1-14 5l-2-2M4 21v-5h5"/></svg></button>
    </div>
  </div>
</section>
<p id="status" role="status" hidden></p>`;

export function schnellkamera({ name, zu, ausfall, angekommen = () => {} }) {
  document.body.insertAdjacentHTML('beforeend', HTML);
  let strom = null, richtung = 'environment', startet = false, gewollt = false;
  let uhr;
  function melden(text, { problem = false, bleibt = false } = {}) {
    const s = $('#status'); s.textContent = text; s.className = problem ? 'problem' : ''; s.hidden = false;
    clearTimeout(uhr); if (!bleibt) uhr = setTimeout(() => { s.hidden = true; }, problem ? 5000 : 1800);
  }

  // ---- Kamera
  const anhalten = () => { strom?.getTracks().forEach((t) => t.stop()); strom = null; };
  function schliessen() { gewollt = false; anhalten(); $('#kamera').hidden = true; }
  async function starten() {
    startet = true;
    try {
      anhalten();
      const neu = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: richtung, width: { ideal: 1920 }, height: { ideal: 1440 } } });
      strom = neu; if (!gewollt) return anhalten(); // inzwischen geschlossen
      const v = $('#sucher');
      v.srcObject = strom; v.classList.toggle('spiegel', richtung === 'user');
      $('#licht').hidden = !strom.getVideoTracks()[0].getCapabilities?.().torch; $('#licht').setAttribute('aria-pressed', 'false');
      $('#kamera').hidden = false;
      await v.play().catch(() => {});
    } finally { startet = false; }
  }
  // Wirft einen Fehler mit einem Satz für den Gast, wenn die Kamera nicht startet
  async function oeffnen() {
    if (startet) return; gewollt = true;
    try { await starten(); } catch (e) {
      schliessen();
      throw new Error(e.name === 'NotAllowedError' ? 'Die Kamera ist für diese Seite nicht erlaubt. Erlaube sie in den Einstellungen der Webseite.' : 'Die Kamera startet nicht. Vielleicht benutzt sie gerade eine andere App.');
    }
  }
  const neuStarten = () => oeffnen().catch((e) => { melden(e.message, { problem: true }); ausfall(e.message); });
  $('#zuklappen').hidden = !zu; $('#zuklappen').addEventListener('click', () => zu());
  $('#wechseln').addEventListener('click', () => { if (startet) return; richtung = richtung === 'user' ? 'environment' : 'user'; neuStarten(); });
  $('#licht').addEventListener('click', async () => {
    const an = $('#licht').getAttribute('aria-pressed') !== 'true';
    try { await strom.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: an }] }); $('#licht').setAttribute('aria-pressed', an); } catch { melden('Das Licht geht hier nicht.', { problem: true }); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || $('#kamera').hidden) return;
    if (strom?.getVideoTracks()[0]?.readyState === 'live') $('#sucher').play().catch(() => {}); else neuStarten(); // manche Handys beenden die Kamera im Hintergrund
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
  async function hochladen(datei) { // ein Foto aus der Kamera-App, ohne weitere Nachfrage
    const bild = new Image(); bild.src = URL.createObjectURL(datei);
    try { await bild.decode(); einreihen(await alsJpeg(bild, bild.naturalWidth, bild.naturalHeight)); } catch { melden('Dieses Bild lässt sich nicht öffnen.', { problem: true }); }
    URL.revokeObjectURL(bild.src);
  }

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
        const j = await api('foto?' + new URLSearchParams({ name: name() }), reihe[0]);
        reihe.shift(); angekommen();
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
  return { oeffnen, schliessen, hochladen, melden };
}
