// Eigene Subdomains für Veranstaltungen: prüft, ob ein Name frei ist, und trägt ihn im Nginx Proxy Manager ein.
// Vorbild ist der Eintrag der Hauptadresse: gleiches Ziel, und sein Zertifikat, wenn es für alle Subdomains gilt.
import { Resolver } from 'node:dns/promises';

const PROXY = (process.env.PROXY_URL || '').trim().replace(/\/+$/, '').replace(/^(?!https?:\/\/)(?=.)/, 'http://'); // meist eine lokale Adresse wie 192.168.1.20:81
const EMAIL = (process.env.PROXY_EMAIL || '').trim(), KENNWORT = process.env.PROXY_KENNWORT || '';

// Hauptadresse aus ADRESSE, auch ohne https:// davor. Fehlt sie, meldet der Server die Adresse, unter der die Admin-Seite offen ist.
const mitHttps = (t) => t.trim().toLowerCase().replace(/\/+$/, '').replace(/^(?!https?:\/\/)(?=.)/, 'https://');
export let hauptadresse = '', basis = '';
export let hauptHost = '';
export function setzeHauptadresse(t) {
  hauptadresse = mitHttps(t);
  [, hauptHost = '', basis = ''] = /^https:\/\/([a-z0-9-]+\.([a-z0-9-]+(?:\.[a-z0-9-]+)+))$/.exec(hauptadresse) || []; // silvester.knauff.info -> knauff.info
}
setzeHauptadresse(process.env.ADRESSE || '');
const fehlt = Object.entries({ PROXY_URL: PROXY, PROXY_EMAIL: EMAIL, PROXY_KENNWORT: KENNWORT }).filter(([, w]) => !w).map(([n]) => n);
// Der Testserver bekommt keine: Der Eintrag nach dem Vorbild der Hauptadresse würde auf den Produktivserver zeigen.
export const hindernis = () => process.env.APP_ENV === 'test' ? 'Das ist der Testserver, hier liegen neue Veranstaltungen hinter seiner Adresse. Eigene Subdomains gibt es auf dem Produktivserver.'
  : !basis ? 'Für eigene Subdomains fehlt in der Deploy-Automatik beim Produktivserver die richtige ADRESSE, zum Beispiel https://music.knauff.info.'
  : fehlt.length ? `Für eigene Subdomains fehlt in der Deploy-Automatik beim Produktivserver noch ${fehlt.join(', ')}.` : '';
export const eingerichtet = () => !hindernis();
export const adresseFuer = (kennung) => `${kennung}.${basis}`;
// Silvester lag zuerst auf der Hauptadresse. Zieht die um, etwa nach music.knauff.info, bleibt silvester.knauff.info seine eigene Adresse.
export const adresseDerErsten = (kennung) => basis && hauptHost !== adresseFuer(kennung) ? adresseFuer(kennung) : '';

const namen = new Resolver({ timeout: 3000, tries: 2 });
if (process.env.DNS_SERVER) namen.setServers([process.env.DNS_SERVER]);
async function ziele(host) {
  const teile = await Promise.all([namen.resolve4(host), namen.resolve6(host)].map((p) => p.catch((e) => {
    if (e.code === 'ENOTFOUND' || e.code === 'ENODATA') return [];
    throw new Error('Die Namensauflösung antwortet gerade nicht. Bitte gleich noch einmal versuchen.');
  })));
  return teile.flat();
}

