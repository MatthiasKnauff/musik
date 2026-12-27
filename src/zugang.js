// Zugang einer Veranstaltung: E-Mail-Adresse als Benutzername und ein Passwort, gespeichert nur als Prüfwert.
import { randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const rechnen = promisify(scrypt), ZEICHEN = 'abcdefghjkmnpqrstuvwxyz23456789'; // ohne l, i, o, 0 und 1
const TAG = 86400000;
export const mailForm = (t) => String(t ?? '').trim().toLowerCase();

async function pruefwert(passwort) { const salz = randomBytes(16); return `${salz.toString('hex')}:${(await rechnen(passwort, salz, 32)).toString('hex')}`; }
async function passt(passwort, wert) { const [salz, h] = wert.split(':'); return timingSafeEqual(await rechnen(passwort, Buffer.from(salz, 'hex'), 32), Buffer.from(h, 'hex')); }

// Prüft die Eingaben und liefert den neuen Zugang. Bei einem vorhandenen bleibt gleich, was leer oder unverändert ist.
export async function zugangAus(d, bisher, klage) {
  const mail = mailForm(d.mail), passwort = String(d.passwort ?? '');
  if (!/^[^\s@<>,;:"()[\]\\]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(mail) || mail.length > 200) klage('Bitte eine gültige E-Mail-Adresse angeben.');
  if (mail !== bisher?.mail && mail !== mailForm(d.mail2)) klage('Die beiden E-Mail-Adressen sind nicht gleich.');
  if ((!bisher || passwort) && (passwort.length < 8 || passwort.length > 200)) klage('Das Passwort braucht mindestens 8 Zeichen.');
  return passwort ? { mail, wert: await pruefwert(passwort) } : { mail, wert: bisher.wert };
}

// Das zugeschickte Passwort gilt neben dem alten und ersetzt es erst bei der ersten Anmeldung. So sperrt niemand Fremdes jemanden aus.
export async function anmelden(z, mail, passwort) {
  const richtig = mailForm(mail) === z.mail, p = String(passwort ?? '').slice(0, 200);
  if (await passt(p, z.wert)) return richtig ? z : null;
  if (z.ersatz && z.ersatz.bis > Date.now() && await passt(p.trim(), z.ersatz.wert)) return richtig ? { mail: z.mail, wert: z.ersatz.wert } : null;
  return null;
}
// Mehrere Nutzer: Jeder hat seine Adresse und sein Passwort. Gerechnet wird auch bei fremder Adresse, sonst verriete die Antwortzeit, wer einen Zugang hat.
export const finden = (nutzer, mail) => nutzer.find((z) => z.mail === mailForm(mail));
export async function anmeldenBei(nutzer, mail, passwort) {
  const alt = finden(nutzer, mail) || nutzer[0], neu = alt && await anmelden(alt, mail, passwort);
  return neu ? { alt, neu } : null;
}
export async function neuesPasswort(z) {
  const passwort = Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => ZEICHEN[randomInt(ZEICHEN.length)]).join('')).join('-');
  return { passwort, zugang: { ...z, ersatz: { wert: await pruefwert(passwort), bis: Date.now() + TAG } } };
}
