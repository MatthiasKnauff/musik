export const $ = (s, von = document) => von.querySelector(s);
export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[z]);
export const WURZEL = location.pathname.replace(/\/(wand|dj|admin|kamera)?\/?$/, ''); // '' oder '/geburtstag'
export async function api(weg, daten) {
  const r = await fetch(WURZEL + '/api/' + weg, daten === undefined ? {} : daten instanceof Blob
    ? { method: 'POST', body: daten, headers: { 'content-type': 'image/jpeg' } }
    : { method: 'POST', body: JSON.stringify(daten), headers: { 'content-type': 'application/json' } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.fehler || 'Keine Verbindung.'), { status: r.status, daten: j });
  return j;
}
export const uhrzeit = (z) => new Date(z).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const FARBEN = ['#ffd66b', '#7fe0cf', '#ffb3a8', '#e3b7d3'];
export const cover = (s, i) => s.cover
  ? `<img class="cover" src="${esc(s.cover)}" alt="" loading="lazy">`
  : `<svg class="cover" aria-hidden="true" viewBox="0 0 48 48" style="background:${FARBEN[i % 4]}"><circle cx="24" cy="24" r="16" fill="#2b0d26"/><circle cx="24" cy="24" r="5" fill="#fff"/></svg>`;
export function feuerwerk(x, y, r, farbe, n = 16, w = 9, klasse = 'rakete') {
  let d = '', p = '';
  for (let i = 0; i < n; i++) {
    const a = 2 * Math.PI * i / n, b = a + Math.PI / n, o = r * (i % 2 ? 0.74 : 1);
    d += `M${(x + r * .28 * Math.cos(a)).toFixed()} ${(y + r * .28 * Math.sin(a)).toFixed()}L${(x + o * Math.cos(a)).toFixed()} ${(y + o * Math.sin(a)).toFixed()}`;
    p += `<circle cx="${(x + r * 1.14 * Math.cos(b)).toFixed()}" cy="${(y + r * 1.14 * Math.sin(b)).toFixed()}" r="${(w * .7).toFixed()}"/>`;
  }
  return `<g class="${klasse}" style="animation-delay:-${(x % 7) / 2}s"><path d="${d}" fill="none" stroke="${farbe}" stroke-width="${w}" stroke-linecap="round"/><g fill="${farbe}">${p}</g></g>`;
}
