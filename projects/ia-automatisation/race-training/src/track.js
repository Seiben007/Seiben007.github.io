// Du trait dessiné au circuit : lissage, rééchantillonnage régulier, fermeture de la boucle,
// bords de piste, et une grille pour trouver vite les murs proches (capteurs des voitures).

export const HALF = 3.4;     // demi-largeur de la piste
const STEP = 1.4;            // écart entre deux points de la ligne centrale

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Chaikin : arrondit les angles du trait sans le déformer (boucle fermée)
function chaikin(P, n = 2) {
  for (let k = 0; k < n; k++) {
    const Q = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      Q.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    }
    P = Q;
  }
  return P;
}

// Points régulièrement espacés le long d'une boucle fermée
function resample(P, step) {
  const out = [P[0].slice()];
  let left = step;
  for (let i = 0; i < P.length; i++) {
    let a = P[i];
    const b = P[(i + 1) % P.length];
    let seg = dist(a, b);
    while (seg >= left) {
      const k = left / seg;
      a = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      out.push(a); seg -= left; left = step;
    }
    left -= seg;
  }
  if (out.length > 2 && dist(out[out.length - 1], out[0]) < step * 0.5) out.pop();
  return out;
}

// Moyenne glissante : retire les tremblements de la main
function smooth(P, r = 3) {
  const n = P.length;
  return P.map((_, i) => {
    let x = 0, y = 0;
    for (let k = -r; k <= r; k++) { const q = P[(i + k + n) % n]; x += q[0]; y += q[1]; }
    return [x / (2 * r + 1), y / (2 * r + 1)];
  });
}

// Pics : seul un angle quasi nul (aller-retour du crayon sur place) est adouci. Les virages serrés
// restent tels que dessinés : la largeur de la route s'adapte (voir widths) et les voitures apprennent à ralentir.
export const R_MIN = 2;
function relax(P) {
  const n = P.length;
  for (let it = 0; it < 300; it++) {
    let moved = false;
    const Q = P.map((p) => p.slice());
    for (let i = 0; i < n; i++) {
      const a = P[(i - 2 + n) % n], b = P[i], c = P[(i + 2) % n];
      // rayon du cercle passant par a, b, c
      const ab = dist(a, b), bc = dist(b, c), ca = dist(c, a);
      const cross = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
      const R = cross < 1e-6 ? Infinity : (ab * bc * ca) / (2 * cross);
      if (R >= R_MIN) continue;
      moved = true;
      for (let k = -2; k <= 2; k++) {
        const j = (i + k + n) % n, w = k === 0 ? 0.5 : Math.abs(k) === 1 ? 0.3 : 0.12;
        const l = P[(j - 1 + n) % n], r = P[(j + 1) % n];
        Q[j][0] += ((l[0] + r[0]) / 2 - P[j][0]) * w; Q[j][1] += ((l[1] + r[1]) / 2 - P[j][1]) * w;
      }
    }
    P = Q;
    if (!moved) break;
  }
  return P;
}

// Boucles minuscules : un nœud plus petit que la route elle-même (pas la place d'y monter un pont).
// On le coupe ; toutes les autres boucles restent et passent sur un pont.
function cutLoops(P) {
  const Lmax = RAMP + FLAT + 2;
  for (let pass = 0; pass < 40; pass++) {
    const n = P.length;
    let cut = null;
    for (let i = 0; i < n && !cut; i++) {
      for (let L = 4; L <= Lmax; L++) if (dist(P[i], P[(i + L) % n]) < STEP * 1.1) { cut = [i, L]; break; }
    }
    if (!cut) return P;
    const [i, L] = cut, drop = new Set();
    for (let k = 1; k < L; k++) drop.add((i + k) % n);
    P = P.filter((_, k) => !drop.has(k));
    if (P.length < 30) return P;
  }
  return P;
}

