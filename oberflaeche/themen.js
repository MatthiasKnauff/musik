// Themes für Handyseite und Beamer: Farben und kleine Zeichnungen. Der Server braucht die Liste auch, deshalb steht hier nichts, was einen Browser voraussetzt.
// Farben: nacht = Beamer und dunkle Handyseite, foto = Fotowand, f = drei helle Farben darauf, hell = die drei Köpfe der hellen Handyseite,
// knopf und zweit = Knöpfe, darauf steht weiße Schrift.
export function feuerwerk(x, y, r, farbe, n = 16, w = 9, klasse = 'rakete') {
  let d = '', p = '';
  for (let i = 0; i < n; i++) {
    const a = 2 * Math.PI * i / n, b = a + Math.PI / n, o = r * (i % 2 ? 0.74 : 1);
    d += `M${(x + r * .28 * Math.cos(a)).toFixed()} ${(y + r * .28 * Math.sin(a)).toFixed()}L${(x + o * Math.cos(a)).toFixed()} ${(y + o * Math.sin(a)).toFixed()}`;
    p += `<circle cx="${(x + r * 1.14 * Math.cos(b)).toFixed()}" cy="${(y + r * 1.14 * Math.sin(b)).toFixed()}" r="${(w * .7).toFixed()}"/>`;
  }
  return `<g class="${klasse}" style="animation-delay:-${(x % 7) / 2}s"><path d="${d}" fill="none" stroke="${farbe}" stroke-width="${w}" stroke-linecap="round"/><g fill="${farbe}">${p}</g></g>`;
}

