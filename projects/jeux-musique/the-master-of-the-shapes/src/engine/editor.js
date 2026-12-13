// Éditeur 3D de The Master of the Shapes : le système du portfolio (coins = arrondir,
// arêtes = taille, faces = tourner, pinceau continu, curseurs selon la position à l'écran), plus :
//  1) plusieurs formes de base, dont le cylindre,
//  2) des formes collées les unes aux autres, qu'on fait glisser directement à la souris,
//  3) un couteau : on trace un trait à travers une forme et le plus petit morceau tombe,
//  4) un pot de couleur : un clic colore toute une forme.
// Toute modification passe par une « op » : la même fonction applique les gestes locaux et
// ceux reçus du réseau, ce qui garantit que tout le monde voit exactement la même chose.

import * as THREE from 'three';
import { SHAPES, SHAPE_IDS, MAX_CUTS, shapeInfo, radiusFor, buildShape, zoneOf, bottomOf, textureSizes, polyhedron, planesOf, volumeOf } from './geometry.js';
import { t, applyI18n } from '../i18n.js';
import { icon } from '../icons.js';

export const PALETTE = ['#1b1b1f', '#ffffff', '#8d8a99', '#ff3d3d', '#ff8c1a', '#ffd23f', '#3ddc84', '#16935a', '#38c6f4', '#2251d8', '#7b2cf5', '#ff5fa2', '#8b4a2b', '#f2c79b', '#c9a6ff', '#0d7272'];
const PIECE_DEFAULT = { type: 'cube', round: 30, size: 100, w: 100, h: 100, d: 100, color: '#ff8c1a', gloss: 55, metal: 10, spin: 0 };
const CHILD_DEFAULT = { ...PIECE_DEFAULT, size: 45, color: '#7b2cf5' };
const VIEW_DEFAULT = { rot: 25, tilt: -20 };
export const MAX_PIECES = 10;

