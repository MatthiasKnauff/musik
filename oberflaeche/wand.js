import { WURZEL, $, esc, api, uhrzeit, cover } from './gemeinsam.js';
import { themaVon, themaCss, feuerwerk, figur, boden, girlande, fallend } from './themen.js';
const buehne = $('#buehne');
let d = null, versatz = 0, art = '', fotoReihe = [], bekannt = new Set(), wechselAb = 0, nr = -1, gezeichnet = '', hintergrund = '', schon = 0, offline = false, version = '', zwischen = false, zwischenAb = 0, mal = 0, t = themaVon(document.documentElement.dataset.thema);

// Die Bühne ist bei 100 % mindestens 1920 x 1080 groß. Größere Darstellung heißt: kleinere Bühne, stärker vergrößert, mit weniger Zeilen.
// Ist das Fenster breiter oder höher als 16:9, wächst sie in diese Richtung mit, damit kein Rand bleibt.
// Gemessen wird der Rahmen, nicht innerWidth: Browser auf Beamern und Fernsehern arbeiten wie Handys und rechnen sonst die große Bühne mit, dann ragt sie weit über das Bild hinaus.
let B = 1920, H = 1080, groesse = 100;
const passen = () => {
  const r = $('#rahmen'), v = window.visualViewport, nah = v && v.scale > 1.01; // nah: der Browser hat hineingezoomt
  const b = nah ? v.width : r.clientWidth, h = nah ? v.height : r.clientHeight, alt = B + 'x' + H; if (!b || !h) return;
  const s = Math.min(b * groesse / 192000, h * groesse / 108000);
  B = Math.round(b / s); H = Math.round(h / s);
  buehne.style.width = B + 'px'; buehne.style.height = H + 'px';
  buehne.style.setProperty('--h1', Math.min(92, B * 0.054) + 'px');
  buehne.style.transform = `translate(${nah ? v.offsetLeft : 0}px,${nah ? v.offsetTop : 0}px) scale(${b / B},${h / H})`;
  if (d && art && alt !== B + 'x' + H) { gezeichnet = ''; zeigen(false); }
};
// Passt eine Spalte nicht mehr in die Höhe: erst kürzer bei „Gleich läuft“, dann der QR-Code etwas kleiner, zuletzt „Gleich läuft“ ganz weg.
function einpassen() {
  for (const s of buehne.querySelectorAll('.spalte')) {
    const zuviel = () => { const l = s.lastElementChild; return l.offsetTop + l.offsetHeight - s.clientHeight + parseFloat(getComputedStyle(s).paddingBottom); }, qr = s.querySelector('.karte img');
    while (zuviel() > 0 && s.querySelectorAll('.naechstes').length > 1) [...s.querySelectorAll('.naechstes')].at(-1).remove();
    if (zuviel() > 0 && qr) qr.width = qr.height = Math.max(240, qr.width - zuviel());
    if (zuviel() > 0) s.querySelector('.gleich')?.remove();
  }
}
addEventListener('resize', passen); window.visualViewport?.addEventListener('resize', passen); window.visualViewport?.addEventListener('scroll', passen);
if (window.ResizeObserver) new ResizeObserver(passen).observe($('#rahmen')); // manche Fernseher melden das Ausblenden der Adresszeile nicht als neue Fenstergröße
// Ein Klick (auf der Fernbedienung OK) macht Vollbild, ein Doppelklick beendet es wieder.
let vollSeit = 0;
const voll = () => { if (!document.fullscreenElement) { vollSeit = Date.now(); document.documentElement.requestFullscreen?.()?.catch?.(() => {}); } };
addEventListener('click', voll); addEventListener('keydown', (e) => { if (e.key === 'Enter') voll(); });
addEventListener('dblclick', () => { if (document.fullscreenElement && Date.now() - vollSeit > 1000) document.exitFullscreen(); });
const wach = () => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); };
document.addEventListener('visibilitychange', wach); wach();

