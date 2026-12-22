// Avatars DJ en pixel art 32 × 32 sur fond blanc. Chaque partie se change avec des flèches,
// comme dans The Master of the Shapes : peau, coiffure, cheveux, sourcils, yeux, bouche, détails du visage,
// lunettes, casque (style et couleur), tenue (style et couleur).
// Le dessin se fait par calques : chaque calque est un masque de pixels, avec un contour sombre automatique.
const K = '#1b1530';
const SKIN = ['#fbe3cf', '#f6d2b6', '#e8b48f', '#d39a6a', '#b07547', '#8d5a3b', '#5b3a26', '#3ddc84', '#b9a3f5', '#9ad7f5'];
const HAIRC = ['#1a1a1a', '#5a3a22', '#a0522d', '#d9a441', '#f4f4f1', '#9ca3af', '#7c3aed', '#22c55e', '#ef476f', '#38bdf8'];
const PHONEC = ['#7c3aed', '#22c55e', '#141414', '#f4f4f1', '#ec4899', '#06b6d4', '#f97316', '#facc15', '#ef4444', '#a78bfa'];
const OUTFITC = ['#7c3aed', '#22c55e', '#141414', '#f4f4f1', '#ef476f', '#0ea5e9', '#f59e0b', '#64748b', '#14532d', '#4c1d95'];

const S = 32, CX = 15.5;
const ell = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
const inHead = (x, y) => ell(x, y, CX, 14.5, 8.4, 9.4);
const around = (x, y) => ell(x, y, CX, 14.5, 9.4, 10.4); // tête + 1 pixel (cheveux)
const mir = (x) => S - 1 - x;
const sym = (f) => (x, y) => f(x, y) || f(mir(x), y);
const circ = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
const rect = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
const any = (...fs) => (x, y) => fs.some((f) => f && f(x, y));

/* ---------- Coiffures : { back, front } (derrière / devant la tête), couleur H ou C ---------- */
const top = (yMax) => (x, y) => around(x, y) && y <= yMax;
const short = any(top(8), (x, y) => around(x, y) && y <= 12 && (x <= 8 || x >= 23));
const HAIR = [
  {},
  { front: short },
  { front: any(short, (x, y) => around(x, y) && y <= 11 && x <= 14 - (y - 9) * 2) },
  { front: any(short, (x, y) => y >= 1 && y <= 5 && x >= 8 && x <= 23 && Math.abs(((x - 8) % 4) - 1.5) <= (y - 1) * 0.45) },
  { front: any(top(6), (x, y) => Math.abs(x - CX) < 2 && y >= 0 && y <= 8) },
  { back: circ(CX, 11, 12), front: top(8) },
  { back: any((x, y) => ell(x, y, CX, 14, 10.5, 11.5) && y <= 14, rect(6, 13, 25, 26)), front: any(top(9), (x, y) => around(x, y) && y <= 11 && x >= 16 && x <= 23) },
  { front: any(short, circ(CX, 2.5, 3)) },
  { back: any(circ(6, 7, 3.6), circ(25, 7, 3.6)), front: short },
  { front: any(short, circ(10, 6, 2.6), circ(14, 4.5, 2.6), circ(18, 4.5, 2.6), circ(22, 6, 2.6)) },
  { front: any(top(11), (x, y) => around(x, y) && y <= 15 && (x <= 8 || x >= 23)) },
  { back: (x, y) => x >= 22 && x <= 26 && y >= 10 && y <= 25 - Math.max(0, x - 24) * 2, front: short },
  { front: any(top(9), rect(2, 9, 17, 10)), color: 'C' },
  { front: any(top(10), circ(CX, 2.5, 2.6)), color: 'C', band: [9, 10] },
  { front: any(top(8), (x, y) => y >= 9 && y <= 10 && x >= 3 && x <= 28), color: 'C' },
  { back: (x, y) => around(x, y) || (y >= 8 && y <= 25 && x >= 6 && x <= 25 && x % 2 === 0), front: top(8) },
];

