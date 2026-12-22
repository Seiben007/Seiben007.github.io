// Bots : des joueurs simulés par l'écran, pour tester seul ou compléter une petite partie.
// Ils choisissent un morceau connu, le « redessinent » dans la gamme, puis imitent le dessin reçu
// au relais avec quelques erreurs, comme un vrai joueur au téléphone arabe.
import { randomAvatar } from './avatar.js';

// Morceaux connus : identifiant YouTube, tonalité (0 = Do … 11 = Si) et tempo.
export const BOT_SONGS = [
  { id: 'dQw4w9WgXcQ', title: 'Rick Astley – Never Gonna Give You Up', key: { root: 8, mode: 'major' }, bpm: 113 },
  { id: '9bZkp7q19f0', title: 'PSY – Gangnam Style', key: { root: 11, mode: 'minor' }, bpm: 132 },
  { id: 'kJQP7kiw5Fk', title: 'Luis Fonsi – Despacito', key: { root: 11, mode: 'minor' }, bpm: 89 },
  { id: 'JGwWNGJdvx8', title: 'Ed Sheeran – Shape of You', key: { root: 1, mode: 'minor' }, bpm: 96 },
  { id: 'OPf0YbXqDm0', title: 'Mark Ronson – Uptown Funk ft. Bruno Mars', key: { root: 2, mode: 'minor' }, bpm: 115 },
  { id: '4NRXx6U8ABQ', title: 'The Weeknd – Blinding Lights', key: { root: 5, mode: 'minor' }, bpm: 171 },
  { id: 'Zi_XLOBDo_Y', title: 'Michael Jackson – Billie Jean', key: { root: 6, mode: 'minor' }, bpm: 117 },
  { id: '5NV6Rdv1a3I', title: 'Daft Punk – Get Lucky', key: { root: 6, mode: 'minor' }, bpm: 116 },
  { id: 'ZbZSe6N_BXs', title: 'Pharrell Williams – Happy', key: { root: 5, mode: 'minor' }, bpm: 160 },
  { id: 'djV11Xbc914', title: 'a-ha – Take On Me', key: { root: 9, mode: 'major' }, bpm: 169 },
  { id: 'rYEDA3JcQqw', title: 'Adele – Rolling in the Deep', key: { root: 0, mode: 'minor' }, bpm: 105 },
  { id: 'DyDfgMOUjCI', title: 'Billie Eilish – bad guy', key: { root: 7, mode: 'minor' }, bpm: 135 },
  { id: 'TUVcZfQe-Kw', title: 'Dua Lipa – Levitating', key: { root: 11, mode: 'minor' }, bpm: 103 },
  { id: 'hTWKbfoikeg', title: 'Nirvana – Smells Like Teen Spirit', key: { root: 5, mode: 'minor' }, bpm: 117 },
  { id: 'fJ9rUzIMcZQ', title: 'Queen – Bohemian Rhapsody', key: { root: 10, mode: 'major' }, bpm: 72 },
  { id: 'FTQbiNvZqaY', title: 'Toto – Africa', key: { root: 9, mode: 'major' }, bpm: 93 },
];

const NAMES = ['Robo DJ', 'Beep Boop', 'DJ Circuit', 'MC Pixel', 'Synthia', 'Bit Crusher', 'Vinyle 3000', 'Autotune', 'Glitch', 'Modem', 'Funky Bot', 'Disco Volt', 'Lo-Fi Bot', 'Sample', 'Boucle', 'Wattson'];

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v) => Math.max(0, Math.min(1000, Math.round(v)));

export function newBot(taken) {
  const free = NAMES.filter((n) => !taken.has(n));
  const name = free.length ? pick(free) : `Bot ${Math.floor(rnd(10, 99))}`;
  return { pid: `bot-${Math.random().toString(36).slice(2, 9)}`, name, av: randomAvatar(), bot: true, online: true };
}

export function botSong(used) {
  const free = BOT_SONGS.filter((s) => !used.has(s.id));
  const s = pick(free.length ? free : BOT_SONGS);
  return { ...s, key: { ...s.key }, start: 30 };
}

// Un dessin « composé » : 2 à 4 instruments parmi ceux autorisés, avec des motifs qui se répètent.
export function compose(instruments, bars) {
  const allowed = instruments.length ? instruments : ['melody'];
  const chosen = [...allowed].sort(() => Math.random() - 0.5).slice(0, Math.max(1, Math.min(allowed.length, Math.round(rnd(2, 4)))));
  const W = 1000 / bars, strokes = [];
  const line = (i, x0, x1, y) => strokes.push({ i, p: [clamp(x0), clamp(y), clamp(x1), clamp(y)] });
  for (const i of chosen) {
    if (i === 'bass') {
      const motif = [rnd(780, 950), rnd(760, 950)];
      for (let b = 0; b < bars; b++) motif.forEach((y, k) => line(i, b * W + k * W / 2 + 4, b * W + (k + 0.8) * W / 2, y + (b % 2 ? -40 : 0)));
    } else if (i === 'melody' || i === 'pluck') {
      const n = i === 'pluck' ? 8 : Math.round(rnd(3, 6)), lo = i === 'pluck' ? 300 : 120, hi = i === 'pluck' ? 600 : 520;
      const motif = Array.from({ length: n }, () => ({ x: rnd(0, 0.9), y: rnd(lo, hi), w: rnd(0.06, 0.16) })).sort((a, b) => a.x - b.x);
      for (let b = 0; b < bars; b++) motif.forEach((m) => line(i, b * W + m.x * W, b * W + (m.x + m.w) * W, m.y + (b === bars - 1 ? rnd(-60, 60) : 0)));
    } else if (i === 'pad') {
      const ys = [rnd(480, 650), rnd(480, 650)];
      for (let b = 0; b < bars; b++) line(i, b * W + 6, (b + 1) * W - 6, ys[b % 2]);
    } else if (i === 'strings') {
      const p = [], a = rnd(60, 140), base = rnd(320, 520), f = rnd(1, 2.5);
      for (let x = 0; x <= 1000; x += 40) p.push(clamp(x), clamp(base + a * Math.sin((x / 1000) * Math.PI * 2 * f)));
      strokes.push({ i, p });
    } else if (i === 'drums') {
      for (let b = 0; b < bars; b++) {
        [0, 0.5].forEach((t) => strokes.push({ i, p: [clamp(b * W + t * W + 5), 930] }));
        [0.25, 0.75].forEach((t) => strokes.push({ i, p: [clamp(b * W + t * W + 5), 500] }));
        line(i, b * W + 5, (b + 1) * W - 10, 90);
      }
    }
  }
  return { strokes };
}

