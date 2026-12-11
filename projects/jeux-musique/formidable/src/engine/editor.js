// Éditeur 3D de Formidable : le système du portfolio (coins = arrondir, arêtes = taille,
// faces = tourner, pinceau continu, curseurs selon la position à l'écran), plus :
//  1) plusieurs formes de base,
//  2) des formes collées les unes aux autres,
//  3) un pinceau « relief » qui ajoute ou creuse de la matière (avec une limite).
// Toute modification passe par une « op » : la même fonction applique les gestes locaux et
// ceux reçus du réseau, ce qui garantit que tout le monde voit exactement la même chose.

import * as THREE from 'three';
import { SHAPES, SHAPE_IDS, shapeInfo, radiusFor, buildShape, logicalIds, zoneOf, bottomOf } from './geometry.js';
import { t, applyI18n } from '../i18n.js';
import { icon } from '../icons.js';

export const PALETTE = ['#1b1b1f', '#ffffff', '#8d8a99', '#ff3d3d', '#ff8c1a', '#ffd23f', '#3ddc84', '#16935a', '#38c6f4', '#2251d8', '#7b2cf5', '#ff5fa2', '#8b4a2b', '#f2c79b', '#c9a6ff', '#0d7272'];
const PIECE_DEFAULT = { type: 'cube', round: 30, size: 100, w: 100, h: 100, d: 100, color: '#ff8c1a', gloss: 55, metal: 10, spin: 0 };
const CHILD_DEFAULT = { ...PIECE_DEFAULT, size: 45, color: '#7b2cf5' };
const VIEW_DEFAULT = { rot: 25, tilt: -20 };
export const MAX_PIECES = 10;
const HINT = { corner: 'ed.h.corner', edge: 'ed.h.edge', face: 'ed.h.face' };

const dimsOf = (p) => SHAPES[p.type].dims.map((d, i) => d * [p.w, p.h, p.d][i] / 100);

/* ---------- Vignettes des formes (rendues une fois en 3D, affichées en pixels) ---------- */
let thumbs = null;
export function shapeThumbs() {
  if (thumbs) return thumbs;
  thumbs = {};
  try {
    const c = document.createElement('canvas'); c.width = c.height = 40;
    const r = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: false, preserveDrawingBuffer: true });
    r.outputColorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xffffff, 0x553366, 2));
    const l = new THREE.DirectionalLight(0xffffff, 2.4); l.position.set(3, 4, 5); sc.add(l);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50); cam.position.set(0, 0, 7.6);
    for (const id of SHAPE_IDS) {
      const s = SHAPES[id], info = shapeInfo(s.kind, s.dims);
      const g = buildShape(s.kind, s.dims, radiusFor(8, info.rmax));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(g.dir, 3));
      geo.setIndex(g.index);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#ffb36b', roughness: 0.45 }));
      m.rotation.set(0.42, -0.62, 0);
      sc.add(m); r.render(sc, cam); sc.remove(m);
      thumbs[id] = c.toDataURL();
      geo.dispose();
    }
    r.dispose();
  } catch { /* pas de WebGL : les boutons gardent leur nom */ }
  return thumbs;
}

