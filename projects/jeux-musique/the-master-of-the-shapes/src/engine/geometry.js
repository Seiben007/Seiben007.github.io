// Géométrie des formes : polyèdres convexes aux arêtes arrondies, que l'on peut couper.
//
// Une forme = une liste de plans n·x ≤ d (les faces de la forme de base, puis une face par coupe).
// Le polyèdre est l'intersection de ces demi-espaces, calculée en rognant un grand cube plan
// par plan. Pour l'arrondir d'un rayon r, on recule chaque plan de r (polyèdre « rétréci ») puis
// on y ajoute une boule de rayon r : faces plates décalées + bandes cylindriques le long des
// arêtes + morceaux de sphère aux sommets. C'est exact, même quand l'arrondi fait disparaître
// une petite face, et une coupe n'est qu'un plan de plus.
// Chaque plan a sa carte de texture (sa « face »), stable d'une coupe à l'autre ; les faces
// voisines se « déplient » pour peindre d'un seul trait.

import * as THREE from 'three';

const M = 4; // subdivisions des arrondis (par demi-bande)
const SIDES = 32; // côtés du cylindre (ombrage lissé : on ne voit pas les facettes)
const HARD = Math.cos(THREE.MathUtils.degToRad(25)); // en dessous : vraie arête (zone de prise)

/* ---------- Formes de base (sommets, faces) ---------- */
const box = () => {
  const v = [];
  for (let i = 0; i < 8; i++) v.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]);
  return { v, f: [[1, 3, 7, 5], [0, 4, 6, 2], [2, 6, 7, 3], [0, 1, 5, 4], [4, 5, 7, 6], [0, 2, 3, 1]] };
};
const prism = () => {
  const t = [[0, 1.1], [-0.953, -0.55], [0.953, -0.55]];
  const v = [...t.map(([x, y]) => [x, y, 1]), ...t.map(([x, y]) => [x, y, -1])];
  return { v, f: [[0, 1, 2], [3, 5, 4], [0, 3, 4, 1], [1, 4, 5, 2], [2, 5, 3, 0]] };
};
const pyramid = () => {
  const b = -0.604, a = 1.296;
  const v = [[-1, b, -1], [1, b, -1], [1, b, 1], [-1, b, 1], [0, a, 0]];
  return { v, f: [[0, 1, 2, 3], [0, 4, 1], [1, 4, 2], [2, 4, 3], [3, 4, 0]] };
};
const octa = () => {
  const s = 1.25;
  const v = [[s, 0, 0], [-s, 0, 0], [0, s, 0], [0, -s, 0], [0, 0, s], [0, 0, -s]];
  const f = [];
  for (const x of [0, 1]) for (const y of [2, 3]) for (const z of [4, 5]) f.push([x, y, z]);
  return { v, f };
};
// Cylindre : 2 disques (faces 0 et 1) + SIDES côtés, lissés à l'affichage
const cyl = () => {
  const v = [];
  for (let i = 0; i < SIDES; i++) {
    const a = (i / SIDES) * Math.PI * 2, c = Math.cos(a) / Math.cos(Math.PI / SIDES), s = Math.sin(a) / Math.cos(Math.PI / SIDES);
    v.push([c, 1, s], [c, -1, s]);
  }
  const top = [], bot = [], f = [];
  for (let i = 0; i < SIDES; i++) { top.push(2 * i); bot.push(2 * i + 1); }
  f.push(top, bot);
  for (let i = 0; i < SIDES; i++) { const j = (i + 1) % SIDES; f.push([2 * i, 2 * j, 2 * j + 1, 2 * i + 1]); }
  return { v, f };
};

export const SHAPES = {
  cube: { kind: 'box', dims: [1, 1, 1] },
  pave: { kind: 'box', dims: [1.5, 0.75, 0.9] },
  plaque: { kind: 'box', dims: [1.3, 0.22, 1.3] },
  cylindre: { kind: 'cyl', dims: [0.95, 1, 0.95] },
  prisme: { kind: 'prism', dims: [1, 1, 1] },
  pyramide: { kind: 'pyramid', dims: [1, 1, 1] },
  diamant: { kind: 'octa', dims: [0.85, 1.15, 0.85] },
};
export const SHAPE_IDS = Object.keys(SHAPES);
const KIND_SRC = { box, prism, pyramid, octa, cyl };
export const MAX_CUTS = 16;