/* ---------- Visage ---------- */
// Motifs de 3 × 3 placés à (10, 13) pour l'œil gauche ; l'œil droit est le miroir, sauf `r` donné.
const EYES = [
  { l: ['...', '.kk', '.kk'] },
  { l: ['...', '.wk', '.kk'] },
  { l: ['.k.', 'k.k', '...'] },
  { l: ['...', 'kkk', '...'] },
  { l: ['...', '.kk', '.kk'], r: ['...', 'kkk', '...'] },
  { l: ['kkk', 'kwk', 'kkk'] },
  { l: ['k..', '.kk', '.kk'] },
  { l: ['.y.', 'yyy', '.y.'] },
  { l: ['r.r', 'rrr', '.r.'] },
  { l: ['k.k', '.k.', 'k.k'] },
];
const BROWS = [[], ['.HHH'], ['HHHH', '.HHH'], ['..HH', 'HH..'], ['HH..', '..HH']];
const MOUTHS = [
  ['k....k', '.kkkk.', '......'], ['......', '.kkkk.', '......'], ['kkkkkk', 'krrrrk', '.kkkk.'],
  ['.....k', '.kkkk.', '......'], ['..kk..', '.k..k.', '..kk..'], ['kkkkkk', 'kwwwwk', '.kkkk.'],
  ['k....k', '.kkkk.', '..rr..'], ['......', '.kkkk.', 'k....k'], ['k.kk.k', '.k..k.', '......'],
  ['......', '..kk..', '..kk..'],
];

const pat = (rows, x0, y0, mirror) => (x, y) => {
  const r = rows[y - y0]; if (!r) return null;
  const c = r[x - x0]; if (c && c !== '.') return c;
  if (mirror) { const c2 = r[mir(x) - x0]; if (c2 && c2 !== '.') return c2; }
  return null;
};

export const PARTS = {
  skin: SKIN.length, hair: HAIR.length, hairColor: HAIRC.length, brows: BROWS.length, eyes: EYES.length,
  mouth: MOUTHS.length, face: 8, glasses: 9, phones: 8, phonesColor: PHONEC.length, outfit: 6, outfitColor: OUTFITC.length,
};
export const PART_KEYS = Object.keys(PARTS);

export const randomAvatar = () => Object.fromEntries(PART_KEYS.map((k) => {
  const n = PARTS[k];
  // Détails du visage et lunettes un peu plus rares, pour des avatars lisibles.
  if ((k === 'face' || k === 'glasses') && Math.random() < 0.45) return [k, 0];
  return [k, Math.floor(Math.random() * n)];
}));