// raw : points du trait [x, z]. Rend null si le trait est trop court pour faire un circuit.
export function buildTrack(raw) {
  const pts = [];
  for (const p of raw) if (!pts.length || dist(p, pts[pts.length - 1]) > 0.5) pts.push(p);
  let len = 0; for (let i = 1; i < pts.length; i++) len += dist(pts[i - 1], pts[i]);
  if (pts.length < 8 || len < 60) return null;
  let c = resample(chaikin(pts, 2), STEP / 2);
  c = smooth(c, 3);
  c = resample(c, STEP);
  c = resample(relax(cutLoops(c)), STEP);
  // deux portions du dessin trop proches pour y faire passer une voiture : on les écarte juste ce qu'il faut
  c = resample(separate(c), STEP);
  c = resample(relax(separate(c)), STEP);
  const n = c.length;
  if (n < 30) return null;
  // directions et normales
  const dir = c.map((p, i) => { const q = c[(i + 1) % n], o = c[(i - 1 + n) % n], dx = q[0] - o[0], dz = q[1] - o[1], m = Math.hypot(dx, dz) || 1; return [dx / m, dz / m]; });
  const nor = dir.map(([dx, dz]) => [-dz, dx]);
  const length = n * STEP;
  const h = heights(c, n);
  // largeur de chaque côté : pleine en général, réduite dans un virage très serré ou entre deux portions
  // voisines (elles partagent alors leur bord), pour que la route suive le dessin sans se replier
  const [wl, wr] = widths(c, nor, h, n);
  const left = c.map((p, i) => [p[0] + nor[i][0] * wl[i], p[1] + nor[i][1] * wl[i]]);
  const right = c.map((p, i) => [p[0] - nor[i][0] * wr[i], p[1] - nor[i][1] * wr[i]]);
  // murs : segments des deux bords, chacun à la hauteur de sa portion de route (pont ou sol)
  const walls = [], wallY = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; walls.push([left[i], left[j]], [right[i], right[j]]); const y = (h[i] + h[j]) / 2; wallY.push(y, y); }
  const CELL = 6, grid = new Map();
  const key = (gx, gz) => gx * 73856093 ^ gz * 19349663;
  walls.forEach((w, k) => {
    const x0 = Math.floor(Math.min(w[0][0], w[1][0]) / CELL), x1 = Math.floor(Math.max(w[0][0], w[1][0]) / CELL);
    const z0 = Math.floor(Math.min(w[0][1], w[1][1]) / CELL), z1 = Math.floor(Math.max(w[0][1], w[1][1]) / CELL);
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) { const kk = key(gx, gz); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push(k); }
  });
  // courbure : sert à placer les vibreurs dans les virages
  const curv = dir.map((d, i) => { const e = dir[(i + 3) % n]; return Math.abs(d[0] * e[1] - d[1] * e[0]); });
  return { center: c, dir, nor, left, right, wl, wr, walls, wallY, h, grid, CELL, key, n, length, curv, step: STEP };
}

// Croisements : quand le trait repasse sur lui-même, la portion tracée en second passe au-dessus, sur un pont.
export const BRIDGE = 2.8;
const RAMP = 12, FLAT = 2;
function heights(c, n) {
  const circ = (a, b) => { const d = Math.abs(a - b) % n; return Math.min(d, n - d); };
  const lim = (2 * HALF + 1.2) ** 2, gap = RAMP + FLAT + 3;
  // les paires de points où deux portions de route se chevauchent
  // (seulement autour d'un vrai croisement du trait : deux portions qui se longent sans se croiser
  // restent au sol, côte à côte)
  const X = crossings(c, n, gap);
  const near = (i, j) => X.some(([a, b]) => (circ(i, a) <= 10 && circ(j, b) <= 10) || (circ(i, b) <= 10 && circ(j, a) <= 10));
  const pairs = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (circ(i, j) < gap) continue;
    if ((c[i][0] - c[j][0]) ** 2 + (c[i][1] - c[j][1]) ** 2 < lim && near(i, j)) pairs.push([i, j]);
  }
  const build = (ups) => {
    const h = new Float32Array(n);
    if (!ups.length) return h;
    for (let k = 0; k < n; k++) {
      let d = Infinity; for (const j of ups) d = Math.min(d, circ(k, j));
      const t = d <= FLAT ? 1 : d >= FLAT + RAMP ? 0 : 1 - (d - FLAT) / RAMP;
      h[k] = BRIDGE * t * t * (3 - 2 * t);   // rampe douce (smoothstep)
    }
    return h;
  };
  const apart = (h, [i, j]) => Math.abs(h[i] - h[j]) > BRIDGE * 0.7;
  // on surélève, paire après paire, la portion tracée en second (sinon la première),
  // à condition de ne pas recréer un chevauchement déjà réglé
  let ups = [], h = build(ups);
  const done = [];
  for (const pr of pairs) {
    done.push(pr);
    if (apart(h, pr)) continue;
    for (const cand of [pr[1], pr[0]]) {
      const h2 = build([...ups, cand]);
      if (done.every((q) => apart(h2, q) || !apart(h, q))) { ups.push(cand); h = h2; break; }
    }
  }
  return h;
}