let marke = null;
async function ruf(weg, methode = 'GET', daten, erneut = true) {
  const senden = async (w, m, d, kopf = {}) => {
    try { return await fetch(PROXY + '/api' + w, { method: m, signal: AbortSignal.timeout(m === 'POST' && w !== '/tokens' ? 180000 : 10000), body: d && JSON.stringify(d), headers: { 'content-type': 'application/json', ...kopf } }); }
    catch { throw new Error(`Der Proxy Manager antwortet nicht unter ${PROXY}.`); }
  };
  if (!marke || marke.bis < Date.now()) {
    const r = await senden('/tokens', 'POST', { identity: EMAIL, secret: KENNWORT });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.token) throw new Error('Der Proxy Manager nimmt die Anmeldung nicht an. Prüfe PROXY_EMAIL und PROXY_KENNWORT.');
    marke = { wort: j.token, bis: Date.now() + 3600000 };
  }
  const r = await senden(weg, methode, daten, { authorization: `Bearer ${marke.wort}` });
  if (r.status === 401 && erneut) { marke = null; return ruf(weg, methode, daten, false); }
  if (r.status === 404 && methode === 'DELETE') return null; // schon weg
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(r.status === 403 ? 'Dem Konto im Proxy Manager fehlen Rechte.' : `Der Proxy Manager meldet: ${j?.error?.message || r.status}`);
  return j;
}
const traegt = (e, host) => (e.domain_names || []).some((d) => d.toLowerCase() === host);
const hauptEintrag = async () => {
  const e = (await ruf('/nginx/proxy-hosts')).find((x) => traegt(x, hauptHost));
  if (!e) throw new Error(`Der Proxy Manager zeigt keinen Eintrag für ${hauptHost}. Das Konto braucht Sicht auf alle Einträge.`);
  return e;
};

// Leer heißt: Anmeldung und Rechte stimmen.
export const zugang = () => hauptEintrag().then(() => '', (e) => e.message);

// Leer heißt frei. Sonst steht da, warum es nicht geht.
export async function belegt(kennung) {
  const host = adresseFuer(kennung);
  await hauptEintrag(); // sieht das Konto nicht alles, wäre „frei“ nur geraten
  for (const art of ['proxy-hosts', 'redirection-hosts', 'dead-hosts']) if ((await ruf('/nginx/' + art)).some((e) => traegt(e, host))) return `${host} ist schon vergeben.`;
  const [dort, hier] = await Promise.all([ziele(host), ziele(hauptHost)]);
  if (!dort.length) return `${host} hat noch keinen DNS-Eintrag. Leg beim Anbieter von ${basis} einmal einen Eintrag für *.${basis} an, dann gehen alle Namen.`;
  if (!dort.some((z) => hier.includes(z))) return `${host} zeigt schon auf einen anderen Server.`;
  return '';
}

export async function einrichten(kennung) {
  const host = adresseFuer(kennung), vorbild = await hauptEintrag();
  const zert = vorbild.certificate_id ? await ruf('/nginx/certificates/' + vorbild.certificate_id).catch(() => null) : null;
  const fuerAlle = zert && traegt(zert, '*.' + basis);
  try {
    const e = await ruf('/nginx/proxy-hosts', 'POST', {
      domain_names: [host], forward_scheme: vorbild.forward_scheme, forward_host: vorbild.forward_host, forward_port: vorbild.forward_port,
      access_list_id: 0, certificate_id: fuerAlle ? zert.id : 'new', ssl_forced: true, http2_support: true, hsts_enabled: false, hsts_subdomains: false,
      block_exploits: true, caching_enabled: false, allow_websocket_upgrade: true, advanced_config: '', locations: [],
      meta: fuerAlle ? {} : { letsencrypt_agree: true, letsencrypt_email: EMAIL, dns_challenge: false },
    });
    return { host, eintrag: e.id };
  } catch (e) { // ohne Zertifikat bleibt sonst ein halber Eintrag stehen und der Name gälte als vergeben
    const rest = (await ruf('/nginx/proxy-hosts').catch(() => [])).find((x) => traegt(x, host) && x.domain_names.length === 1);
    if (rest) await ruf('/nginx/proxy-hosts/' + rest.id, 'DELETE').catch(() => {});
    throw e;
  }
}

// Nur den eigenen Eintrag, und nur wenn er noch genau diese Adresse trägt. Ein Zertifikat für alle bleibt.
export async function entfernen({ host, eintrag }) {
  const alle = await ruf('/nginx/proxy-hosts'), e = alle.find((x) => x.id === eintrag);
  if (!e || e.domain_names.length !== 1 || !traegt(e, host)) return;
  await ruf('/nginx/proxy-hosts/' + eintrag, 'DELETE');
  if (!e.certificate_id || alle.some((x) => x.id !== eintrag && x.certificate_id === e.certificate_id)) return;
  const zert = await ruf('/nginx/certificates/' + e.certificate_id).catch(() => null);
  if (zert?.domain_names?.length === 1 && traegt(zert, host)) await ruf('/nginx/certificates/' + zert.id, 'DELETE').catch((f) => console.warn('Zertifikat löschen:', f.message));
}
