// Avatars en pixel art 16 × 16 : couleur, yeux, bouche, chapeau
export const BODY = ['#ff8c1a', '#ff3d3d', '#7b2cf5', '#ffd23f', '#3ddc84', '#38c6f4', '#ff5fa2', '#f2c79b', '#8b4a2b', '#c9a6ff'];
const C = { k: '#2a0a5e', w: '#fff7ec', y: '#ffd23f', r: '#ff3d3d', o: '#ff8c1a', v: '#7b2cf5', p: '#ff5fa2', g: '#3ddc84', b: '#38c6f4', s: '#d9d4e6' };

const SHAPE = [
  '................',
  '................',
  '................',
  '.....######.....',
  '...##########...',
  '..############..',
  '..############..',
  '.##############.',
  '.##############.',
  '.##############.',
  '.##############.',
  '.##############.',
  '..############..',
  '..############..',
  '...##########...',
  '.....######.....',
];
// Yeux (3 × 3, l'œil droit est le miroir du gauche)
const EYES = [
  ['www', 'wkk', 'wkk'],
  ['...', '.k.', '.k.'],
  ['...', '.k.', 'k.k'],
  ['...', '...', 'kkk'],
  ['k..', '.kk', '.kk'],
  ['www', 'wkw', 'www'],
  ['.y.', 'yyy', '.y.'],
  ['kkk', 'kbk', 'kkk'],
];
// Bouches (4 × 2)
const MOUTHS = [
  ['k..k', '.kk.'],
  ['kkkk', 'kwwk'],
  ['....', 'kkkk'],
  ['.kk.', '.kk.'],
  ['kkkk', '.rr.'],
  ['.kk.', 'k..k'],
  ['...k', 'kkk.'],
  ['kkkk', 'wwww'],
];
// Chapeaux (grille 16 de large, à partir de la ligne 0)
const HATS = [
  [],
  ['................', '................', '....rrrrrrr.....', '...rrrrrrrrr....', '...rrrrrrrrrrrr.'],
  ['................', '...y..y..y..y...', '...yy.yy.yy.yy..', '...yyyyyyyyyy...', '...yyyyyyyyyy...'],
  ['.......pp.......', '.....vvvvvv.....', '....vvvvvvvv....', '...vwvwvwvwvw...', '...vvvvvvvvvv...'],
  ['................', '....kkkkkkkk....', '...k........k...', '..k..........k..', '..k..........k..', '..k..........k..', '..k..........k..', 'ooo..........ooo', 'ooo..........ooo', 'ooo..........ooo'],
  ['................', '..w..........w..', '..ww........ww..', '...ww......ww...', '................'],
  ['..........pp.pp.', '..........ppppp.', '...........ppp..', '..........ppppp.', '..........pp.pp.'],
  ['.......y........', '.......k........', '.......k........', '.......k........', '................'],
  ['.......y........', '......vov.......', '.....vovov......', '....ovovovo.....', '...vovovovov....'],
];
export const PARTS = { color: BODY.length, eyes: EYES.length, mouth: MOUTHS.length, hat: HATS.length };

export const randomAvatar = () => ({
  color: Math.floor(Math.random() * BODY.length),
  eyes: Math.floor(Math.random() * EYES.length),
  mouth: Math.floor(Math.random() * MOUTHS.length),
  hat: Math.floor(Math.random() * HATS.length),
});

const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(c * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

export function drawAvatar(canvas, av) {
  canvas.width = canvas.height = 16;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 16, 16);
  const body = BODY[av.color % BODY.length];
  const px = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); };
  const inside = (x, y) => SHAPE[y]?.[x] === '#';
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (!inside(x, y)) continue;
    const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
    px(x, y, edge ? C.k : y > 12 || x > 12 ? shade(body, 0.82) : body);
  }
  px(4, 5, '#ffffffaa'); px(5, 5, '#ffffffaa'); px(3, 6, '#ffffffaa');
  const E = EYES[av.eyes % EYES.length];
  E.forEach((row, j) => [...row].forEach((c, i) => {
    if (c === '.') return;
    px(4 + i, 7 + j, C[c]);
    px(11 - i, 7 + j, C[c]);
  }));
  if (av.eyes % EYES.length === 7) for (let x = 7; x <= 8; x++) px(x, 7, C.k);
  MOUTHS[av.mouth % MOUTHS.length].forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') px(6 + i, 11 + j, C[c]); }));
  HATS[av.hat % HATS.length].forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') px(x, y, C[c]); }));
}

// Petite balise <canvas> prête à afficher
export function avatarEl(av, size = 48, cls = 'av') {
  const c = document.createElement('canvas');
  c.className = cls;
  c.style.width = c.style.height = `${size}px`;
  drawAvatar(c, av);
  return c;
}