/* ---------- Éditeur ---------- */
export function createEditor(host, opts = {}) {
  let interactive = opts.interactive !== false;
  const onOps = opts.onOps || (() => {});
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const el = document.createElement('div');
  el.className = 'ed';
  el.innerHTML = template();
  host.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const stage = $('.ed-stage'), canvas = $('.ed-canvas'), hint = $('.ed-hint'), ring = $('.ed-ring');
  fillShapes(el);
  applyI18n(el);

  // Réglages des outils (locaux, jamais envoyés)
  const tool = { name: 'move', brush: 18, brushColor: '#1b1b1f', reliefSize: 30, force: 40, reliefMode: 'add', addType: 'pyramide' };

  /* ---------- Scène ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 80);
  camera.position.set(0, 0, 7.5);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x553366, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd2b0, 0.9); rim.position.set(-4, -2, -3); scene.add(rim);
  const orbit = new THREE.Group(); scene.add(orbit); // vue perso des devineurs
  const root = new THREE.Group(); orbit.add(root); // rotation choisie par le dessinateur

  const model = { view: { ...VIEW_DEFAULT }, pieces: new Map(), nextId: 1 };
  let log = [];
  let selected = 'b';

  /* ---------- Pièces ---------- */
  function makePiece(id, parent, props, anchor) {
    const p = { id, parent, props: { ...(parent ? CHILD_DEFAULT : PIECE_DEFAULT), ...props }, anchor, group: new THREE.Group(), mesh: null, faces: [], geo: null };
    p.mesh = new THREE.Mesh(new THREE.BufferGeometry(), []);
    p.mesh.userData.piece = p;
    p.group.add(p.mesh);
    model.pieces.set(id, p);
    buildType(p);
    attach(p);
    return p;
  }
  // (Re)crée textures et relief pour le type de forme courant
  function buildType(p) {
    p.faces.forEach((f) => { f.tex.dispose(); f.mat.dispose(); });
    const kind = SHAPES[p.props.type].kind;
    const L = logicalIds(kind);
    p.kind = kind;
    p.L = L;
    p.disp = new Float32Array(L.count);
    const T = p.parent ? 256 : 512;
    const count = { box: 6, prism: 5, pyramid: 5, octa: 8 }[kind];
    p.faces = Array.from({ length: count }, () => {
      const paint = document.createElement('canvas'); paint.width = paint.height = T;
      const view = document.createElement('canvas'); view.width = view.height = T;
      const tex = new THREE.CanvasTexture(view); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const mat = new THREE.MeshStandardMaterial({ map: tex });
      return { T, paint, pctx: paint.getContext('2d'), view, vctx: view.getContext('2d'), tex, mat };
    });
    p.mesh.material = p.faces.map((f) => f.mat);
    rebuildGeo(p);
    p.faces.forEach((f) => composite(p, f));
    material(p);
  }
  function rebuildGeo(p) {
    const dims = dimsOf(p.props);
    const info = shapeInfo(p.kind, dims);
    p.dims = dims;
    p.r = radiusFor(p.props.round, info.rmax);
    p.geo = buildShape(p.kind, dims, p.r);
    const n = p.geo.pos.length / 3, ids = p.L.ids;
    // Normale moyenne par sommet logique (direction du relief)
    const dl = new Float32Array(p.L.count * 3), bl = new Float32Array(p.L.count * 3);
    for (let i = 0; i < n; i++) {
      const l = ids[i];
      dl[l * 3] += p.geo.dir[i * 3]; dl[l * 3 + 1] += p.geo.dir[i * 3 + 1]; dl[l * 3 + 2] += p.geo.dir[i * 3 + 2];
      bl[l * 3] = p.geo.pos[i * 3]; bl[l * 3 + 1] = p.geo.pos[i * 3 + 1]; bl[l * 3 + 2] = p.geo.pos[i * 3 + 2];
    }
    for (let l = 0; l < p.L.count; l++) {
      const k = Math.hypot(dl[l * 3], dl[l * 3 + 1], dl[l * 3 + 2]) || 1;
      dl[l * 3] /= k; dl[l * 3 + 1] /= k; dl[l * 3 + 2] /= k;
    }
    p.dirL = dl; p.baseL = bl;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(p.geo.uv, 2));
    g.setIndex(p.geo.index);
    p.geo.groups.forEach((gr) => g.addGroup(gr.start, gr.count, gr.materialIndex));
    p.mesh.geometry.dispose();
    p.mesh.geometry = g;
    displace(p);
    // Les formes collées suivent les dimensions de leur support
    model.pieces.forEach((c) => { if (c.parent === p.id) attach(c); });
  }
  // Positions = forme + relief ; normales recalculées seulement là où il y a du relief
  function displace(p) {
    const g = p.mesh.geometry, pos = g.attributes.position.array, nor = g.attributes.normal.array;
    const ids = p.L.ids, d = p.disp, dl = p.dirL, src = p.geo.pos, n = src.length / 3;
    let any = false;
    for (let i = 0; i < n; i++) {
      const l = ids[i], k = d[l];
      if (k) any = true;
      pos[i * 3] = src[i * 3] + dl[l * 3] * k;
      pos[i * 3 + 1] = src[i * 3 + 1] + dl[l * 3 + 1] * k;
      pos[i * 3 + 2] = src[i * 3 + 2] + dl[l * 3 + 2] * k;
    }
    nor.set(p.geo.dir);
    if (any) {
      const acc = new Float32Array(p.L.count * 3), touched = new Uint8Array(p.L.count);
      const idx = p.geo.index;
      for (let t3 = 0; t3 < idx.length; t3 += 3) {
        const a = idx[t3], b = idx[t3 + 1], c = idx[t3 + 2];
        const la = ids[a], lb = ids[b], lc = ids[c];
        if (!d[la] && !d[lb] && !d[lc]) continue;
        const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
        const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az;
        const vx = pos[c * 3] - ax, vy = pos[c * 3 + 1] - ay, vz = pos[c * 3 + 2] - az;
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        for (const l of [la, lb, lc]) { acc[l * 3] += nx; acc[l * 3 + 1] += ny; acc[l * 3 + 2] += nz; touched[l] = 1; }
      }
      // Les sommets au bord d'une zone en relief reçoivent aussi les faces voisines non déplacées
      for (let t3 = 0; t3 < idx.length; t3 += 3) {
        const a = idx[t3], b = idx[t3 + 1], c = idx[t3 + 2];
        const la = ids[a], lb = ids[b], lc = ids[c];
        if (!(touched[la] || touched[lb] || touched[lc]) || d[la] || d[lb] || d[lc]) continue;
        const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
        const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az;
        const vx = pos[c * 3] - ax, vy = pos[c * 3 + 1] - ay, vz = pos[c * 3 + 2] - az;
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        for (const l of [la, lb, lc]) if (touched[l]) { acc[l * 3] += nx; acc[l * 3 + 1] += ny; acc[l * 3 + 2] += nz; }
      }
      for (let i = 0; i < n; i++) {
        const l = ids[i];
        if (!touched[l]) continue;
        const x = acc[l * 3], y = acc[l * 3 + 1], z = acc[l * 3 + 2], k = Math.hypot(x, y, z);
        if (k > 1e-12) { nor[i * 3] = x / k; nor[i * 3 + 1] = y / k; nor[i * 3 + 2] = z / k; }
      }
    }
    g.attributes.position.needsUpdate = true;
    g.attributes.normal.needsUpdate = true;
    g.computeBoundingSphere();
    g.computeBoundingBox();
  }
  function composite(p, f) {
    f.vctx.fillStyle = p.props.color; f.vctx.fillRect(0, 0, f.T, f.T);
    f.vctx.drawImage(f.paint, 0, 0);
    f.tex.needsUpdate = true;
  }
  function material(p) {
    p.faces.forEach((f) => {
      f.mat.roughness = 1 - p.props.gloss / 100 * 0.9;
      f.mat.metalness = p.props.metal / 100;
      f.mat.emissive.set(p.id === selected && model.pieces.size > 1 && interactive ? '#7b2cf5' : '#000000');
      f.mat.emissiveIntensity = 0.22;
    });
  }
  // Place la pièce dans son parent (point d'accroche + normale), ou au centre pour la base
  const UP = new THREE.Vector3(0, 1, 0);
  function attach(p) {
    const s = p.props.size / 100;
    p.group.scale.setScalar(s);
    if (!p.parent) {
      if (p.group.parent !== root) root.add(p.group);
      p.group.position.set(0, 0, 0);
      p.group.quaternion.identity();
      return;
    }
    const par = model.pieces.get(p.parent);
    if (!par) return;
    if (p.group.parent !== par.group) par.group.add(p.group);
    const n = new THREE.Vector3(...p.anchor.n).normalize();
    const at = new THREE.Vector3(...p.anchor.p).multiply(new THREE.Vector3(...par.dims));
    const lift = -bottomOf(SHAPES[p.props.type].kind, dimsOf(p.props)) * s * 0.9;
    p.group.position.copy(at).addScaledVector(n, lift);
    p.group.quaternion.setFromUnitVectors(UP, n).multiply(new THREE.Quaternion().setFromAxisAngle(UP, THREE.MathUtils.degToRad(p.props.spin)));
  }
  const descendants = (id) => {
    const out = [id];
    for (let i = 0; i < out.length; i++) model.pieces.forEach((c) => { if (c.parent === out[i]) out.push(c.id); });
    return out;
  };
  function removePiece(id) {
    for (const d of descendants(id).reverse()) {
      const p = model.pieces.get(d);
      if (!p) continue;
      p.group.removeFromParent();
      p.mesh.geometry.dispose();
      p.faces.forEach((f) => { f.tex.dispose(); f.mat.dispose(); });
      model.pieces.delete(d);
    }
    if (!model.pieces.has(selected)) selected = 'b';
  }
  const worldScale = (p) => { const v = new THREE.Vector3(); p.mesh.getWorldScale(v); return v.x; };

  /* ---------- Peinture (même dépliage que le cube du portfolio, généralisé) ---------- */
  function disc(p, fi, c, R, color) {
    const f = p.faces[fi], ch = p.geo.charts[fi];
    const x = (c[0] - ch.u0) / ch.w * f.T, y = (1 - (c[1] - ch.v0) / ch.h) * f.T;
    const rx = R / ch.w * f.T, ry = R / ch.h * f.T;
    if (x + rx < 0 || y + ry < 0 || x - rx > f.T || y - ry > f.T) return;
    for (const ctx of [f.pctx, f.vctx]) {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.ellipse(x, y, Math.max(rx, 0.6), Math.max(ry, 0.6), 0, 0, Math.PI * 2); ctx.fill();
    }
    f.tex.needsUpdate = true;
  }
  function dab(p, fi, c, R, color) {
    disc(p, fi, c, R, color);
    for (const l of p.geo.links[fi]) {
      if (l.kind === 'edge' ? l.out(c) > l.half - R : l.near(c, R)) disc(p, l.to, l.map(c), R, color);
    }
  }

  /* ---------- Relief ---------- */
  function sculpt(p, pts, R, s) {
    const d = p.disp, b = p.baseL, dl = p.dirL, n = p.L.count;
    const half = Math.min(...p.dims);
    const up = 0.34, down = -Math.min(0.3, 0.6 * half);
    for (let k = 0; k < pts.length; k += 3) {
      const x = pts[k], y = pts[k + 1], z = pts[k + 2], R2 = R * R;
      for (let l = 0; l < n; l++) {
        const px = b[l * 3] + dl[l * 3] * d[l] - x, py = b[l * 3 + 1] + dl[l * 3 + 1] * d[l] - y, pz = b[l * 3 + 2] + dl[l * 3 + 2] * d[l] - z;
        const q = px * px + py * py + pz * pz;
        if (q >= R2) continue;
        const w = (1 - q / R2) ** 2;
        d[l] = Math.min(up, Math.max(down, d[l] + s * w));
      }
    }
    displace(p);
  }

  /* ---------- Application des ops (gestes locaux et réseau) ---------- */
  function applyOp(op) {
    switch (op.o) {
      case 'view':
        model.view = { rot: op.rot, tilt: op.tilt };
        root.rotation.set(THREE.MathUtils.degToRad(op.tilt), THREE.MathUtils.degToRad(op.rot), 0);
        break;
      case 'add': {
        if (model.pieces.has(op.id) || !model.pieces.has(op.parent)) break;
        makePiece(op.id, op.parent, op.props, op.anchor);
        model.nextId = Math.max(model.nextId, Number(op.id) + 1 || 0);
        break;
      }
      case 'set': {
        const p = model.pieces.get(op.id);
        if (!p) break;
        const before = { ...p.props };
        Object.assign(p.props, op.props);
        if (op.props.type && op.props.type !== before.type) {
          // Nouvelle forme : dimensions remises à 100 %, peinture et relief repartent de zéro
          Object.assign(p.props, { w: 100, h: 100, d: 100 }, op.props);
          buildType(p);
        } else if (['round', 'w', 'h', 'd'].some((k) => k in op.props && op.props[k] !== before[k])) rebuildGeo(p);
        if ('color' in op.props) p.faces.forEach((f) => composite(p, f));
        material(p);
        attach(p);
        break;
      }
      case 'move': {
        const p = model.pieces.get(op.id);
        if (!p || !p.parent || descendants(op.id).includes(op.parent) || !model.pieces.has(op.parent)) break;
        p.parent = op.parent; p.anchor = op.anchor;
        attach(p);
        break;
      }
      case 'del': if (op.id !== 'b') removePiece(op.id); break;
      case 'dabs': {
        const p = model.pieces.get(op.id);
        if (!p) break;
        for (let k = 0; k < op.d.length; k += 3) dab(p, op.d[k], [op.d[k + 1], op.d[k + 2]], op.R, op.c);
        break;
      }
      case 'sculpt': { const p = model.pieces.get(op.id); if (p) sculpt(p, op.d, op.R, op.s); break; }
      case 'clearPaint': model.pieces.forEach((p) => p.faces.forEach((f) => { f.pctx.clearRect(0, 0, f.T, f.T); composite(p, f); })); break;
      case 'clear': resetModel(); break;
      default: break;
    }
  }
  function resetModel() {
    [...model.pieces.keys()].filter((k) => k !== 'b').forEach((k) => model.pieces.has(k) && removePiece(k));
    const b = model.pieces.get('b');
    if (b) { b.props = { ...PIECE_DEFAULT }; buildType(b); attach(b); } else makePiece('b', null, {}, null);
    applyOp({ o: 'view', ...VIEW_DEFAULT });
    model.nextId = 1;
    selected = 'b';
  }

  // Journal : sert à synchroniser les retardataires et à annuler (on rejoue tout jusqu'au dernier repère)
  function record(op) {
    const last = log[log.length - 1];
    const sameKeys = (a, b) => Object.keys(a).join() === Object.keys(b).join();
    if (op.o === 'dabs' && last?.o === 'dabs' && last.id === op.id && last.R === op.R && last.c === op.c) { last.d = last.d.concat(op.d); return true; }
    if (last && op.o === 'view' && last.o === 'view') log[log.length - 1] = op;
    else if (last && op.o === 'set' && last.o === 'set' && last.id === op.id && sameKeys(last.props, op.props) && !('type' in op.props)) log[log.length - 1] = op;
    else if (op.o === 'mark' && last?.o === 'mark') return false;
    else log.push(op);
    return true;
  }
  function replay(ops) {
    resetModel();
    for (const op of ops) applyOp(op);
  }
  function undo() {
    let i = log.length - 1;
    while (i >= 0 && log[i].o === 'mark') i--;
    while (i >= 0 && log[i].o !== 'mark') i--;
    if (i < 0) { log = []; replay([]); } else { log = log.slice(0, i); replay(log); }
    refreshPanel();
  }
  // Applique et journalise une op reçue ou locale
  function ingest(op) {
    if (op.o === 'undo') { undo(); return; }
    if (op.o === 'reset') { log = []; replay([]); refreshPanel(); return; }
    record(op);
    if (op.o !== 'mark') applyOp(op);
  }
  // (le journal regroupe les touches de pinceau d'un même trait : il reste compact)

  // File d'envoi : les ops locales partent par paquets
  let queue = [];
  let flushTimer = null;
  function emit(op) {
    ingest(op);
    const last = queue[queue.length - 1];
    if (last && op.o === 'dabs' && last.o === 'dabs' && last.id === op.id && last.R === op.R && last.c === op.c) last.d.push(...op.d);
    else if (last && op.o === 'view' && last.o === 'view') queue[queue.length - 1] = op;
    else if (last && op.o === 'set' && last.o === 'set' && last.id === op.id && Object.keys(last.props).join() === Object.keys(op.props).join()) queue[queue.length - 1] = op;
    else queue.push(op.o === 'dabs' ? { ...op, d: [...op.d] } : op);
    opts.onLocalOp?.(op);
    if (!flushTimer) flushTimer = setTimeout(flush, 70);
  }
  function flush() {
    flushTimer = null;
    if (!queue.length) return;
    const out = queue; queue = [];
    onOps(out);
  }
  const mark = () => emit({ o: 'mark' });
  const r4 = (x) => Math.round(x * 1e4) / 1e4;

  /* ---------- Repérage sous la souris ---------- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(e, exclude = []) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const meshes = [...model.pieces.values()].filter((p) => !exclude.includes(p.id)).map((p) => p.mesh);
    const hit = ray.intersectObjects(meshes, false)[0];
    if (!hit) return null;
    const p = hit.object.userData.piece;
    const local = p.mesh.worldToLocal(hit.point.clone());
    const z = zoneOf(p.kind, p.dims, local);
    return { ...z, piece: p, local, uv: hit.uv, face: hit.face.materialIndex, normal: hit.face.normal.clone(), dist: hit.distance };
  }
  const screenOf = (v) => {
    const r = canvas.getBoundingClientRect();
    const pr = v.clone().project(camera);
    return [r.left + (pr.x + 1) / 2 * r.width, r.top + (1 - pr.y) / 2 * r.height];
  };
  const centerOf = (p) => screenOf(p.group.getWorldPosition(new THREE.Vector3()));
  const distTo = (p, e) => { const [cx, cy] = centerOf(p); return Math.hypot(e.clientX - cx, e.clientY - cy); };

  // Curseurs : exactement la logique du portfolio (arête ↔/↕, coin ⤢/⤡, vers le centre de la forme)
  function cursorFor(h, e) {
    if (h.zone === 'face') return 'grab';
    const [cx, cy] = centerOf(h.piece);
    const [fx, fy] = screenOf(h.piece.mesh.localToWorld(h.feature.clone().multiplyScalar(0.9)));
    let dx = fx - cx, dy = cy - fy;
    if (Math.hypot(dx, dy) < 0.35 * Math.hypot(e.clientX - cx, e.clientY - cy)) { dx = e.clientX - cx; dy = cy - e.clientY; }
    if (h.zone === 'edge') {
      if (Math.abs(dx) >= Math.abs(dy)) return 'ew-resize';
      const [ax, ay] = screenOf(h.piece.mesh.localToWorld(h.a.clone()));
      const [bx, by] = screenOf(h.piece.mesh.localToWorld(h.b.clone()));
      return Math.abs(by - ay) > 2 * Math.abs(bx - ax) ? 'ew-resize' : 'ns-resize';
    }
    return dx * dy >= 0 ? 'nesw-resize' : 'nwse-resize';
  }

  /* ---------- Cercle du pinceau : taille exacte de ce qui sera déposé ---------- */
  const worldRadius = () => (tool.name === 'relief' ? tool.reliefSize / 200 : tool.brush / 256);
  let lastPointer = null;
  function showRing(e, h) {
    lastPointer = e;
    const r = stage.getBoundingClientRect();
    const dist = h ? h.dist : camera.position.length() - 1;
    const ppu = (stage.clientHeight / 2) / (dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const d = 2 * worldRadius() * ppu;
    ring.style.width = ring.style.height = `${d}px`;
    ring.style.transform = `translate(${e.clientX - r.left - d / 2}px, ${e.clientY - r.top - d / 2}px)`;
    ring.style.borderColor = tool.name === 'paint' ? tool.brushColor : '';
    ring.dataset.kind = tool.name === 'relief' ? tool.reliefMode : 'paint';
    ring.classList.toggle('miss', !h);
    ring.classList.add('on');
  }
  const hideRing = () => ring.classList.remove('on');

  /* ---------- Gestes ---------- */
  let drag = null, idle = true, lastPaint = null, lastSculpt = null;
  let ghost = null;

  function paintAt(h) {
    if (!h || !h.uv) { lastPaint = null; return; }
    const p = h.piece, fi = h.face, ch = p.geo.charts[fi];
    const c = [ch.u0 + h.uv.x * ch.w, ch.v0 + h.uv.y * ch.h];
    const R = worldRadius() / worldScale(p);
    let from = null;
    if (lastPaint && lastPaint.id === p.id) {
      if (lastPaint.f === fi) from = lastPaint.c;
      else {
        const l = p.geo.links[lastPaint.f].find((k) => k.to === fi);
        if (l) from = l.map(lastPaint.c);
      }
    }
    const d = [];
    const len = from ? Math.hypot(c[0] - from[0], c[1] - from[1]) : 0;
    if (from && len < 1.2) {
      const texel = Math.max(ch.w, ch.h) / p.faces[fi].T;
      const step = Math.max(R * 0.3, texel);
      const n = Math.min(200, Math.ceil(len / step));
      for (let i = 1; i <= n; i++) d.push(fi, r4(from[0] + (c[0] - from[0]) * i / n), r4(from[1] + (c[1] - from[1]) * i / n));
    } else d.push(fi, r4(c[0]), r4(c[1]));
    emit({ o: 'dabs', id: p.id, R: r4(R), c: tool.brushColor, d });
    lastPaint = { id: p.id, f: fi, c };
  }
  function sculptAt(h) {
    if (!h) { lastSculpt = null; return; }
    const p = h.piece, R = worldRadius() / worldScale(p);
    const s = (tool.reliefMode === 'add' ? 1 : -1) * (0.004 + tool.force / 100 * 0.022);
    const pts = [];
    if (lastSculpt && lastSculpt.id === p.id) {
      const len = h.local.distanceTo(lastSculpt.v), step = R * 0.3;
      if (len < step) return;
      const n = Math.min(30, Math.ceil(len / step));
      for (let i = 1; i <= n; i++) { const v = lastSculpt.v.clone().lerp(h.local, i / n); pts.push(r4(v.x), r4(v.y), r4(v.z)); }
    } else pts.push(r4(h.local.x), r4(h.local.y), r4(h.local.z));
    emit({ o: 'sculpt', id: p.id, R: r4(R), s: r4(s), d: pts });
    lastSculpt = { id: p.id, v: h.local.clone() };
  }
  // Accroche d'une nouvelle forme (ou d'une forme déplacée) au point visé
  function anchorFrom(h) {
    const p = h.piece;
    const n = h.normal.clone().normalize();
    return { parent: p.id, anchor: { p: [r4(h.local.x / p.dims[0]), r4(h.local.y / p.dims[1]), r4(h.local.z / p.dims[2])], n: [r4(n.x), r4(n.y), r4(n.z)] } };
  }
  function showGhost(h, type, size = CHILD_DEFAULT.size, spin = 0) {
    if (!h) { if (ghost) ghost.visible = false; return; }
    if (!ghost || ghost.userData.type !== type) {
      if (ghost) { ghost.removeFromParent(); ghost.geometry.dispose(); }
      const s = SHAPES[type], info = shapeInfo(s.kind, s.dims);
      const g = buildShape(s.kind, s.dims, radiusFor(30, info.rmax));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
      geo.setIndex(g.index);
      ghost = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#7b2cf5', transparent: true, opacity: 0.5, depthWrite: false }));
      ghost.userData.type = type;
    }
    const { anchor } = anchorFrom(h);
    const par = h.piece;
    if (ghost.parent !== par.group) par.group.add(ghost);
    const n = new THREE.Vector3(...anchor.n).normalize();
    const sc = size / 100;
    ghost.scale.setScalar(sc);
    ghost.position.copy(h.local).addScaledVector(n, -bottomOf(SHAPES[type].kind, SHAPES[type].dims) * sc * 0.9);
    ghost.quaternion.setFromUnitVectors(UP, n).multiply(new THREE.Quaternion().setFromAxisAngle(UP, THREE.MathUtils.degToRad(spin)));
    ghost.visible = true;
  }
  const hideGhost = () => { if (ghost) ghost.visible = false; };

  function setTool(name) {
    if (name === 'place' && (!model.pieces.get(selected)?.parent)) name = 'move';
    tool.name = name;
    el.dataset.tool = name;
    el.querySelectorAll('[data-tool-btn]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.toolBtn === (name === 'place' ? 'move' : name))));
    canvas.style.cursor = name === 'paint' || name === 'relief' ? 'none' : name === 'add' || name === 'place' ? 'copy' : 'grab';
    if (name !== 'paint' && name !== 'relief') hideRing();
    if (name !== 'add' && name !== 'place') hideGhost();
    $('.ed-place-tip').hidden = name !== 'place';
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!interactive) {
      drag = { type: 'orbit', x: e.clientX, y: e.clientY, r: orbit.rotation.y, t: orbit.rotation.x };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    idle = false;
    const n = tool.name;
    if (n === 'paint' || n === 'relief') {
      mark();
      canvas.setPointerCapture(e.pointerId);
      drag = { type: n };
      lastPaint = lastSculpt = null;
      const h = pick(e);
      if (n === 'paint') paintAt(h); else sculptAt(h);
      return;
    }
    if (n === 'add' || n === 'place') {
      const exclude = n === 'place' ? descendants(selected) : [];
      const h = pick(e, exclude);
      if (!h) return;
      mark();
      const a = anchorFrom(h);
      if (n === 'add') {
        if (model.pieces.size >= MAX_PIECES) { flashFull(); return; }
        const id = String(model.nextId);
        emit({ o: 'add', id, ...a, props: { type: tool.addType } });
        selected = id;
      } else emit({ o: 'move', id: selected, ...a });
      hideGhost();
      setTool('move');
      refreshPanel();
      return;
    }
    const h = pick(e);
    if (!h) return;
    mark();
    canvas.setPointerCapture(e.pointerId);
    const p = h.piece;
    drag = { type: h.zone, piece: p, x: e.clientX, y: e.clientY, d0: distTo(p, e), s: { ...p.props }, v: { ...model.view }, moved: false };
    canvas.style.cursor = h.zone === 'face' ? 'grabbing' : cursorFor(h, e);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (drag?.type === 'orbit') {
      orbit.rotation.y = drag.r + (e.clientX - drag.x) * 0.01;
      orbit.rotation.x = THREE.MathUtils.clamp(drag.t + (e.clientY - drag.y) * 0.01, -1.4, 1.4);
      return;
    }
    if (!interactive) return;
    const n = tool.name;
    if (n === 'paint' || n === 'relief') {
      const h = pick(e);
      showRing(e, h);
      if (drag) { if (n === 'paint') paintAt(h); else sculptAt(h); }
      return;
    }
    if (n === 'add' || n === 'place') {
      const sel = model.pieces.get(selected);
      const h = pick(e, n === 'place' ? descendants(selected) : []);
      if (n === 'add') showGhost(h, tool.addType); else showGhost(h, sel.props.type, sel.props.size, sel.props.spin);
      showHint(e, h ? 'ed.h.add' : null);
      return;
    }
    if (!drag) {
      const h = pick(e);
      canvas.style.cursor = h ? cursorFor(h, e) : 'default';
      showHint(e, h ? HINT[h.zone] : null);
      return;
    }
    hint.classList.remove('on');
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 3) drag.moved = true;
    if (!drag.moved) return;
    const p = drag.piece;
    if (drag.type === 'face') {
      emit({ o: 'view', rot: r4(THREE.MathUtils.euclideanModulo(drag.v.rot + dx * 0.5 + 180, 360) - 180), tilt: r4(THREE.MathUtils.clamp(drag.v.tilt + dy * 0.5, -90, 90)) });
    } else if (drag.type === 'corner') {
      emit({ o: 'set', id: p.id, props: { round: r4(THREE.MathUtils.clamp(drag.s.round + (drag.d0 - distTo(p, e)) * 0.6, 0, 100)) } });
    } else if (drag.type === 'edge') {
      const [lo, hi] = p.parent ? [15, 150] : [50, 150];
      emit({ o: 'set', id: p.id, props: { size: r4(THREE.MathUtils.clamp(drag.s.size * (distTo(p, e) / Math.max(drag.d0, 20)), lo, hi)) } });
    }
    syncPanel();
  });
  function showHint(e, k) {
    if (!k) { hint.classList.remove('on'); return; }
    hint.textContent = t(k);
    const r = stage.getBoundingClientRect();
    hint.style.transform = `translate(${e.clientX - r.left + 16}px, ${e.clientY - r.top + 16}px)`;
    hint.classList.add('on');
  }
  const end = () => {
    if (drag && !drag.moved && drag.piece && interactive) {
      // Simple clic : sélectionne la forme
      selected = drag.piece.id;
      model.pieces.forEach(material);
      refreshPanel();
    }
    drag = null; lastPaint = null; lastSculpt = null;
    if (interactive) setTool(tool.name);
    fitTarget();
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', () => { hint.classList.remove('on'); hideRing(); hideGhost(); lastPointer = null; });
  canvas.addEventListener('dblclick', () => { if (!interactive) orbit.rotation.set(0, 0, 0); });

  function flashFull() {
    const tip = $('.ed-full');
    tip.hidden = false;
    clearTimeout(flashFull.t);
    flashFull.t = setTimeout(() => { tip.hidden = true; }, 2200);
  }

  /* ---------- Panneau d'options ---------- */
  el.querySelectorAll('[data-tool-btn]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.toolBtn)));
  $('[data-act="undo"]').addEventListener('click', () => { flush(); emit({ o: 'undo' }); });
  $('[data-act="clear"]').addEventListener('click', () => {
    const b = $('[data-act="clear"]');
    if (b.dataset.armed) { delete b.dataset.armed; b.classList.remove('armed'); mark(); emit({ o: 'clear' }); refreshPanel(); return; }
    b.dataset.armed = '1'; b.classList.add('armed');
    setTimeout(() => { delete b.dataset.armed; b.classList.remove('armed'); }, 2500);
  });
  $('[data-act="place"]').addEventListener('click', () => setTool('place'));
  $('[data-act="delete"]').addEventListener('click', () => { if (selected !== 'b') { mark(); emit({ o: 'del', id: selected }); selected = 'b'; refreshPanel(); } });
  $('[data-act="clearPaint"]').addEventListener('click', () => { mark(); emit({ o: 'clearPaint' }); });

  el.addEventListener('pointerdown', (e) => { if (e.target.matches('.ed-opts input[data-prop], .ed-opts input[data-view]')) mark(); });
  el.addEventListener('input', (e) => {
    const i = e.target;
    if (i.dataset.prop) {
      const v = i.type === 'range' ? Number(i.value) : i.value;
      emit({ o: 'set', id: selected, props: { [i.dataset.prop]: v } });
      syncPanel();
    } else if (i.dataset.view) {
      emit({ o: 'view', ...model.view, [i.dataset.view]: Number(i.value) });
      syncPanel();
    } else if (i.dataset.toolProp) {
      tool[i.dataset.toolProp] = i.type === 'range' ? Number(i.value) : i.value;
      syncPanel();
      if (lastPointer && (tool.name === 'paint' || tool.name === 'relief')) showRing(lastPointer, pick(lastPointer));
    }
  });
  el.addEventListener('click', (e) => {
    const sw = e.target.closest('[data-swatch]');
    if (sw) {
      const k = sw.closest('[data-swatches]').dataset.swatches;
      if (k === 'color') { mark(); emit({ o: 'set', id: selected, props: { color: sw.dataset.swatch } }); } else tool.brushColor = sw.dataset.swatch;
      syncPanel();
      return;
    }
    const sh = e.target.closest('[data-shape]');
    if (sh) {
      const k = sh.closest('[data-shapes]').dataset.shapes;
      if (k === 'type') { mark(); emit({ o: 'set', id: selected, props: { type: sh.dataset.shape } }); } else { tool.addType = sh.dataset.shape; setTool('add'); }
      syncPanel();
      return;
    }
    const rm = e.target.closest('[data-relief-mode]');
    if (rm) { tool.reliefMode = rm.dataset.reliefMode; syncPanel(); }
  });

  function refreshPanel() {
    if (!model.pieces.has(selected)) selected = 'b';
    model.pieces.forEach(material);
    syncPanel();
  }
  function syncPanel() {
    const p = model.pieces.get(selected);
    if (!p) return;
    const vals = { ...p.props };
    el.querySelectorAll('input[data-prop]').forEach((i) => setInput(i, vals[i.dataset.prop]));
    el.querySelectorAll('input[data-view]').forEach((i) => setInput(i, model.view[i.dataset.view]));
    el.querySelectorAll('input[data-tool-prop]').forEach((i) => setInput(i, tool[i.dataset.toolProp]));
    el.querySelectorAll('[data-swatches="color"] [data-swatch]').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.swatch === p.props.color)));
    el.querySelectorAll('[data-swatches="brushColor"] [data-swatch]').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.swatch === tool.brushColor)));
    el.querySelectorAll('[data-shapes="type"] [data-shape]').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.shape === p.props.type)));
    el.querySelectorAll('[data-shapes="add"] [data-shape]').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.shape === tool.addType)));
    el.querySelectorAll('[data-relief-mode]').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.reliefMode === tool.reliefMode)));
    el.classList.toggle('is-child', !!p.parent);
    const nm = $('.ed-sel-name');
    nm.textContent = `${t('shape.' + p.props.type)}${p.parent ? '' : ' · ' + t('ed.base')}`;
    $('.ed-count').textContent = `${model.pieces.size}/${MAX_PIECES}`;
  }
  function setInput(i, v) {
    if (v === undefined) return;
    if (i.type === 'range' && String(Math.round(v)) !== i.value) i.value = Math.round(v);
    if (i.type === 'color' && i.value !== v) i.value = v;
    const out = i.parentElement.querySelector('output');
    if (out) out.textContent = Math.round(v);
  }

  /* ---------- Cadrage et rendu ---------- */
  let camTarget = 7.5;
  function halfFov() {
    const v = THREE.MathUtils.degToRad(camera.fov / 2);
    return Math.min(v, Math.atan(Math.tan(v) * camera.aspect));
  }
  function fitTarget() {
    // La forme de base seule ne fait jamais reculer la caméra (comme dans le portfolio) ;
    // seules les formes collées qui dépassent du cadre l'éloignent.
    let rad = 2.9;
    if (model.pieces.size > 1) {
      const box = new THREE.Box3();
      model.pieces.forEach((p) => { if (p.parent) box.expandByObject(p.mesh); });
      const c = [box.min, box.max];
      for (const x of c) for (const y of c) for (const z of c) rad = Math.max(rad, new THREE.Vector3(x.x, y.y, z.z).length() * 1.05);
    }
    camTarget = rad / Math.sin(halfFov());
  }
  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    fitTarget();
    camera.position.z = camTarget;
  };
  const ro = new ResizeObserver(resize);
  ro.observe(stage);

  let visible = true;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
  io.observe(stage);
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    if (!visible || document.hidden) return;
    const tt = clock.getElapsedTime();
    root.position.y = idle && !reduce && opts.float ? Math.sin(tt * 1.2) * 0.08 : 0;
    if (!drag) camera.position.z += (camTarget - camera.position.z) * 0.12;
    renderer.render(scene, camera);
  });

  resetModel();
  resize();
  setTool('move');
  refreshPanel();
  setInteractive(interactive);

  function setInteractive(b) {
    if (b === interactive && el.dataset.ready) return;
    el.dataset.ready = '1';
    interactive = b;
    el.classList.toggle('readonly', !b);
    if (!b) { hideRing(); hideGhost(); canvas.style.cursor = 'grab'; } else { orbit.rotation.set(0, 0, 0); setTool(tool.name); }
    model.pieces.forEach(material);
  }

  return {
    el,
    /** Ops reçues du réseau */
    apply(ops) { ops.forEach(ingest); fitTarget(); refreshPanel(); },
    /** Journal complet (pour un joueur qui arrive en cours de manche) */
    getLog: () => log.slice(),
    load(ops) { log = []; replay([]); ops.forEach(ingest); fitTarget(); refreshPanel(); },
    reset() { queue = []; log = []; replay([]); orbit.rotation.set(0, 0, 0); idle = true; fitTarget(); refreshPanel(); },
    flush,
    setInteractive,
    setTool,
    refresh: () => { applyI18n(el); syncPanel(); },
    dispose() {
      renderer.setAnimationLoop(null);
      ro.disconnect(); io.disconnect();
      model.pieces.forEach((p) => { p.mesh.geometry.dispose(); p.faces.forEach((f) => { f.tex.dispose(); f.mat.dispose(); }); });
      renderer.dispose();
      renderer.forceContextLoss?.();
      el.remove();
    },
  };
}

