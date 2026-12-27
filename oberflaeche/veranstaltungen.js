import { $, esc, api } from './gemeinsam.js';
let geprueft = false, s = null, uhr, offen = null, eigene = false; // offen: gerade bearbeitete Veranstaltung, eigene: Adresse selbst getippt
function melden(t) { const m = $('#meldung'); m.textContent = t; m.hidden = false; clearTimeout(uhr); uhr = setTimeout(() => { m.hidden = true; }, 4500); }

async function laden() {
  try { s = await api('veranstaltungen'); } catch (e) {
    if (e.status !== 401) return s || melden(e.message);
    $('#seite').hidden = true; $('#anmelden').hidden = false; $('#ohne').hidden = !e.daten.kennwortFehlt; $('#mitmail').hidden = $('#vergessen').hidden = !e.daten.mitMail; return;
  }
  $('#anmelden').hidden = true; $('#seite').hidden = false; zeichnen(); if (!geprueft) { zugang(); kontoZeigen(!s.konto); }
}
function kontoZeigen(auf) { // beim ersten Mal steht es von selbst da, später über „Zugang ändern“
  const neu = !s.konto; $('#konto').hidden = !auf; if (!auf) return;
  $('#kontotitel').textContent = neu ? 'Leg deinen Benutzer an' : 'Zugang ändern';
  $('#kontotext').textContent = neu ? 'Damit meldest du dich ab jetzt hier und auf allen DJ-Seiten an.' : 'Andere Geräte müssen sich danach neu anmelden.';
  $('#k-mail').value = s.konto; $('#k-mail2').value = $('#k-passwort').value = ''; $('#k-mail2').required = $('#k-passwort').required = neu; $('#kontozu').textContent = neu ? 'Später' : 'Abbrechen';
  $('#k-mail2-name').textContent = neu ? 'E-Mail-Adresse wiederholen' : 'Neue Adresse wiederholen'; $('#k-passwort-name').textContent = neu ? 'Passwort (mindestens 8 Zeichen)' : 'Neues Passwort (leer: bleibt)';
}
async function zugang() { // sagt genau, woran eigene Subdomains gerade scheitern
  geprueft = true;
  try {
    const { hinweis, fehler, mail } = await api('veranstaltungen/zugang'), z = $('#zugang');
    z.textContent = hinweis || (fehler && 'Eigene Subdomains gehen gerade nicht. ' + fehler); z.hidden = !z.textContent; z.classList.toggle('nein', Boolean(fehler));
    $('#post').textContent = mail; $('#post').hidden = !mail;
  } catch { geprueft = false; }
}
function postZeigen(p) { const z = $('#gesendet'); z.hidden = !p; if (p) { z.textContent = p.text; z.className = 'wer ' + (p.ok ? 'ja' : 'nein'); } } // bleibt stehen, damit niemand vergeblich auf die Mail wartet
async function tun(was, daten) {
  try { const a = await api('veranstaltungen/' + was, daten); s.veranstaltungen = a.veranstaltungen; if (was === 'neu' || was === 'aendern') postZeigen(a.post); zeichnen(); return true; }
  catch (e) { melden(e.message); if (e.status === 401) laden(); return false; }
}

