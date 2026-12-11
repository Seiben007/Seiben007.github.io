// Géométrie des formes : polyèdres convexes aux arêtes arrondies.
//
// Même principe que le cube du portfolio, généralisé à n'importe quel polyèdre convexe :
//  - le polyèdre est « rétréci » de r (chaque face recule de r),
//  - la surface arrondie = faces plates décalées de r + bandes cylindriques le long des arêtes
//    + morceaux de sphère aux sommets.
// Chaque face a sa propre texture (carte 2D) ; ses coordonnées suivent la longueur de la surface,
// arrondis compris, ce qui permet de « déplier » les faces voisines pour peindre d'un seul trait.
// Le nombre de sommets du maillage ne dépend que du type de forme : le relief (déplacement des
// sommets) survit donc aux changements d'arrondi et de dimensions.

import * as THREE from 'three';

const N = 24; // subdivisions des faces plates (le relief a besoin d'un maillage dense)
const M = 4; // subdivisions des arrondis (par demi-bande)

/* ---------- Polyèdres de base (centrés sur le centre de leur sphère inscrite) ---------- */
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

// Types proposés aux joueurs (pas de sphère ni de cylindre : l'arrondi les donne déjà)
export const SHAPES = {
  cube: { kind: 'box', dims: [1, 1, 1] },
  pave: { kind: 'box', dims: [1.5, 0.75, 0.9] },
  plaque: { kind: 'box', dims: [1.3, 0.22, 1.3] },
  prisme: { kind: 'prism', dims: [1, 1, 1] },
  pyramide: { kind: 'pyramid', dims: [1, 1, 1] },
  diamant: { kind: 'octa', dims: [0.85, 1.15, 0.85] },
};
export const SHAPE_IDS = Object.keys(SHAPES);
const KIND_SRC = { box, prism, pyramid, octa };

/* ---------- Topologie (calculée une fois par type) ---------- */
const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const topoCache = {};
function topology(kind) {
  if (topoCache[kind]) return topoCache[kind];
  const { v, f } = KIND_SRC[kind]();
  const P = v.map(V3);
  // Oriente chaque face vers l'extérieur
  const faces = f.map((idx) => {
    const c = new THREE.Vector3(); idx.forEach((i) => c.add(P[i])); c.divideScalar(idx.length);
    const n = newell(idx.map((i) => P[i]));
    return n.dot(c) < 0 ? [...idx].reverse() : idx;
  });
  // Arêtes : (a → b) dans la face f, (b → a) dans la face g
  const edgeMap = new Map();
  faces.forEach((idx, fi) => idx.forEach((a, k) => {
    const b = idx[(k + 1) % idx.length];
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    const e = edgeMap.get(key);
    if (e) e.g = fi; else edgeMap.set(key, { a, b, f: fi, g: -1 });
  }));
  const edges = [...edgeMap.values()];
  // Faces autour de chaque sommet, dans l'ordre (chaque face voisine de la suivante)
  const vertFaces = v.map((_, vi) => {
    const around = faces.map((idx, fi) => (idx.includes(vi) ? fi : -1)).filter((x) => x >= 0);
    const ordered = [around[0]];
    while (ordered.length < around.length) {
      const cur = faces[ordered[ordered.length - 1]];
      const k = cur.indexOf(vi);
      const prev = cur[(k - 1 + cur.length) % cur.length];
      const next = around.find((fi) => !ordered.includes(fi) && faces[fi].includes(prev));
      if (next === undefined) break;
      ordered.push(next);
    }
    return ordered;
  });
  const t = { P, faces, edges, vertFaces };
  topoCache[kind] = t;
  return t;
}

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

// Point commun à trois plans n·x = d
function solve3(n1, d1, n2, d2, n3, d3) {
  const c23 = new THREE.Vector3().crossVectors(n2, n3);
  const det = n1.dot(c23);
  if (Math.abs(det) < 1e-9) return null;
  return new THREE.Vector3()
    .addScaledVector(c23, d1)
    .addScaledVector(new THREE.Vector3().crossVectors(n3, n1), d2)
    .addScaledVector(new THREE.Vector3().crossVectors(n1, n2), d3)
    .divideScalar(det);
}