const dimsOf = (p) => SHAPES[p.type].dims.map((d, i) => d * [p.w, p.h, p.d][i] / 100);
const UP = new THREE.Vector3(0, 1, 0);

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
      geo.setAttribute('normal', new THREE.BufferAttribute(g.nrm, 3));
      geo.setIndex(g.index);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#ffb36b', roughness: 0.45 }));
      m.rotation.set(0.42, -0.62, 0);
      sc.add(m); r.render(sc, cam); sc.remove(m);
      thumbs[id] = c.toDataURL();
      geo.dispose();
    }
    r.dispose();
    r.forceContextLoss?.();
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
  const cutLine = $('.ed-cut line'), cutSvg = $('.ed-cut');
  fillShapes(el);
  applyI18n(el);

  // Réglages des outils (locaux, jamais envoyés)
  const tool = { name: 'move', brush: 18, color: '#ff3d3d', addType: 'cylindre' };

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
  const root = new THREE.Group(); orbit.add(root); // rotation choisie par le sculpteur

  const model = { view: { ...VIEW_DEFAULT }, pieces: new Map(), nextId: 1 };
  let log = [];
  let selected = 'b';

  /* ---------- Pièces ---------- */
  function makePiece(id, parent, props, anchor) {
    const p = { id, parent, props: { ...(parent ? CHILD_DEFAULT : PIECE_DEFAULT), ...props, cuts: [] }, anchor, group: new THREE.Group(), mesh: null, faces: [], geo: null };
    p.mesh = new THREE.Mesh(new THREE.BufferGeometry(), []);
    p.mesh.userData.piece = p;
    p.group.add(p.mesh);
    model.pieces.set(id, p);
    buildType(p);
    attach(p);
    return p;
  }
  // (Re)crée les textures pour le type de forme courant
  function buildType(p) {
    p.faces.forEach((f) => { f.tex.dispose(); f.mat.dispose(); });
    p.faces = [];
    p.props.cuts = [];
    p.kind = SHAPES[p.props.type].kind;
    ensureFaces(p);
    rebuildGeo(p);
  }
  // Une texture par face ; une coupe ajoute une face sans toucher à la peinture des autres
  function ensureFaces(p) {
    const sizes = textureSizes(p.kind, dimsOf(p.props), p.props.cuts, p.parent ? 128 : 256);
    for (let i = p.faces.length; i < sizes.length; i++) {
      const [Tw, Th] = sizes[i];
      const paint = document.createElement('canvas'); paint.width = Tw; paint.height = Th;
      const view = document.createElement('canvas'); view.width = Tw; view.height = Th;
      const tex = new THREE.CanvasTexture(view); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const mat = new THREE.MeshStandardMaterial({ map: tex });
      const f = { Tw, Th, paint, pctx: paint.getContext('2d'), view, vctx: view.getContext('2d'), tex, mat };
      p.faces.push(f);
      composite(p, f);
    }
    p.mesh.material = p.faces.map((f) => f.mat);
    material(p);
  }
  function rebuildGeo(p) {
    const dims = dimsOf(p.props);
    p.info = shapeInfo(p.kind, dims, p.props.cuts);
    p.dims = dims;
    p.r = radiusFor(p.props.round, p.info.rmax);
    p.geo = buildShape(p.kind, dims, p.r, p.props.cuts);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p.geo.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(p.geo.nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(p.geo.uv, 2));
    g.setIndex(p.geo.index);
    p.geo.groups.forEach((gr) => g.addGroup(gr.start, gr.count, gr.materialIndex));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    p.mesh.geometry.dispose();
    p.mesh.geometry = g;
    // Les formes collées suivent les dimensions de leur support
    model.pieces.forEach((c) => { if (c.parent === p.id) attach(c); });
  }
  function composite(p, f) {
    f.vctx.fillStyle = p.props.color; f.vctx.fillRect(0, 0, f.Tw, f.Th);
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

  /* ---------- Peinture (dépliage de face en face, même sur les côtés étroits du cylindre) ---------- */
  function disc(p, fi, c, R, color) {
    const f = p.faces[fi], ch = p.geo.charts[fi];
    if (!f) return;
    const x = (c[0] - ch.u0) / ch.w * f.Tw, y = (1 - (c[1] - ch.v0) / ch.h) * f.Th;
    const rx = R / ch.w * f.Tw, ry = R / ch.h * f.Th;
    if (x + rx < 0 || y + ry < 0 || x - rx > f.Tw || y - ry > f.Th) return;
    for (const ctx of [f.pctx, f.vctx]) {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.ellipse(x, y, Math.max(rx, 0.6), Math.max(ry, 0.6), 0, 0, Math.PI * 2); ctx.fill();
    }
    f.tex.needsUpdate = true;
  }
  function dab(p, fi, c, R, color) {
    // Parcours en largeur : la touche déborde sur toutes les faces qu'elle atteint
    const seen = new Set([fi]), queue = [[fi, c]];
    while (queue.length) {
      const [f, at] = queue.shift();
      disc(p, f, at, R, color);
      for (const l of p.geo.links[f] || []) {
        if (seen.has(l.to) || l.out(at) <= l.half - R) continue;
        seen.add(l.to);
        queue.push([l.to, l.map(at)]);
      }
    }
  }

  /* ---------- Coupe ---------- */
  // Les coupes sont des plans n·x ≤ d dans l'espace « unité » de la forme : on garde le gros morceau
  function cutPiece(p, c) {
    if (p.props.cuts.length >= MAX_CUTS) return;
    p.props.cuts = [...p.props.cuts, c];
    ensureFaces(p);
    rebuildGeo(p);
  }

  /* ---------- Application des ops (gestes locaux et réseau) ---------- */
  function applyOp(op) {
    switch (op.o) {
      case 'view':
        model.view = { rot: op.rot, tilt: op.tilt };
        root.rotation.set(THREE.MathUtils.degToRad(op.tilt), THREE.MathUtils.degToRad(op.rot), 0);
        break;
      case 'add': {
        if (model.pieces.has(op.id) || !model.pieces.has(op.parent) || model.pieces.size >= MAX_PIECES) break;
        makePiece(op.id, op.parent, op.props, op.anchor);
        model.nextId = Math.max(model.nextId, Number(op.id) + 1 || 0);
        break;
      }
      case 'set': {
        const p = model.pieces.get(op.id);
        if (!p) break;
        const before = { ...p.props };
        const { cuts, ...props } = op.props; // les coupes ne passent que par l'op « cut »
        Object.assign(p.props, props);
        if (props.type && props.type !== before.type) {
          // Nouvelle forme : dimensions remises à 100 %, peinture et coupes repartent de zéro
          Object.assign(p.props, { w: 100, h: 100, d: 100 }, props);
          buildType(p);
        } else if (['round', 'w', 'h', 'd'].some((k) => k in props && props[k] !== before[k])) rebuildGeo(p);
        if ('color' in props) p.faces.forEach((f) => composite(p, f));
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
      case 'cut': { const p = model.pieces.get(op.id); if (p && Array.isArray(op.c) && op.c.length === 4 && op.c.every(Number.isFinite)) cutPiece(p, op.c); break; }
      case 'clearPaint': model.pieces.forEach((p) => p.faces.forEach((f) => { f.pctx.clearRect(0, 0, f.Tw, f.Th); composite(p, f); })); break;
      case 'clear': resetModel(); break;
      default: break;
    }
  }
  function resetModel() {
    [...model.pieces.keys()].filter((k) => k !== 'b').forEach((k) => model.pieces.has(k) && removePiece(k));
    const b = model.pieces.get('b');
    if (b) { b.props = { ...PIECE_DEFAULT, cuts: [] }; buildType(b); attach(b); } else makePiece('b', null, {}, null);
    applyOp({ o: 'view', ...VIEW_DEFAULT });
    model.nextId = 1;
    selected = 'b';
  }

  // Journal : sert à synchroniser les retardataires et à annuler (on rejoue tout jusqu'au dernier repère)
  const sameKeys = (a, b) => Object.keys(a).join() === Object.keys(b).join();
  // Une op qui remplace la précédente (même geste continu) plutôt que de s'y ajouter
  const replaces = (last, op) => last && ((op.o === 'view' && last.o === 'view')
    || (op.o === 'set' && last.o === 'set' && last.id === op.id && sameKeys(last.props, op.props) && !('type' in op.props))
    || (op.o === 'move' && last.o === 'move' && last.id === op.id));
  function record(op) {
    const last = log[log.length - 1];
    if (op.o === 'dabs' && last?.o === 'dabs' && last.id === op.id && last.R === op.R && last.c === op.c) { last.d = last.d.concat(op.d); return; }
    if (replaces(last, op)) log[log.length - 1] = op;
    else if (op.o === 'mark' && last?.o === 'mark') return;
    else log.push(op);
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

  // File d'envoi : les ops locales partent par paquets
  let queue = [];
  let flushTimer = null;
  function emit(op) {
    ingest(op);
    const last = queue[queue.length - 1];
    if (last && op.o === 'dabs' && last.o === 'dabs' && last.id === op.id && last.R === op.R && last.c === op.c) last.d.push(...op.d);
    else if (replaces(last, op)) queue[queue.length - 1] = op;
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
  function setRay(x, y) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }
  function pickAt(x, y, exclude = []) {
    setRay(x, y);
    const meshes = [...model.pieces.values()].filter((p) => !exclude.includes(p.id)).map((p) => p.mesh);
    const hit = ray.intersectObjects(meshes, false)[0];
    if (!hit) return null;
    const p = hit.object.userData.piece;
    const local = p.mesh.worldToLocal(hit.point.clone());
    const z = zoneOf(p.info, p.dims, local);
    return { ...z, piece: p, local, uv: hit.uv, face: hit.face.materialIndex, normal: hit.face.normal.clone(), dist: hit.distance };
  }
  const pick = (e, exclude) => pickAt(e.clientX, e.clientY, exclude);
  const screenOf = (v) => {
    const r = canvas.getBoundingClientRect();
    const pr = v.clone().project(camera);
    return [r.left + (pr.x + 1) / 2 * r.width, r.top + (1 - pr.y) / 2 * r.height];
  };
  const centerOf = (p) => screenOf(p.group.getWorldPosition(new THREE.Vector3()));
  const distTo = (p, e) => { const [cx, cy] = centerOf(p); return Math.hypot(e.clientX - cx, e.clientY - cy); };

  // Curseurs : la logique du portfolio (arête ↔/↕, coin ⤢/⤡, vers le centre de la forme)
  function cursorFor(h, e) {
    if (h.zone === 'face') return h.piece.parent ? 'move' : 'grab';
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

  /* ---------- Surbrillance de la zone visée (arête ou coin), sur la surface arrondie ---------- */
  const hlMat = new THREE.MeshBasicMaterial({ color: '#ffd23f', depthTest: false, transparent: true, opacity: 0.95 });
  const hlEdge = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1), hlMat);
  const hlDot = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), hlMat);
  hlEdge.renderOrder = hlDot.renderOrder = 10;
  // Point de la surface arrondie au droit d'un point d'arête / de coin du polyèdre
  function onSurface(x, normals, r) {
    const ns = normals.slice(0, 3);
    let u;
    if (ns.length === 2) { const [a, b] = ns; u = a.clone().add(b).divideScalar(1 + a.dot(b)); } else {
      const m = new THREE.Matrix3().set(ns[0].x, ns[0].y, ns[0].z, ns[1].x, ns[1].y, ns[1].z, ns[2].x, ns[2].y, ns[2].z);
      if (Math.abs(m.determinant()) < 1e-6) u = ns[0].clone(); else u = new THREE.Vector3(1, 1, 1).applyMatrix3(m.invert());
    }
    const mid = new THREE.Vector3(); normals.forEach((n) => mid.add(n)); mid.normalize();
    return x.clone().addScaledVector(u, -r).addScaledVector(mid, r);
  }
  function showHighlight(h) {
    hlEdge.removeFromParent(); hlDot.removeFromParent();
    if (!h || h.zone === 'face' || !interactive) return;
    const p = h.piece, w = 0.045 / worldScale(p);
    if (h.zone === 'edge') {
      const a = onSurface(h.a, h.normals, p.r), b = onSurface(h.b, h.normals, p.r);
      hlEdge.position.copy(a).add(b).multiplyScalar(0.5);
      hlEdge.scale.set(w, a.distanceTo(b), w);
      hlEdge.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
      p.mesh.add(hlEdge);
    } else {
      hlDot.position.copy(onSurface(h.feature, h.normals, p.r));
      hlDot.scale.setScalar(w * 2.4);
      p.mesh.add(hlDot);
    }
  }

  /* ---------- Cercle du pinceau : taille exacte de ce qui sera déposé ---------- */
  const worldRadius = () => tool.brush / 256;
  let lastPointer = null;
  function showRing(e, h) {
    lastPointer = e;
    const r = stage.getBoundingClientRect();
    const dist = h ? h.dist : camera.position.length() - 1;
    const ppu = (stage.clientHeight / 2) / (dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const d = 2 * worldRadius() * ppu;
    ring.style.width = ring.style.height = `${d}px`;
    ring.style.transform = `translate(${e.clientX - r.left - d / 2}px, ${e.clientY - r.top - d / 2}px)`;
    ring.style.borderColor = tool.color;
    ring.classList.toggle('miss', !h);
    ring.classList.add('on');
  }
  const hideRing = () => ring.classList.remove('on');

  /* ---------- Gestes ---------- */
  let drag = null, idle = true, lastPaint = null;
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
        const l = p.geo.links[lastPaint.f]?.find((k) => k.to === fi);
        if (l) from = l.map(lastPaint.c);
      }
    }
    const d = [];
    const len = from ? Math.hypot(c[0] - from[0], c[1] - from[1]) : 0;
    if (from && len < 1.2) {
      const texel = Math.max(ch.w / p.faces[fi].Tw, ch.h / p.faces[fi].Th);
      const step = Math.max(R * 0.3, texel);
      const n = Math.min(200, Math.ceil(len / step));
      for (let i = 1; i <= n; i++) d.push(fi, r4(from[0] + (c[0] - from[0]) * i / n), r4(from[1] + (c[1] - from[1]) * i / n));
    } else d.push(fi, r4(c[0]), r4(c[1]));
    emit({ o: 'dabs', id: p.id, R: r4(R), c: tool.color, d });
    lastPaint = { id: p.id, f: fi, c };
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

  /* ---------- Couteau : un trait à l'écran = un plan qui passe par l'œil ---------- */
  const chipMat = new THREE.MeshBasicMaterial({ color: '#ff3d3d', transparent: true, opacity: 0.5, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
  const chipLineMat = new THREE.LineBasicMaterial({ color: '#2a0a5e', depthTest: false });
  let chip = null;
  const rayDir = (x, y) => { setRay(x, y); return ray.ray.direction.clone(); };
  function planCut(x0, y0, x1, y1) {
    if (Math.hypot(x1 - x0, y1 - y0) < 12) return null;
    // Forme visée : celle que le trait traverse le plus
    const votes = new Map();
    for (let i = 0; i <= 16; i++) {
      const h = pickAt(x0 + (x1 - x0) * i / 16, y0 + (y1 - y0) * i / 16);
      if (h) votes.set(h.piece, (votes.get(h.piece) || 0) + 1);
    }
    if (!votes.size) return { miss: true };
    const p = [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0];
    if (p.props.cuts.length >= MAX_CUTS) return { full: true };
    // Plan monde contenant l'œil et les deux rayons, ramené dans l'espace « unité » de la forme
    const O = camera.position.clone();
    const N = new THREE.Vector3().crossVectors(rayDir(x0, y0), rayDir(x1, y1));
    if (N.lengthSq() < 1e-12) return null;
    N.normalize();
    p.mesh.updateWorldMatrix(true, false);
    const mw = p.mesh.matrixWorld, A = new THREE.Matrix3().setFromMatrix4(mw);
    const tr = new THREE.Vector3().setFromMatrixPosition(mw);
    const nl = N.clone().applyMatrix3(A.clone().transpose());
    const dl = N.dot(O) - N.dot(tr);
    const nu = nl.clone().multiply(new THREE.Vector3(...p.dims));
    const k = nu.length();
    let c = [nu.x / k, nu.y / k, nu.z / k, dl / k];
    // On garde le plus gros morceau
    const vol = (cc) => volumeOf(polyhedron(planesOf(p.kind, p.dims, [...p.props.cuts, cc])));
    const flip = (cc) => cc.map((v) => -v);
    const v1 = vol(c), v2 = vol(flip(c));
    if (v1 < v2) c = flip(c);
    const small = Math.min(v1, v2), big = Math.max(v1, v2);
    if (small < 0.01 * (small + big)) return { miss: true };
    return { p, c: c.map(r4), chip: polyhedron(planesOf(p.kind, p.dims, [...p.props.cuts, flip(c)])) };
  }
  function showChip(plan) {
    if (chip) { chip.removeFromParent(); chip.traverse((o) => o.geometry?.dispose()); chip = null; }
    cutSvg.classList.toggle('bad', !!plan && !plan.p);
    if (!plan?.p) return;
    const { V, F } = plan.chip, pos = [], line = [];
    F.forEach(({ idx }) => {
      for (let k = 1; k < idx.length - 1; k++) [idx[0], idx[k], idx[k + 1]].forEach((i) => pos.push(V[i].x, V[i].y, V[i].z));
      idx.forEach((i, k) => { const j = idx[(k + 1) % idx.length]; line.push(V[i].x, V[i].y, V[i].z, V[j].x, V[j].y, V[j].z); });
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(line, 3));
    chip = new THREE.Mesh(g, chipMat);
    chip.add(new THREE.LineSegments(lg, chipLineMat));
    chip.renderOrder = 5;
    plan.p.mesh.add(chip);
  }
  function drawCutLine(x0, y0, x1, y1) {
    const r = stage.getBoundingClientRect();
    cutLine.setAttribute('x1', x0 - r.left); cutLine.setAttribute('y1', y0 - r.top);
    cutLine.setAttribute('x2', x1 - r.left); cutLine.setAttribute('y2', y1 - r.top);
    cutSvg.classList.add('on');
  }
  const hideCut = () => { cutSvg.classList.remove('on', 'bad'); showChip(null); };

  function setTool(name) {
    if (name === 'place' && (!model.pieces.get(selected)?.parent)) name = 'move';
    tool.name = name;
    el.dataset.tool = name;
    el.querySelectorAll('[data-tool-btn]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.toolBtn === (name === 'place' ? 'move' : name))));
    canvas.style.cursor = name === 'paint' ? 'none' : name === 'add' || name === 'place' ? 'copy' : name === 'cut' ? 'crosshair' : name === 'fill' ? 'cell' : 'grab';
    if (name !== 'paint') hideRing();
    if (name !== 'add' && name !== 'place') hideGhost();
    if (name !== 'cut') hideCut();
    if (name !== 'move') showHighlight(null);
    $('.ed-place-tip').hidden = name !== 'place';
  }
  function flashTip(k) {
    const tip = $('.ed-full');
    tip.textContent = t(k);
    tip.hidden = false;
    clearTimeout(flashTip.t);
    flashTip.t = setTimeout(() => { tip.hidden = true; }, 2200);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!interactive) {
      drag = { type: 'orbit', x: e.clientX, y: e.clientY, r: orbit.rotation.y, t: orbit.rotation.x };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    idle = false;
    const n = tool.name;
    if (n === 'paint') {
      mark();
      canvas.setPointerCapture(e.pointerId);
      drag = { type: n };
      lastPaint = null;
      paintAt(pick(e));
      return;
    }
    if (n === 'cut') {
      canvas.setPointerCapture(e.pointerId);
      drag = { type: 'cut', x: e.clientX, y: e.clientY, plan: null };
      drawCutLine(e.clientX, e.clientY, e.clientX, e.clientY);
      return;
    }
    if (n === 'fill') {
      const h = pick(e);
      if (!h) return;
      mark();
      selected = h.piece.id;
      emit({ o: 'set', id: h.piece.id, props: { color: tool.color } });
      refreshPanel();
      return;
    }
    if (n === 'add' || n === 'place') {
      const exclude = n === 'place' ? descendants(selected) : [];
      const h = pick(e, exclude);
      if (!h) return;
      mark();
      const a = anchorFrom(h);
      if (n === 'add') {
        if (model.pieces.size >= MAX_PIECES) { flashTip('ed.full'); return; }
        const id = String(model.nextId);
        emit({ o: 'add', id, ...a, props: { type: tool.addType } });
        selected = id;
      } else emit({ o: 'move', id: selected, ...a });
      hideGhost();
      setTool('move');
      refreshPanel();
      return;
    }
    // Bouger : vide = tourner la vue, face d'une forme collée = la faire glisser, coin / arête = régler
    const h = pick(e);
    mark();
    canvas.setPointerCapture(e.pointerId);
    if (!h) { drag = { type: 'face', x: e.clientX, y: e.clientY, v: { ...model.view }, moved: false }; canvas.style.cursor = 'grabbing'; return; }
    const p = h.piece;
    const type = h.zone === 'face' && p.parent ? 'slide' : h.zone;
    drag = { type, piece: p, x: e.clientX, y: e.clientY, d0: distTo(p, e), s: { ...p.props }, v: { ...model.view }, moved: false };
    canvas.style.cursor = type === 'face' ? 'grabbing' : cursorFor(h, e);
  });

  let cutRaf = 0;
  canvas.addEventListener('pointermove', (e) => {
    if (drag?.type === 'orbit') {
      orbit.rotation.y = drag.r + (e.clientX - drag.x) * 0.01;
      orbit.rotation.x = THREE.MathUtils.clamp(drag.t + (e.clientY - drag.y) * 0.01, -1.4, 1.4);
      return;
    }
    if (!interactive) return;
    const n = tool.name;
    if (n === 'paint') {
      const h = pick(e);
      showRing(e, h);
      if (drag) paintAt(h);
      return;
    }
    if (n === 'cut') {
      if (!drag) { showHint(e, 'ed.h.cut'); return; }
      hint.classList.remove('on');
      drawCutLine(drag.x, drag.y, e.clientX, e.clientY);
      drag.ex = e.clientX; drag.ey = e.clientY;
      if (!cutRaf) cutRaf = requestAnimationFrame(() => {
        cutRaf = 0;
        if (drag?.type !== 'cut') return;
        drag.plan = planCut(drag.x, drag.y, drag.ex, drag.ey);
        showChip(drag.plan);
      });
      return;
    }
    if (n === 'fill') { const h = pick(e); showHint(e, h ? 'ed.h.fill' : null); return; }
    if (n === 'add' || n === 'place') {
      const sel = model.pieces.get(selected);
      const h = pick(e, n === 'place' ? descendants(selected) : []);
      if (n === 'add') showGhost(h, tool.addType); else showGhost(h, sel.props.type, sel.props.size, sel.props.spin);
      showHint(e, h ? 'ed.h.add' : null);
      return;
    }
    if (!drag) {
      const h = pick(e);
      canvas.style.cursor = h ? cursorFor(h, e) : 'grab';
      showHighlight(h);
      showHint(e, h ? (h.zone === 'face' ? (h.piece.parent ? 'ed.h.slide' : 'ed.h.face') : `ed.h.${h.zone}`) : null);
      return;
    }
    hint.classList.remove('on');
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 3) drag.moved = true;
    if (!drag.moved) return;
    const p = drag.piece;
    if (drag.type === 'face') {
      emit({ o: 'view', rot: r4(THREE.MathUtils.euclideanModulo(drag.v.rot + dx * 0.5 + 180, 360) - 180), tilt: r4(THREE.MathUtils.clamp(drag.v.tilt + dy * 0.5, -90, 90)) });
    } else if (drag.type === 'slide') {
      // La forme suit la souris sur les autres formes
      const h = pick(e, descendants(p.id));
      if (h) emit({ o: 'move', id: p.id, ...anchorFrom(h) });
    } else if (drag.type === 'corner') {
      emit({ o: 'set', id: p.id, props: { round: r4(THREE.MathUtils.clamp(drag.s.round + (drag.d0 - distTo(p, e)) * 0.6, 0, 100)) } });
      showHighlight(null);
    } else if (drag.type === 'edge') {
      const [lo, hi] = p.parent ? [15, 150] : [50, 150];
      emit({ o: 'set', id: p.id, props: { size: r4(THREE.MathUtils.clamp(drag.s.size * (distTo(p, e) / Math.max(drag.d0, 20)), lo, hi)) } });
      showHighlight(null);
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
  const end = (e) => {
    if (drag?.type === 'cut') {
      const plan = e && e.type === 'pointerup' ? planCut(drag.x, drag.y, e.clientX, e.clientY) : null;
      hideCut();
      if (plan?.p) { mark(); emit({ o: 'cut', id: plan.p.id, c: plan.c }); selected = plan.p.id; refreshPanel(); } else if (plan?.full) flashTip('ed.cutMax'); else if (plan?.miss) flashTip('ed.cutMiss');
    } else if (drag && !drag.moved && drag.piece && interactive) {
      // Simple clic : sélectionne la forme
      selected = drag.piece.id;
      refreshPanel();
    }
    drag = null; lastPaint = null;
    if (interactive) setTool(tool.name);
    fitTarget();
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', () => { hint.classList.remove('on'); hideRing(); hideGhost(); if (!drag) showHighlight(null); lastPointer = null; });
  canvas.addEventListener('dblclick', () => { if (!interactive) orbit.rotation.set(0, 0, 0); });
  // Molette sur une forme : taille (Maj : arrondi). Ailleurs, la page défile normalement.
  let lastWheel = 0;
  canvas.addEventListener('wheel', (e) => {
    if (!interactive || tool.name !== 'move') return;
    const h = pick(e);
    if (!h) return;
    e.preventDefault();
    const p = h.piece, now = performance.now();
    if (now - lastWheel > 600) mark();
    lastWheel = now;
    const step = -Math.sign(e.deltaY);
    selected = p.id;
    if (e.shiftKey) emit({ o: 'set', id: p.id, props: { round: THREE.MathUtils.clamp(Math.round(p.props.round + step * 5), 0, 100) } });
    else {
      const [lo, hi] = p.parent ? [15, 150] : [50, 150];
      emit({ o: 'set', id: p.id, props: { size: THREE.MathUtils.clamp(Math.round(p.props.size * (1 + step * 0.06)), lo, hi) } });
    }
    refreshPanel();
    fitTarget();
  }, { passive: false });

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
      if (lastPointer && tool.name === 'paint') showRing(lastPointer, pick(lastPointer));
    }
  });
  el.addEventListener('click', (e) => {
    const sw = e.target.closest('[data-swatch]');
    if (sw) {
      const k = sw.closest('[data-swatches]').dataset.swatches;
      if (k === 'color') { mark(); emit({ o: 'set', id: selected, props: { color: sw.dataset.swatch } }); } else tool.color = sw.dataset.swatch;
      syncPanel();
      return;
    }
    const sh = e.target.closest('[data-shape]');
    if (sh) {
      const k = sh.closest('[data-shapes]').dataset.shapes;
      if (k === 'type') { mark(); emit({ o: 'set', id: selected, props: { type: sh.dataset.shape } }); } else { tool.addType = sh.dataset.shape; setTool('add'); }
      syncPanel();
    }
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
    el.querySelectorAll('[data-swatches="tool"] [data-swatch]').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.swatch === tool.color)));
    el.querySelectorAll('[data-shapes="type"] [data-shape]').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.shape === p.props.type)));
    el.querySelectorAll('[data-shapes="add"] [data-shape]').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.shape === tool.addType)));
    el.querySelectorAll('.ed-cur').forEach((s) => s.style.setProperty('--c', s.dataset.of === 'tool' ? tool.color : p.props.color));
    el.classList.toggle('is-child', !!p.parent);
    $('.ed-sel-name').textContent = `${t('shape.' + p.props.type)}${p.parent ? '' : ' · ' + t('ed.base')}`;
    $('.ed-count').textContent = `${model.pieces.size}/${MAX_PIECES}`;
    $('.ed-cuts').textContent = p.props.cuts.length ? `${t('ed.cuts')} ${p.props.cuts.length}/${MAX_CUTS}` : '';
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
  const t0 = performance.now();
  renderer.setAnimationLoop(() => {
    if (!visible || document.hidden) return;
    const tt = (performance.now() - t0) / 1000;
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
    if (!b) { hideRing(); hideGhost(); hideCut(); showHighlight(null); canvas.style.cursor = 'grab'; } else { orbit.rotation.set(0, 0, 0); setTool(tool.name); }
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
const swatches = (target) => `<div class="ed-swatches" data-swatches="${target}">${PALETTE.map((c) => `<button type="button" class="sw" data-swatch="${c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}<label class="sw custom" data-i18n-title="ed.custom"><input type="color" data-${target === 'color' ? 'prop' : 'tool-prop'}="color"></label></div>`;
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
    <button type="button" class="tool" data-tool-btn="fill" data-i18n-title="ed.t.fill">${icon('bucket')}<span data-i18n="ed.t.fill"></span></button>
    <button type="button" class="tool" data-tool-btn="paint" data-i18n-title="ed.t.paint">${icon('brush')}<span data-i18n="ed.t.paint"></span></button>
    <button type="button" class="tool" data-tool-btn="cut" data-i18n-title="ed.t.cut">${icon('knife')}<span data-i18n="ed.t.cut"></span></button>
    <button type="button" class="tool" data-tool-btn="add" data-i18n-title="ed.t.add">${icon('plus')}<span data-i18n="ed.t.add"></span></button>
    <span class="sep"></span>
    <button type="button" class="tool small" data-act="undo" data-i18n-title="ed.undo">${icon('undo')}<span data-i18n="ed.undo"></span></button>
    <button type="button" class="tool small danger" data-act="clear" data-i18n-title="ed.clear">${icon('trash')}<span data-i18n="ed.clear"></span></button>
  </div>
  <div class="ed-stage">
    <canvas class="ed-canvas" aria-label="3D"></canvas>
    <svg class="ed-cut" aria-hidden="true"><line></line></svg>
    <div class="ed-hint" aria-hidden="true"></div>
    <div class="ed-ring" aria-hidden="true"></div>
    <p class="ed-orbit" data-i18n="ed.orbit"></p>
    <p class="ed-place-tip" data-i18n="ed.placeTip" hidden></p>
    <p class="ed-full" hidden></p>
    <span class="ed-count"></span>
  </div>
  <div class="ed-opts">
    <div class="ed-panel" data-panel="move">
      <div class="ed-selrow">
        <span class="lbl" data-i18n="ed.selected"></span> <b class="ed-sel-name"></b> <span class="ed-cuts"></span>
        <span class="child-only">
          <button type="button" class="mini" data-act="place">${icon('move')}<span data-i18n="ed.place"></span></button>
          <button type="button" class="mini danger" data-act="delete">${icon('trash')}<span data-i18n="ed.delete"></span></button>
        </span>
      </div>
      <p class="ed-tip" data-i18n="ed.tip.move"></p>
      <div class="ed-colorrow"><span class="lbl"><i class="ed-cur" data-of="piece"></i><span data-i18n="ed.colorOf"></span></span>${swatches('color')}</div>
      <details><summary data-i18n="ed.g.shape"></summary>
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
      <details><summary data-i18n="ed.g.material"></summary>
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
    <div class="ed-panel" data-panel="fill">
      <p class="ed-tip" data-i18n="ed.tip.fill"></p>
      ${swatches('tool')}
    </div>
    <div class="ed-panel" data-panel="paint">
      <p class="ed-tip" data-i18n="ed.tip.paint"></p>
      ${swatches('tool')}
      <div class="ed-grid">
        ${slider('data-tool-prop="brush"', 'ed.brush', 4, 60)}
        <button type="button" class="mini" data-act="clearPaint">${icon('trash')}<span data-i18n="ed.clearPaint"></span></button>
      </div>
    </div>
    <div class="ed-panel" data-panel="cut">
      <p class="ed-tip" data-i18n="ed.tip.cut"></p>
    </div>
    <div class="ed-panel" data-panel="add">
      <p class="ed-tip" data-i18n="ed.tip.add"></p>
      ${shapes('add')}
    </div>
  </div>`;
}
