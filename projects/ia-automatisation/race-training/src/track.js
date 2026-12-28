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

// Rayon de virage minimal : là où le trait tourne trop court (le bord intérieur se replierait sur lui-même
// et la voiture ne pourrait pas passer), on arrondit localement, sans toucher au reste du dessin.
export const R_MIN = HALF + 2.2;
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

// Boucles minuscules : un nœud trop petit pour qu'une route y tourne (moins que le rayon de braquage).
// On le coupe ; les boucles de taille normale restent et passent sur un pont.
function cutLoops(P) {
  const Lmax = Math.floor((2 * Math.PI * R_MIN) / STEP);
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
  c = smooth(c, 4);
  c = resample(c, STEP);
  c = resample(relax(cutLoops(c)), STEP);
  c = resample(relax(cutLoops(c)), STEP);
  const n = c.length;
  if (n < 30) return null;
  // directions et normales
  const dir = c.map((p, i) => { const q = c[(i + 1) % n], o = c[(i - 1 + n) % n], dx = q[0] - o[0], dz = q[1] - o[1], m = Math.hypot(dx, dz) || 1; return [dx / m, dz / m]; });
  const nor = dir.map(([dx, dz]) => [-dz, dx]);
  const left = c.map((p, i) => [p[0] + nor[i][0] * HALF, p[1] + nor[i][1] * HALF]);
  const right = c.map((p, i) => [p[0] - nor[i][0] * HALF, p[1] - nor[i][1] * HALF]);
  const length = n * STEP;
  // murs : segments des deux bords, rangés dans une grille
  const h = heights(c, n);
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
  return { center: c, dir, nor, left, right, walls, wallY, h, grid, CELL, key, n, length, curv, step: STEP };
}

// Croisements : quand le trait repasse sur lui-même, la portion tracée en second passe au-dessus, sur un pont.
export const BRIDGE = 2.8;
const RAMP = 12, FLAT = 2;
function heights(c, n) {
  const circ = (a, b) => { const d = Math.abs(a - b) % n; return Math.min(d, n - d); };
  const lim = (2 * HALF + 1.2) ** 2, gap = RAMP + FLAT + 3;
  // les paires de points où deux portions de route se chevauchent
  const pairs = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (circ(i, j) < gap) continue;
    if ((c[i][0] - c[j][0]) ** 2 + (c[i][1] - c[j][1]) ** 2 < lim) pairs.push([i, j]);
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

// Rayon d'un capteur : distance au mur le plus proche dans la direction (dx, dz), au plus maxD
export function castRay(T, x, z, dx, dz, maxD, y = 0) {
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
        if (Math.abs(T.wallY[k] - y) > 1.2) continue;   // mur d'un autre étage (pont ou dessous)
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
export const OBST_R = 0.95;
// Un clic sur la route : l'obstacle est posé sur un côté de la voie, pour qu'il reste toujours un passage.
// Interdit près de la ligne de départ (la grille des voitures).
export function snapObstacle(T, x, z, list = []) {
  let bi = -1, bd = Infinity;
  for (let i = 0; i < T.n; i++) { const p = T.center[i], d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
  if (bi < 0 || Math.sqrt(bd) > HALF + 0.5) return null;
  if (bi < 12 || bi > T.n - 22) return null;
  const p = T.center[bi], nr = T.nor[bi];
  let lat = (x - p[0]) * nr[0] + (z - p[1]) * nr[1];
  const sgn = lat < 0 ? -1 : 1;
  lat = sgn * Math.min(2.2, Math.max(1.6, Math.abs(lat)));
  const o = { x: p[0] + nr[0] * lat, z: p[1] + nr[1] * lat, r: OBST_R, idx: bi };
  // pas deux obstacles collés (le passage resterait bouché)
  for (const q of list) if (Math.abs(q.idx - bi) < 6) return null;
  return o;
}

// Circuit + obstacles : chaque obstacle devient un petit octogone de murs, à la hauteur de sa portion de route
export function withObstacles(T, obst) {
  const walls = T.walls.slice(), wallY = T.wallY.slice(), grid = new Map();
  for (const [k, v] of T.grid) grid.set(k, v.slice());
  for (const o of obst) {
    const pts = [];
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; pts.push([o.x + Math.cos(a) * o.r, o.z + Math.sin(a) * o.r]); }
    for (let k = 0; k < 8; k++) {
      const w = [pts[k], pts[(k + 1) % 8]], id = walls.length;
      walls.push(w); wallY.push(T.h[o.idx]);
      const gx = Math.floor(w[0][0] / T.CELL), gz = Math.floor(w[0][1] / T.CELL), kk = T.key(gx, gz);
      if (!grid.has(kk)) grid.set(kk, []);
      grid.get(kk).push(id);
    }
  }
  return { ...T, walls, wallY, grid, obst };
}
