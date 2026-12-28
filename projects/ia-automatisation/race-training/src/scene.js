// La scène 3D : l'établi, le grand tableau bleu quadrillé, le crayon qui suit la souris,
// le trait rouge, puis le circuit, les petites voitures et leurs rayons capteurs.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HALF, gateShut, PUDDLE_K } from './track.js';
import { RAYS, standings } from './sim.js';

export const BOARD_W = 120, BOARD_H = 75;
const MAX_CARS = 300;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

const CAR_COLORS = ['#ff7a1a', '#22c55e', '#ffd23f', '#3ec6ff', '#ff5d8f', '#a78bfa', '#ffffff', '#ff4d4d'];

// ---------- textures dessinées en Canvas (aucun fichier image à charger) ----------
function boardTexture() {
  const c = document.createElement('canvas'), W = 2048, H = Math.round(2048 * BOARD_H / BOARD_W);
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, W, H);
  grd.addColorStop(0, '#1f5fc4'); grd.addColorStop(1, '#174ea6');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  const u = W / BOARD_W;
  for (let x = 0; x <= BOARD_W; x++) {
    g.strokeStyle = x % 10 === 0 ? 'rgba(255,255,255,.34)' : x % 5 === 0 ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.08)';
    g.lineWidth = x % 10 === 0 ? 2.4 : 1.2;
    g.beginPath(); g.moveTo(x * u, 0); g.lineTo(x * u, H); g.stroke();
  }
  for (let y = 0; y <= BOARD_H; y++) {
    g.strokeStyle = y % 10 === 0 ? 'rgba(255,255,255,.34)' : y % 5 === 0 ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.08)';
    g.lineWidth = y % 10 === 0 ? 2.4 : 1.2;
    g.beginPath(); g.moveTo(0, y * u); g.lineTo(W, y * u); g.stroke();
  }
  // règle graduée en bas et petites annotations d'atelier
  g.fillStyle = 'rgba(255,255,255,.55)'; g.font = `${Math.round(u * 1.3)}px "Space Grotesk Variable", sans-serif`;
  for (let x = 10; x < BOARD_W; x += 10) g.fillText(String(x), x * u + 6, H - u * 0.8);
  g.save(); g.translate(u * 3, u * 4); g.rotate(-0.04);
  g.font = `600 ${Math.round(u * 2.2)}px "Space Grotesk Variable", sans-serif`; g.fillStyle = 'rgba(255,255,255,.42)';
  g.fillText('RACE TRAINING · BLUEPRINT N° 01', 0, 0); g.restore();
  g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 3;
  g.beginPath(); g.arc(W - u * 7, u * 7, u * 3.2, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(W - u * 7, u * 2.6); g.lineTo(W - u * 7, u * 11.4); g.moveTo(W - u * 11.4, u * 7); g.lineTo(W - u * 2.6, u * 7); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function woodTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#c99561'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 260; i++) {
    const y = Math.random() * 1024, a = 0.04 + Math.random() * 0.08;
    g.strokeStyle = Math.random() < 0.5 ? `rgba(120,70,30,${a})` : `rgba(255,230,190,${a})`;
    g.lineWidth = 1 + Math.random() * 5;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= 1024; x += 64) g.lineTo(x, y + Math.sin(x / 140 + i) * 6);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
  return t;
}