const qr = (px) => `<img src="${WURZEL}/qr.svg" width="${px}" height="${px}" alt="QR-Code zur Party-App">`;
const adresse = () => d.adresseZeigen === true ? `<span class="kurz">${esc(d.adresse)}</span>` : ''; // je Veranstaltung auf der Admin-Seite einstellbar
const karte = (px, text) => `<div class="karte"><div class="gross">${text}</div>${qr(adresse() ? px - 40 : px)}${adresse()}</div>`;
const kreise = (x, y) => `<circle cx="${x}" cy="${y}" r="640" fill="${t.kreise[0]}"/><circle cx="${x}" cy="${y}" r="410" fill="${t.kreise[1]}"/>`;
const grund = (x, y, mehr = '', hinten = '') => `${hinten}<svg class="grund" aria-hidden="true" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMax slice">${hinten ? '' : kreise(x, y)}${mehr}</svg>${oben()}${fallend(t)}`;
// Girlande am oberen Rand, unabhängig von der eingestellten Größe immer in voller Breite
const oben = () => t.oben ? `<svg class="oben" aria-hidden="true" width="${B}" height="52" viewBox="0 0 ${B} 52">${girlande(t)}</svg>` : '';

// Cover erst zeigen, wenn sie geladen sind. Fehlt eins, bleibt es beim gewohnten Bild.
// Spotify verbietet, seine Cover abzudunkeln oder zu überdecken, erlaubt aber einen Hintergrund in ihrer Farbe.
// Als Bild im Hintergrund kommen deshalb nur Cover von Deezer, von allen anderen nur die Farbe.
const bilder = new Map(), vonDeezer = (url) => new URL(url).hostname.endsWith('.dzcdn.net');
const gross = (url) => url && url.replace('/250x250-', '/1000x1000-');
function geladen(url) {
  if (!url) return null;
  if (!bilder.has(url)) { bilder.set(url, null); bildHolen(url, true); }
  return bilder.get(url);
}
function bildHolen(url, lesbar) {
  const b = new Image();
  if (lesbar) b.crossOrigin = 'anonymous'; // sonst darf die Seite Farbe und Helligkeit nicht lesen
  b.onload = () => { bilder.set(url, lesbar ? messen(b) : { farbe: '', dunkel: 0.85 }); if (d && art) zeigen(false); };
  b.onerror = () => lesbar ? bildHolen(url, false) : setTimeout(() => bilder.delete(url), 8000); // die nächste Abfrage versucht es wieder
  b.src = url;
}
// Farbe des Covers (kräftige Farben zählen mehr als graue) und wie weit es abgedunkelt werden muss, damit weiße Schrift lesbar bleibt.
function messen(b) {
  const c = document.createElement('canvas'); c.width = c.height = 24;
  const x = c.getContext('2d'); x.drawImage(b, 0, 0, 24, 24);
  const p = x.getImageData(0, 0, 24, 24).data, s = [0, 0, 0], hell = []; let summe = 0;
  for (let i = 0; i < p.length; i += 4) {
    const w = Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2]) + 1; summe += w;
    for (let k = 0; k < 3; k++) s[k] += p[i + k] * w;
    hell.push(0.2 * p[i] + 0.7 * p[i + 1] + 0.1 * p[i + 2]);
  }
  hell.sort((m, n) => m - n);
  return { farbe: `rgb(${s.map((v) => Math.round(v / summe)).join()})`, dunkel: Math.min(0.85, Math.max(0.35, 1 - 55 / hell[Math.floor(hell.length * 0.92)])).toFixed(2) };
}
function hinten() {
  const url = gross(d.laeuft?.cover), b = geladen(url);
  if (!b || !vonDeezer(url) && !b.farbe) return '';
  return `<div class="hinten" style="--dunkel:${b.dunkel}">${vonDeezer(url) ? `<img src="${esc(url)}"${b.farbe ? ' crossorigin="anonymous"' : ''} alt="" decoding="sync">` : `<div style="background:${b.farbe}"></div>`}</div>`;
}
const klein = (s, i) => cover({ cover: geladen(s.cover) && s.cover }, i).replace('loading="lazy"', 'decoding="sync"');
const STADT = '<g transform="translate(0 70)"><path fill="#260920" d="M0 1080V985H90V945H130V985H230L300 930L370 985H470V950H590V985H690L750 940L810 985H900V915H1010V985H1090L1160 935L1230 985H1330V950H1370V920H1400V950H1450V985H1560L1620 930L1680 985H1790V945H1920V1080z"/><path fill="#ffd66b" d="M290 970h20v26h-20zM500 975h18v24h-18zM540 975h18v24h-18zM740 975h20v26h-20zM925 940h18v24h-18zM965 940h18v24h-18zM965 985h18v24h-18zM1150 975h20v26h-20zM1610 970h20v26h-20zM1820 970h18v24h-18zM1865 970h18v24h-18zM1400 975h18v24h-18z"/></g>';
const unten = () => t.unten ? boden(t) : STADT;
const lied = (s) => `<div class="kasten">Läuft gerade<div class="gross ${d.gleich.length ? 'kurz' : 'zwei'}">${esc(s.titel)}</div><div class="kurz">${esc(s.interpret)}</div></div>`;
const gleich = () => d.gleich.length ? `<div class="kasten gleich">Gleich läuft${d.gleich.map((s, i) => `<div class="naechstes">${klein(s, i)}<div class="kurz"><strong>${esc(s.titel)}</strong> ${esc(s.interpret)}</div></div>`).join('')}</div>` : '';
const qrBreite = () => d.gleich.length ? 330 : 377; // macht rechts Platz für „Gleich läuft“
const stimmen = (n) => `${n} ${n === 1 ? 'Stimme' : 'Stimmen'}`;

