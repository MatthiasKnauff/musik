// Verschickt neue Passwörter über einen vorhandenen Mailserver (SMTP). Port 465 ist von Anfang an verschlüsselt, sonst STARTTLS.
import { createTransport } from 'nodemailer';

const { MAIL_SERVER = '', MAIL_BENUTZER = '', MAIL_KENNWORT = '' } = process.env;
const PORT = Number(process.env.MAIL_PORT) || 587, ABSENDER = process.env.MAIL_ABSENDER || MAIL_BENUTZER;
export const eingerichtet = Boolean(MAIL_SERVER && ABSENDER && (!MAIL_BENUTZER || MAIL_KENNWORT));
const post = eingerichtet && createTransport({
  host: MAIL_SERVER, port: PORT, secure: PORT === 465, requireTLS: PORT !== 465 && Boolean(MAIL_BENUTZER), // das Kennwort nie unverschlüsselt
  auth: MAIL_BENUTZER ? { user: MAIL_BENUTZER, pass: MAIL_KENNWORT } : undefined, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
});

export const senden = (an, betreff, text) => post.sendMail({ from: ABSENDER, to: { name: '', address: an }, subject: betreff, text });

// Sagt der Admin-Seite, warum „Passwort vergessen“ nicht geht. Leer: alles gut.
export async function problem() {
  if (!eingerichtet) {
    const fehlt = [['MAIL_SERVER', MAIL_SERVER], ['MAIL_BENUTZER', MAIL_BENUTZER || ABSENDER], ['MAIL_KENNWORT', MAIL_KENNWORT || !MAIL_BENUTZER && ABSENDER]].filter(([, w]) => !w).map(([n]) => n);
    return `„Passwort vergessen“ geht noch nicht. In der Deploy-Automatik fehlt bei diesem Server: ${fehlt.join(', ')}.`;
  }
  try { await post.verify(); return ''; } catch (e) {
    console.warn('Mailserver:', e.message);
    return '„Passwort vergessen“ geht gerade nicht. ' + (e.code === 'EAUTH' ? 'Der Mailserver lehnt die Anmeldung ab. Bitte MAIL_BENUTZER und MAIL_KENNWORT prüfen.' : `Der Mailserver ${MAIL_SERVER} ist über Port ${PORT} nicht erreichbar.`);
  }
}