// ---------- des outils d'atelier posés sur l'établi, autour du tableau ----------
function addTools(scene) {
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
  const steel = M('#c9ccd2', { metalness: 0.85, roughness: 0.3 }), dark = M('#2b2d33', { metalness: 0.6, roughness: 0.4 });
  const BENCH = -1.2;
  const put = (obj, x, z, ry) => { obj.position.set(x, BENCH, z); obj.rotation.y = ry; obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(obj); };
  const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
  // marteau : manche en bois fuselé, poignée caoutchouc, tête en acier à deux pannes de frappe
  const hammer = new THREE.Group();
  const wood = M('#b98252', { roughness: 0.7 }), rubber = M('#1d1f24', { roughness: 0.9 });
  const hd = mesh(new THREE.CylinderGeometry(0.42, 0.55, 11, 14), wood, 0, 0.6, 0); hd.rotation.z = Math.PI / 2; hammer.add(hd);
  const grip = mesh(new THREE.CylinderGeometry(0.62, 0.68, 4.2, 16), rubber, -3.3, 0.66, 0); grip.rotation.z = Math.PI / 2; hammer.add(grip);
  for (let k = 0; k < 5; k++) { const rg = mesh(new THREE.TorusGeometry(0.66, 0.06, 6, 18), rubber, -4.9 + k * 0.8, 0.66, 0); rg.rotation.y = Math.PI / 2; hammer.add(rg); }
  const endCap = mesh(new THREE.SphereGeometry(0.7, 16, 10), rubber, -5.45, 0.66, 0); endCap.scale.set(0.45, 1, 1); hammer.add(endCap);
  // tête : corps, collet et deux pannes rondes de frappe
  const headM = M('#8f949c', { metalness: 0.9, roughness: 0.28 });
  hammer.add(mesh(new RoundedBoxGeometry(1.5, 1.5, 2.2, 2, 0.2), headM, 5.4, 0.78, 0));
  hammer.add(mesh(new THREE.BoxGeometry(1.56, 0.36, 1.2), dark, 5.4, 1.55, 0));
  // une panne de chaque côté : tête symétrique, comme une massette
  for (const sz of [1, -1]) {
    const neck = mesh(new THREE.CylinderGeometry(0.62, 0.72, 1.3, 18), headM, 5.4, 0.78, sz * 1.65); neck.rotation.x = sz * Math.PI / 2; hammer.add(neck);
    const face = mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.4, 24), steel, 5.4, 0.78, sz * 2.45); face.rotation.x = Math.PI / 2; hammer.add(face);
  }
  put(hammer, BOARD_W / 2 - 24, BOARD_H / 2 + 5.2, Math.PI + 0.1);
  // tournevis : manche orange, tige en acier
  const sd = new THREE.Group();
  const handle = mesh(new THREE.CylinderGeometry(0.75, 0.75, 4.2, 6), M('#ff7a1a', { flatShading: true })); handle.rotation.z = Math.PI / 2; handle.position.set(0, 0.75, 0); sd.add(handle);
  const shaft = mesh(new THREE.CylinderGeometry(0.18, 0.18, 5, 12), steel); shaft.rotation.z = Math.PI / 2; shaft.position.set(4.6, 0.75, 0); sd.add(shaft);
  put(sd, -BOARD_W / 2 - 6.5, 14, Math.PI / 2 + 0.15);
  // clé mixte : silhouette découpée d'une seule pièce (tête ouverte d'un côté, œil polygonal de l'autre)
  const wr = new THREE.Group();
  const ext = (shape, depth = 0.38) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 2, curveSegments: 28 }); g.rotateX(-Math.PI / 2); return g; };
  // manche : légèrement plus fin au milieu
  const hs = new THREE.Shape();
  hs.moveTo(-5, -0.62); hs.quadraticCurveTo(0, -0.42, 5, -0.62); hs.lineTo(5, 0.62); hs.quadraticCurveTo(0, 0.42, -5, 0.62); hs.lineTo(-5, -0.62);
  wr.add(mesh(ext(hs), steel, 0, 0.1, 0));
  // tête ouverte : un disque avec une mâchoire, inclinée de 15°
  const R0 = 1.75, jaw = 0.62, a0 = Math.asin(jaw / R0), xj = R0 * Math.cos(a0);
  const head = new THREE.Shape();
  head.moveTo(xj, jaw); head.lineTo(0.15, jaw); head.absarc(0.15, 0, jaw, Math.PI / 2, Math.PI * 1.5, false);
  head.lineTo(xj, -jaw); head.absarc(0, 0, R0, -a0, a0 - Math.PI * 2, true);
  const hm = mesh(ext(head), steel, 5.9, 0.1, 0); hm.rotation.y = -0.26; wr.add(hm);
  // œil : anneau à 12 pans
  const ring = new THREE.Shape(); ring.absarc(0, 0, 1.45, 0, Math.PI * 2, false);
  const eye = new THREE.Path();
  for (let k = 0; k <= 12; k++) { const t = (k / 12) * Math.PI * 2, r = k % 2 ? 0.72 : 0.82; const x = Math.cos(t) * r, y = Math.sin(t) * r; if (k) eye.lineTo(x, y); else eye.moveTo(x, y); }
  ring.holes.push(eye);
  wr.add(mesh(ext(ring, 0.5), steel, -5.9, 0.1, 0));
  // gravure de la taille sur le manche
  wr.add(mesh(new RoundedBoxGeometry(2.6, 0.06, 0.38, 1, 0.03), dark, 0, 0.62, 0));
  put(wr, 10, -BOARD_H / 2 - 4.8, 0.06);
  // mètre ruban : boîtier jaune, flancs en caoutchouc noir, bouton de blocage, clip, ruban gradué et crochet en laiton
  const tape = new THREE.Group();
  const yel = M('#ffd23f', { roughness: 0.45 });
  tape.add(mesh(new RoundedBoxGeometry(4.4, 2.2, 4.4, 3, 0.9), yel, 0, 1.1, 0));
  tape.add(mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.22, 32), rubber, 0, 2.22, 0));
  tape.add(mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.3, 24), steel, 0, 2.3, 0));
  tape.add(mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.38, 6), dark, 0, 2.36, 0));
  for (const [x, z] of [[-1.55, -1.55], [1.55, -1.55], [-1.55, 1.55], [1.55, 1.55]]) tape.add(mesh(new THREE.SphereGeometry(0.42, 12, 8), rubber, x, 1.1, z));
  tape.add(mesh(new RoundedBoxGeometry(1.1, 0.4, 0.7, 1, 0.15), M('#e0262b'), 1.2, 2.25, 1.6));
  tape.add(mesh(new RoundedBoxGeometry(0.25, 1.6, 2.4, 1, 0.08), steel, -2.32, 1.1, 0));
  tape.add(mesh(new THREE.BoxGeometry(0.35, 0.5, 1.4), rubber, 2.22, 0.3, 0.6));
  // ruban : graduations dessinées dans une texture (traits noirs, chiffres tous les 5)
  const tc = document.createElement('canvas'); tc.width = 512; tc.height = 64;
  { const x = tc.getContext('2d'); x.fillStyle = '#ffe14d'; x.fillRect(0, 0, 512, 64); x.fillStyle = '#111';
    for (let k = 0; k <= 50; k++) { const px = 4 + k * 10; x.fillRect(px, 0, 2, k % 5 ? 18 : 32); if (k % 10 === 0 && k) { x.font = 'bold 22px sans-serif'; x.fillText(String(k / 10), px - 6, 58); } }
    x.fillStyle = '#e0262b'; x.fillRect(4 + 25 * 10, 0, 3, 40); }
  const tt = new THREE.CanvasTexture(tc); tt.colorSpace = THREE.SRGBColorSpace;
  const blade = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 0.95), new THREE.MeshStandardMaterial({ map: tt, roughness: 0.5 }));
  blade.rotation.x = -Math.PI / 2; blade.position.set(5.4, 0.08, 0.6); tape.add(blade);
  tape.add(mesh(new THREE.BoxGeometry(0.18, 0.45, 1.05), M('#c99a3b', { metalness: 0.8, roughness: 0.3 }), 8.7, 0.2, 0.6));
  put(tape, BOARD_W / 2 + 7, -BOARD_H / 2 + 10, -0.3);
  // équerre verte
  const sq = new THREE.Shape(); sq.moveTo(0, 0); sq.lineTo(9, 0); sq.lineTo(0, 9); sq.lineTo(0, 0);
  const hole = new THREE.Path(); hole.moveTo(1.6, 1.6); hole.lineTo(5.2, 1.6); hole.lineTo(1.6, 5.2); hole.lineTo(1.6, 1.6); sq.holes.push(hole);
  const sqG = new THREE.ExtrudeGeometry(sq, { depth: 0.3, bevelEnabled: false }); sqG.rotateX(-Math.PI / 2);
  const sqM = mesh(sqG, M('#22c55e', { transparent: true, opacity: 0.85, roughness: 0.3 }));
  const sqGrp = new THREE.Group(); sqGrp.add(sqM); put(sqGrp, BOARD_W / 2 + 4, BOARD_H / 2 - 4, Math.PI / 2 + 0.2);
  // écrous et vis éparpillés
  const nutG = new THREE.CylinderGeometry(0.7, 0.7, 0.5, 6), boltG = new THREE.CylinderGeometry(0.22, 0.22, 2.4, 10), headG = new THREE.CylinderGeometry(0.55, 0.55, 0.35, 6);
  const spots = [[-30, -BOARD_H / 2 - 4.2], [-27, -BOARD_H / 2 - 6], [26, -BOARD_H / 2 - 4.4], [30, -BOARD_H / 2 - 5.8], [BOARD_W / 2 + 5, 2], [BOARD_W / 2 + 6.5, 9], [-BOARD_W / 2 - 5, -6], [-BOARD_W / 2 - 6, 26], [52, BOARD_H / 2 + 5]];
  spots.forEach(([x, z], k) => {
    const g = new THREE.Group();
    if (k % 2) g.add(mesh(nutG, steel, 0, 0.25, 0));
    else { const b = mesh(boltG, steel, 0, 0.3, 0); b.rotation.z = Math.PI / 2; g.add(b); const hd = mesh(headG, steel, -1.2, 0.3, 0); hd.rotation.z = Math.PI / 2; g.add(hd); }
    put(g, x, z, k * 1.7);
  });
  // gobelet à crayons sur la gauche
  const cup = new THREE.Group();
  cup.add(mesh(new THREE.CylinderGeometry(2.2, 1.9, 5, 24, 1, true), M('#3ec6ff', { side: THREE.DoubleSide }), 0, 2.5, 0));
  cup.add(mesh(new THREE.CircleGeometry(1.9, 24).rotateX(-Math.PI / 2), M('#3ec6ff'), 0, 0.05, 0));
  [['#ffd23f', 0.5, 0.3, 0.2], ['#22c55e', -0.6, -0.2, -0.25], ['#ff5d8f', 0.1, -0.7, 0.15]].forEach(([c, x, z, t]) => {
    const pc = mesh(new THREE.CylinderGeometry(0.32, 0.32, 8, 6), M(c, { flatShading: true }), x, 4.5, z); pc.rotation.set(t, 0, t * 0.8); cup.add(pc);
  });
  put(cup, -BOARD_W / 2 - 7, -BOARD_H / 2 + 9, 0);
}