const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
function newell(pts) {
  const n = new THREE.Vector3();
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    n.x += (a.y - b.y) * (a.z + b.z);
    n.y += (a.z - b.z) * (a.x + b.x);
    n.z += (a.x - b.x) * (a.y + b.y);
  }
  return n.normalize();
}

/* ---------- Plans d'une forme ---------- */
const baseCache = {};
function baseUnit(kind) {
  if (baseCache[kind]) return baseCache[kind];
  const { v, f } = KIND_SRC[kind]();
  return (baseCache[kind] = { v: v.map(V3), f });
}
// Plans (n, d) dans l'espace de la forme (dimensions appliquées). Les coupes sont stockées dans
// l'espace « unité » (avant dimensions) : elles suivent donc les changements de largeur/hauteur.
export function planesOf(kind, dims, cuts = []) {
  const { v, f } = baseUnit(kind);
  const D = new THREE.Vector3(...dims);
  const P = v.map((p) => p.clone().multiply(D));
  const out = f.map((idx) => {
    const pts = idx.map((i) => P[i]);
    let n = newell(pts);
    const c = new THREE.Vector3(); pts.forEach((p) => c.add(p)); c.divideScalar(pts.length);
    if (n.dot(c) < 0) n.negate();
    return { n, d: n.dot(pts[0]) };
  });
  cuts.forEach((c) => {
    // n_u·x_u = d_u et x = D x_u  →  (n_u / D)·x = d_u
    const n = new THREE.Vector3(c[0] / dims[0], c[1] / dims[1], c[2] / dims[2]);
    const k = n.length();
    out.push({ n: n.divideScalar(k), d: c[3] / k, cut: true });
  });
  return out;
}

/* ---------- Intersection de demi-espaces ---------- */
const BIG = 50;
function bigBox() {
  const { v, f } = box();
  const P = v.map((p) => V3(p).multiplyScalar(BIG));
  return f.map((idx) => ({ id: -1, pts: idx.map((i) => P[i].clone()) }));
}
// Garde n·x ≤ d. Les nouvelles faces portent l'identifiant du plan.
function clip(faces, n, d, id) {
  const eps = 1e-9;
  const out = [], cut = [];
  for (const f of faces) {
    const pts = f.pts, res = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const da = n.dot(a) - d, db = n.dot(b) - d;
      if (da <= eps) res.push(a);
      if ((da < -eps && db > eps) || (da > eps && db < -eps)) {
        const p = a.clone().lerp(b, da / (da - db));
        res.push(p); cut.push(p);
      } else if (Math.abs(da) <= eps) cut.push(a);
    }
    if (res.length >= 3) out.push({ id: f.id, pts: res });
  }
  if (cut.length >= 3) {
    // Polygone de coupe : points triés par angle autour de leur centre
    const c = new THREE.Vector3(); cut.forEach((p) => c.add(p)); c.divideScalar(cut.length);
    const e1 = new THREE.Vector3(1, 0, 0); if (Math.abs(n.x) > 0.9) e1.set(0, 1, 0);
    e1.addScaledVector(n, -e1.dot(n)).normalize();
    const e2 = new THREE.Vector3().crossVectors(n, e1);
    const ang = (p) => { const q = p.clone().sub(c); return Math.atan2(q.dot(e2), q.dot(e1)); };
    cut.sort((a, b) => ang(a) - ang(b));
    const uniq = cut.filter((p, i) => p.distanceTo(cut[(i + 1) % cut.length]) > 1e-7);
    if (uniq.length >= 3) out.push({ id, pts: uniq });
  }
  return out;
}
// Polyèdre (intersection des plans reculés de `shift`) indexé : sommets fusionnés, faces orientées
export function polyhedron(planes, shift = 0) {
  let faces = bigBox();
  planes.forEach((pl, id) => { faces = clip(faces, pl.n, pl.d - shift, id); });
  faces = faces.filter((f) => f.id >= 0);
  // Fusion des sommets proches
  const V = [];
  const idOf = (p) => {
    for (let i = 0; i < V.length; i++) if (V[i].distanceToSquared(p) < 1e-12) return i;
    V.push(p.clone());
    return V.length - 1;
  };
  let F = faces.map((f) => {
    const idx = [];
    f.pts.forEach((p) => { const i = idOf(p); if (idx[idx.length - 1] !== i) idx.push(i); });
    if (idx.length > 1 && idx[0] === idx[idx.length - 1]) idx.pop();
    // Orientation vers l'extérieur (normale du plan)
    const nn = newell(idx.map((i) => V[i]));
    if (nn.dot(planes[f.id].n) < 0) idx.reverse();
    return { id: f.id, idx };
  }).filter((f) => f.idx.length >= 3);
  // Sommets posés au milieu d'une arête (moins de 3 faces) : retirés partout, pour une topologie propre
  const deg = new Array(V.length).fill(0);
  F.forEach((f) => f.idx.forEach((i) => deg[i]++));
  F = F.map((f) => ({ ...f, idx: f.idx.filter((i) => deg[i] >= 3) })).filter((f) => f.idx.length >= 3);
  // Arêtes et faces autour de chaque sommet
  const edgeMap = new Map();
  F.forEach((f, fi) => f.idx.forEach((a, k) => {
    const b = f.idx[(k + 1) % f.idx.length];
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    const e = edgeMap.get(key);
    if (e) e.g = fi; else edgeMap.set(key, { a, b, f: fi, g: -1 });
  }));
  const edges = [...edgeMap.values()].filter((e) => e.g >= 0);
  const vertFaces = V.map((_, vi) => {
    const around = F.map((f, fi) => (f.idx.includes(vi) ? fi : -1)).filter((x) => x >= 0);
    if (!around.length) return [];
    const ordered = [around[0]];
    while (ordered.length < around.length) {
      const cur = F[ordered[ordered.length - 1]].idx;
      const k = cur.indexOf(vi);
      const prev = cur[(k - 1 + cur.length) % cur.length];
      const next = around.find((fi) => !ordered.includes(fi) && F[fi].idx.includes(prev));
      if (next === undefined) break;
      ordered.push(next);
    }
    return ordered;
  });
  return { V, F, edges, vertFaces };
}