const tag = (d) => new Date(d + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const zahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
const setze = (ziel, html) => { const e = $(ziel); if (e.dataset.html !== html) { e.dataset.html = html; e.innerHTML = html; } };
function fest(v) {
  const w = v.wurzel, k = `data-kennung="${v.kennung}"`;
  if (offen === v.kennung) return `<article class="fest"><form class="bearbeiten" ${k}><div><label for="b-name">Name</label><input id="b-name" type="text" maxlength="60" value="${esc(v.name)}" required></div><div><label for="b-datum">Datum</label><input id="b-datum" type="date" value="${v.datum}" required></div><div><label for="b-mail">E-Mail-Adresse (Benutzername)</label><input id="b-mail" type="email" maxlength="200" autocomplete="off" value="${esc(v.mail)}" ${v.mail ? 'required' : ''}></div><div><label for="b-mail2">Neue Adresse wiederholen</label><input id="b-mail2" class="tippen" type="email" maxlength="200" autocomplete="off"></div><div><label for="b-passwort">Neues Passwort</label><input id="b-passwort" type="text" minlength="8" maxlength="200" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="${v.mail ? 'leer: bleibt wie bisher' : 'mindestens 8 Zeichen'}"></div><div class="reihe"><button>Speichern</button><button type="button" class="rand" data-was="abbrechen">Abbrechen</button></div></form></article>`;
  return `<article class="fest"><img class="qr" src="${w}/qr.svg?${v.kennung}" loading="lazy" alt="QR-Code für die Gäste von ${esc(v.name)}"><div class="inhalt">
    <div class="kopf"><h3>${esc(v.name)}</h3><p>${tag(v.datum)} · <a href="${esc(v.adresse)}" target="_blank">${esc(v.adresse.replace(/^https?:\/\//, ''))}</a></p>
    <p class="wer">${v.gaeste ? `${zahl(v.gaeste, 'Gast', 'Gäste')}, ${zahl(v.wuensche, 'Musikwunsch', 'Musikwünsche')}, ${zahl(v.fotos, 'Foto', 'Fotos')}` : 'Noch keine Wünsche und Fotos'}${v.mail ? ` · DJ: ${esc(v.mail)}` : ''}</p></div>
    <div class="reihe"><a class="knopf" href="${esc(v.adresse)}/dj" target="_blank">DJ-Seite</a><a class="knopf rand" href="${esc(v.adresse)}/wand" target="_blank">Beamer</a><button class="rand" data-was="kopieren" data-adresse="${esc(v.adresse)}">Link kopieren</button></div>
    <label class="schalter"><input type="checkbox" data-was="adresszeile" ${k} ${v.adresseZeigen ? 'checked' : ''}> Adresse auf dem Beamer zeigen</label>
    <div class="reihe"><button class="text" data-was="bearbeiten" ${k}>Bearbeiten</button>${v.beendet
    ? `<button class="text" data-was="oeffnen" ${k}>Wieder öffnen</button><button class="text" data-was="loeschen" data-frage="Samt Fotos und Adresse endgültig löschen?" ${k}>Löschen</button>`
    : `${v.host || !s.basis ? '' : `<button class="text" data-was="subdomain" ${k}>${esc(`${v.kennung}.${s.basis}`)} einrichten</button>`}<button class="text" data-was="beenden" data-frage="Wünsche und Fotos schließen?" ${k}>Beenden</button>`}</div>
  </div></article>`;
}
function zeichnen() {
  const nachDatum = (a, b) => a.datum.localeCompare(b.datum), alle = [...s.veranstaltungen].sort(nachDatum);
  const da = alle.filter((v) => !v.beendet), alt = alle.filter((v) => v.beendet).reverse();
  setze('#liste', da.map(fest).join('') || '<p>Gerade ist keine Veranstaltung offen.</p>');
  setze('#beendet', alt.map(fest).join(''));
  $('#alte').hidden = !alt.length; $('#altezahl').textContent = alt.length;
  $('#vorn').textContent = s.basis ? '' : s.grundadresse + '/'; $('#hinten').textContent = s.basis ? '.' + s.basis : '';
  $('#wer').textContent = s.konto ? `Admin: ${s.konto}` : 'Noch kein Benutzer angelegt'; $('#kontoauf').textContent = s.konto ? 'Zugang ändern' : 'Benutzer anlegen';
  $('#version').textContent = `${s.test ? 'Testserver, ' : ''}Version ${s.version}`;
}

const kurz = (t) => t.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').slice(0, 30).replace(/^-|-$/g, '');
$('#name').addEventListener('input', () => { if (!eigene) { $('#kennung').value = kurz($('#name').value); frei(); } });
$('#kennung').addEventListener('input', () => { eigene = $('#kennung').value !== ''; frei(); });
let warten, nr = 0;
function frei() { // sagt schon beim Tippen, ob der Name noch zu haben ist
  clearTimeout(warten); const n = ++nr, kennung = $('#kennung').value.trim().toLowerCase(), z = $('#frei');
  z.textContent = ''; z.className = 'wer'; if (kennung.length < 2) return;
  warten = setTimeout(async () => {
    z.textContent = 'Wird geprüft …';
    let grund; try { grund = (await api('veranstaltungen/frei?kennung=' + encodeURIComponent(kennung))).grund; } catch (e) { grund = e.message; }
    if (n !== nr) return;
    z.textContent = grund || (s.basis ? `${kennung}.${s.basis} ist frei.` : 'Die Adresse ist frei.'); z.classList.add(grund ? 'nein' : 'ja');
  }, 500);
}
$('#neu').addEventListener('submit', async (e) => {
  e.preventDefault(); const k = $('button', e.target), name = $('#name').value; k.disabled = true; k.textContent = 'Wird eingerichtet …';
  if (await tun('neu', { name, datum: $('#datum').value, kennung: $('#kennung').value.trim().toLowerCase(), mail: $('#mail').value, mail2: $('#mail2').value, passwort: $('#passwort').value })) { e.target.reset(); eigene = false; frei(); melden(`„${name}“ ist offen.`); }
  k.disabled = false; k.textContent = 'Veranstaltung öffnen';
});
$('main').addEventListener('submit', async (e) => {
  e.preventDefault(); const kennung = offen; offen = null;
  if (!await tun('aendern', { kennung, name: $('#b-name').value, datum: $('#b-datum').value, mail: $('#b-mail').value, mail2: $('#b-mail2').value, passwort: $('#b-passwort').value })) offen = kennung;
});

$('main').addEventListener('change', async (e) => {
  const { was, kennung } = e.target.dataset; if (was !== 'adresszeile') return;
  if (!await tun(was, { kennung, an: e.target.checked })) e.target.checked = !e.target.checked;
  $(`[data-was=adresszeile][data-kennung="${kennung}"]`)?.focus(); // die Liste ist neu gezeichnet
});

// Die Wiederholung soll einen Tippfehler finden, eine eingefügte Kopie hätte denselben
for (const was of ['paste', 'drop']) document.addEventListener(was, (e) => { if (e.target.matches?.('.tippen')) { e.preventDefault(); melden('Bitte die Adresse hier noch einmal von Hand eintippen.'); } });

// Folgenreiches braucht einen zweiten Druck
function bestaetigt(k) {
  if (k.dataset.sicher) return true;
  const alt = k.textContent; k.dataset.sicher = 1; k.textContent = k.dataset.frage;
  setTimeout(() => { delete k.dataset.sicher; k.textContent = alt; }, 4000);
  return false;
}
$('main').addEventListener('click', async (e) => {
  const k = e.target.closest('button[data-was]'); if (!k) return;
  const { was, kennung, adresse, frage } = k.dataset;
  if (frage && !bestaetigt(k)) return;
  if (was === 'abbrechen') { offen = null; return zeichnen(); }
  if (was === 'bearbeiten') { offen = kennung; zeichnen(); return $('#b-name').focus(); }
  if (was === 'kopieren') return navigator.clipboard ? navigator.clipboard.writeText(adresse).then(() => melden('Der Link ist kopiert.'), () => melden('Kopieren hat nicht geklappt.')) : melden('Kopieren geht nur über https.');
  if (was === 'beenden' || was === 'oeffnen') return tun('beenden', { kennung, an: was === 'beenden' });
  k.disabled = true; if (was === 'subdomain') k.textContent = 'Wird eingerichtet …';
  if (!await tun(was, { kennung })) { delete $('#liste').dataset.html; delete $('#beendet').dataset.html; zeichnen(); }
});
$('#anmelden').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await api('admin/anmelden', { seite: 'admin', mail: $('#anmail').value, kennwort: $('#kennwort').value }); $('#kennwort').value = ''; laden(); } catch (f) { melden(f.message); }
});
$('#vergessen').addEventListener('click', async (e) => {
  const m = $('#anmail'); if (!m.value.trim() || !m.reportValidity()) { m.focus(); return melden('Bitte zuerst deine E-Mail-Adresse eintragen.'); }
  e.target.disabled = true;
  try { await api('admin/vergessen', { seite: 'admin', mail: m.value }); melden('Stimmt die Adresse, kommt gleich ein neues Passwort per Mail. Schau auch im Spam-Ordner nach.'); } catch (f) { melden(f.message); }
  e.target.disabled = false;
});
$('#kontoform').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { const a = await api('veranstaltungen/konto', { mail: $('#k-mail').value, mail2: $('#k-mail2').value, passwort: $('#k-passwort').value }); s.konto = a.konto; postZeigen(a.post); kontoZeigen(false); zeichnen(); melden('Dein Zugang ist gespeichert.'); }
  catch (f) { melden(f.message); if (f.status === 401) laden(); }
});
$('#kontoauf').addEventListener('click', () => { kontoZeigen(true); $('#konto').scrollIntoView(); $('#k-mail').focus(); });
$('#kontozu').addEventListener('click', () => kontoZeigen(false));
$('#abmelden').addEventListener('click', async () => { try { await api('admin/abmelden', {}); geprueft = false; laden(); } catch (f) { melden(f.message); } });
laden(); setInterval(() => { if (!document.hidden && !$('#seite').hidden && !offen) laden(); }, 10000);