// ---------- le crayon ----------
function makePencil() {
  const g = new THREE.Group();
  const len = 11, r = 0.55;
  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o });
  // le corps est construit le long de +Y, la pointe à l'origine
  const tipLead = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.45, 18), mat('#e0262b', { roughness: 0.4 }));
  tipLead.rotation.x = Math.PI; tipLead.position.y = 0.225;
  const wood = new THREE.Mesh(new THREE.CylinderGeometry(r, 0.16, 1.7, 6), mat('#e9c597', { roughness: 0.8, flatShading: true }));
  wood.position.y = 0.45 + 0.85;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat('#d8282d', { flatShading: true, roughness: 0.45 }));
  body.position.y = 2.15 + len / 2;
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.01, r * 1.01, 0.25, 6), mat('#111'));
  stripe.position.y = 2.15 + len - 1.2;
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.04, r * 1.04, 0.9, 20), mat('#c9ccd2', { metalness: 0.8, roughness: 0.3 }));
  ferrule.position.y = 2.15 + len + 0.45;
  const eraser = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.98, r * 0.98, 0.9, 20), mat('#ff8fa8', { roughness: 0.9 }));
  eraser.position.y = 2.15 + len + 1.35;
  for (const m of [tipLead, wood, body, stripe, ferrule, eraser]) { m.castShadow = true; g.add(m); }
  const pivot = new THREE.Group(); pivot.add(g);
  // penché vers l'utilisateur, comme tenu par une main droite
  g.rotation.set(-0.55, 0, -0.45);
  return pivot;
}