/* ---------- Infos d'une forme (non arrondie) ---------- */
export function shapeInfo(kind, dims, cuts = []) {
  const planes = planesOf(kind, dims, cuts);
  const poly = polyhedron(planes);
  const C = new THREE.Vector3(); poly.V.forEach((p) => C.add(p)); C.divideScalar(Math.max(1, poly.V.length));
  // Rayon d'arrondi maximal : distance du centre au plan le plus proche
  const rmax = Math.max(0.01, Math.min(...planes.map((p) => p.d - p.n.dot(C))) * 0.97);
  return { planes, poly, C, rmax, P: poly.V };
}
// Rayon d'arrondi à partir du réglage 0–100 (même loi que le cube du portfolio)
export const radiusFor = (round, rmax) => rmax * (0.02 + (round / 100) * 0.97) / 0.99;

// Volume d'un polyèdre indexé (pour savoir quel morceau d'une coupe est le plus petit)
export function volumeOf(poly) {
  if (!poly.V.length) return 0;
  const C = new THREE.Vector3(); poly.V.forEach((p) => C.add(p)); C.divideScalar(poly.V.length);
  let v = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  poly.F.forEach(({ idx }) => {
    for (let k = 1; k < idx.length - 1; k++) {
      a.copy(poly.V[idx[k]]).sub(poly.V[idx[0]]); b.copy(poly.V[idx[k + 1]]).sub(poly.V[idx[0]]);
      v += Math.abs(a.cross(b).dot(poly.V[idx[0]].clone().sub(C))) / 6;
    }
  });
  return v;
}