const BILD = {
  liste() {
    const max = d.songs[0]?.stimmen || 1;
    const zeilen = d.songs.slice(0, Math.floor((H - 190) / 116)).map((s, i) => { const f = t.f[i] || t.leise; return `<div class="lied"><b style="color:${f}">${s.platz}</b>${klein(s, i)}<div><div class="wort"><strong class="kurz">${esc(s.titel)}</strong><span class="kurz">${esc(s.interpret)}</span></div><div class="strahl"><i style="width:${Math.round(s.stimmen / max * 82)}%;background:${f}"></i><svg aria-hidden="true" class="stern" viewBox="-50 -50 100 100"><path fill="${f}" d="M0-50L9-22L29-41L22-14L50-9L24 4L43 25L15 21L11 49L-4 25L-25 43L-21 16L-49 11L-24-4L-43-25L-16-20z"/></svg>${s.stimmen}</div></div></div>`; }).join('');
    return `<div class="nacht bild">${grund(1500, 260, (t.figuren ? figur(t, 0, 1225, 110, 56) : feuerwerk(1180, 100, 74, '#ff7d6e', 12, 7)) + unten(), hinten())}<div class="liste"><div class="kopf"><h1>Eure Wunschliste</h1>${d.stimmen ? stimmen(d.stimmen) : ''}</div>${zeilen || '<p class="gross" style="font-size:64px;margin:120px 0 0">Noch ist alles offen.<br>Wer wünscht sich das erste Lied?</p>'}</div>
      <div class="rechts spalte">${karte(qrBreite(), 'Song wünschen,<br>Foto zeigen')}${d.laeuft ? lied(d.laeuft) : ''}${gleich()}</div></div>`;
  },
  fotowand() {
    const g = d.gleich[0], f = fotoReihe.slice(0, 3), x = B / 1920, m = (H - 1080) / 2, ort = [[90 * x, 52, 920 * x, 576 + 2 * m, -2], [1090 * x, 56, 420 * x, 280 + m, 3], [1410 * x, 344 + m, 420 * x, 280 + m, -3]];
    return `<div class="petrol bild"><svg class="grund" aria-hidden="true" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMax slice"><circle cx="260" cy="1000" r="620" fill="${t.fotokreis}"/>${t.figuren ? figur(t, 0, 1050, 110, 62) + figur(t, 1, 1868, 380, 52) + figur(t, 2, 46, 560, 44) : `<g fill="none" stroke-width="22" stroke-linecap="round"><path stroke="#ff8a7c" d="M1180 -20C1240 60 1140 100 1210 170"/><path stroke="#ffd66b" d="M1880 380C1800 420 1900 480 1820 540S1890 640 1830 700"/><path stroke="#7fe0cf" d="M30 40C110 70 60 150 20 190"/></g>`}</svg>${oben()}${fallend(t)}
      ${f.map((p, i) => { const [x, y, b, h, w] = ort[i]; return `<div class="polaroid" style="left:${x}px;top:${y}px;width:${b}px;transform:rotate(${w}deg);${i ? 'padding:18px 18px 14px' : ''}"><img src="${WURZEL}/fotos/${p.id}.jpg" style="height:${h}px" alt=""><div>${i ? '' : `<span class="gross kurz">${esc(p.text)}</span>`}<span class="kurz">${p.name ? `von ${esc(p.name)}, ` : ''}${uhrzeit(p.zeit)} Uhr</span></div></div>`; }).join('')}
      <div class="leiste"><div class="qr">${qr(adresse() ? 200 : 232)}${adresse()}</div><div class="gross" style="flex:none;font-size:56px">Scannen und<br>mitmachen</div>${d.laeuft || g ? `<div>${d.laeuft ? `<small>Läuft gerade</small><strong class="${g ? 'kurz' : 'zwei'}">${esc(d.laeuft.titel)}, ${esc(d.laeuft.interpret)}</strong>` : ''}${g ? `<small>Gleich läuft</small><strong class="${d.laeuft ? 'kurz' : 'zwei'}">${esc(g.titel)}, ${esc(g.interpret)}</strong>` : ''}</div>` : ''}${d.songs[0] ? `<div><small style="color:${t.f[0]}">Platz 1 der Wunschliste</small><strong class="zwei">${esc(d.songs[0].titel)}, ${esc(d.songs[0].interpret)}</strong></div>` : ''}</div></div>`;
  },
  foto() {
    const p = fotoReihe[0], g = d.gleich[0];
    return `<div class="bild" style="background:${t.tief}"><img src="${WURZEL}/fotos/${p.id}.jpg" alt="" style="position:absolute;left:-40px;top:-40px;width:${B - 400}px;height:${H + 80}px;object-fit:cover;filter:blur(28px) brightness(.6)"><img src="${WURZEL}/fotos/${p.id}.jpg" alt="" style="position:absolute;left:0;top:0;width:${B - 480}px;height:${H}px;object-fit:contain">
      <div class="petrol spalte" style="position:absolute;right:0;top:0;width:480px;height:${H}px;padding:56px 40px 48px;display:flex;flex-direction:column;gap:20px;justify-content:space-between"><div>${p.text ? `<div class="gross" style="font-size:${g ? 48 : 60}px;line-height:1.05;overflow-wrap:anywhere;margin-bottom:14px">${esc(p.text)}</div>` : ''}<div style="font-size:34px;font-weight:700">${p.name ? `von ${esc(p.name)}, ` : ''}${uhrzeit(p.zeit)} Uhr</div></div>
      ${d.laeuft ? `<div style="font-size:30px;font-weight:700"><div style="font-size:28px;color:${t.f[0]}">Läuft gerade</div><div class="${g ? 'kurz' : 'zwei'}" style="font-size:40px;font-weight:800;line-height:1.15">${esc(d.laeuft.titel)}</div><div class="kurz">${esc(d.laeuft.interpret)}</div></div>` : ''}${g ? `<div class="gleich" style="font-size:30px;font-weight:700"><div style="font-size:28px;color:${t.f[0]}">Gleich läuft</div><div class="kurz">${esc(g.titel)}, ${esc(g.interpret)}</div></div>` : ''}${karte(g ? 310 : 330, 'Dein Foto hier zeigen')}</div></div>`;
  },
  top3() {
    const m = H - 1080, h = [[540 + m, 310], [400 + m * 0.6, 280], [300 + m * 0.23, 265]].map((x) => Math.round(Math.max(...x)));
    return `<div class="nacht bild">${grund(700, 420, (t.figuren ? figur(t, 1, 180, 300, 90) + figur(t, 2, 1200, 270, 90) + unten() : feuerwerk(180, 330, 96, '#ff7d6e') + feuerwerk(1235, 300, 96, '#7fe0cf')), hinten())}<h1 style="position:absolute;left:72px;top:52px">Die Top 3 des Abends</h1>
      <div class="podest">${[1, 0, 2].map((i) => { const s = d.songs[i]; return `<div>${klein(s, i)}<div class="t zwei">${esc(s.titel)}</div><div class="w kurz">${esc(s.interpret)}</div><div class="s" style="height:${h[i]}px;background:${t.f[i]}"><b>${i + 1}</b>${stimmen(s.stimmen)}</div></div>`; }).join('')}</div>
      <div class="rechts spalte">${karte(qrBreite(), 'Mitstimmen und mitwünschen')}${d.songs[3] ? `<div class="kasten">Dicht dahinter<div class="gross zwei">${esc(d.songs[3].titel)}</div><div class="kurz">${esc(d.songs[3].interpret)}, ${stimmen(d.songs[3].stimmen)}</div></div>` : ''}${gleich()}</div></div>`;
  },
  countdown() {
    return `<div class="nacht bild">${grund(960, 560, feuerwerk(230, 250, 160, '#ffd66b', 20, 11) + feuerwerk(1700, 230, 150, '#7fe0cf', 20, 11) + feuerwerk(170, 700, 110, '#ff8a7c') + feuerwerk(500, 110, 74, '#f3c9de') + feuerwerk(1400, 110, 74, '#ff8a7c') + unten())}<div class="mitte" style="top:${190 + (H - 1080) / 2}px"><h1>${d.mitternacht - jetzt() > 3600000 ? 'Bald' : 'Gleich'} ist ${new Date(d.mitternacht + 3600000).getFullYear()}</h1><div class="zahl" id="zahl"></div><div id="zahltext"></div></div><div class="ecke">${qr(250)}${adresse()}</div></div>`;
  },
  neujahr() {
    const f = [[260, 260, 190, '#ffd66b'], [1660, 240, 190, '#7fe0cf'], [230, 780, 150, '#ff8a7c'], [1690, 760, 150, '#f3c9de'], [640, 150, 110, '#ff8a7c'], [1290, 150, 110, '#ffd66b'], [960, 880, 120, '#7fe0cf']];
    return `<div class="nacht bild">${grund(960, 520, f.map(([x, y, r, c]) => feuerwerk(x, y, r, c, 20, 11, 'knall')).join('') + unten())}<div class="mitte" style="top:${190 + (H - 1080) / 2}px"><h1>Frohes neues Jahr!</h1><div class="zahl">${new Date(d.mitternacht + 3600000).getFullYear()}</div></div></div>`;
  },
};

