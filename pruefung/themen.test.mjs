// Themes: Farben lesbar, Zeichnungen vollständig
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THEMEN, themaVon, themaCss, kopfbild, boden, girlande, fallend, figur, kachel } from '../oberflaeche/themen.js';

const hell = (h) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const kontrast = (a, b) => { const [x, y] = [hell(a), hell(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test('Jedes Thema ist auf Handy (hell und dunkel) und Beamer lesbar', () => {
  assert.equal(new Set(THEMEN.map((t) => t.id)).size, 15);
  for (const t of THEMEN) {
    const [h, d] = themaCss(t.id).split(':root.dunkel').map((b) => Object.fromEntries([...b.matchAll(/--([\w-]+):([^;}]+)/g)].map((m) => [m[1], m[2]])));
    const gut = (a, b, was, mindestens = 4.5) => assert.ok(kontrast(a, b) >= mindestens, `${t.id}: ${was} ${a} auf ${b} = ${kontrast(a, b).toFixed(2)}`);
    for (const [name, f] of [['hell', h], ['dunkel', { ...h, ...d }]]) {
      for (const n of ['tinte', 'leise', 'rottext', 'gruentext']) gut(f[n], f.flaeche, `${name} ${n}`);
      for (const n of ['kopf1', 'kopf2', 'kopf3', 'zart']) gut(f.tinte, f[n], `${name} Schrift auf ${n}`);
      gut(f.gruentext, f.rahmen, `${name} Rahmen`);
      for (const n of ['rot', 'gruen']) gut('#ffffff', f[n], `${name} Knopf ${n}`);
    }
    gut('#ffffff', t.kasten, 'Läuft gerade', t.id === 'feuerwerk' ? 3.9 : 4.5); // große Schrift, die Farbe gab es schon
    for (const n of ['nacht', 'foto', 'gleich']) gut('#ffffff', t[n], n);
    for (const f of [...t.f, t.leise]) { gut(f, t.nacht, 'Akzent', 4.5); gut(t.tinte, f, 'Podest'); }
    gut(t.f[0], t.gleich, 'Gleich läuft');
  }
});
test('Alle Zeichnungen sind vollständig, Unbekanntes fällt auf Feuerwerk zurück', () => {
  for (const t of THEMEN) {
    const alles = [1, 2].map((n) => kopfbild(t.id, n)).join('') + kachel(t) + girlande(t) + fallend(t) + [0, 1, 2].map((i) => figur(t, i, 100, 100, 50)).join('') + (t.unten ? boden(t) : '');
    assert.doesNotMatch(alles, /undefined|NaN|null/, t.id);
    assert.equal(alles.split('<g').length, alles.split('</g>').length, t.id);
  }
  assert.equal(themaVon('gibtsnicht').id, 'feuerwerk');
});