/* ---------- Cartes de texture (stables d'une coupe à l'autre) ---------- */
// La carte d'une face est calée sur son polygone « de naissance » : la forme de base pour les
// faces d'origine, la forme coupée jusqu'à elle pour une face de coupe.
function chartsFor(kind, dims, cuts, planes) {
  const B = planes.length - cuts.length;
  const ref = [];
  const basePoly = polyhedron(planes.slice(0, B));
  basePoly.F.forEach((f) => { ref[f.id] = f.idx.map((i) => basePoly.V[i]); });
  for (let k = 0; k < cuts.length; k++) {
    const p = polyhedron(planes.slice(0, B + k + 1));
    const f = p.F.find((x) => x.id === B + k);
    ref[B + k] = f ? f.idx.map((i) => p.V[i]) : null;
  }
  return planes.map((pl, id) => {
    const n = pl.n;
    let pts = ref[id];
    if (!pts || pts.length < 3) { // face jamais visible : carte minimale
      const o = n.clone().multiplyScalar(pl.d);
      const e1 = new THREE.Vector3(1, 0, 0); if (Math.abs(n.x) > 0.9) e1.set(0, 1, 0);
      pts = [o, o.clone().add(e1.addScaledVector(n, -e1.dot(n)).normalize().multiplyScalar(0.1)), o.clone().add(new THREE.Vector3().crossVectors(n, e1).multiplyScalar(0.1))];
    }
    const O = new THREE.Vector3(); pts.forEach((p) => O.add(p)); O.divideScalar(pts.length);
    // Repère calé sur le plus long côté (cartes bien orientées sur les faces étroites)
    let best = 0, bl = -1;
    pts.forEach((p, i) => { const l = p.distanceTo(pts[(i + 1) % pts.length]); if (l > bl) { bl = l; best = i; } });
    const e1 = pts[(best + 1) % pts.length].clone().sub(pts[best]); e1.addScaledVector(n, -e1.dot(n)).normalize();
    const e2 = new THREE.Vector3().crossVectors(n, e1);
    const uv = pts.map((p) => { const d = p.clone().sub(O); return [d.dot(e1), d.dot(e2)]; });
    let u0 = Math.min(...uv.map((p) => p[0])), u1 = Math.max(...uv.map((p) => p[0]));
    let v0 = Math.min(...uv.map((p) => p[1])), v1 = Math.max(...uv.map((p) => p[1]));
    const pu = Math.max((u1 - u0) * 0.04, 0.02), pv = Math.max((v1 - v0) * 0.04, 0.02);
    u0 -= pu; u1 += pu; v0 -= pv; v1 += pv;
    return { n, O, e1, e2, u0, u1, v0, v1, w: u1 - u0, h: v1 - v0 };
  });
}
// Taille des textures d'une face (rectangulaires : les côtés du cylindre sont étroits)
export function textureSizes(kind, dims, cuts, density) {
  const planes = planesOf(kind, dims, cuts);
  const p2 = (x) => Math.min(512, Math.max(16, 2 ** Math.ceil(Math.log2(Math.max(1, x)))));
  return chartsFor(kind, dims, cuts, planes).map((c) => [p2(c.w * density), p2(c.h * density)]);
}