const jetzt = () => Date.now() + versatz;
// Der Countdown übernimmt die Wand ab der eingestellten Zeit, danach zehn Minuten lang der Neujahrsgruß.
function sonderbild() {
  if (!d.countdownAn) return '';
  const rest = d.mitternacht - jetzt();
  if (rest <= 0 && rest > -600000) return 'neujahr';
  if (rest > 0 && (d.modus === 'countdown' || d.countdownAb && jetzt() >= d.countdownAb)) return 'countdown';
  return '';
}
function reihe() {
  const mitFoto = fotoReihe.length > 0;
  if (d.modus === 'liste' || !mitFoto && d.modus === 'fotos') return ['liste'];
  if (d.modus === 'fotos') return fotoReihe.length > 1 ? ['fotowand', 'foto'] : ['foto'];
  return ['liste', ...(mitFoto ? [fotoReihe.length > 1 ? 'fotowand' : 'foto'] : []), ...(d.songs.length > 2 ? ['top3'] : []), ...(fotoReihe.length > 1 ? ['foto'] : [])];
}
function zeigen(neu) {
  const html = BILD[art]() + (offline ? '<div class="offline">Keine Verbindung</div>' : '');
  if (html === gezeichnet) return;
  gezeichnet = html; buehne.innerHTML = html; einpassen();
  for (const f of buehne.querySelectorAll('.faellt')) f.style.animationDelay = -((Date.now() / 1000 / f.dataset.dauer + Number(f.dataset.ab)) % 1) * f.dataset.dauer + 's'; // fällt nach dem Neuzeichnen an derselben Stelle weiter
  if (!neu) $('.bild').classList.add('still');
  const h = $('.hinten');
  if (h && !neu && hintergrund !== d.laeuft.cover) h.classList.add('wechsel');
  if (h) hintergrund = d.laeuft.cover;
  uhr();
}
// Vorher kommt er im Wechsel ab und zu dazwischen.
const zwischendurch = () => d.modus === 'wechsel' && d.countdownMal > 0 && d.mitternacht > jetzt();
function weiter() {
  zwischen = Boolean(art) && zwischendurch() && Date.now() >= zwischenAb;
  if (zwischen) { art = 'countdown'; wechselAb = Date.now() + d.takt * 1000; zwischenAb = Date.now() + d.countdownMal * 60000; return zeigen(true); }
  const r = reihe(); nr = (nr + 1) % r.length;
  if (r[nr].startsWith('foto')) { // vorn in der Reihe stehen die zuletzt gezeigten Fotos, die rücken ans Ende
    fotoReihe.push(...fotoReihe.splice(0, schon)); schon = Math.min(r[nr] === 'foto' ? 1 : 3, fotoReihe.length);
  }
  const neu = art !== r[nr] || r[nr].startsWith('foto');
  art = r[nr]; wechselAb = Date.now() + d.takt * 1000; zeigen(neu);
}
function uhr() {
  const z = $('#zahl'); if (!z) return;
  const s = Math.max(0, Math.ceil((d.mitternacht - jetzt()) / 1000)), p = (n) => String(n).padStart(2, '0');
  const st = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  z.textContent = s <= 10 ? s : st ? `${st}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`;
  z.style.fontSize = Math.min(st ? 280 : 400, (B - 748) / (st ? 3.5 : 2.4)) + 'px'; // neben dem QR-Code muss Platz bleiben
  $('#zahltext').textContent = s <= 10 ? '' : st >= 24 ? 'Stunden bis Neujahr' : st ? 'Stunden bis Mitternacht' : s <= 60 ? 'Sekunden! Alle zusammen!' : 'Minuten bis Mitternacht. Gläser holen!';
}
let modus = '';
function takt() {
  if (!d) return;
  const s = sonderbild();
  if (s) { zwischen = false; if (art !== s) { art = s; zeigen(true); } uhr(); return; }
  if (zwischen ? !zwischendurch() : art === 'countdown' || art === 'neujahr' || modus !== d.modus || !reihe().includes(art)) { modus = d.modus; nr = -1; art = ''; return weiter(); }
  if (Date.now() >= wechselAb || wechselAb - Date.now() > d.takt * 1000) weiter();
  uhr();
}
async function laden() {
  try {
    d = await api('wand');
    if (version && version !== d.version && !document.fullscreenElement) return location.reload(); // nach einem Update liefe hier sonst die alte Seite weiter. Neu laden beendet das Vollbild, deshalb wartet es darauf
    version ||= d.version; if (mal !== d.countdownMal) { mal = d.countdownMal; zwischenAb = 0; } // neu eingestellt: beim nächsten Wechsel zeigen
    for (const s of d.gleich) geladen(gross(s.cover)); // das nächste große Cover liegt schon bereit, wenn das Lied wechselt
    versatz = d.jetzt - Date.now(); offline = false;
    if (t.id !== d.thema) { t = themaVon(d.thema); $('#thema').textContent = themaCss(t.id); gezeichnet = ''; }
    if (groesse !== d.groesse) { groesse = d.groesse; passen(); gezeichnet = ''; }
    const da = new Set(d.fotos.map((f) => f.id)), frisch = d.fotos.filter((f) => !bekannt.has(f.id));
    bekannt = da;
    const vorn = fotoReihe.slice(0, schon).filter((f) => da.has(f.id)), rest = fotoReihe.slice(schon).filter((f) => da.has(f.id));
    schon = vorn.length; fotoReihe = [...vorn, ...frisch, ...rest]; // Neues kommt als Nächstes dran
    takt(); zeigen(false);
  } catch { offline = true; if (d) zeigen(false); }
}
addEventListener('message', (e) => { if (e.origin === location.origin) laden(); }); // die Vorschau auf der DJ-Seite folgt sofort
document.addEventListener('visibilitychange', () => { if (!document.hidden) laden(); }); // im Hintergrund bremst der Browser die Abfragen
addEventListener('fullscreenchange', laden);
laden(); setInterval(laden, 4000); setInterval(takt, 250);