// Croisements du trait : paires de segments (a, b) qui se coupent, éloignées le long du circuit
function crossings(c, n, gap) {
  const circ = (a, b) => { const d = Math.abs(a - b) % n; return Math.min(d, n - d); };
  const X = [];
  for (let a = 0; a < n; a++) {
    const p = c[a], q = c[(a + 1) % n];
    for (let b = a + 2; b < n; b++) {
      if (circ(a, b) < gap) continue;
      const r = c[b], s = c[(b + 1) % n];
      if (Math.max(p[0], q[0]) < Math.min(r[0], s[0]) || Math.max(r[0], s[0]) < Math.min(p[0], q[0])) continue;
      if (Math.max(p[1], q[1]) < Math.min(r[1], s[1]) || Math.max(r[1], s[1]) < Math.min(p[1], q[1])) continue;
      const o = (u, v, w) => Math.sign((v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]));
      if (o(p, q, r) !== o(p, q, s) && o(r, s, p) !== o(r, s, q)) X.push([a, b]);
    }
  }
  return X;
}

// Portions trop proches (sans se croiser) : on les écarte jusqu'à SEP, le minimum pour qu'une voiture
// passe de chaque côté du bord partagé. Le reste du dessin ne bouge pas.
const SEP = 3.4;
function separate(P) {
  const n = P.length, gap = RAMP + FLAT + 3, LOC = 4;
  const circ = (a, b) => { const d = Math.abs(a - b) % n; return Math.min(d, n - d); };
  for (let it = 0; it < 60; it++) {
    const X = crossings(P, n, gap);
    const crossing = (i, j) => X.some(([a, b]) => (circ(i, a) <= 6 && circ(j, b) <= 6) || (circ(i, b) <= 6 && circ(j, a) <= 6));
    const D = P.map(() => [0, 0]);
    let moved = false;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (circ(i, j) < LOC) continue;
      const dx = P[j][0] - P[i][0], dz = P[j][1] - P[i][1], d2 = dx * dx + dz * dz;
      if (d2 >= SEP * SEP) continue;
      if (circ(i, j) >= gap && crossing(i, j)) continue;   // un vrai croisement : il passera sur un pont
      // dans un virage serré, les voisins proches le long du trait ne comptent pas comme une autre portion
      if (circ(i, j) < 9) { const arc = circ(i, j) * STEP; if (Math.sqrt(d2) > arc * 0.55) continue; }
      const d = Math.sqrt(d2) || 1e-3, push = (SEP - d) * 0.25;
      D[i][0] -= (dx / d) * push; D[i][1] -= (dz / d) * push; D[j][0] += (dx / d) * push; D[j][1] += (dz / d) * push;
      moved = true;
    }
    if (!moved) break;
    // on répartit la poussée sur les voisins, pour un écart en douceur
    P = P.map((p, i) => {
      let x = 0, z = 0, ws = 0;
      for (let k = -3; k <= 3; k++) { const w = 4 - Math.abs(k), q = D[(i + k + n) % n]; x += q[0] * w; z += q[1] * w; ws += w; }
      return [p[0] + x / ws * 2, p[1] + z / ws * 2];
    });
  }
  return P;
}

// Largeur de chaque côté de la ligne centrale : au plus HALF, et jamais plus loin que la frontière
// équidistante avec une autre portion de route au même niveau (le bord est alors partagé, la route
// ne se replie pas sur elle-même dans un virage serré).
function widths(c, nor, h, n) {
  const wl = new Float32Array(n).fill(HALF), wr = new Float32Array(n).fill(HALF);
  const circ = (a, b) => { const d = Math.abs(a - b) % n; return Math.min(d, n - d); };
  const lim = (2 * HALF) ** 2;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (circ(i, j) < 2 || Math.abs(h[i] - h[j]) > 1.2) continue;
      const vx = c[j][0] - c[i][0], vz = c[j][1] - c[i][1], v2 = vx * vx + vz * vz;
      if (v2 > lim) continue;
      const pn = vx * nor[i][0] + vz * nor[i][1];
      if (Math.abs(pn) < 1e-6) continue;
      const w = v2 / (2 * Math.abs(pn));
      if (pn > 0) wl[i] = Math.min(wl[i], w); else wr[i] = Math.min(wr[i], w);
    }
  }
  // léger lissage vers le bas : jamais plus large que le calcul, sans dents de scie
  const soft = (w) => { const m = w.map((_, i) => Math.min(w[i], w[(i + 1) % n], w[(i - 1 + n) % n])); return m.map((_, i) => Math.min(w[i], (m[(i - 1 + n) % n] + m[i] + m[(i + 1) % n]) / 3)); };
  return [soft(wl), soft(wr)];
}