/* ---------- Gabarit HTML de l'éditeur ---------- */
const slider = (attr, key, min, max, cls = '') => `<label class="ed-sl ${cls}"><span data-i18n="${key}"></span><input type="range" ${attr} min="${min}" max="${max}"><output></output></label>`;
const swatches = (target) => `<div class="ed-swatches" data-swatches="${target}">${PALETTE.map((c) => `<button type="button" class="sw" data-swatch="${c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}<label class="sw custom" data-i18n-title="ed.custom"><input type="color" data-${target === 'color' ? 'prop' : 'tool-prop'}="${target}"></label></div>`;
const shapes = (target) => `<div class="ed-shapes" data-shapes="${target}"></div>`;

function fillShapes(el) {
  const th = shapeThumbs();
  el.querySelectorAll('[data-shapes]').forEach((box) => {
    box.innerHTML = SHAPE_IDS.map((id) => `<button type="button" class="shape-btn" data-shape="${id}">${th[id] ? `<img src="${th[id]}" alt="" width="40" height="40">` : ''}<span data-i18n="shape.${id}"></span></button>`).join('');
  });
}

function template() {
  return `
  <div class="ed-side" role="toolbar">
    <button type="button" class="tool" data-tool-btn="move" data-i18n-title="ed.t.move">${icon('hand')}<span data-i18n="ed.t.move"></span></button>
    <button type="button" class="tool" data-tool-btn="paint" data-i18n-title="ed.t.paint">${icon('brush')}<span data-i18n="ed.t.paint"></span></button>
    <button type="button" class="tool" data-tool-btn="relief" data-i18n-title="ed.t.relief">${icon('mountain')}<span data-i18n="ed.t.relief"></span></button>
    <button type="button" class="tool" data-tool-btn="add" data-i18n-title="ed.t.add">${icon('plus')}<span data-i18n="ed.t.add"></span></button>
    <span class="sep"></span>
    <button type="button" class="tool small" data-act="undo" data-i18n-title="ed.undo">${icon('undo')}<span data-i18n="ed.undo"></span></button>
    <button type="button" class="tool small danger" data-act="clear" data-i18n-title="ed.clear">${icon('trash')}<span data-i18n="ed.clear"></span></button>
  </div>
  <div class="ed-stage">
    <canvas class="ed-canvas" aria-label="3D"></canvas>
    <div class="ed-hint" aria-hidden="true"></div>
    <div class="ed-ring" aria-hidden="true"></div>
    <p class="ed-orbit" data-i18n="ed.orbit"></p>
    <p class="ed-place-tip" data-i18n="ed.placeTip" hidden></p>
    <p class="ed-full" data-i18n="ed.full" hidden></p>
    <span class="ed-count"></span>
  </div>
  <div class="ed-opts">
    <div class="ed-panel" data-panel="move">
      <div class="ed-selrow">
        <span class="lbl" data-i18n="ed.selected"></span> <b class="ed-sel-name"></b>
        <span class="child-only">
          <button type="button" class="mini" data-act="place">${icon('move')}<span data-i18n="ed.place"></span></button>
          <button type="button" class="mini danger" data-act="delete">${icon('trash')}<span data-i18n="ed.delete"></span></button>
        </span>
      </div>
      <p class="ed-tip" data-i18n="ed.tip.move"></p>
      <details open><summary data-i18n="ed.g.shape"></summary>
        ${shapes('type')}
        <div class="ed-grid">
          ${slider('data-prop="round"', 'ed.round', 0, 100)}
          ${slider('data-prop="size"', 'ed.size', 15, 150)}
          ${slider('data-prop="w"', 'ed.w', 40, 220)}
          ${slider('data-prop="h"', 'ed.h', 40, 220)}
          ${slider('data-prop="d"', 'ed.d', 40, 220)}
          ${slider('data-prop="spin"', 'ed.spin', -180, 180, 'child-only')}
        </div>
      </details>
      <details><summary data-i18n="ed.g.color"></summary>
        ${swatches('color')}
        <div class="ed-grid">
          ${slider('data-prop="gloss"', 'ed.gloss', 0, 100)}
          ${slider('data-prop="metal"', 'ed.metal', 0, 100)}
        </div>
      </details>
      <details><summary data-i18n="ed.g.view"></summary>
        <div class="ed-grid">
          ${slider('data-view="rot"', 'ed.rot', -180, 180)}
          ${slider('data-view="tilt"', 'ed.tilt', -90, 90)}
        </div>
      </details>
    </div>
    <div class="ed-panel" data-panel="paint">
      <p class="ed-tip" data-i18n="ed.tip.paint"></p>
      ${swatches('brushColor')}
      <div class="ed-grid">
        ${slider('data-tool-prop="brush"', 'ed.brush', 4, 60)}
        <button type="button" class="mini" data-act="clearPaint">${icon('trash')}<span data-i18n="ed.clearPaint"></span></button>
      </div>
    </div>
    <div class="ed-panel" data-panel="relief">
      <p class="ed-tip" data-i18n="ed.tip.relief"></p>
      <div class="seg">
        <button type="button" data-relief-mode="add">${icon('up')}<span data-i18n="ed.r.add"></span></button>
        <button type="button" data-relief-mode="dig">${icon('down')}<span data-i18n="ed.r.dig"></span></button>
      </div>
      <div class="ed-grid">
        ${slider('data-tool-prop="reliefSize"', 'ed.brush', 10, 80)}
        ${slider('data-tool-prop="force"', 'ed.force', 1, 100)}
      </div>
    </div>
    <div class="ed-panel" data-panel="add">
      <p class="ed-tip" data-i18n="ed.tip.add"></p>
      ${shapes('add')}
    </div>
  </div>`;
}
