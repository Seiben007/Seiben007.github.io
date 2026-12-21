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

// Imitation du dessin reçu : on garde l'essentiel, on décale un peu, on oublie ou on invente parfois.
export function imitate(prev, instruments, bars) {
  const src = prev?.strokes || [];
  if (!src.length) return compose(instruments, bars);
  const allowed = instruments.length ? instruments : ['melody'];
  const dy = rnd(-50, 50), strokes = [];
  for (const s of src) {
    if (Math.random() < 0.12) continue; // oublié
    const i = Math.random() < 0.1 ? pick(allowed) : s.i;
    const p = s.p.map((v, k) => clamp(k % 2 ? v + dy + rnd(-35, 35) : v + rnd(-12, 12)));
    strokes.push({ i, p });
  }
  if (Math.random() < 0.35) strokes.push(...compose(allowed, bars).strokes.slice(0, Math.round(rnd(1, 4)))); // ajout
  return { strokes: strokes.slice(0, 400) };
}