const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16), f = (c) => Math.max(0, Math.min(255, Math.round(c * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

export function drawAvatar(canvas, av = {}) {
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  const g = (k) => (av[k] | 0) % PARTS[k];
  const skin = SKIN[g('skin')], hairC = HAIRC[g('hairColor')], ph = PHONEC[g('phonesColor')], fit = OUTFITC[g('outfitColor')];
  const pal = {
    k: K, w: '#ffffff', r: '#ef476f', y: '#facc15', p: '#f9a8d4', o: '#f97316', n: '#3ddc84', v: '#7c3aed', b: '#8b5a3c',
    H: hairC, h: shade(hairC, 0.78), C: ph, P: ph, Q: shade(ph === '#141414' ? '#444444' : ph, 0.72),
    F: fit, f: shade(fit === '#141414' ? '#444444' : fit, 0.8), s: skin, t: shade(skin, 0.86),
  };
  // Fond blanc quadrillé, comme les pistes de dessin du jeu : lignes fines tous les 4 pixels, une plus marquée au milieu.
  const px = Array.from({ length: S * S }, (_, i) => {
    const x = i % S, y = (i / S) | 0;
    if (x === 16 || y === 16) return '#dcd3ef';
    return x % 4 === 0 || y % 4 === 0 ? '#ece7f7' : '#ffffff';
  });

  // Calque : `mask(x, y)` renvoie true (couleur par défaut) ou une lettre de palette.
  const layer = (mask, color, outline = true) => {
    const hit = new Uint8Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const m = mask(x, y);
      if (!m) continue;
      hit[y * S + x] = 1;
      const c = typeof m === 'string' ? m : typeof color === 'function' ? color(x, y) : color;
      px[y * S + x] = pal[c] || c;
    }
    if (!outline) return;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (hit[y * S + x]) continue;
      if ((x > 0 && hit[y * S + x - 1]) || (x < S - 1 && hit[y * S + x + 1]) || (y > 0 && hit[(y - 1) * S + x]) || (y < S - 1 && hit[(y + 1) * S + x])) px[y * S + x] = K;
    }
  };

  const hair = HAIR[g('hair')];
  const hairCol = hair.color || 'H';
  const hairShade = (x, y) => (hairCol === 'C' ? ((x > 20 ? 'Q' : 'C')) : (x > 20 || y > 12 ? 'h' : 'H'));

  // 1. Cheveux de derrière
  if (hair.back) layer(hair.back, hairShade);

  // 2. Tenue et cou
  const outfit = g('outfit');
  const body = (x, y) => y >= 25 && Math.abs(x - CX) < (y === 25 ? 7 : y === 26 ? 9.5 : 11);
  layer(body, (x, y) => {
    const dx = Math.abs(x - CX);
    if (outfit === 4 && dx > 5.5) return 't'; // débardeur
    if (outfit === 4) return x > 18 ? 'f' : 'F';
    if (outfit === 3 && y % 2 === 0) return 'w'; // marinière
    if (outfit === 2 && dx < 2) return 'w'; // veste ouverte
    if (outfit === 2 && dx < 3.5) return 'f';
    if (outfit === 1 && (x === 13 || x === 18) && y >= 27 && y <= 30) return 'w'; // cordons de capuche
    if (outfit === 5 && ((x === 15 || x === 16) && y >= 27 && y <= 30 || (y === 28 && x >= 14 && x <= 17))) return 'y'; // éclair
    return x > 21 ? 'f' : 'F';
  });
  if (outfit === 1) layer((x, y) => y >= 24 && y <= 26 && Math.abs(x - CX) < 6.5 && Math.abs(x - CX) > 2.5, 'f'); // capuche
  layer(any(rect(13, 22, 18, 25), outfit === 0 ? rect(15, 26, 16, 26) : null), 't');

  // 3. Tête
  layer(inHead, (x, y) => (x >= 21 || y >= 21 ? 't' : 's'));

  // 4. Détails du visage
  const face = g('face');
  if (face === 1) layer(sym(rect(9, 18, 10, 18)), 'p', false);
  if (face === 2) layer(sym((x, y) => (x === 9 && y === 17) || (x === 11 && y === 17) || (x === 10 && y === 18)), 'b', false);
  if (face === 3) layer((x, y) => inHead(x, y) && y >= 18 && !(Math.abs(x - CX) < 3.5 && y >= 18 && y <= 21) && !(y < 21 && Math.abs(x - CX) < 5), 'H', false);
  if (face === 4) layer((x, y) => y === 18 && Math.abs(x - CX) < 3.5 || (y === 19 && (x === 12 || x === 19)), 'H', false);
  if (face === 5) layer((x, y) => y >= 22 && y <= 23 && Math.abs(x - CX) < 2, 'H', false);
  if (face === 6) layer((x, y) => (x === 21 && y >= 16 && y <= 19) || (y === 17 && x >= 20 && x <= 22) || (y === 18 && x >= 20 && x <= 22), 'y', false);
  if (face === 7) layer(sym((x, y) => x >= 8 && x <= 10 && (y === 17 || y === 19)), (x, y) => (y === 17 ? 'v' : 'n'), false);

  // 5. Yeux, sourcils, bouche
  const e = EYES[g('eyes')];
  layer(e.r ? any(pat(e.l, 10, 13), (x, y) => (x > CX ? pat(e.r, 10, 13)(mir(x), y) : null)) : pat(e.l, 10, 13, true), 'k', false);
  layer(pat(BROWS[g('brows')], 10, 11, true), 'h', false);
  layer(pat(MOUTHS[g('mouth')], 13, 19), 'k', false);

  // 6. Lunettes
  const gl = g('glasses');
  const bridge = (x, y) => y === 14 && x >= 14 && x <= 17;
  const lens = (x0, y0, x1, y1) => sym(rect(x0, y0, x1, y1));
  if (gl === 1) layer(any(sym((x, y) => { const d = (x - 11.5) ** 2 + (y - 14.5) ** 2; return d <= 7.3 && d >= 2.2; }), bridge), 'k', false);
  if (gl === 2) layer(any(sym((x, y) => rect(9, 13, 13, 16)(x, y) && !rect(10, 14, 12, 15)(x, y)), bridge), 'k', false);
  if (gl === 3) layer(any(lens(9, 13, 14, 15), bridge), (x, y) => (y === 13 && (x === 10 || x === 20) ? 'w' : 'k'), false);
  if (gl === 4) layer(any(lens(9, 13, 13, 16), bridge), (x, y) => (rect(10, 14, 12, 15)(x, y) || rect(19, 14, 21, 15)(x, y) ? 'v' : 'k'), false);
  if (gl === 5) layer(rect(8, 13, 23, 15), (x, y) => (y === 13 ? 'k' : 'n'), false);
  if (gl === 6) layer(any(sym((x, y) => ['r.r', 'rrr', 'rrr', '.r.'][y - 13]?.[x - 10] === 'r' || ['.r.r.', 'rrrrr', 'rrrrr', '.rrr.', '..r..'][y - 12]?.[x - 9] === 'r'), bridge), (x, y) => (bridge(x, y) ? 'k' : 'r'), false);
  if (gl === 7) layer(any(sym((x, y) => ['..y..', '.yyy.', 'yyyyy', '.y.y.'][y - 12]?.[x - 9] === 'y'), bridge), (x, y) => (bridge(x, y) ? 'k' : 'y'), false);
  if (gl === 8) layer(any((x, y) => { const d = (x - 19.5) ** 2 + (y - 14.5) ** 2; return d <= 7.3 && d >= 2.2; }, (x, y) => x === 22 && y >= 16 && y <= 24), 'y', false);

  // 7. Cheveux de devant (ou chapeau)
  if (hair.front) layer(hair.front, (x, y) => (hair.band && y >= hair.band[0] && y <= hair.band[1] ? (x % 2 ? 'w' : 'Q') : hairShade(x, y)));

  // 8. Casque
  const phones = g('phones');
  const band = (rx, ry, th) => (x, y) => y <= 11 && ell(x, y, CX, 14, rx, ry) && !ell(x, y, CX, 14, rx - th, ry - th);
  const cups = (x0, y0, x1, y1) => sym(rect(x0, y0, x1, y1));
  const cupColor = (pad) => (x, y) => (x === pad || mir(x) === pad ? 'Q' : 'P');
  if (phones === 0 || phones === 2 || phones === 5 || phones === 6) {
    layer(band(10.6, 11.2, 1.4), phones === 6 ? (x) => (x % 3 === 0 ? 'n' : 'P') : 'P');
    if (phones === 5) layer(sym((x, y) => y >= 1 && y <= 4 && x >= 8 && x <= 12 && Math.abs(x - 10) <= y - 1), (x, y) => (y >= 3 && Math.abs(x - 10) < y - 2 && mir(x) !== 10 ? 'p' : 'P'));
    layer(cups(5, 12, 8, 19), phones === 6 ? (x, y) => (y === 13 || y === 18 ? 'n' : cupColor(8)(x, y)) : cupColor(8));
    if (phones === 2) layer((x, y) => (y === 20 && x >= 6 && x <= 7) || (y === 21 && x >= 8 && x <= 10) || (y === 22 && x >= 11 && x <= 12), (x) => (x >= 11 ? 'P' : 'k'), false);
  } else if (phones === 1) {
    layer(band(11, 11.6, 2.2), 'P');
    layer(cups(4, 11, 8, 21), (x, y) => (y === 16 && (x === 6 || mir(x) === 6) ? 'w' : cupColor(8)(x, y)));
  } else if (phones === 3) {
    layer(any(cups(7, 24, 11, 27), rect(11, 27, 20, 27)), (x, y) => (y === 27 && x > 11 && x < 20 ? 'k' : cupColor(11)(x, y)));
  } else if (phones === 4) {
    layer(band(10.6, 11.2, 1.4), 'P');
    layer(any(rect(5, 5, 8, 10), rect(23, 12, 26, 19)), (x) => (x === 8 || x === 23 ? 'Q' : 'P'));
  } else if (phones === 7) {
    layer(band(10.2, 10.8, 1), 'k', false);
    layer(any(circ(6, 15.5, 3.2), circ(25, 15.5, 3.2)), 'o');
  }

  const img = ctx.createImageData(S, S);
  px.forEach((c, i) => {
    let r, gg, b;
    if (c[0] === '#') { const n = parseInt(c.slice(1), 16); r = n >> 16; gg = (n >> 8) & 255; b = n & 255; }
    else { [r, gg, b] = c.match(/\d+/g).map(Number); }
    img.data.set([r, gg, b, 255], i * 4);
  });
  ctx.putImageData(img, 0, 0);
}

export function avatarEl(av, size = 48, cls = 'av') {
  const c = document.createElement('canvas');
  c.className = cls;
  c.style.width = c.style.height = `${size}px`;
  drawAvatar(c, av);
  return c;
}