// ---------- une petite voiture « jouet » ----------
function carParts() {
  const body = new RoundedBoxGeometry(3.0, 0.8, 1.7, 3, 0.32); body.translate(0, 0.75, 0);
  const cabin = new RoundedBoxGeometry(1.5, 0.75, 1.36, 3, 0.3); cabin.translate(-0.25, 1.38, 0);
  const wheels = [];
  for (const [x, z] of [[0.95, 0.82], [0.95, -0.82], [-0.95, 0.82], [-0.95, -0.82]]) {
    const w = new THREE.CylinderGeometry(0.42, 0.42, 0.36, 16); w.rotateX(Math.PI / 2); w.translate(x, 0.42, z); wheels.push(w);
  }
  const lights = [];
  for (const z of [0.5, -0.5]) { const l = new THREE.SphereGeometry(0.15, 10, 8); l.translate(1.47, 0.85, z); lights.push(l); }
  return { body, cabin, wheels: mergeGeometries(wheels), lights: mergeGeometries(lights) };
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e9d9c4');
  const camera = new THREE.PerspectiveCamera(36, 1, 1, 1000);

  scene.add(new THREE.HemisphereLight('#fff7ea', '#8a6b4c', 1.3));
  const sun = new THREE.DirectionalLight('#ffffff', 2.1);
  sun.position.set(-40, 90, 50); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 60, bottom: -60, near: 10, far: 250 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  // l'établi en bois
  const bench = new THREE.Mesh(new THREE.PlaneGeometry(400, 300), new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.85 }));
  bench.rotation.x = -Math.PI / 2; bench.position.y = -1.2; bench.receiveShadow = true; scene.add(bench);
  // le tableau : un plateau épais avec un cadre en bois et des vis aux coins
  const board = new THREE.Mesh(new THREE.BoxGeometry(BOARD_W, 1.2, BOARD_H), [
    new THREE.MeshStandardMaterial({ color: '#144289' }), new THREE.MeshStandardMaterial({ color: '#144289' }),
    new THREE.MeshStandardMaterial({ map: boardTexture(), roughness: 0.75 }), new THREE.MeshStandardMaterial({ color: '#144289' }),
    new THREE.MeshStandardMaterial({ color: '#144289' }), new THREE.MeshStandardMaterial({ color: '#144289' }),
  ]);
  board.position.y = -0.6; board.receiveShadow = true; board.castShadow = true; scene.add(board);
  const frameMat = new THREE.MeshStandardMaterial({ color: '#a8743f', roughness: 0.7 });
  for (const [w, d, x, z] of [[BOARD_W + 4, 2, 0, BOARD_H / 2 + 1], [BOARD_W + 4, 2, 0, -BOARD_H / 2 - 1], [2, BOARD_H, BOARD_W / 2 + 1, 0], [2, BOARD_H, -BOARD_W / 2 - 1, 0]]) {
    const f = new THREE.Mesh(new RoundedBoxGeometry(w, 1.8, d, 2, 0.4), frameMat);
    f.position.set(x, -0.3, z); f.castShadow = f.receiveShadow = true; scene.add(f);
  }
  const screwMat = new THREE.MeshStandardMaterial({ color: '#d7d9de', metalness: 0.9, roughness: 0.3 });
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.3, 16), screwMat);
    s.position.set(x * (BOARD_W / 2 + 1), 0.7, z * (BOARD_H / 2 + 1)); scene.add(s);
  }
  // des outils posés sur l'établi, pour l'ambiance
  // règle en bois verni : graduations en millimètres, chiffres tous les centimètres, bord en acier et trou d'accroche
  const rc = document.createElement('canvas'); rc.width = 2048; rc.height = 140;
  { const x = rc.getContext('2d'), u = 2048 / 32;
    x.fillStyle = '#f2c94c'; x.fillRect(0, 0, 2048, 140);
    x.fillStyle = 'rgba(160,110,20,.12)'; for (let k = 0; k < 40; k++) x.fillRect(0, Math.random() * 140, 2048, 1 + Math.random() * 2);
    x.fillStyle = '#2b2d33';
    for (let mm = 0; mm <= 300; mm++) { const px = u + mm * u / 10, h = mm % 10 === 0 ? 46 : mm % 5 === 0 ? 32 : 20; x.fillRect(px - 1, 14, mm % 10 === 0 ? 3 : 2, h); }
    x.font = '600 30px "Space Grotesk Variable", sans-serif'; x.textAlign = 'center';
    for (let cm = 0; cm <= 30; cm++) x.fillText(String(cm), u + cm * u, 96);
    x.font = '600 18px "Space Grotesk Variable", sans-serif'; x.textAlign = 'left'; x.fillText('cm', 12, 128);
    x.fillStyle = '#b9bcc3'; x.fillRect(0, 0, 2048, 12);
    x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, 12, 2048, 2);
    x.beginPath(); x.arc(2048 - 30, 92, 13, 0, Math.PI * 2); x.fillStyle = '#7a5a20'; x.fill(); }
  const rt = new THREE.CanvasTexture(rc); rt.colorSpace = THREE.SRGBColorSpace; rt.anisotropy = 8;
  const ruleSide = new THREE.MeshStandardMaterial({ color: '#d9ac3a', roughness: 0.55 });
  const rule = new THREE.Mesh(new RoundedBoxGeometry(64, 0.45, 4.4, 2, 0.12), [ruleSide, ruleSide, new THREE.MeshStandardMaterial({ map: rt, roughness: 0.45 }), ruleSide, ruleSide, ruleSide]);
  rule.position.set(-10, -0.98, BOARD_H / 2 + 8); rule.rotation.y = 0.05; rule.castShadow = rule.receiveShadow = true; scene.add(rule);
  addTools(scene);

  // ---------- crayon ----------
  const pencil = makePencil();
  pencil.position.set(BOARD_W / 2 + 8, 3, 0);
  scene.add(pencil);
  const pen = { x: pencil.position.x, z: pencil.position.z, lift: 3, tx: pencil.position.x, tz: 0, tl: 3 };

  // ---------- trait rouge ----------
  const inkMat = new THREE.MeshStandardMaterial({ color: '#e0262b', roughness: 0.6, side: THREE.DoubleSide });
  let ink = null;
  function setInk(pts) {
    if (ink) { scene.remove(ink); ink.geometry.dispose(); ink = null; }
    if (pts.length < 2) return;
    const pos = [], idx = [], w = 0.45;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1]; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m;
      pos.push(pts[i][0] - dz * w, 0.04, pts[i][1] + dx * w, pts[i][0] + dz * w, 0.04, pts[i][1] - dx * w);
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    ink = new THREE.Mesh(g, inkMat); scene.add(ink);
  }

  // ---------- circuit ----------
  let trackGroup = null, curT = null;
  // ruban entre deux bords A et B ; ya / yb : hauteur de chaque bord au point i (route au sol ou sur un pont)
  function strip(A, B, ya, colorAt, yb = ya) {
    const n = A.length, pos = [], col = [], idx = [];
    const c = new THREE.Color();
    for (let i = 0; i <= n; i++) {
      const a = A[i % n], b = B[i % n];
      pos.push(a[0], ya(i % n), a[1], b[0], yb(i % n), b[1]);
      c.set(colorAt(i)); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  // comme strip, mais chaque segment a sa propre couleur, sans dégradé vers le suivant (vibreurs nets)
  function flatStrip(A, B, ya, colorAt) {
    const n = A.length, pos = [], col = [], c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a0 = A[i], b0 = B[i], a1 = A[j], b1 = B[j], y0 = ya(i), y1 = ya(j);
      c.set(colorAt(i));
      pos.push(a0[0], y0, a0[1], a1[0], y1, a1[1], b0[0], y0, b0[1], b0[0], y0, b0[1], a1[0], y1, a1[1], b1[0], y1, b1[1]);
      for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }
  // point à « extra » du bord, d'un côté (+1 gauche, -1 droite) : la largeur varie le long du circuit
  const edgeW = (T, i, side) => (side > 0 ? T.wl[i] : T.wr[i]);
  const off = (T, side, extra = 0) => T.center.map((p, i) => { const k = side * Math.max(0, edgeW(T, i, side) + extra); return [p[0] + T.nor[i][0] * k, p[1] + T.nor[i][1] * k]; });
  function setTrack(T) {
    if (trackGroup) { scene.remove(trackGroup); trackGroup.traverse((o) => o.geometry && o.geometry.dispose()); trackGroup = null; }
    curT = T;
    if (!T) return;
    const G = new THREE.Group();
    const vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    const H = (y) => (i) => T.h[i] + y;
    // bordure rouge du trait d'origine, sous la piste, qui dépasse un peu : le dessin reste visible
    G.add(new THREE.Mesh(strip(off(T, 1, 0.9), off(T, -1, 0.9), H(0.05), () => '#e0262b'), vc));
    const road = new THREE.Mesh(strip(T.left, T.right, H(0.14), () => '#5b6170'), vc); road.receiveShadow = road.castShadow = true; G.add(road);
    // vibreurs rouge et blanc sur les bords
    const kerb = (i) => (Math.floor(i / 2) % 2 ? '#ffffff' : '#ef3b3b');
    G.add(new THREE.Mesh(flatStrip(off(T, 1), off(T, 1, -0.55), H(0.2), kerb), vc));
    G.add(new THREE.Mesh(flatStrip(off(T, -1, -0.55), off(T, -1), H(0.2), kerb), vc));
    // ponts : flancs du tablier, garde-corps et piliers là où la route est surélevée
    if (T.h.some((v) => v > 0.05)) {
      for (const sd of [1, -1]) {
        const e = off(T, sd, 0.9);
        G.add(new THREE.Mesh(strip(e, e, H(0.05), () => '#b81d22', (i) => Math.max(0, T.h[i] - 0.7)), vc));
      }
      const railM = new THREE.MeshStandardMaterial({ color: '#f5f1e6', roughness: 0.5 });
      const pillarM = new THREE.MeshStandardMaterial({ color: '#d9d4c7', roughness: 0.8 });
      const posts = [], pillars = [];
      // un pilier ne se pose jamais sur la route qui passe dessous (ni sur ses vibreurs)
      const onLowerRoad = (x, z, hh) => {
        for (let j = 0; j < T.n; j++) {
          if (T.h[j] > hh - 1) continue;
          const c = T.center[j], w = Math.max(T.wl[j], T.wr[j]) + 1.4;
          if ((c[0] - x) ** 2 + (c[1] - z) ** 2 < w * w) return true;
        }
        return false;
      };
      for (let i = 0; i < T.n; i++) {
        const hh = T.h[i];
        if (hh < 0.6) continue;
        for (const sd of [1, -1]) {
          const k = sd * (edgeW(T, i, sd) + 0.75), p = T.center[i], x = p[0] + T.nor[i][0] * k, z = p[1] + T.nor[i][1] * k;
          if (i % 2 === 0) { const g = new THREE.BoxGeometry(0.18, 0.7, 0.18); g.translate(x, hh + 0.4, z); posts.push(g); }
          if (i % 6 === 0 && hh > 1.6 && !onLowerRoad(x, z, hh)) { const g = new THREE.CylinderGeometry(0.45, 0.55, hh, 10); g.translate(x, hh / 2, z); pillars.push(g); }
        }
      }
      // lisse du garde-corps : un ruban fin en haut des poteaux
      for (const sd of [1, -1]) {
        G.add(new THREE.Mesh(strip(off(T, sd, 0.65), off(T, sd, 0.85), (i) => (T.h[i] < 0.6 ? T.h[i] - 1 : T.h[i] + 0.78), () => '#f5f1e6'), vc));
      }
      if (posts.length) { const m = new THREE.Mesh(mergeGeometries(posts), railM); m.castShadow = true; G.add(m); }
      if (pillars.length) { const m = new THREE.Mesh(mergeGeometries(pillars), pillarM); m.castShadow = m.receiveShadow = true; G.add(m); }
    }
    // pointillés blancs au centre
    const dashes = [], n = T.n;
    for (let i = 0; i < n; i += 4) {
      const a = T.center[i], d = T.dir[i];
      const g = new THREE.PlaneGeometry(1.4, 0.22); g.rotateX(-Math.PI / 2); g.rotateY(-Math.atan2(d[1], d[0])); g.translate(a[0], 0.19 + T.h[i], a[1]);
      dashes.push(g);
    }
    G.add(new THREE.Mesh(mergeGeometries(dashes), new THREE.MeshStandardMaterial({ color: '#f5f1e6', roughness: 0.7 })));
    // ligne de départ en damier, et un petit portique
    const s0 = T.center[0], d0 = T.dir[0], ang = -Math.atan2(d0[1], d0[0]);
    const chk = document.createElement('canvas'); chk.width = 8; chk.height = 64;
    const cg = chk.getContext('2d');
    for (let y = 0; y < 16; y++) for (let x = 0; x < 2; x++) { cg.fillStyle = (x + y) % 2 ? '#111' : '#fff'; cg.fillRect(x * 4, y * 4, 4, 4); }
    const ct = new THREE.CanvasTexture(chk); ct.magFilter = THREE.NearestFilter; ct.colorSpace = THREE.SRGBColorSpace;
    const lw = T.wl[0] + T.wr[0], lo = (T.wl[0] - T.wr[0]) / 2, n0 = T.nor[0];
    const line = new THREE.Mesh(new THREE.PlaneGeometry(1.2, lw), new THREE.MeshStandardMaterial({ map: ct }));
    line.rotation.set(-Math.PI / 2, 0, ang); line.position.set(s0[0] + n0[0] * lo, 0.22 + T.h[0], s0[1] + n0[1] * lo); G.add(line);
    const arch = new THREE.Group();
    const postMat = new THREE.MeshStandardMaterial({ color: '#f5f1e6', roughness: 0.6 });
    for (const z of [HALF + 1, -HALF - 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 5, 10), postMat); p.position.set(0, 2.5, z); p.castShadow = true; arch.add(p); }
    const banner = new THREE.Mesh(new RoundedBoxGeometry(0.6, 1.3, HALF * 2 + 2.6, 2, 0.2), new THREE.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.5 }));
    banner.position.y = 5; banner.castShadow = true; arch.add(banner);
    arch.position.set(s0[0], T.h[0], s0[1]); arch.rotation.y = ang;
    // pas de portique si un pont passe au-dessus de la ligne : il traverserait le tablier
    let roof = false;
    for (let j = 20; j < n - 20; j++) if (T.h[j] > T.h[0] + 1 && (T.center[j][0] - s0[0]) ** 2 + (T.center[j][1] - s0[1]) ** 2 < (HALF + 3) ** 2) roof = true;
    if (!roof) G.add(arch);
    // décor : plots orange dans les virages serrés, petits arbres loin de la piste
    const coneG = new THREE.ConeGeometry(0.5, 1.3, 14); coneG.translate(0, 0.65, 0);
    const coneM = new THREE.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.5 });
    for (let i = 0; i < n; i += 3) {
      if (T.curv[i] < 0.12) continue;
      // le plot va à l'extérieur du virage
      const d = T.dir[i], e = T.dir[(i + 3) % n], side = (d[0] * e[1] - d[1] * e[0]) > 0 ? -1 : 1;
      const p = T.center[i], k = (edgeW(T, i, side) + 1.6) * side;
      if (T.h[i] > 0.05) { i += 3; continue; }
      // pas de plot posé sur une autre portion de route
      const cx = p[0] + T.nor[i][0] * k, cz = p[1] + T.nor[i][1] * k;
      if (T.center.some((q) => (q[0] - cx) ** 2 + (q[1] - cz) ** 2 < (HALF + 0.6) ** 2)) { i += 3; continue; }
      const cMesh = new THREE.Mesh(coneG, coneM); cMesh.position.set(p[0] + T.nor[i][0] * k, 0, p[1] + T.nor[i][1] * k); cMesh.castShadow = true; G.add(cMesh);
      i += 3;
    }
    const trunkG = new THREE.CylinderGeometry(0.35, 0.45, 1.6, 8); trunkG.translate(0, 0.8, 0);
    const leafG = new THREE.IcosahedronGeometry(1.7, 0); leafG.translate(0, 2.8, 0);
    const trunkM = new THREE.MeshStandardMaterial({ color: '#8b5a2b' }), leafM = new THREE.MeshStandardMaterial({ color: '#22c55e', flatShading: true, roughness: 0.7 });
    let placed = 0;
    for (let tries = 0; tries < 400 && placed < 26; tries++) {
      const x = (Math.random() - 0.5) * (BOARD_W - 8), z = (Math.random() - 0.5) * (BOARD_H - 8);
      let ok = true;
      for (let i = 0; i < n; i += 2) { const p = T.center[i]; if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < (HALF + 4) ** 2) { ok = false; break; } }
      if (!ok) continue;
      const tr = new THREE.Group(), s = 0.7 + Math.random() * 0.6;
      const a = new THREE.Mesh(trunkG, trunkM), b = new THREE.Mesh(leafG, leafM);
      a.castShadow = b.castShadow = true; tr.add(a, b); tr.scale.setScalar(s); tr.position.set(x, 0, z); tr.rotation.y = Math.random() * 6;
      G.add(tr); placed++;
    }
    trackGroup = G; scene.add(G);
  }

  // ---------- voitures (une seule géométrie partagée : 300 voitures restent fluides) ----------
  // Pour la lisibilité, seule la meilleure voiture de l'essai (la couronne) est opaque, avec ses rayons.
  // Les autres sont des « fantômes » semi-transparents, sans ombre.
  const GHOST = 0.28;
  const parts = carParts();
  const ghostMat = (o) => new THREE.MeshStandardMaterial({ ...o, transparent: true, opacity: GHOST, depthWrite: false });
  const mk = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, MAX_CARS); m.count = 0; m.frustumCulled = false; m.renderOrder = 1; scene.add(m); return m; };
  const P = {
    body: { roughness: 0.35, metalness: 0.05 }, cabin: { color: '#cfe8ff', roughness: 0.15, metalness: 0.1 },
    wheels: { color: '#23252b', roughness: 0.8 }, lights: { color: '#fff6c2', emissive: '#ffe58a', emissiveIntensity: 0.6 },
  };
  const bodyI = mk(parts.body, ghostMat(P.body)), cabinI = mk(parts.cabin, ghostMat(P.cabin));
  const wheelI = mk(parts.wheels, ghostMat(P.wheels)), lightI = mk(parts.lights, ghostMat(P.lights));
  const ghosts = [bodyI, cabinI, wheelI, lightI];
  // la voiture mise en avant : de vrais objets opaques, avec ombre
  const hero = new THREE.Group(), heroBodyMat = new THREE.MeshStandardMaterial(P.body);
  for (const [k, m] of [['body', heroBodyMat], ['cabin', new THREE.MeshStandardMaterial(P.cabin)], ['wheels', new THREE.MeshStandardMaterial(P.wheels)], ['lights', new THREE.MeshStandardMaterial(P.lights)]]) {
    const mesh = new THREE.Mesh(parts[k], m); mesh.castShadow = true; hero.add(mesh);
  }
  hero.visible = false; scene.add(hero);
  const baseCol = [];
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 4), new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#ffb000', emissiveIntensity: 0.5, flatShading: true }));
  crown.visible = false; scene.add(crown);

  // rayons capteurs : ceux des fantômes, très légers, et ceux de la meilleure voiture, bien visibles
  const lines = (n, opacity) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity, depthWrite: false }));
    l.frustumCulled = false; scene.add(l); return l;
  };
  const rays = lines(MAX_CARS * RAYS.length, 0.16), leadRays = lines(RAYS.length, 1);
  leadRays.renderOrder = 2;
  const hitI = new THREE.InstancedMesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffd23f' }), RAYS.length);
  hitI.count = 0; hitI.frustumCulled = false; scene.add(hitI);

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
  const Z = new THREE.Matrix4().makeScale(0, 0, 0);
  const C = new THREE.Color(), grey = new THREE.Color('#9aa3b2'), gold = new THREE.Color('#ffd23f');
  let palette = CAR_COLORS, ghostOn = true;
  function setCarCount(n, colors = CAR_COLORS) {
    for (const m of ghosts) m.count = n;
    palette = colors; baseCol.length = 0;
    for (let i = 0; i < n; i++) baseCol.push(new THREE.Color(colors[i % colors.length]));
  }
  // en course, toutes les voitures sont de vraies voitures opaques ; à l'entraînement, des fantômes sauf la meilleure
  function setGhost(on) {
    if (on === ghostOn) return;
    ghostOn = on;
    for (const m of ghosts) { m.material.transparent = on; m.material.opacity = on ? GHOST : 1; m.material.depthWrite = !on; m.castShadow = !on; m.material.needsUpdate = true; }
  }
  const carY = (c) => (curT ? curT.h[c.idx] : 0);
  function writeRay(arr, o, c, k, bright) {
    const ang = c.a + RAYS[k], d = c.rays[k], ry = carY(c) + 0.9;
    const pos = arr.position.array, col = arr.color.array;
    pos[o] = c.x; pos[o + 1] = ry; pos[o + 2] = c.z;
    pos[o + 3] = c.x + Math.cos(ang) * d; pos[o + 4] = ry; pos[o + 5] = c.z + Math.sin(ang) * d;
    // près d'un mur, le rayon passe au rouge
    const near = 1 - Math.min(1, d / 12);
    const [cr, cg, cb] = bright ? [1, 0.82 - near * 0.6, 0.25 - near * 0.2] : [0.85 + near * 0.15, 0.93 - near * 0.6, 1 - near * 0.7];
    col.set([cr * 0.4, cg * 0.4, cb * 0.4, cr, cg, cb], o);
  }
  function drawCars(sim) {
    if (!sim) { setCarCount(0); rays.visible = leadRays.visible = hero.visible = crown.visible = false; hitI.count = 0; return; }
    const cols = sim.colors || CAR_COLORS;
    if (bodyI.count !== sim.cars.length || palette !== cols) setCarCount(sim.cars.length, cols);
    setGhost(!sim.race);
    rays.visible = leadRays.visible = true;
    // la voiture mise en avant : celle qui vient de boucler le tour, sinon la meneuse de l'essai
    const lead = sim.race ? standings(sim)[0] : sim.cars.find((c) => c.lap) || sim.cars[sim.leader];
    let r = 0;
    const RA = rays.geometry.attributes;
    // nouvel essai ou nouvelle course : on efface les traînées
    if (trailSim !== sim || trailGen !== sim.gen) { trailSim = sim; trailGen = sim.gen; clearTrails(); }
    for (const c of sim.cars) {
      if (c.alive && c.wet > 0 && c.v > 1) dropTrail(c, carY(c) + 0.16);
      Q.setFromAxisAngle(Y, -c.a);
      // les voitures sorties s'enfoncent un peu et se ternissent ; celles qui ont bouclé le tour brillent
      V.set(c.x, carY(c) + (c.alive || c.lap ? 0.2 : 0.05), c.z);
      M.compose(V, Q, Sc);
      C.copy(baseCol[c.i]);
      if (c.lap) C.copy(gold); else if (!c.alive) C.lerp(grey, 0.75);
      if (c === lead) {
        hero.visible = true; hero.position.copy(V); hero.quaternion.copy(Q); heroBodyMat.color.copy(C);
        for (const m of ghosts) m.setMatrixAt(c.i, Z);
        continue;
      }
      for (const m of ghosts) m.setMatrixAt(c.i, M);
      bodyI.setColorAt(c.i, C);
      if (!c.alive || sim.race) continue;
      for (let k = 0; k < RAYS.length; k++) writeRay(RA, r++ * 6, c, k, false);
    }
    if (!lead) hero.visible = false;
    for (const m of ghosts) m.instanceMatrix.needsUpdate = true;
    if (bodyI.instanceColor) bodyI.instanceColor.needsUpdate = true;
    rays.geometry.setDrawRange(0, r * 2);
    RA.position.needsUpdate = RA.color.needsUpdate = true;
    if (lead && lead.alive) {
      const LA = leadRays.geometry.attributes;
      for (let k = 0; k < RAYS.length; k++) {
        writeRay(LA, k * 6, lead, k, true);
        const ang = lead.a + RAYS[k], d = lead.rays[k];
        M.makeTranslation(lead.x + Math.cos(ang) * d, carY(lead) + 0.9, lead.z + Math.sin(ang) * d); hitI.setMatrixAt(k, M);
      }
      LA.position.needsUpdate = LA.color.needsUpdate = true;
      leadRays.geometry.setDrawRange(0, RAYS.length * 2);
      hitI.count = RAYS.length; hitI.instanceMatrix.needsUpdate = true;
    } else { leadRays.geometry.setDrawRange(0, 0); hitI.count = 0; }
    if (lead && (lead.alive || lead.lap)) {
      crown.visible = true; crown.position.set(lead.x, carY(lead) + 2.6 + Math.sin(performance.now() / 300) * (reduce.matches ? 0 : 0.2), lead.z);
      crown.rotation.y += reduce.matches ? 0 : 0.03;
    } else crown.visible = false;
  }

  // ---------- caméra, souris ----------
  // zone libre : on retire la place des panneaux (en haut, à droite, en bas) pour que le tableau reste visible.
  // En portrait (téléphone), le tableau est vu dans l'autre sens : son grand côté devient vertical.
  let res = { top: 0, right: 0, bottom: 0 };
  function resize(r = res) {
    res = r;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    const vw = Math.max(200, w - r.right), vh = Math.max(200, h - r.top - r.bottom);
    // le sens du tableau dépend de l'écran entier : il ne pivote pas d'une étape à l'autre
    const aspect = vw / vh, portrait = w / h < 0.8;
    const tilt = 0.22, vf = THREE.MathUtils.degToRad(camera.fov);
    const BW = portrait ? BOARD_H : BOARD_W, BH = portrait ? BOARD_W : BOARD_H;
    const needH = (BH + 18) * Math.cos(tilt) + 4, needW = BW + 26;
    const dist = Math.max(needH / (2 * Math.tan(vf / 2)), needW / (2 * Math.tan(vf / 2) * aspect));
    const back = Math.sin(tilt) * dist, up = Math.cos(tilt) * dist;
    if (portrait) { camera.position.set(back + 2, up, 0); camera.lookAt(2, 0, 0); }
    else { camera.position.set(0, up, back + 2); camera.lookAt(0, 0, 2); }
    camera.setViewOffset(vw, vh, 0, -r.top, w, h);
    camera.updateProjectionMatrix();
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  // point visé sur le plan horizontal de hauteur y (0 = tableau ; plus haut pour viser le tablier d'un pont)
  function boardPoint(clientX, clientY, y = 0) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    plane.constant = -y;
    const ok = ray.ray.intersectPlane(plane, hit);
    plane.constant = 0;
    if (!ok) return null;
    return [hit.x, hit.z, Math.abs(hit.x) <= BOARD_W / 2 - 1 && Math.abs(hit.z) <= BOARD_H / 2 - 1];
  }
  function penTo(x, z, down) { pen.tx = x; pen.tz = z; pen.tl = down ? 0 : 2.2; }
  // crayon rangé : une fois le circuit tracé, il va se poser à plat sur l'établi, à droite du tableau
  const qFollow = pencil.quaternion.clone(), tilt = pencil.children[0];
  const qRest = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0.35, 0, 'YXZ'));
  const restPos = new THREE.Vector3(BOARD_W / 2 + 5.5, -1.2 + 0.55, -4);
  const park = { on: false, t: 1, from: new THREE.Vector3(), qFrom: new THREE.Quaternion() };
  function parkPencil(on) {
    if (park.on === on) return;
    park.on = on; park.t = 0;
    park.from.copy(pencil.position); park.qFrom.copy(pencil.quaternion);
    if (!on) { pen.x = pencil.position.x; pen.z = pencil.position.z; pen.lift = 2.2; }
  }

  let last = performance.now();
  function render() {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    const k = reduce.matches ? 1 : 1 - Math.exp(-dt * 22);
    pen.x += (pen.tx - pen.x) * k; pen.z += (pen.tz - pen.z) * k; pen.lift += (pen.tl - pen.lift) * (reduce.matches ? 1 : 1 - Math.exp(-dt * 14));
    if (park.t < 1) park.t = reduce.matches ? 1 : Math.min(1, park.t + dt / 0.9);
    const e = park.t * park.t * (3 - 2 * park.t);   // départ et arrivée en douceur
    if (park.on) {
      // il se soulève, glisse vers l'établi en pivotant, puis se pose à plat
      pencil.position.lerpVectors(park.from, restPos, e); pencil.position.y += Math.sin(Math.PI * e) * 4;
      pencil.quaternion.slerpQuaternions(park.qFrom, qRest, e);
      tilt.rotation.set(-0.55 * (1 - e), 0, -0.45 * (1 - e));
    } else if (park.t < 1) {
      tilt.rotation.set(-0.55 * e, 0, -0.45 * e);
      const to = new THREE.Vector3(pen.x, pen.lift, pen.z);
      pencil.position.lerpVectors(park.from, to, e); pencil.position.y += Math.sin(Math.PI * e) * 3;
      pencil.quaternion.slerpQuaternions(park.qFrom, qFollow, e);
    } else { pencil.position.set(pen.x, pen.lift, pen.z); pencil.quaternion.copy(qFollow); tilt.rotation.set(-0.55, 0, -0.45); }
    renderer.render(scene, camera);
  }
  resize();
  // ---------- obstacles : piles de pneus et caisses en bois ----------
  let obstGroup = null;
  const tireG = new THREE.TorusGeometry(0.62, 0.3, 10, 20); tireG.rotateX(Math.PI / 2);
  const tireM = new THREE.MeshStandardMaterial({ color: '#2a2c31', roughness: 0.9 }), rimM = new THREE.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.5 });
  const crateG = new RoundedBoxGeometry(1.7, 1.5, 1.7, 2, 0.12), crateM = new THREE.MeshStandardMaterial({ color: '#c58b4c', roughness: 0.8 });
  const plankG = new THREE.BoxGeometry(1.75, 0.18, 0.3), plankM = new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.8 });
  // barrières mobiles : portail à deux battants au sol, pont-levis sur un pont
  const gateM = new THREE.MeshStandardMaterial({ color: '#f5f1e6', roughness: 0.5 }), gateRed = new THREE.MeshStandardMaterial({ color: '#e0262b', roughness: 0.5 });
  const postG = new THREE.CylinderGeometry(0.42, 0.48, 2.6, 12); postG.translate(0, 1.3, 0);
  const capG = new THREE.SphereGeometry(0.5, 14, 10);
  const hz = document.createElement('canvas'); hz.width = 16; hz.height = 128;
  { const x = hz.getContext('2d'); for (let k = 0; k < 16; k++) { x.fillStyle = k % 2 ? '#111' : '#ffd23f'; x.fillRect(0, k * 8, 16, 8); } }
  const hzT = new THREE.CanvasTexture(hz); hzT.colorSpace = THREE.SRGBColorSpace;
  const hazardM = new THREE.MeshStandardMaterial({ map: hzT, roughness: 0.7 });
  const dark3 = new THREE.MeshStandardMaterial({ color: '#2b2d33', roughness: 0.6 });
  const deckM = new THREE.MeshStandardMaterial({ color: '#5b6170', roughness: 0.85 }), yellowM = new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: 0.5 });
  // flaques : eau bleue brillante ou huile sombre
  // flaque qui barre la route d'un vibreur à l'autre, sur PUDDLE_K points de chaque côté, bords arrondis et irréguliers
  function puddleG(T, o) {
    const pos = [], idx = [], L = PUDDLE_K + 0.5, ROWS = 24, n = T.n;
    const at = (arr, f) => { const i0 = Math.floor(f), t = f - i0, a = arr[(i0 + n) % n], b = arr[(i0 + 1 + n) % n]; return Array.isArray(a) ? [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] : a + (b - a) * t; };
    for (let r = 0; r <= ROWS; r++) {
      const u = -L + (2 * L * r) / ROWS, f = o.idx + u, e = Math.abs(u) / L;
      const c = at(T.center, f), nr = at(T.nor, f), y = at(T.h, f) + 0.205;
      // les extrémités s'arrondissent ; le contour ondule un peu pour faire naturel
      const round = Math.sqrt(Math.max(0, 1 - Math.max(0, (e - 0.55) / 0.45) ** 2)), wob = 1 + 0.06 * Math.sin(u * 3.1 + o.idx);
      const kl = Math.max(0.2, (at(T.wl, f) - 0.55) * round * wob), kr = Math.max(0.2, (at(T.wr, f) - 0.55) * round * (2 - wob));
      pos.push(c[0] + nr[0] * kl, y, c[1] + nr[1] * kl, c[0] - nr[0] * kr, y, c[1] - nr[1] * kr);
      if (r) { const k = r * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  const waterM = new THREE.MeshStandardMaterial({ color: '#3ec6ff', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.8, side: THREE.DoubleSide });
  const oilM = new THREE.MeshStandardMaterial({ color: '#173a25', roughness: 0.08, metalness: 0.5, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
  let gates = [];
  function setObstacles(list, T) {
    if (obstGroup) { scene.remove(obstGroup); obstGroup = null; }
    gates = [];
    clearTrails();
    if (!list || !list.length) return;
    obstGroup = new THREE.Group();
    list.forEach((o, k) => {
      const g = new THREE.Group(), y = T.h[o.idx] + 0.2;
      if (o.type === 'gate') {
        const d = T.dir[o.idx], wl = T.wl[o.idx], wr = T.wr[o.idx], c = T.center[o.idx];
        g.position.set(c[0], T.h[o.idx] + 0.14, c[1]); g.rotation.y = -Math.atan2(d[1], d[0]);
        const leaves = [];
        // bande de danger jaune et noire au sol, en travers de la route : on voit d'en haut où est la barrière
        const W0 = wl + wr, plate = new THREE.Mesh(new THREE.PlaneGeometry(1.1, W0), hazardM); plate.rotation.x = -Math.PI / 2; plate.position.set(o.bridge ? 0 : -0.9, 0.04, (wl - wr) / 2); g.add(plate);
        if (!o.bridge) {
          // portail : deux poteaux sur les bords, deux battants rayés rouge et blanc qui pivotent
          for (const [zz, len, sgn] of [[wl + 0.1, wl, -1], [-wr - 0.1, wr, 1]]) {
            const post = new THREE.Mesh(postG, gateRed); post.position.set(0, 0, zz); g.add(post);
            const cap = new THREE.Mesh(capG, gateM); cap.position.set(0, 2.65, zz); g.add(cap);
            const piv = new THREE.Group(); piv.position.set(0, 0, zz); g.add(piv);
            const bars = Math.max(2, Math.round(len / 0.7));
            for (const yy of [0.55, 1.6]) { const rail = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.3, len, 1, 0.1), yy > 1 ? gateRed : gateM); rail.position.set(0, yy, sgn * len / 2); piv.add(rail); }
            for (let b = 0; b < bars; b++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 0.22), b % 2 ? gateM : gateRed); bar.position.set(0, 1.08, sgn * (b + 0.5) * len / bars); piv.add(bar); }
            leaves.push({ piv, open: (a) => { piv.rotation.y = -sgn * a * Math.PI / 2; } });
          }
        } else {
          // pont-levis : deux tabliers qui se relèvent, avec deux tours rayées jaune et noir
          const W = wl + wr, off = (wl - wr) / 2;
          for (const sgn of [-1, 1]) {
            const piv = new THREE.Group(); piv.position.set(sgn * 1.3, 0, off); g.add(piv);
            const deck = new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.3, W, 1, 0.06), deckM); deck.position.set(-sgn * 0.65, 0.12, 0); piv.add(deck);
            const top = new THREE.Mesh(new THREE.PlaneGeometry(1.2, W), hazardM); top.rotation.x = -Math.PI / 2; top.position.set(-sgn * 0.65, 0.28, 0); piv.add(top);
            leaves.push({ piv, open: (a) => { piv.rotation.z = -sgn * (1 - a) * 1.25; } });
          }
          for (const zz of [wl + 0.75, -wr - 0.75]) {
            const tw = new THREE.Mesh(new RoundedBoxGeometry(1.2, 3.6, 1.2, 1, 0.15), yellowM); tw.position.set(0, 1.8, zz); g.add(tw);
            const band = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.45, 1.26), dark3); band.position.set(0, 2.7, zz); g.add(band);
          }
        }
        gates.push({ o, leaves });
      } else if (o.type === 'puddle') {
        const m = new THREE.Mesh(puddleG(T, o), o.oil ? oilM : waterM); m.receiveShadow = true;
        obstGroup.add(m); return;
      } else if (!o.crate) {
        for (let j = 0; j < 3; j++) { const t = new THREE.Mesh(tireG, j === 1 ? rimM : tireM); t.position.y = 0.3 + j * 0.55; g.add(t); }
        g.position.set(o.x, y, o.z); g.rotation.y = k * 1.3;
      } else {
        const c = new THREE.Mesh(crateG, crateM); c.position.y = 0.75; g.add(c);
        for (const yy of [0.35, 1.15]) { const p1 = new THREE.Mesh(plankG, plankM); p1.position.set(0, yy, 0.86); g.add(p1); const p2 = p1.clone(); p2.position.z = -0.86; g.add(p2); }
        g.position.set(o.x, y, o.z); g.rotation.y = k * 1.3;
      }
      g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
      obstGroup.add(g);
    });
    scene.add(obstGroup);
    animateObstacles(0);
  }
  // ouverture des barrières à l'instant t de la simulation (même horloge que les capteurs)
  function animateObstacles(t) {
    for (const { o, leaves } of gates) { const a = 1 - gateShut(o, t); for (const l of leaves) l.open(a); }
  }
  // traînées : les pneus mouillés laissent des marques bleues (eau) ou noires (huile) derrière eux
  const TRAILS = 2400;
  const trailG = new THREE.CircleGeometry(0.32, 10); trailG.rotateX(-Math.PI / 2);
  const trailI = new THREE.InstancedMesh(trailG, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }), TRAILS);
  trailI.count = 0; trailI.frustumCulled = false; scene.add(trailI);
  const waterC = new THREE.Color('#3ec6ff'), oilC = new THREE.Color('#050607');
  let trailN = 0, trailSim = null, trailGen = -1;
  const lastMark = new Map();
  function clearTrails() { trailN = 0; trailI.count = 0; lastMark.clear(); }
  function dropTrail(c, y) {
    const lm = lastMark.get(c);
    if (lm && (lm[0] - c.x) ** 2 + (lm[1] - c.z) ** 2 < 0.6) return;
    lastMark.set(c, [c.x, c.z]);
    const s = 0.4 + 0.6 * Math.max(0, Math.min(1, c.wet / 1.4));
    for (const side of [-1, 1]) {
      const px = c.x + Math.cos(c.a + Math.PI / 2) * 0.55 * side, pz = c.z + Math.sin(c.a + Math.PI / 2) * 0.55 * side;
      V.set(px, y, pz); Q.identity(); M.compose(V, Q, new THREE.Vector3(s, 1, s));
      const k = trailN % TRAILS; trailI.setMatrixAt(k, M); trailI.setColorAt(k, c.oil ? oilC : waterC); trailN++;
    }
    trailI.count = Math.min(TRAILS, trailN);
    trailI.instanceMatrix.needsUpdate = true; if (trailI.instanceColor) trailI.instanceColor.needsUpdate = true;
  }
  // position à l'écran d'un point de la scène (étiquettes des pilotes en course)
  const PV = new THREE.Vector3();
  function project(x, y, z) {
    PV.set(x, y, z).project(camera);
    return [(PV.x + 1) / 2 * canvas.clientWidth, (1 - PV.y) / 2 * canvas.clientHeight];
  }
  const heightAt = (c) => carY(c);
  return { resize, render, boardPoint, penTo, parkPencil, setInk, setTrack, drawCars, setObstacles, animateObstacles, project, heightAt };
}