/* ---------- Maillage arrondi ---------- */
export function buildShape(kind, dims, r, cuts = []) {
  const planes = planesOf(kind, dims, cuts);
  const normals = planes.map((p) => p.n);
  const S = polyhedron(planes, r);
  const charts = chartsFor(kind, dims, cuts, planes);
  const to2 = (fi, x) => { const c = charts[fi]; const d = x.clone().sub(c.O); return [d.dot(c.e1), d.dot(c.e2)]; };
  // Coordonnée de carte d'un point de la surface : base (sur le polyèdre rétréci) + arc parcouru
  const chartOf = (fi, base, dir) => {
    const c = charts[fi];
    const p = to2(fi, base);
    const t = [dir.dot(c.e1), dir.dot(c.e2)];
    const tl = Math.hypot(t[0], t[1]);
    if (tl > 1e-9) {
      const arc = r * Math.acos(THREE.MathUtils.clamp(dir.dot(c.n), -1, 1));
      p[0] += (t[0] / tl) * arc; p[1] += (t[1] / tl) * arc;
    }
    return p;
  };
  const uvOf = (fi, base, dir) => {
    const c = charts[fi], p = chartOf(fi, base, dir);
    return [(p[0] - c.u0) / c.w, (p[1] - c.v0) / c.h];
  };

  // Un groupe de matériau par plan (vide si le plan n'apparaît pas)
  const per = planes.map(() => ({ pos: [], dir: [], uv: [], idx: [] }));
  const push = (fi, base, dir) => {
    const B = per[fi];
    B.pos.push(base.x + r * dir.x, base.y + r * dir.y, base.z + r * dir.z);
    B.dir.push(dir.x, dir.y, dir.z);
    B.uv.push(...uvOf(fi, base, dir));
    return B.pos.length / 3 - 1;
  };
  const tri = (fi, a, b, c) => {
    const B = per[fi];
    const p = (k) => new THREE.Vector3(B.pos[k * 3], B.pos[k * 3 + 1], B.pos[k * 3 + 2]);
    const d = new THREE.Vector3(B.dir[a * 3] + B.dir[b * 3] + B.dir[c * 3], B.dir[a * 3 + 1] + B.dir[b * 3 + 1] + B.dir[c * 3 + 1], B.dir[a * 3 + 2] + B.dir[b * 3 + 2] + B.dir[c * 3 + 2]);
    const pa = p(a), cr = p(b).sub(pa).cross(p(c).sub(pa));
    if (cr.dot(d) < 0) B.idx.push(a, c, b); else B.idx.push(a, b, c);
  };
  const addGrid = (fi, rows, cols, at) => {
    const ids = [];
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { const { base, dir } = at(i, j); ids.push(push(fi, base, dir)); }
    const id = (i, j) => ids[i * (cols + 1) + j];
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      tri(fi, id(i, j), id(i + 1, j), id(i + 1, j + 1));
      tri(fi, id(i, j), id(i + 1, j + 1), id(i, j + 1));
    }
  };
  const lerp = (a, b, t) => a.clone().lerp(b, t);

  // 1) Faces plates (éventail depuis le centre)
  S.F.forEach(({ id, idx }) => {
    const n = normals[id];
    const Q = idx.map((i) => S.V[i]);
    const c = new THREE.Vector3(); Q.forEach((q) => c.add(q)); c.divideScalar(Q.length);
    const ci = push(id, c, n);
    const ids = Q.map((q) => push(id, q, n));
    for (let k = 0; k < ids.length; k++) tri(id, ci, ids[k], ids[(k + 1) % ids.length]);
  });
  // 2) Bandes arrondies le long des arêtes (chaque moitié appartient à la face la plus proche)
  const ndir = (a, b, t) => lerp(a, b, t).normalize();
  S.edges.forEach(({ a, b, f, g }) => {
    const X0 = S.F[f].id, Y0 = S.F[g].id;
    for (const [X, Y] of [[X0, Y0], [Y0, X0]]) {
      const m = normals[X].clone().add(normals[Y]).normalize();
      addGrid(X, 1, M, (i, j) => ({ base: i ? S.V[b] : S.V[a], dir: ndir(normals[X], m, j / M) }));
    }
  });
  // 3) Coins arrondis : un quadrilatère sphérique par face autour du sommet
  S.vertFaces.forEach((fs, vi) => {
    const k = fs.length;
    if (k < 3) return;
    const ids = fs.map((fi) => S.F[fi].id);
    const c = new THREE.Vector3(); ids.forEach((id) => c.add(normals[id])); c.normalize();
    ids.forEach((id, i) => {
      const nPrev = normals[ids[(i - 1 + k) % k]], nNext = normals[ids[(i + 1) % k]], n = normals[id];
      const D0 = n, D1 = n.clone().add(nNext).normalize(), D2 = c, D3 = n.clone().add(nPrev).normalize();
      addGrid(id, M, M, (s, t) => ({ base: S.V[vi], dir: lerp(lerp(D0, D1, s / M), lerp(D3, D2, s / M), t / M).normalize() }));
    });
  });

  // Assemblage
  const total = per.reduce((s, B) => s + B.pos.length / 3, 0);
  const pos = new Float32Array(total * 3), dir = new Float32Array(total * 3), uv = new Float32Array(total * 2);
  const index = [], groups = [];
  let off = 0;
  per.forEach((B, fi) => {
    pos.set(B.pos, off * 3); dir.set(B.dir, off * 3); uv.set(B.uv, off * 2);
    const s = index.length;
    B.idx.forEach((k) => index.push(k + off));
    if (B.idx.length) groups.push({ start: s, count: B.idx.length, materialIndex: fi });
    off += B.pos.length / 3;
  });
  // Normales d'ombrage : les côtés du cylindre sont lissés (on ne voit pas les facettes)
  const nrm = dir.slice();
  if (kind === 'cyl') {
    const a2 = dims[0] ** 2, c2 = dims[2] ** 2;
    let o = 0;
    per.forEach((B, fi) => {
      const count = B.pos.length / 3;
      if (!planes[fi].cut) for (let i = o; i < o + count; i++) {
        const h = Math.hypot(nrm[i * 3], nrm[i * 3 + 2]);
        if (h < 1e-6) continue;
        const rx = pos[i * 3] / a2, rz = pos[i * 3 + 2] / c2, rl = Math.hypot(rx, rz) || 1;
        nrm[i * 3] = (rx / rl) * h; nrm[i * 3 + 2] = (rz / rl) * h;
      }
      o += count;
    });
  }

  // Dépliage entre faces voisines (pour peindre d'une face à l'autre)
  const links = planes.map(() => []);
  S.edges.forEach(({ a, b, f, g }) => {
    const F0 = S.F[f].id, G0 = S.F[g].id;
    const theta = Math.acos(THREE.MathUtils.clamp(normals[F0].dot(normals[G0]), -1, 1));
    const frame = (X) => {
      const A = to2(X, S.V[a]), Bp = to2(X, S.V[b]);
      let e = [Bp[0] - A[0], Bp[1] - A[1]]; const l = Math.hypot(e[0], e[1]) || 1; e = [e[0] / l, e[1] / l];
      let o = [e[1], -e[0]];
      // o pointe vers l'extérieur de la face X
      const cx = to2(X, S.V[S.F[X === F0 ? f : g].idx.find((i) => i !== a && i !== b)]);
      if (o[0] * (cx[0] - A[0]) + o[1] * (cx[1] - A[1]) > 0) o = [-o[0], -o[1]];
      return { A, e, o };
    };
    const Ff = frame(F0), Fg = frame(G0);
    const mk = (X, Y, to) => ({
      to,
      half: (r * theta) / 2,
      map: (p) => {
        const d = [p[0] - X.A[0], p[1] - X.A[1]];
        const along = d[0] * X.e[0] + d[1] * X.e[1], out = d[0] * X.o[0] + d[1] * X.o[1];
        const k = r * theta - out;
        return [Y.A[0] + along * Y.e[0] + k * Y.o[0], Y.A[1] + along * Y.e[1] + k * Y.o[1]];
      },
      out: (p) => (p[0] - X.A[0]) * X.o[0] + (p[1] - X.A[1]) * X.o[1],
    });
    links[F0].push({ kind: 'edge', ...mk(Ff, Fg, G0) });
    links[G0].push({ kind: 'edge', ...mk(Fg, Ff, F0) });
  });

  return { pos, dir, nrm, uv, index, groups, charts, links, faceCount: planes.length, r, normals, to2, chartOf };
}