const teile = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mischen = (a, b, n) => { const y = teile(b); return '#' + teile(a).map((v, i) => Math.round(v + (y[i] - v) * n).toString(16).padStart(2, '0')).join(''); };
const strich = (d, f, w = 6) => `<path d="${d}" fill="none" stroke="${f}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const flaeche = (d, f) => `<path d="${d}" fill="${f}"/>`;
const kreis = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
const rundum = (n, f) => Array.from({ length: n }, (_, i) => f(360 * i / n, i)).join('');

// ---- Zeichnungen, jede in einem Feld von -50 bis 50. a ist die Hauptfarbe, b die zweite, c ein Detail.
const HERZ = 'M0 38C-60 0-42-40-18-36C-6-34 0-24 0-18C0-24 6-34 18-36C42-40 60 0 0 38z', STERN = 'M0-46L13-15L46-14L20 7L29 40L0 21L-29 40L-20 7L-46-14L-13-15z';
const Z = {
  ballon: (a, b, c) => strich('M0 26C-8 36 8 40 0 50', b, 3) + `<ellipse cx="0" cy="-12" rx="29" ry="35" fill="${a}"/>` + flaeche('M-6 28L0 21L6 28z', a) + strich('M-15-22C-14-30-9-35-3-37', c, 5),
  geschenk: (a, b, c) => flaeche('M-34-6H34V42H-34z', a) + flaeche('M-40-20H40V-2H-40z', a) + flaeche('M-7-20H7V42H-7zM-40-4H40V0H-40z', b) + strich('M0-21C-10-46-34-40-24-26C-18-20-6-21 0-21C10-46 34-40 24-26C18-20 6-21 0-21', b, 6) + kreis(0, -21, 5, c),
  torte: (a, b, c) => flaeche('M-40 6H40V42H-40zM-26-20H26V6H-26z', a) + strich('M-40 14C-32 26-24 26-16 14C-8 26 0 26 8 14C16 26 24 26 32 14L40 18', c, 5) + strich('M-14-22V-34M0-22V-34M14-22V-34', b, 5) + kreis(-14, -41, 4, c) + kreis(0, -41, 4, c) + kreis(14, -41, 4, c),
  regenbogen: () => strich('M-42 26A42 42 0 0 1 42 26', '#f0604f', 10) + strich('M-31 26A31 31 0 0 1 31 26', '#ffcf3f', 10) + strich('M-20 26A20 20 0 0 1 20 26', '#58b7ee', 10) + `<g fill="#fff">${[-32, 32].map((x) => `<circle cx="${x - 9}" cy="28" r="10"/><circle cx="${x + 9}" cy="28" r="10"/><circle cx="${x}" cy="21" r="12"/>`).join('')}</g>`,
  eis: (a, b, c) => flaeche('M-20 4L0 48L20 4z', b) + strich('M-11 8L6 34M11 8L-6 34', c, 2.5) + kreis(-13, -8, 16, a) + kreis(13, -8, 16, c) + kreis(0, -26, 17, a) + kreis(4, -45, 5, b),
  kappe: (a, b, c) => flaeche('M-30 26C-34 0-50-4-46 12C-52-24-20-34-12-8C-10-34 10-34 12-8C20-34 52-24 46 12C50-4 34 0 30 26z', a) + flaeche('M-12-8C-10-34 10-34 12-8L9 26H-9z', b) + flaeche('M-34 24H34V36H-34z', c) + kreis(-46, 16, 6, c) + kreis(46, 16, 6, c) + kreis(0, -31, 6, c),
  schlange: (a, b, c) => strich('M-34-42C-2-34-44-18-20-8S-34 20-10 28S-16 46-8 48', a, 8) + strich('M10-46C40-34 0-22 26-10S8 14 34 24S24 42 34 46', b, 8) + kreis(-2, -20, 5, c) + kreis(4, 14, 5, c) + kreis(-38, 10, 5, c),
  maske: (a, b, c) => strich('M22-14C26-36 40-44 46-48M14-16C14-38 22-46 26-50M29-10C38-24 46-28 50-30', b, 6) + `<path fill-rule="evenodd" fill="${a}" d="M-48-14C-30-22-10-14 0-8C10-14 30-22 48-14C50 10 38 28 20 26C10 24 6 14 0 14C-6 14-10 24-20 26C-38 28-50 10-48-14zM-34 0C-28 14-14 12-9 4C-16-6-28-6-34 0zM34 0C28 14 14 12 9 4C16-6 28-6 34 0z"/>` + kreis(0, -2, 4.5, c),
  ringe: (a, b, c) => `<g fill="none" stroke-width="7"><circle cx="-14" cy="10" r="25" stroke="${a}"/><circle cx="15" cy="10" r="25" stroke="${b}"/></g>` + flaeche('M-14-15L-24-27L-19-34H-9L-4-27z', c),
  ring: (a, b, c) => `<circle cx="0" cy="18" r="26" fill="none" stroke="${a}" stroke-width="8"/>` + flaeche('M0-6L-22-30L-12-44H12L22-30z', c) + strich('M-22-30H22M-8-30L0-8L8-30', b, 2.5),
  herz: (a, b, c) => flaeche(HERZ, a) + strich('M-30-12C-30-20-25-25-19-25', c, 5),
  herzen: (a, b) => `<g transform="translate(-12 8) scale(.8)">${flaeche(HERZ, a)}</g><g transform="translate(27 -24) scale(.42)">${flaeche(HERZ, b)}</g>`,
  blume: (a, b, c) => rundum(6, (w) => `<ellipse cx="0" cy="-27" rx="13" ry="19" fill="${a}" transform="rotate(${w})"/>`) + kreis(0, 0, 13, b) + kreis(0, 0, 5, c),
  sekt: (a, b, c) => `<g transform="rotate(-12) translate(-14 0)">${flaeche('M-13-44H13C15-14 8 0 0 2C-8 0-15-14-13-44z', a)}${strich('M0 2V40M-12 42H12', b, 4)}${kreis(-3, -18, 3, c)}${kreis(4, -30, 3, c)}</g><g transform="rotate(12) translate(14 0)">${flaeche('M-13-44H13C15-14 8 0 0 2C-8 0-15-14-13-44z', a)}${strich('M0 2V40M-12 42H12', b, 4)}${kreis(3, -20, 3, c)}${kreis(-4, -32, 3, c)}</g>`,
  sonne: (a, b) => kreis(0, 0, 23, a) + rundum(10, (w) => `<path d="M0-32V-46" stroke="${b}" stroke-width="7" stroke-linecap="round" transform="rotate(${w})"/>`),
  palme: (a, b, c) => strich('M2 48C-4 24-2 6 6-12', '#c08a4e', 8) + flaeche('M6-12C-10-32-34-28-44-8C-28-16-10-16 6-12C-14-8-28 6-28 24C-18 8-4-4 6-12C2 6 12 20 26 24C22 8 16-4 6-12C20-14 36-8 46 6C46-16 28-32 6-12C14-28 6-42-10-46C-6-32 0-22 6-12z', '#4fbf7b') + kreis(1, -6, 5, c) + kreis(11, -6, 5, c),
  cocktail: (a, b, c) => strich('M8-14L24-48', c, 4) + flaeche('M-38-26H38L0 14z', a) + strich('M0 14V42M-18 44H18', b, 5) + kreis(-30, -28, 11, c),
  kuerbis: (a, b, c) => strich('M0-26C0-36 6-42 14-44', c, 8) + `<ellipse cx="-20" cy="6" rx="24" ry="30" fill="${a}"/><ellipse cx="20" cy="6" rx="24" ry="30" fill="${a}"/><ellipse cx="0" cy="6" rx="22" ry="33" fill="${a}"/>` + `<path fill="#1d1230" d="M-24-8L-12 6H-32zM24-8L32 6H12zM-28 14L-16 19L-8 14L0 20L8 14L16 19L28 14C20 34-20 34-28 14z"/>`,
  fledermaus: (a) => flaeche('M0-12L6-24L11-12C20-14 34-26 50-22C40-12 42 4 32 8C26 2 20 6 18 14C12 8 6 12 0 24C-6 12-12 8-18 14C-20 6-26 2-32 8C-42 4-40-12-50-22C-34-26-20-14-11-12L-6-24z', a),
  geist: (a) => flaeche('M-28 42V-12C-28-56 28-56 28-12V42L18 32L9 42L0 32L-9 42L-18 32z', a) + '<g fill="#1d1230"><ellipse cx="-10" cy="-12" rx="5" ry="8"/><ellipse cx="10" cy="-12" rx="5" ry="8"/><ellipse cx="0" cy="8" rx="6" ry="8"/></g>',
  kugel: (a, b, c) => strich('M0-50V-32', c, 3) + flaeche('M-8-34H8V-24H-8z', c) + kreis(0, 9, 34, a) + strich('M-31 8C-20 18-10-2 0 8S20 18 31 8', b, 6) + strich('M-19-6C-16-13-11-16-6-17', c, 4),
  flocke: (a) => rundum(6, (w) => `<path d="M0 0V-44M-11-36L0-26L11-36M-9-20L0-12L9-20" fill="none" stroke="${a}" stroke-width="5" stroke-linecap="round" transform="rotate(${w})"/>`),
  stern: (a) => flaeche(STERN, a),
  krug: (a, b, c) => `<path d="M24-8H38C46-8 46 26 38 26H24" fill="none" stroke="${c}" stroke-width="8"/>` + flaeche('M-28-18H26V44H-28z', '#f2ae32') + strich('M-14-2V32M-1-2V32M12-2V32', '#ffdc8f', 5) + `<g fill="#fff"><circle cx="-22" cy="-22" r="12"/><circle cx="-4" cy="-30" r="15"/><circle cx="16" cy="-24" r="13"/><path d="M-30-22H28V-12H-30z"/></g>`,
  breze: () => strich('M-22 34C-4 20 26-2 26-20C26-42 2-40 0-22C-2-40-26-42-26-20C-26-2 4 20 22 34', '#c98a4b', 11) + strich('M-22 34C-50 10-50-40-14-40M22 34C50 10 50-40 14-40', '#c98a4b', 11) + `<g fill="#fff"><circle cx="-38" cy="0" r="2.6"/><circle cx="38" cy="0" r="2.6"/><circle cx="-34" cy="-20" r="2.6"/><circle cx="34" cy="-20" r="2.6"/><circle cx="0" cy="17" r="2.6"/><circle cx="-24" cy="20" r="2.6"/><circle cx="24" cy="20" r="2.6"/></g>`,
  lebkuchen: () => flaeche(HERZ, '#a8642f') + `<g transform="scale(.74)">${strich(HERZ, '#fff', 5)}</g>` + `<g transform="scale(.26)">${flaeche(HERZ, '#ff8fa3')}</g>`,
  discokugel: (a, b, c) => strich('M0-50V-32', c, 3) + kreis(0, 6, 38, a) + `<g fill="none" stroke="${b}" stroke-width="2.6"><path d="M-36-6H36M-38 8H38M-33 23H33M-26-20H26"/><ellipse cx="0" cy="6" rx="13" ry="38"/><ellipse cx="0" cy="6" rx="27" ry="38"/></g>` + flaeche('M-20-20L-16-10L-6-6L-16-2L-20 8L-24-2L-34-6L-24-10z', c),
  note: (a) => `<g fill="${a}"><ellipse cx="-20" cy="28" rx="14" ry="11"/><ellipse cx="26" cy="20" rx="14" ry="11"/></g>` + strich('M-9 26V-30L37-38V18', a, 7) + strich('M-9-18L37-26', a, 7),
  kassette: (a, b, c) => `<rect x="-46" y="-30" width="92" height="60" rx="8" fill="${a}"/><rect x="-36" y="-21" width="72" height="32" rx="4" fill="${c}"/><rect x="-26" y="-10" width="52" height="15" rx="7.5" fill="${b}"/>` + kreis(-17, -2.5, 5, '#fff') + kreis(17, -2.5, 5, '#fff') + flaeche('M-24 30L-18 17H18L24 30z', b),
  neonsonne: (a, b) => `<g fill="${a}"><path d="M-44 6A44 44 0 0 1 44 6z"/><path d="M-43 12H43L41 19H-41zM-38 25H38L34 31H-34zM-29 37H29L20 42H-20z"/></g>` + strich('M-48 6H48', b, 3),
  hut: (a, b, c) => flaeche('M-26 0V20C-14 32 14 32 26 20V0L0 12z', b) + flaeche('M0-30L50-8L0 14L-50-8z', a) + strich('M0-8L38 0V24', c, 4) + kreis(38, 28, 6, c),
  urkunde: (a, b, c) => `<g transform="rotate(-18)"><rect x="-40" y="-14" width="80" height="28" rx="4" fill="${a}"/>${strich('M-40-10V10M40-10V10', c, 7)}${flaeche('M-7-15H7V15H-7z', b)}${flaeche('M-6 14L-14 40L-2 32L6 42L8 14z', b)}</g>`,
};

// ---- Unten: ein Streifen, 480 breit, wiederholt sich. Er wächst von der Unterkante (y = 0) nach oben. a ist der Boden, b sind Lichter und Details.
const punkte = (liste, f, r = 5) => liste.map(([x, y]) => kreis(x, y, r, f)).join('');
const HUEGEL = 'M0 0V-34C80-74 160-74 240-40C320-6 400-10 480-34V0z';
const UNTEN = {
  geschenke: (a, b) => flaeche('M0 0V-18H480V0zM24-18V-64H84V-18zM96-18V-46H164V-18zM206-18V-82H262V-18zM300-18V-52H372V-18zM396-18V-70H446V-18z', a) + flaeche('M50-64H58V-18H50zM126-46H134V-18H126zM230-82H238V-18H230zM332-52H340V-18H332zM417-70H425V-18H417z', b) + strich('M54-66C44-82 32-72 54-66C64-82 76-72 54-66M130-48C120-64 108-54 130-48C140-64 152-54 130-48M234-84C224-100 212-90 234-84C244-100 256-90 234-84M336-54C326-70 314-60 336-54C346-70 358-60 336-54M421-72C411-88 399-78 421-72C431-88 443-78 421-72', b, 5),
  huegel: (a, b) => flaeche(HUEGEL, a) + [[40, -52], [120, -66], [200, -56], [300, -18], [390, -14], [450, -24]].map(([x, y]) => strich(`M${x} ${y}v-20`, a, 4) + `<g transform="translate(${x} ${y - 24}) scale(.24)">${Z.blume(b, a, a)}</g>`).join(''),
  bausteine: (a, b) => flaeche('M0 0V-30H70V-60H130V-30H190V-46H270V-80H330V-46H360V-22H480V0z', a) + flaeche('M80-60V-68H94V-60zM106-60V-68H120V-60zM280-80V-88H294V-80zM306-80V-88H320V-80zM10-30V-38H24V-30zM42-30V-38H56V-30zM380-22V-30H394V-22zM420-22V-30H434V-22z', a) + punkte([[100, -30], [300, -52], [36, -14], [230, -26], [150, -14], [420, -10]], b, 6),
  menge: (a, b) => flaeche('M0 0V-16H480V0z', a) + [[38, 20], [118, 32], [198, 18], [278, 30], [358, 22], [438, 34]].map(([x, h], i) => kreis(x, -h - 24, 14, a) + flaeche(`M${x - 24} 0C${x - 24} ${-h - 12} ${x + 24} ${-h - 12} ${x + 24} 0z`, a)
    + strich(`M${x - 20} ${-h + 6}L${x - 32} ${-h - 32}M${x + 20} ${-h + 6}L${x + 32} ${-h - 32}`, a, 7) + (i % 2 ? flaeche(`M${x - 11} ${-h - 34}L${x} ${-h - 62}L${x + 11} ${-h - 34}z`, b) : flaeche(`M${x - 13} ${-h - 32}L${x - 17} ${-h - 54}L${x - 6} ${-h - 44}L${x} ${-h - 58}L${x + 6} ${-h - 44}L${x + 17} ${-h - 54}L${x + 13} ${-h - 32}z`, b))).join(''),
  saal: (a, b) => flaeche('M0 0V-14H480V0z', a) + [0, 120, 240, 360].map((x) => `<path fill="${a}" fill-rule="evenodd" d="M${x} 0V-84H${x + 120}V0zM${x + 18} 0V-34C${x + 18}-80 ${x + 102}-80 ${x + 102}-34V0z"/>` + strich(`M${x + 60}-68V-46M${x + 44}-34C${x + 44}-48 ${x + 76}-48 ${x + 76}-34`, a, 4) + punkte([[x + 44, -38], [x + 60, -50], [x + 76, -38]], b, 4)).join(''),
  ranken: (a, b) => strich('M0-14C60-54 120-54 180-22S330 8 390-24S460-26 480-14', a, 6) + flaeche('M0 0V-10H480V0z', a) + [[36, -36], [104, -50], [168, -30], [250, -8], [330, -4], [410, -32]].map(([x, y], i) => `<g transform="translate(${x} ${y - 6}) scale(${i % 2 ? .3 : .42})">${Z.blume(b, a, b)}</g><ellipse cx="${x + 32}" cy="${y - 2}" rx="15" ry="7" fill="${a}" transform="rotate(-28 ${x + 32} ${y - 2})"/>`).join(''),
  wellen: (a, b, c) => flaeche('M0 0V-44C40-64 80-64 120-44S200-24 240-44S320-64 360-44S440-24 480-44V0z', c) + flaeche('M0 0V-22C40-34 80-34 120-22S200-10 240-22S320-34 360-22S440-10 480-22V0z', a) + punkte([[60, -10], [190, -6], [300, -14], [430, -6]], b, 4),
  friedhof: (a, b) => flaeche('M0 0V-22C120-38 240-10 480-22V0zM40-24V-66C40-86 80-86 80-66V-24zM150-20V-54H142V-66H150V-78H162V-66H170V-54H162V-20zM330-16V-58C330-78 374-78 374-58V-16z', a) + strich('M230-18V-70M230-46L204-72M230-54L258-84M216-60V-78M246-70L262-66', a, 7) + `<g transform="translate(430 -34) scale(.4)">${Z.kuerbis(b, a, a)}</g><g transform="translate(112 -40) scale(.3)">${Z.kuerbis(b, a, a)}</g>`,
  tannen: (a, b) => [[40, 88], [104, 62], [170, 96], [236, 56], [300, 80], [362, 100], [430, 66]].map(([x, h]) => flaeche(`M${x} ${-h}L${x + h * .22} ${-h * .66}H${x + h * .13}L${x + h * .34} ${-h * .32}H${x + h * .2}L${x + h * .46} 0H${x - h * .46}L${x - h * .2} ${-h * .32}H${x - h * .34}L${x - h * .13} ${-h * .66}H${x - h * .22}z`, a) + punkte([[x, -h * .74], [x - h * .1, -h * .42], [x + h * .14, -h * .2]], b, 3)).join('') + flaeche('M0 0V-10C120-22 240-2 480-10V0z', '#ffffff'),
  zelte: (a, b) => flaeche('M0 0V-14H480V0zM20-14V-44L90-86L160-44V-14zM190-14V-36L240-66L290-36V-14zM320-14V-48L390-94L460-48V-14z', a) + strich('M90-86V-102M240-66V-80M390-94V-110', a, 4) + flaeche('M90-102L108-96L90-90zM240-80L256-75L240-70zM390-110L408-104L390-98z', b) + flaeche('M80-14V-40H100V-14zM232-14V-32H248V-14zM380-14V-42H400V-14z', b),
  regler: (a, b) => flaeche('M0 0V-8H480V0z', a) + [38, 62, 84, 56, 30, 70, 92, 48, 34, 58, 80, 44].map((h, i) => `<rect x="${i * 40 + 5}" y="${-h}" width="30" height="${h}" rx="4" fill="${a}"/><rect x="${i * 40 + 5}" y="${-h - 9}" width="30" height="5" rx="2.5" fill="${b}"/>`).join(''),
  gitter: (a, b) => flaeche('M0 0V-26L70-80L110-50L170-96L240-40L290-70L350-34L410-84L480-26V0z', a) + strich('M0-26L70-80L110-50L170-96L240-40L290-70L350-34L410-84L480-26M0-4H480M0-16H480', b, 3),
  buecher: (a, b) => flaeche('M0 0V-10H480V0zM20-10V-28H120V-10zM30-28V-44H112V-28zM24-44V-62H116V-44zM170-10V-74H190V-10zM194-10V-60H216V-10zM220-10V-82H238V-10zM300-10V-26H410V-10zM312-26V-44H400V-26zM440-10V-66H460V-10z', a) + strich('M34-19H106M44-36H98M38-53H102M314-18H396M326-35H386M180-62V-50M229-70V-56M450-54V-42', b, 4),
};

// ---- Oben: ein Streifen, 240 breit, wiederholt sich. Höchstens 48 hoch, sonst berührt er auf dem Beamer die Überschrift.
const schnur = (f) => strich('M0 4C60 18 180 18 240 4', f, 3), haengt = [[24, 9], [72, 14], [120, 15], [168, 14], [216, 9]];
const kette = (zeichnung, gr = .3) => (f, faden) => schnur(faden) + haengt.map(([x, y], i) => `<g transform="translate(${x} ${y + 50 * gr}) scale(${gr})">${zeichnung(f[i % 3], f[(i + 1) % 3], f[(i + 2) % 3])}</g>`).join('');
const OBEN = {
  wimpel: (f, faden) => haengt.map(([x, y], i) => flaeche(`M${x - 19} ${y - 3}L${x + 19} ${y - 3}L${x} ${y + 30}z`, f[i % 3])).join('') + schnur(faden),
  lichter: (f, faden) => schnur(faden) + haengt.map(([x, y], i) => kreis(x, y + 12, 9, f[i % 3])).join(''),
  herzen: kette((a) => flaeche(HERZ, a)), sterne: kette((a) => flaeche(STERN, a)), blumen: kette(Z.blume, .32), kugeln: kette(Z.kugel, .32), fledermaeuse: kette((a) => Z.fledermaus(a), .36), noten: kette((a) => Z.note(a), .3),
  rauten: () => '<path fill="#fff" d="M0 0H240V34H0z"/>' + Array.from({ length: 8 }, (_, i) => flaeche(`M${i * 30 + 15} 0L${i * 30 + 30} 17L${i * 30 + 15} 34L${i * 30} 17z`, '#4f8fe0')).join(''),
};

// ---- Was langsam über den Beamer fällt
const FALL = {
  konfetti: (a) => `<rect x="-16" y="-28" width="32" height="56" rx="6" fill="${a}"/>`, herz: (a) => flaeche(HERZ, a), stern: (a) => flaeche(STERN, a), flocke: Z.flocke, note: Z.note,
  blatt: (a) => flaeche('M0-42C34-20 30 22 0 42C-30 22-34-20 0-42z', a), blase: (a) => `<circle r="34" fill="none" stroke="${a}" stroke-width="8"/>`,
};

const roh = [
  { id: 'feuerwerk', name: 'Feuerwerk', nacht: '#3a0f33', foto: '#0f5b57', f: ['#ffd66b', '#ff8a7c', '#7fe0cf'], kasten: '#d8443a', hell: ['#ffb3a8', '#ffdf8c', '#a9e6da'], knopf: '#b92e25', zweit: '#0f6b64', // so sah die App schon immer aus
    fest: { tief: '#1d0719', leise: '#f3c9de', kreise: ['#4b1642', '#5e1d50'], gleich: '#6b2a5c', fotokreis: '#14716b', bodenhell: '#d8443a', boden: '#260920', tinte: '#2b0d26', grau: '#5a4353', linie: '#ecdfe7', zart: '#ffe3de', balken: ['#f0b92e', '#f0776a', '#3fb5a4', '#d3a9c3'], figur: '#c93a30', licht: '#ffe3a0' } },
  { id: 'geburtstag', name: 'Geburtstag', nacht: '#14275c', foto: '#1c4f86', f: ['#ffd45e', '#ff9cc0', '#7ad7f0'], kasten: '#c2336f', hell: ['#ffc2d9', '#ffe08a', '#b5e6f5'], knopf: '#c02763', zweit: '#1b5fa8', figuren: ['ballon', 'torte', 'geschenk'], unten: 'geschenke', oben: 'wimpel', fall: 'konfetti' },
  { id: 'kindergeburtstag', name: 'Kindergeburtstag', nacht: '#0b4a6b', foto: '#1d6b45', f: ['#ffe14d', '#ffa873', '#8be36b'], kasten: '#c43e10', hell: ['#a8dcf7', '#ffe57a', '#c3efa8'], knopf: '#c03c10', zweit: '#1a6f3c', figuren: ['regenbogen', 'ballon', 'eis'], unten: 'bausteine', oben: 'wimpel', fall: 'stern' },
  { id: 'karneval', name: 'Karneval', nacht: '#6b0f1a', foto: '#1b3f8b', f: ['#ffd23f', '#5fe08a', '#7cc8ff'], kasten: '#17643f', hell: ['#ffd86b', '#ffb5a6', '#b4e8c1'], knopf: '#b81d2c', zweit: '#17643f', figuren: ['kappe', 'schlange', 'maske'], unten: 'menge', oben: 'wimpel', fall: 'konfetti', fest: { licht: '#17643f' } },
  { id: 'maskenball', name: 'Maskenball', nacht: '#1b1426', foto: '#3a1d57', f: ['#e9c46a', '#c9a3ff', '#f2e6c9'], kasten: '#5b2a86', hell: ['#e3d3f5', '#f3e3b5', '#dcd3e6'], knopf: '#5b2a86', zweit: '#7a5a10', figuren: ['maske', 'sekt', 'stern'], unten: 'saal', oben: 'lichter', fall: 'stern' },
  { id: 'hochzeit', name: 'Hochzeit', nacht: '#2f4038', foto: '#5b3a44', f: ['#f3d9a4', '#f5bcc4', '#cfe3cf'], kasten: '#9a4d5b', hell: ['#f7dfdd', '#f4ead2', '#dfeade'], knopf: '#9a4d5b', zweit: '#4c6b55', figuren: ['ringe', 'blume', 'herzen'], unten: 'ranken', oben: 'blumen', fall: 'blatt', fest: { bodenhell: '#7d9a84', licht: '#d98b98', figur: '#b8863b', figur2: '#c46f7e' } },
  { id: 'verlobung', name: 'Verlobung', nacht: '#5c1336', foto: '#7c2440', f: ['#ffd0a8', '#ffa5bb', '#f7e6ec'], kasten: '#b8234e', hell: ['#ffc9d4', '#ffdfc9', '#f6d3e6'], knopf: '#b8234e', zweit: '#8a3b78', figuren: ['ring', 'herzen', 'sekt'], unten: 'ranken', oben: 'herzen', fall: 'herz', fest: { bodenhell: '#c8738c', licht: '#b8234e', figur: '#c08a2e' } },
  { id: 'sommerfest', name: 'Sommerfest', nacht: '#14532d', foto: '#0e6a78', f: ['#ffd84a', '#ffab7d', '#a5e65a'], kasten: '#b5470b', hell: ['#ffe58a', '#c6eea2', '#ffd0b0'], knopf: '#b0440a', zweit: '#25702f', figuren: ['sonne', 'blume', 'eis'], unten: 'huegel', oben: 'lichter', fall: 'blatt', fest: { bodenhell: '#4f9a48', licht: '#ffd84a', figur: '#f09a00', figur2: '#e0700c' } },
  { id: 'strandparty', name: 'Strandparty', nacht: '#07485a', foto: '#7d4a22', f: ['#ffcf5c', '#ff9f84', '#6fe0e0'], kasten: '#b93c33', hell: ['#a4e6ea', '#ffe2a3', '#ffcbb8'], knopf: '#b5392f', zweit: '#0b6b78', figuren: ['palme', 'sonne', 'cocktail'], unten: 'wellen', oben: 'lichter', fall: 'blase', fest: { bodenhell: '#e2b566', boden: '#b98a48' } },
  { id: 'halloween', name: 'Halloween', nacht: '#1d1230', foto: '#2c3a1a', f: ['#ff9a2e', '#b98cff', '#8fe05a'], kasten: '#b34700', hell: ['#ffc98a', '#dccbf7', '#d3edb8'], knopf: '#a84300', zweit: '#5c3a99', figuren: ['kuerbis', 'geist', 'fledermaus'], unten: 'friedhof', oben: 'fledermaeuse', fall: 'blatt', fest: { bodenhell: '#3b2560', licht: '#ff9a2e', figur: '#e06a00' } },
  { id: 'weihnachten', name: 'Weihnachten', nacht: '#0d3b2a', foto: '#7a1620', f: ['#ffd872', '#ff9a92', '#e8f4ee'], kasten: '#b3202c', hell: ['#cfe9d6', '#ffd9d2', '#e4eef7'], knopf: '#b3202c', zweit: '#1b6b45', figuren: ['kugel', 'stern', 'flocke'], unten: 'tannen', oben: 'kugeln', fall: 'flocke', fest: { bodenhell: '#1b6b45' } },
  { id: 'oktoberfest', name: 'Oktoberfest', nacht: '#123a7a', foto: '#6a3b14', f: ['#ffd98a', '#f4f8ff', '#9cc8ff'], kasten: '#8a4b12', hell: ['#bcdcff', '#ffe4ad', '#e6ecf5'], knopf: '#1c5bb0', zweit: '#8a4b12', figuren: ['krug', 'breze', 'lebkuchen'], unten: 'zelte', oben: 'rauten', fall: 'herz', fest: { figur: '#a8682a' } },
  { id: 'disco', name: 'Disco', nacht: '#131a2e', foto: '#46206b', f: ['#7ee8fa', '#f3b4fd', '#fde68a'], kasten: '#4338ca', hell: ['#d5dcf4', '#f3d2fa', '#c8f1f8'], knopf: '#4338ca', zweit: '#a01b88', figuren: ['discokugel', 'note', 'stern'], unten: 'regler', oben: 'noten', fall: 'note' },
  { id: 'achtziger', name: '80er-Party', nacht: '#2b0b5c', foto: '#0d4a66', f: ['#ff8fe0', '#36f1e0', '#ffb84d'], kasten: '#b81f69', hell: ['#ffc3e8', '#b8f3ec', '#ffddb0'], knopf: '#b01c68', zweit: '#4a35b0', figuren: ['neonsonne', 'kassette', 'note'], unten: 'gitter', oben: 'lichter', fall: 'stern' },
  { id: 'abschluss', name: 'Abschlussfeier', nacht: '#0f2f4f', foto: '#2e4a2f', f: ['#ffd166', '#f2f6fb', '#8fd0ff'], kasten: '#8c1c2b', hell: ['#cfe0f2', '#ffe6a8', '#e3e8d2'], knopf: '#1f4e86', zweit: '#8c1c2b', figuren: ['hut', 'urkunde', 'stern'], unten: 'buecher', oben: 'sterne', fall: 'konfetti' },
];
export const THEMEN = roh.map(({ fest, ...t }) => {
  const tief = fest?.tief || mischen(t.nacht, '#000000', 0.5);
  return { ...t, tief, leise: mischen('#ffffff', t.f[1], 0.45), kreise: [mischen(t.nacht, '#ffffff', 0.07), mischen(t.nacht, '#ffffff', 0.14)], gleich: mischen(t.nacht, '#ffffff', 0.12), fotokreis: mischen(t.foto, '#ffffff', 0.08),
    bodenhell: mischen(t.knopf, t.hell[0], 0.2), boden: mischen(tief, t.nacht, 0.25), tinte: mischen(tief, '#000000', 0.15), grau: mischen(tief, '#ffffff', 0.28), linie: mischen('#ffffff', tief, 0.13), zart: mischen('#ffffff', t.hell[0], 0.45),
    balken: [...t.f.map((f) => mischen(f, t.knopf, 0.22)), mischen('#ffffff', t.nacht, 0.35)], figur: t.knopf, ...fest };
});
export const themaVon = (id) => THEMEN.find((t) => t.id === id) || THEMEN[0];

// ---- Farben als CSS: gemeinsam für Handyseite und Beamer. „dunkel“ setzt hell.js, auf dem Beamer gibt es das nicht.
const block = (kopf, o) => `${kopf}{${Object.entries(o).map(([n, w]) => `--${n}:${w}`).join(';')}}`;
export function themaCss(id) {
  const t = themaVon(id), w = '#ffffff', hellText = mischen(w, t.nacht, 0.05);
  return block(':root', {
    tinte: t.tinte, leise: t.grau, linie: t.linie, flaeche: w, zart: t.zart, rot: t.knopf, gruen: t.zweit, rottext: t.knopf, gruentext: t.zweit, kasten: t.kasten, rahmen: mischen(w, t.zweit, 0.09),
    kopf1: t.hell[0], kopf2: t.hell[1], kopf3: t.hell[2], schein: 0.28, z1: t.figur, z2: t.figur2 || mischen(t.zweit, t.hell[0], 0.1), z3: w, boden: t.bodenhell, licht: t.licht || t.hell[1], wasser: mischen(t.zweit, w, 0.25),
    b1: t.balken[0], b2: t.balken[1], b3: t.balken[2], b4: t.balken[3],
    nacht: t.nacht, foto: t.foto, tief: t.tief, schatten: teile(t.tief).join(' '), matt: t.leise, gleich: t.gleich, f1: t.f[0],
  }) + block(':root.dunkel', {
    tinte: hellText, leise: mischen(w, t.nacht, 0.3), linie: mischen(t.tief, w, 0.18), flaeche: t.tief, zart: mischen(t.tief, t.knopf, 0.4), rottext: mischen(t.knopf, w, 0.55), gruentext: mischen(t.zweit, w, 0.6), rahmen: mischen(t.tief, t.zweit, 0.3),
    kopf1: t.nacht, kopf2: mischen(t.nacht, t.foto, 0.5), kopf3: t.foto, schein: 0.1, z1: t.f[0], z2: t.f[1], z3: t.f[2], boden: t.boden, licht: t.f[0], wasser: mischen(t.nacht, w, 0.2),
  });
}

// ---- Bilder
const farben = (t, i) => [0, 1, 2].map((k) => t.f[(i + k) % 3]);
export function figur(t, i, x, y, r, klasse = 'rakete') { // die i-te Zeichnung des Themes, um x, y
  if (!t.figuren) return feuerwerk(x, y, r, t.f[i % 3], 12, 7, klasse);
  return `<g class="${klasse}" style="animation-delay:-${(x % 7) / 2}s"><g transform="translate(${x} ${y}) scale(${r / 50})">${Z[t.figuren[i % 3]](...farben(t, i))}</g></g>`;
}
const reihe = (n, breit, stueck) => Array.from({ length: n }, (_, i) => `<g transform="translate(${i * breit} 0)">${stueck}</g>`).join('');
export const boden = (t) => `<g transform="translate(0 1080)">${reihe(4, 480, UNTEN[t.unten](t.boden, t.f[0], t.kreise[1]))}</g>`;
export const girlande = (t) => t.oben ? reihe(8, 240, OBEN[t.oben](t.f, t.leise)) : '';
export const fallend = (t, menge = 16) => t.fall ? Array.from({ length: menge }, (_, i) => { // fest verteilt, damit jedes Neuzeichnen gleich aussieht
  const gr = 20 + i * 7 % 4 * 8, dauer = 17 + i * 5 % 11;
  return `<svg class="faellt" aria-hidden="true" data-dauer="${dauer}" data-ab="${i * 37 % 100 / 100}" viewBox="-50 -50 100 100" width="${gr}" height="${gr}" style="left:${(i * 61 + 7) % 100}%;animation-duration:${dauer}s;--dreh:${i % 2 ? 340 : -290}deg">${FALL[t.fall](t.f[i % 3])}</svg>`;
}).join('') : '';

const FEUER = ['M322 40V18M322 84V106M300 62H278M344 62H366M306 46L291 31M338 46L353 31M306 78L291 93M338 78L353 93', 'M328 50V28M328 94V116M306 72H284M350 72H372M312 56L297 41M344 56L359 41M312 88L297 103M344 88L359 103'];
// Kopf der Handyseite: 1 = Wünschen (390 x 214), 2 = Rangliste (390 x 146). Die Farben kommen aus dem CSS, damit Hell und Dunkel ohne Neuzeichnen gehen.
export function kopfbild(id, nr) {
  const t = themaVon(id), a = ['var(--z1)', 'var(--z2)', 'var(--z3)'], schein = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" style="fill-opacity:var(--schein)"/>`;
  const zeichnung = (i, x, y, r) => t.figuren ? `<g transform="translate(${x} ${y}) scale(${r / 50})">${Z[t.figuren[i]](...a)}</g>` : strich(FEUER[i], a[0], 5);
  if (nr === 2) return schein(330, 50, 100) + zeichnung(1, 326, 72, 46);
  return schein(320, 60, 120) + zeichnung(0, 322, 68, 50) + (t.figuren ? `<g transform="translate(-264 214) scale(.55)">${reihe(4, 480, UNTEN[t.unten]('var(--boden)', 'var(--licht)', 'var(--wasser)'))}</g>`
    : '<path fill="var(--boden)" d="M-400 214V178H34V160H52V178H92L122 152L152 178H196V166H236V178H276L304 154L332 178H362V166H390V178H800V214z"/><path fill="var(--licht)" d="M118 176h9v13h-9zM206 180h9v13h-9zM222 180h9v13h-9zM300 176h9v13h-9zM10 190h9v13h-9zM60 192h9v13h-9z"/>');
}
// Kleines Bild zum Aussuchen: links wie der Beamer, rechts die Farbe der Handyseite
export function kachel(t) {
  return `<svg aria-hidden="true" viewBox="0 0 160 84" preserveAspectRatio="xMidYMid slice"><path fill="${t.nacht}" d="M0 0H160V84H0z"/><circle cx="112" cy="40" r="46" fill="${t.kreise[0]}"/>${t.unten ? `<g transform="translate(0 84) scale(.34)">${UNTEN[t.unten](t.boden, t.f[0], t.kreise[1])}</g>` : '<path fill="#260920" d="M0 84V70H14V62H24V70H46L58 60L70 70H92V64H106V70H128L138 61L150 70H160V84z"/>'}<g transform="scale(.42)">${t.oben ? reihe(2, 240, OBEN[t.oben](t.f, t.leise)) : ''}</g>${t.figuren ? `<g transform="translate(112 44) scale(.5)">${Z[t.figuren[0]](...t.f)}</g>` : feuerwerk(112, 36, 20, t.f[0], 12, 3, '')}<path fill="${t.hell[0]}" d="M14 26H56V38H14z"/><path fill="${t.kasten}" d="M14 42H46V50H14z"/></svg>`;
}