// Rayon d'un capteur : distance au mur le plus proche dans la direction (dx, dz), au plus maxD
// idx : point du circuit où se trouve la voiture. Les bords de sa propre portion de route sont toujours vus ;
// ceux des autres portions seulement s'ils sont à son niveau (pas les murs d'un pont au-dessus, ni de la route en dessous).
export function castRay(T, x, z, dx, dz, maxD, y = 0, idx = -1) {
  let best = maxD;
  const seen = new Set();
  // on parcourt les cases de la grille le long du rayon
  const steps = Math.ceil(maxD / (T.CELL * 0.5));
  for (let s = 0; s <= steps; s++) {
    const t = Math.min(maxD, s * T.CELL * 0.5);
    if (t > best + T.CELL) break;
    const px = x + dx * t, pz = z + dz * t;
    const gx = Math.floor(px / T.CELL), gz = Math.floor(pz / T.CELL);
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const list = T.grid.get(T.key(gx + ox, gz + oz));
      if (!list) continue;
      for (const k of list) {
        if (seen.has(k)) continue;
        seen.add(k);
        if (k < 2 * T.n && idx >= 0) {
          const d = Math.abs((k >> 1) - idx) % T.n;
          if (Math.min(d, T.n - d) > 14 && Math.abs(T.wallY[k] - y) > 0.5) continue;   // mur d'un autre étage
        } else {
          if (Math.abs(T.wallY[k] - y) > 1.2) continue;
          const o = T.wallObst && T.wallObst[k - 2 * T.n];
          if (o && o.type === 'gate' && gateShut(o, T.clock) < 0.5) continue;   // barrière ouverte
        }
        const [a, b] = T.walls[k];
        // intersection rayon / segment
        const ex = b[0] - a[0], ez = b[1] - a[1];
        const den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-9) continue;
        const ax = a[0] - x, az = a[1] - z;
        const u = (ax * ez - az * ex) / den, v = (ax * dz - az * dx) / den;
        if (u > 0 && u < best && v >= 0 && v <= 1) best = u;
      }
    }
  }
  return best;
}

// Point de la ligne centrale le plus proche, en cherchant autour de l'index connu (rapide)
// span court : une voiture avance de moins d'un point par pas, et on ne doit pas « sauter » sur l'autre branche d'une boucle serrée
export function nearest(T, x, z, hint, span = 3) {
  let bi = hint, bd = Infinity;
  for (let k = -span; k <= span; k++) {
    const i = (hint + k + T.n) % T.n, p = T.center[i];
    const d = (p[0] - x) ** 2 + (p[1] - z) ** 2;
    if (d < bd) { bd = d; bi = i; }
  }
  return { i: bi, d: Math.sqrt(bd) };
}