// Niveau d'un bot, de 1 (très nul) à 5 (très fort). Il ne change pas sa façon d'écouter ou d'imiter :
// il règle seulement la précision de sa main. Un bot très fort recopie presque parfaitement ce qu'il a
// entendu ; un bot très nul oublie la moitié des notes, se trompe de hauteur et joue à côté du temps.
export const LEVELS = 5;
const SKILL = {
  // oubli d'une note · fausse note (proba, écart max en lignes) · note décalée (proba, écart max en pas)
  // · instrument changé · notes ajoutées · partie entière oubliée · ampleur des erreurs d'imitation
  1: { forget: 0.5, wrong: 0.55, rows: 4, shiftP: 0.6, shift: 3, swap: 0.25, add: 0.8, dropPart: 0.4, imit: 2.6 },
  2: { forget: 0.3, wrong: 0.3, rows: 3, shiftP: 0.4, shift: 2, swap: 0.1, add: 0.5, dropPart: 0.15, imit: 1.8 },
  3: { forget: 0.15, wrong: 0.15, rows: 2, shiftP: 0.2, shift: 1, swap: 0.03, add: 0.25, dropPart: 0, imit: 1 },
  4: { forget: 0.05, wrong: 0.06, rows: 1, shiftP: 0.06, shift: 1, swap: 0, add: 0.08, dropPart: 0, imit: 0.4 },
  5: { forget: 0, wrong: 0.01, rows: 1, shiftP: 0, shift: 0, swap: 0, add: 0, dropPart: 0, imit: 0.08 },
};
export const skillOf = (level) => SKILL[Math.max(1, Math.min(LEVELS, level | 0 || 3))];

// Précision de la main sur un dessin relevé à l'écoute (premier tour).
// `rows` : nombre de lignes de la grille (pour qu'une fausse note tombe sur une vraie autre note).
export function withSkill(d, level, instruments, bars, rows) {
  const k = skillOf(level);
  if (!d?.strokes?.length) return d;
  const allowed = instruments.length ? instruments : ['melody'];
  const row = 1000 / Math.max(1, rows - 1), step = 1000 / (bars * 16);
  const parts = [...new Set(d.strokes.map((s) => s.i))];
  const dropped = new Set(parts.filter(() => parts.length > 1 && Math.random() < k.dropPart));
  const strokes = [];
  for (const s of d.strokes) {
    if (dropped.has(s.i) || Math.random() < k.forget) continue;
    const dy = s.i !== 'drums' && Math.random() < k.wrong ? (Math.random() < 0.5 ? -1 : 1) * row * Math.ceil(Math.random() * k.rows) : 0;
    const dx = Math.random() < k.shiftP ? (Math.random() < 0.5 ? -1 : 1) * Math.ceil(Math.random() * k.shift) * step : 0;
    const i = Math.random() < k.swap ? pick(allowed) : s.i;
    strokes.push({ i, p: s.p.map((v, j) => clamp(j % 2 ? v + dy : v + dx)) });
  }
  if (Math.random() < k.add) strokes.push(...compose(allowed, bars).strokes.slice(0, Math.round(rnd(1, 2 + 4 * k.add))));
  return { ...d, strokes: strokes.slice(0, 400) };
}

// Imitation du dessin reçu : on garde l'essentiel, on décale un peu, on oublie ou on invente parfois.
// Le niveau règle l'ampleur des erreurs (×0,08 pour un bot très fort, ×2,4 pour un bot très nul).
export function imitate(prev, instruments, bars, level = 3) {
  const src = prev?.strokes || [];
  if (!src.length) return compose(instruments, bars);
  const allowed = instruments.length ? instruments : ['melody'];
  const f = skillOf(level).imit;
  const dy = rnd(-50, 50) * f, strokes = [];
  for (const s of src) {
    if (Math.random() < Math.min(0.7, 0.12 * f)) continue; // oublié
    const i = Math.random() < Math.min(0.5, 0.1 * f) ? pick(allowed) : s.i;
    const p = s.p.map((v, k) => clamp(k % 2 ? v + dy + rnd(-35, 35) * f : v + rnd(-12, 12) * f));
    strokes.push({ i, p });
  }
  if (Math.random() < Math.min(0.9, 0.35 * f)) strokes.push(...compose(allowed, bars).strokes.slice(0, Math.round(rnd(1, 4 * Math.max(1, f))))); // ajout
  return { strokes: strokes.slice(0, 400) };
}
