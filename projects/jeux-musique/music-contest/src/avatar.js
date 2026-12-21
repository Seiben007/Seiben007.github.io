// Avatars DJ en pixel art 16 × 16 : peau, coiffure, couleur des cheveux, yeux, lunettes, bouche,
// casque (style et couleur). Chaque partie se change avec des flèches, comme dans The Master of the Shapes.
const K = '#1b1530';
export const SKIN = ['#f6d2b6', '#e8b48f', '#c98b5e', '#8d5a3b', '#5b3a26', '#3ddc84', '#b9a3f5', '#fde68a'];
export const HAIRC = ['#1a1a1a', '#5a3a22', '#d9a441', '#f4f4f1', '#7c3aed', '#22c55e', '#ef476f'];
export const PHONEC = ['#7c3aed', '#22c55e', '#141414', '#f4f4f1', '#ec4899', '#06b6d4'];

const FACE = [
  '................', '................', '................', '.....######.....',
  '....########....', '...##########...', '...##########...', '...##########...',
  '...##########...', '...##########...', '...##########...', '...##########...',
  '....########....', '.....######.....', '......####......', '...SSSSSSSSSS...',
];
// Coiffures : H = cheveux, C = couleur du casque (bonnet, casquette), w = blanc
const HAIR = [
  [],
  ['', '', '', '.....HHHHHH.....', '....HHHHHHHH....', '...HHH....HHH...', '...H........H...'],
  ['', '', '....CCCCCCCC....', '...CCCCCCCCCC...', '...CCCCCCCCCCCC.', '...C............'],
  ['', '.....CCCCCC.....', '....CCCCCCCC....', '...CCCCCCCCCC...', '...wwwwwwwwww...', '...CCCCCCCCCC...'],
  ['...HHHHHHHHHH...', '..HHHHHHHHHHHH..', '.HHHHHHHHHHHHHH.', '.HHHHHHHHHHHHHH.', '.HHHHHHHHHHHHHH.', '.HHH........HHH.', '.HH..........HH.'],
  ['.......HH.......', '.......HH.......', '......HHHH......', '.....HHHHHH.....', '....HHHHHHHH....'],
  ['', '', '', '.....HHHHHH.....', '....HHHHHHHH....', '...HHHHHHHHHH...', '...HH......HH...', '...H........H...', '...H........H...', '...H........H...', '...H........H...', '...H........H...', '..HH........HH..'],
  ['......HHHH......', '......HHHH......', '.......HH.......', '.....HHHHHH.....', '....HHHHHHHH....', '...HH......HH...'],
];
// Yeux (2 × 2), l'œil droit est le miroir du gauche
const EYES = [['kk', 'kk'], ['.k', '..'], ['..', 'kk'], ['wk', 'kk'], ['kk', '..']];
// Lunettes (sur toute la largeur, lignes 7 à 9) : G = verre coloré, N = néon
const GLASSES = [
  [],
  ['', '....kkkkkkkk....', '....kkk..kkk....'],
  ['....kkk..kkk....', '....kGkkkkGk....', '....kkk..kkk....'],
  ['', '...NNNNNNNNNN...', '...NNNNNNNNNN...'],
  ['', '....GGG..GGG....', '....GGG..GGG....'],
];
const MOUTHS = [['k..k', '.kk.'], ['....', 'kkkk'], ['kkkk', 'krrk'], ['...k', 'kkk.'], ['.kk.', '.kk.']];
// Casques : P = couleur du casque, k = contour
const PHONES = [
  ['', '.....PPPPPP.....', '...PP......PP...', '..P..........P..', '..P..........P..', '..P..........P..', '.kkk........kkk.', '.kPPk......kPPk.', '.kPPk......kPPk.', '.kPPk......kPPk.', '.kPPk......kPPk.', '.kkk........kkk.'],
  ['', '.....PPPPPP.....', '...PP......PP...', '..P..........P..', '..P..........P..', '..P..........P..', '.kkk........kkk.', '.kPPk......kPPk.', '.kPPk......kPPk.', '.kPPk......kPPk.', '.kPPk......kPPk.', '.kkkk.......kkk.', '...kkk..........', '.....kkP........'],
  ['', '', '', '', '', '', '', '', '', '', '', '', '', '..kkk......kkk..', '.kPPPPPPPPPPPPk.', '..kkk......kkk..'],
];
export const PARTS = { skin: SKIN.length, hair: HAIR.length, hairColor: HAIRC.length, eyes: EYES.length, glasses: GLASSES.length, mouth: MOUTHS.length, phones: PHONES.length, phonesColor: PHONEC.length };
export const PART_KEYS = Object.keys(PARTS);

export const randomAvatar = () => Object.fromEntries(PART_KEYS.map((k) => [k, Math.floor(Math.random() * PARTS[k])]));

const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16), f = (c) => Math.max(0, Math.min(255, Math.round(c * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

export function drawAvatar(canvas, av = {}) {
  canvas.width = canvas.height = 16;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 16, 16);
  const g = (k) => (av[k] | 0) % PARTS[k];
  const skin = SKIN[g('skin')], hair = HAIRC[g('hairColor')], ph = PHONEC[g('phonesColor')];
  const pal = { k: K, w: '#ffffff', r: '#ef476f', H: hair, C: ph, P: ph, G: '#7c3aed', N: '#3ddc84', S: shade(ph === '#141414' ? '#3a3a3a' : ph, 0.75) };
  const px = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); };
  const layer = (rows, x0 = 0, y0 = 0, mirror = false) => rows.forEach((row, j) => [...row].forEach((c, i) => {
    if (c === '.' || !pal[c]) return;
    px(x0 + i, y0 + j, pal[c]);
    if (mirror) px(15 - (x0 + i), y0 + j, pal[c]);
  }));
  const inFace = (x, y) => FACE[y]?.[x] === '#';
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = FACE[y][x];
    if (c === 'S') { px(x, y, pal.S); continue; }
    if (c !== '#') continue;
    const edge = !inFace(x - 1, y) || !inFace(x + 1, y) || !inFace(x, y - 1) || (!inFace(x, y + 1) && FACE[y + 1]?.[x] !== 'S');
    px(x, y, edge ? K : x > 10 || y > 11 ? shade(skin, 0.88) : skin);
  }
  layer(EYES[g('eyes')], 5, 8, true);
  layer(MOUTHS[g('mouth')], 6, 11);
  layer(GLASSES[g('glasses')], 0, 7);
  layer(HAIR[g('hair')]);
  layer(PHONES[g('phones')]);
}

export function avatarEl(av, size = 48, cls = 'av') {
  const c = document.createElement('canvas');
  c.className = cls;
  c.style.width = c.style.height = `${size}px`;
  drawAvatar(c, av);
  return c;
}