// Un circuit d'exemple (bouton clavier / « au hasard ») : une boucle bosselée, toujours différente
export function randomLoop(W, H, seed = Math.random()) {
  const rnd = (() => { let s = Math.floor(seed * 1e9) || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const k = [2, 3 + Math.floor(rnd() * 2), 5 + Math.floor(rnd() * 3)];
  const ph = k.map(() => rnd() * Math.PI * 2), amp = [0.16 + rnd() * 0.1, 0.12 + rnd() * 0.08, 0.05 + rnd() * 0.04];
  const pts = [];
  for (let i = 0; i < 220; i++) {
    const a = (i / 220) * Math.PI * 2;
    let r = 1; k.forEach((kk, j) => { r += amp[j] * Math.sin(kk * a + ph[j]); });
    pts.push([Math.cos(a) * r * W * 0.36, Math.sin(a) * r * H * 0.33]);
  }
  return pts;
}

// ---------- obstacles ----------
// Trois sortes, chacune avec deux apparences :
//  - block  : pile de pneus ou caisse en bois, posée sur un côté de la voie ;
//  - gate   : barrière mobile en travers de la route, fermée puis ouverte en boucle
//             (portail au sol, pont-levis sur un pont) ;
//  - puddle : flaque d'eau ou d'huile, sur laquelle les voitures glissent.
// une flaque couvre toute la largeur de la route sur 2·PUDDLE_K + 1 points : impossible de l'éviter
export const OBST_R = 0.95, PUDDLE_R = 3.5, PUDDLE_K = 2;
export const GATE_P = 5, GATE_CLOSED = 2;   // période et durée fermée (s)
// fermeture d'une barrière à l'instant t : 0 ouverte, 1 fermée, avec une transition de 0,4 s
export function gateShut(o, t) {
  const u = ((t + o.phase) % GATE_P + GATE_P) % GATE_P, ramp = 0.4;
  if (u < ramp) return u / ramp;
  if (u < GATE_CLOSED) return 1;
  if (u < GATE_CLOSED + ramp) return 1 - (u - GATE_CLOSED) / ramp;
  return 0;
}
// Un clic sur la route : l'obstacle est posé là, ou refusé (null) s'il n'y a pas la place.
// Interdit près de la ligne de départ et trop près d'un autre obstacle.
// at : index de route déjà choisi (le clic vise le tablier d'un pont plutôt que la route du dessous)
export function snapObstacle(T, x, z, list = [], type = 'block', at = -1) {
  let bi = -1, bd = Infinity;
  if (at >= 0) { bi = at; bd = (T.center[at][0] - x) ** 2 + (T.center[at][1] - z) ** 2; }
  else for (let i = 0; i < T.n; i++) { const p = T.center[i], d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
  if (bi < 0 || Math.sqrt(bd) > HALF + 0.5) return null;
  if (bi < 12 || bi > T.n - 22) return null;
  for (const q of list) { const d = Math.abs(q.idx - bi); if (Math.min(d, T.n - d) < (q.type === 'block' && type === 'block' ? 6 : 9)) return null; }
  const p = T.center[bi], nr = T.nor[bi];
  let lat = (x - p[0]) * nr[0] + (z - p[1]) * nr[1];
  const sgn = lat < 0 ? -1 : 1;
  // route rétrécie (virage très serré, bord partagé) : pas la place d'y poser un obstacle
  for (let k = -2; k <= 2; k++) { const j = (bi + k + T.n) % T.n; if (Math.min(T.wl[j], T.wr[j]) < HALF - 0.3) return null; }
  if (type === 'gate') {
    // en travers de toute la route, sur une portion à plat (au sol ou en haut d'un pont, pas sur une rampe)
    const h = T.h[bi];
    if (h > 0.05 && h < BRIDGE - 0.05) return null;
    // sous un pont, le portail traverserait le tablier : refusé (le pont-levis, lui, se pose en haut)
    for (let j = 0; j < T.n; j++) {
      const d = Math.abs(j - bi); if (Math.min(d, T.n - d) < 20 || T.h[j] < h + 1) continue;
      if ((T.center[j][0] - p[0]) ** 2 + (T.center[j][1] - p[1]) ** 2 < (HALF + 3.5) ** 2) return { under: true };
    }
    return { type, idx: bi, x: p[0], z: p[1], r: 1.6, bridge: h > 1, phase: (bi * 0.61) % GATE_P };
  }
  if (type === 'puddle') {
    return { type, idx: bi, x: p[0], z: p[1], r: PUDDLE_R, oil: list.filter((q) => q.type === 'puddle').length % 2 === 1 };
  }
  lat = sgn * Math.min(2.2, Math.max(1.6, Math.abs(lat)));
  return { type: 'block', x: p[0] + nr[0] * lat, z: p[1] + nr[1] * lat, r: OBST_R, idx: bi, crate: list.filter((q) => q.type === 'block').length % 2 === 1 };
}

// Circuit + obstacles. Murs ajoutés après ceux des bords (index ≥ 2n) ; wallObst dit à quel obstacle
// appartient chacun, pour que les capteurs ne voient une barrière que lorsqu'elle est fermée.
export function withObstacles(T, obst) {
  const walls = T.walls.slice(), wallY = T.wallY.slice(), wallObst = [], grid = new Map();
  for (const [k, v] of T.grid) grid.set(k, v.slice());
  const addWall = (w, y, o) => {
    const id = walls.length; walls.push(w); wallY.push(y); wallObst.push(o);
    const x0 = Math.floor(Math.min(w[0][0], w[1][0]) / T.CELL), x1 = Math.floor(Math.max(w[0][0], w[1][0]) / T.CELL);
    const z0 = Math.floor(Math.min(w[0][1], w[1][1]) / T.CELL), z1 = Math.floor(Math.max(w[0][1], w[1][1]) / T.CELL);
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) { const kk = T.key(gx, gz); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push(id); }
  };
  for (const o of obst) {
    if (o.type === 'puddle') continue;
    if (o.type === 'gate') { addWall([T.left[o.idx], T.right[o.idx]], T.h[o.idx], o); continue; }
    const pts = [];
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; pts.push([o.x + Math.cos(a) * o.r, o.z + Math.sin(a) * o.r]); }
    for (let k = 0; k < 8; k++) addWall([pts[k], pts[(k + 1) % 8]], T.h[o.idx], o);
  }
  return { ...T, walls, wallY, wallObst, grid, obst, clock: 0 };
}