/* ---------- Forme concrète (type + dimensions + arrondi) ---------- */
export function shapeInfo(kind, dims) {
  const { P: P0, faces } = topology(kind);
  const P = P0.map((p) => new THREE.Vector3(p.x * dims[0], p.y * dims[1], p.z * dims[2]));
  const normals = faces.map((idx) => newell(idx.map((i) => P[i])));
  const ds = faces.map((idx, fi) => normals[fi].dot(P[idx[0]]));
  const rmax = Math.min(...ds) * 0.97;
  return { P, normals, ds, rmax };
}
// Rayon d'arrondi à partir du réglage 0–100 (même loi que le cube du portfolio)
export const radiusFor = (round, rmax) => rmax * (0.02 + (round / 100) * 0.97) / 0.99;

const meshCache = {};
// Construit le maillage. Renvoie positions/normales/uv + infos pour la peinture et le relief.
export function buildShape(kind, dims, r) {
  const topo = topology(kind);
  const { faces, edges, vertFaces } = topo;
  const { P, normals, ds } = shapeInfo(kind, dims);

  // Polyèdre rétréci : chaque sommet est l'intersection de ses plans reculés de r
  const S = P.map((_, vi) => {
    const fs = vertFaces[vi];
    for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) for (let k = j + 1; k < fs.length; k++) {
      const [a, b, c] = [fs[i], fs[j], fs[k]];
      const s = solve3(normals[a], ds[a] - r, normals[b], ds[b] - r, normals[c], ds[c] - r);
      if (s) return s;
    }
    return P[vi].clone();
  });

  // Carte 2D de chaque face : repère (e1, e2) dans le plan, e1 × e2 = normale
  const charts = faces.map((idx, fi) => {
    const n = normals[fi];
    const O = new THREE.Vector3(); idx.forEach((i) => O.add(P[i])); O.divideScalar(idx.length);
    const e1 = P[idx[1]].clone().sub(P[idx[0]]); e1.addScaledVector(n, -e1.dot(n)).normalize();
    const e2 = new THREE.Vector3().crossVectors(n, e1);
    const pts = idx.map((i) => { const d = P[i].clone().sub(O); return [d.dot(e1), d.dot(e2)]; });
    const pad = 0.04;
    let u0 = Math.min(...pts.map((p) => p[0])), u1 = Math.max(...pts.map((p) => p[0]));
    let v0 = Math.min(...pts.map((p) => p[1])), v1 = Math.max(...pts.map((p) => p[1]));
    const pu = (u1 - u0) * pad, pv = (v1 - v0) * pad;
    u0 -= pu; u1 += pu; v0 -= pv; v1 += pv;
    return { n, O, e1, e2, u0, u1, v0, v1, w: u1 - u0, h: v1 - v0 };
  });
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

  // Accumulation des sommets par face (un groupe de matériau par face)
  const per = faces.map(() => ({ pos: [], dir: [], uv: [], idx: [] }));
  const addGrid = (fi, rows, cols, at) => {
    // at(i, j) → { base, dir } ; grille (rows+1) × (cols+1)
    const B = per[fi], start = B.pos.length / 3;
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
      const { base, dir } = at(i, j);
      B.pos.push(base.x + r * dir.x, base.y + r * dir.y, base.z + r * dir.z);
      B.dir.push(dir.x, dir.y, dir.z);
      B.uv.push(...uvOf(fi, base, dir));
    }
    const id = (i, j) => start + i * (cols + 1) + j;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      tri(fi, id(i, j), id(i + 1, j), id(i + 1, j + 1));
      tri(fi, id(i, j), id(i + 1, j + 1), id(i, j + 1));
    }
  };
  const tri = (fi, a, b, c) => {
    const B = per[fi];
    const p = (k) => new THREE.Vector3(B.pos[k * 3], B.pos[k * 3 + 1], B.pos[k * 3 + 2]);
    const d = new THREE.Vector3(B.dir[a * 3] + B.dir[b * 3] + B.dir[c * 3], B.dir[a * 3 + 1] + B.dir[b * 3 + 1] + B.dir[c * 3 + 1], B.dir[a * 3 + 2] + B.dir[b * 3 + 2] + B.dir[c * 3 + 2]);
    const pa = p(a), cr = p(b).sub(pa).cross(p(c).sub(pa));
    if (cr.dot(d) < 0) B.idx.push(a, c, b); else B.idx.push(a, b, c);
  };
  const lerp = (a, b, t) => a.clone().lerp(b, t);

  // 1) Faces plates
  faces.forEach((idx, fi) => {
    const n = normals[fi];
    const Q = idx.map((i) => S[i]);
    if (Q.length === 4) {
      addGrid(fi, N, N, (i, j) => ({ base: lerp(lerp(Q[0], Q[1], i / N), lerp(Q[3], Q[2], i / N), j / N), dir: n }));
    } else {
      // Triangle : rangées barycentriques
      const B = per[fi], start = B.pos.length / 3, ids = [];
      for (let i = 0; i <= N; i++) {
        ids.push([]);
        for (let j = 0; j <= N - i; j++) {
          const base = Q[0].clone().addScaledVector(Q[1].clone().sub(Q[0]), i / N).addScaledVector(Q[2].clone().sub(Q[0]), j / N);
          ids[i].push(start + B.pos.length / 3 - start);
          B.pos.push(base.x + r * n.x, base.y + r * n.y, base.z + r * n.z);
          B.dir.push(n.x, n.y, n.z);
          B.uv.push(...uvOf(fi, base, n));
        }
      }
      for (let i = 0; i < N; i++) for (let j = 0; j < N - i; j++) {
        tri(fi, ids[i][j], ids[i + 1][j], ids[i][j + 1]);
        if (j < N - i - 1) tri(fi, ids[i + 1][j], ids[i + 1][j + 1], ids[i][j + 1]);
      }
    }
  });

  // 2) Bandes arrondies le long des arêtes (chaque moitié appartient à la face la plus proche)
  const ndir = (a, b, t) => lerp(a, b, t).normalize();
  edges.forEach(({ a, b, f, g }) => {
    for (const [X, Y] of [[f, g], [g, f]]) {
      const m = normals[X].clone().add(normals[Y]).normalize();
      addGrid(X, N, M, (i, j) => ({ base: lerp(S[a], S[b], i / N), dir: ndir(normals[X], m, j / M) }));
    }
  });

  // 3) Coins arrondis : un quadrilatère sphérique par face autour du sommet
  vertFaces.forEach((fs, vi) => {
    const k = fs.length;
    const c = new THREE.Vector3(); fs.forEach((fi) => c.add(normals[fi])); c.normalize();
    fs.forEach((fi, i) => {
      const nPrev = normals[fs[(i - 1 + k) % k]], nNext = normals[fs[(i + 1) % k]], n = normals[fi];
      const D0 = n, D1 = n.clone().add(nNext).normalize(), D2 = c, D3 = n.clone().add(nPrev).normalize();
      addGrid(fi, M, M, (s, t) => ({ base: S[vi], dir: lerp(lerp(D0, D1, s / M), lerp(D3, D2, s / M), t / M).normalize() }));
    });
  });

  // Assemblage
  const total = per.reduce((s, B) => s + B.pos.length / 3, 0);
  const pos = new Float32Array(total * 3), dir = new Float32Array(total * 3), uv = new Float32Array(total * 2);
  const index = [];
  const groups = [];
  let off = 0;
  per.forEach((B, fi) => {
    pos.set(B.pos, off * 3); dir.set(B.dir, off * 3); uv.set(B.uv, off * 2);
    const s = index.length;
    B.idx.forEach((k) => index.push(k + off));
    groups.push({ start: s, count: B.idx.length, materialIndex: fi });
    off += B.pos.length / 3;
  });

  // Dépliage entre faces voisines (pour peindre d'une face à l'autre)
  const links = faces.map(() => []);
  edges.forEach(({ a, b, f, g }) => {
    const theta = Math.acos(THREE.MathUtils.clamp(normals[f].dot(normals[g]), -1, 1));
    const frame = (X) => {
      const A = to2(X, S[a]), Bp = to2(X, S[b]);
      let e = [Bp[0] - A[0], Bp[1] - A[1]]; const l = Math.hypot(e[0], e[1]) || 1; e = [e[0] / l, e[1] / l];
      let o = [e[1], -e[0]];
      // o pointe vers l'extérieur de la face X (le centre de la carte est en 0,0)
      const mid = [(A[0] + Bp[0]) / 2, (A[1] + Bp[1]) / 2];
      if (o[0] * mid[0] + o[1] * mid[1] < 0) o = [-o[0], -o[1]];
      return { A, e, o };
    };
    const Ff = frame(f), Fg = frame(g);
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
    links[f].push({ kind: 'edge', ...mk(Ff, Fg, g) });
    links[g].push({ kind: 'edge', ...mk(Fg, Ff, f) });
  });
  // Faces qui ne partagent qu'un sommet : dépliage en deux étapes autour de ce sommet
  vertFaces.forEach((fs, vi) => {
    if (fs.length < 4) return;
    fs.forEach((X) => fs.forEach((Z) => {
      if (X === Z || links[X].some((l) => l.to === Z)) return;
      const viaL = links[X].find((l) => l.kind === 'edge' && fs.includes(l.to) && links[l.to].some((m) => m.kind === 'edge' && m.to === Z));
      if (!viaL) return;
      const second = links[viaL.to].find((m) => m.kind === 'edge' && m.to === Z);
      const V = to2(X, S[vi]);
      links[X].push({ kind: 'vertex', to: Z, map: (p) => second.map(viaL.map(p)), near: (p, R) => Math.hypot(p[0] - V[0], p[1] - V[1]) < R + r * 1.6 });
    }));
  });

  // Identifiants logiques (sommets confondus) : calculés une fois par type, sur une forme bien arrondie
  if (!meshCache[kind]) meshCache[kind] = 'pending';
  const geo = { pos, dir, uv, index, groups, charts, links, faceCount: faces.length, r, S, P, normals, ds, to2, chartOf };
  return geo;
}