/* ---------- Zones sous la souris : coin / arête / face ---------- */
// Projection depuis le centre de la forme sur le polyèdre non arrondi. Seules les vraies arêtes
// comptent (pas celles, presque plates, entre deux côtés du cylindre).
export function zoneOf(info, dims, x) {
  const { planes, poly, C } = info;
  const dx = x.clone().sub(C);
  let t = Infinity;
  planes.forEach((p) => { const k = p.n.dot(dx); if (k > 1e-9) t = Math.min(t, (p.d - p.n.dot(C)) / k); });
  const q = C.clone().addScaledVector(dx, t);
  const hard = poly.edges.filter((e) => planes[poly.F[e.f].id].n.dot(planes[poly.F[e.g].id].n) < HARD);
  const hardDeg = new Array(poly.V.length).fill(0);
  hard.forEach((e) => { hardDeg[e.a]++; hardDeg[e.b]++; });
  const box3 = new THREE.Box3().setFromPoints(poly.V), half = box3.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const geo = Math.cbrt(half.x * half.y * half.z);
  const band = Math.min(0.28 * geo, 0.4 * Math.min(half.x, half.y, half.z));
  let best = null;
  poly.V.forEach((p, i) => { if (hardDeg[i] < 3) return; const d = p.distanceTo(q); if (d < band * 1.4 && (!best || d < best.d)) best = { d, i }; });
  if (best) return { zone: 'corner', feature: poly.V[best.i].clone(), normals: poly.vertFaces[best.i].map((fi) => planes[poly.F[fi].id].n) };
  let be = null;
  const seg = new THREE.Line3(), tmp = new THREE.Vector3();
  hard.forEach((e) => {
    seg.set(poly.V[e.a], poly.V[e.b]); seg.closestPointToPoint(q, true, tmp);
    const d = tmp.distanceTo(q);
    if (d < band && (!be || d < be.d)) be = { d, e };
  });
  if (be) {
    const { e } = be;
    return { zone: 'edge', feature: poly.V[e.a].clone().add(poly.V[e.b]).multiplyScalar(0.5), a: poly.V[e.a].clone(), b: poly.V[e.b].clone(), normals: [planes[poly.F[e.f].id].n, planes[poly.F[e.g].id].n] };
  }
  return { zone: 'face' };
}

// Point le plus bas (pour poser une forme sur une autre)
export function bottomOf(kind, dims) {
  const { v } = baseUnit(kind);
  return Math.min(...v.map((p) => p.y * dims[1]));
}