// Regroupe les sommets confondus (bords communs entre régions) → relief et normales sans fissure
export function logicalIds(kind) {
  if (meshCache[kind] && meshCache[kind] !== 'pending') return meshCache[kind];
  const { rmax } = shapeInfo(kind, SHAPES[Object.keys(SHAPES).find((s) => SHAPES[s].kind === kind)].dims);
  const g = buildShape(kind, SHAPES[Object.keys(SHAPES).find((s) => SHAPES[s].kind === kind)].dims, rmax * 0.5);
  const n = g.pos.length / 3, ids = new Int32Array(n), map = new Map();
  let count = 0;
  for (let i = 0; i < n; i++) {
    const key = `${Math.round(g.pos[i * 3] * 1e4)},${Math.round(g.pos[i * 3 + 1] * 1e4)},${Math.round(g.pos[i * 3 + 2] * 1e4)}`;
    let id = map.get(key);
    if (id === undefined) { id = count++; map.set(key, id); }
    ids[i] = id;
  }
  meshCache[kind] = { ids, count };
  return meshCache[kind];
}

// Projection radiale d'un point sur le polyèdre d'origine (non arrondi) → coin / arête / face
export function zoneOf(kind, dims, x) {
  const { P, normals, ds } = shapeInfo(kind, dims);
  const { edges } = topology(kind);
  let t = Infinity;
  normals.forEach((n, i) => { const k = n.dot(x); if (k > 1e-9) t = Math.min(t, ds[i] / k); });
  const q = x.clone().multiplyScalar(t);
  // Largeur des zones : comme le cube du portfolio (0,28 pour une demi-taille de 1)
  const half = dims.map((d) => d);
  const geo = Math.cbrt(half[0] * half[1] * half[2]);
  const minH = Math.min(...P.map((p) => p.length())) ;
  const band = Math.min(0.28 * geo, 0.4 * Math.min(...half), 0.45 * minH);
  let best = null;
  P.forEach((p, i) => { const d = p.distanceTo(q); if (d < band * 1.4 && (!best || d < best.d)) best = { d, zone: 'corner', vi: i }; });
  if (best) return { zone: 'corner', feature: P[best.vi].clone(), a: null, b: null };
  let be = null;
  const seg = new THREE.Line3(), tmp = new THREE.Vector3();
  edges.forEach((e) => {
    seg.set(P[e.a], P[e.b]); seg.closestPointToPoint(q, true, tmp);
    const d = tmp.distanceTo(q);
    if (d < band && (!be || d < be.d)) be = { d, e };
  });
  if (be) return { zone: 'edge', feature: P[be.e.a].clone().add(P[be.e.b]).multiplyScalar(0.5), a: P[be.e.a].clone(), b: P[be.e.b].clone() };
  return { zone: 'face' };
}

// Point le plus bas (pour poser une forme sur une autre)
export function bottomOf(kind, dims) {
  const { P } = shapeInfo(kind, dims);
  return Math.min(...P.map((p) => p.y));
}
