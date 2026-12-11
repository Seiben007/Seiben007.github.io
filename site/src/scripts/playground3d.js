// « À vous de jouer » : un cube arrondi en 3D (Three.js), manipulable à la souris.
//  - attraper un COIN  → arrondir
//  - attraper une ARÊTE → changer la taille
//  - attraper une FACE  → faire tourner (curseur main)
//  - mode pinceau      → peindre directement sur l'objet
// Rien n'est sauvegardé : tout revient à zéro au rechargement.

const DEFAULTS = { round: 30, rot: 25, tilt: -20, size: 100, color: '#ff7a1a', gloss: 55, metal: 10, brush: 18, brushColor: '#3ddc84' };
const TEX = 512;

export function initPlayground3D() {
  const root = document.querySelector('[data-playground3d]');
  if (!root) return;
  // Three.js n'est chargé que lorsque la section approche de l'écran
  const io = new IntersectionObserver(async ([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    const [THREE, { RoundedBoxGeometry }] = await Promise.all([
      import('three'),
      import('three/examples/jsm/geometries/RoundedBoxGeometry.js'),
    ]);
    setup(root, THREE, RoundedBoxGeometry);
  }, { rootMargin: '400px' });
  io.observe(root);
}

function setup(root, THREE, RoundedBoxGeometry) {
  const stage = root.querySelector('.pg-stage');
  const canvas = root.querySelector('.pg-canvas');
  const hint = root.querySelector('.pg-hint');
  const brushRing = root.querySelector('.pg-brush');
  const inputs = Object.fromEntries([...root.querySelectorAll('[data-param]')].map((i) => [i.dataset.param, i]));
  const tr = (k) => window.__dict?.[document.documentElement.lang]?.[k] ?? k;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = { ...DEFAULTS, mode: 'move' };

  /* ---------- Scène ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
  camera.position.set(0, 0, 7.5);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.8); rim.position.set(-4, -2, -3); scene.add(rim);

  // Une texture par face : calque de peinture + rendu (couleur de base + peinture)
  const faces = Array.from({ length: 6 }, () => {
    const paint = document.createElement('canvas'); paint.width = paint.height = TEX;
    const view = document.createElement('canvas'); view.width = view.height = TEX;
    const tex = new THREE.CanvasTexture(view); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({ map: tex });
    return { paint, pctx: paint.getContext('2d'), view, vctx: view.getContext('2d'), tex, mat };
  });
  const composite = (f) => {
    f.vctx.fillStyle = state.color; f.vctx.fillRect(0, 0, TEX, TEX);
    f.vctx.drawImage(f.paint, 0, 0);
    f.tex.needsUpdate = true;
  };

  const mesh = new THREE.Mesh(undefined, faces.map((f) => f.mat));
  scene.add(mesh);
  const radius = () => 0.02 + (state.round / 100) * 0.97;
  const rebuild = () => { mesh.geometry?.dispose(); mesh.geometry = new RoundedBoxGeometry(2, 2, 2, 8, radius()); };

  /* ---------- Application des paramètres ---------- */
  const apply = (what = 'all') => {
    if (what === 'all' || what === 'round') rebuild();
    mesh.rotation.set(THREE.MathUtils.degToRad(state.tilt), THREE.MathUtils.degToRad(state.rot), 0);
    mesh.scale.setScalar(state.size / 100);
    if (what === 'all' || what === 'color') faces.forEach(composite);
    faces.forEach((f) => { f.mat.roughness = 1 - state.gloss / 100 * 0.9; f.mat.metalness = state.metal / 100; });
    // Synchronise les curseurs avec l'état (utile après une manipulation à la souris)
    for (const [k, el] of Object.entries(inputs)) {
      if (el.type === 'range' && String(Math.round(state[k])) !== el.value) el.value = Math.round(state[k]);
      if (el.type === 'color' && el.value !== state[k]) el.value = state[k];
      const out = root.querySelector(`output[for="${el.id}"]`);
      if (out) out.textContent = Math.round(state[k]);
    }
    root.querySelectorAll('[data-swatch]').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.swatch === state[s.dataset.target])));
  };

  root.addEventListener('input', (e) => {
    const k = e.target.dataset?.param;
    if (!k) return;
    state[k] = e.target.type === 'range' ? Number(e.target.value) : e.target.value;
    apply(k === 'round' ? 'round' : k === 'color' ? 'color' : 'other');
  });
  root.querySelectorAll('[data-swatch]').forEach((s) => s.addEventListener('click', () => {
    state[s.dataset.target] = s.dataset.swatch;
    apply(s.dataset.target === 'color' ? 'color' : 'other');
  }));
  root.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  const setMode = (m) => {
    state.mode = m;
    root.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    stage.dataset.mode = m;
    canvas.style.cursor = m === 'paint' ? 'none' : 'grab';
    if (m !== 'paint') hideBrush();
  };

  /* ---------- Cercle du pinceau : taille exacte de la peinture déposée ---------- */
  let lastPointer = null;
  const brushDiameter = (dist) => {
    // pixels écran par unité 3D, à la distance du point visé
    const ppu = (stage.clientHeight / 2) / (dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const rad = radius();
    const faceLength = (2 - 2 * rad) + Math.PI * rad / 2; // partie plate + arrondis couverts par une texture
    const worldRadius = (state.brush / TEX) * faceLength * (state.size / 100);
    return 2 * worldRadius * ppu;
  };
  const showBrush = (e, h) => {
    lastPointer = e;
    const r = stage.getBoundingClientRect();
    const d = brushDiameter(h ? h.dist : camera.position.z - state.size / 100);
    brushRing.style.width = brushRing.style.height = `${d}px`;
    brushRing.style.transform = `translate(${e.clientX - r.left - d / 2}px, ${e.clientY - r.top - d / 2}px)`;
    brushRing.style.borderColor = state.brushColor;
    brushRing.classList.toggle('miss', !h);
    brushRing.classList.add('on');
    document.documentElement.classList.add('hide-cursor');
  };
  const hideBrush = () => { brushRing?.classList.remove('on'); document.documentElement.classList.remove('hide-cursor'); };
  root.querySelector('[data-clear-paint]')?.addEventListener('click', () => {
    faces.forEach((f) => { f.pctx.clearRect(0, 0, TEX, TEX); composite(f); });
  });
  root.querySelector('[data-reset]')?.addEventListener('click', () => {
    Object.assign(state, DEFAULTS);
    faces.forEach((f) => f.pctx.clearRect(0, 0, TEX, TEX));
    apply('all');
    setMode('move');
  });

  /* ---------- Repérage coin / arête / face sous la souris ---------- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pick = (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(mesh)[0];
    if (!hit) return null;
    // Point projeté sur un cube unité : fonctionne quel que soit l'arrondi
    const p = mesh.worldToLocal(hit.point.clone());
    const m = Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z));
    const q = { x: p.x / m, y: p.y / m, z: p.z / m };
    const axes = ['x', 'y', 'z'].sort((a, b) => Math.abs(q[b]) - Math.abs(q[a]));
    const zone = Math.abs(q[axes[2]]) > 0.72 ? 'corner' : Math.abs(q[axes[1]]) > 0.72 ? 'edge' : 'face';
    // Point de référence de l'élément attrapé : le coin, ou le milieu de l'arête
    const feature = new THREE.Vector3();
    const keep = zone === 'corner' ? axes : zone === 'edge' ? axes.slice(0, 2) : [];
    keep.forEach((a) => { feature[a] = Math.sign(q[a]); });
    return { zone, feature, uv: hit.uv, face: hit.face.materialIndex, dist: hit.distance };
  };

  // Centre de l'objet à l'écran (en pixels)
  const screenOf = (v) => {
    const r = canvas.getBoundingClientRect();
    const pr = v.clone().project(camera);
    return [r.left + (pr.x + 1) / 2 * r.width, r.top + (1 - pr.y) / 2 * r.height];
  };
  const center = () => screenOf(mesh.getWorldPosition(new THREE.Vector3()));
  const distTo = (e) => { const [cx, cy] = center(); return Math.hypot(e.clientX - cx, e.clientY - cy); };

  // Curseur : une seule logique pour l'utilisateur, sans jamais confondre coin et arête.
  //  - arête : toujours horizontal ↔ ou vertical ↕ ;
  //  - coin  : toujours en diagonale ⤢ ou ⤡.
  // Le choix suit la direction « centre de l'objet → coin / arête » vue à l'écran, car arrondir
  // et redimensionner se font en rapprochant ou en éloignant la souris du centre.
  const cursorFor = (h, e) => {
    if (h.zone === 'face') return 'grab';
    const [cx, cy] = center();
    const [fx, fy] = screenOf(mesh.localToWorld(h.feature.clone().multiplyScalar(0.9)));
    let dx = fx - cx, dy = cy - fy; // y vers le haut
    // Coin ou arête vu de face (projeté près du centre) : on prend la direction centre → souris
    if (Math.hypot(dx, dy) < 0.35 * Math.hypot(e.clientX - cx, e.clientY - cy)) { dx = e.clientX - cx; dy = cy - e.clientY; }
    if (h.zone === 'edge') {
      if (Math.abs(dx) >= Math.abs(dy)) return 'ew-resize';
      // Cas particulier : arête qui paraît verticale à l'écran, au milieu de la forme
      // (devant ou derrière le centre) → on la tire sur le côté, donc ↔.
      const axis = ['x', 'y', 'z'].find((a) => h.feature[a] === 0);
      const end = (s) => { const p = h.feature.clone().multiplyScalar(0.9); p[axis] = s; return screenOf(mesh.localToWorld(p)); };
      const [ax, ay] = end(-1), [bx, by] = end(1);
      return Math.abs(by - ay) > 2 * Math.abs(bx - ax) ? 'ew-resize' : 'ns-resize';
    }
    // Coin en haut à droite / en bas à gauche → ⤢ ; en haut à gauche / en bas à droite → ⤡
    return dx * dy >= 0 ? 'nesw-resize' : 'nwse-resize';
  };
  const HINT = { corner: 'home.pg.h.corner', edge: 'home.pg.h.edge', face: 'home.pg.h.face' };

  let drag = null, idle = true, lastPaint = null;

  /* ---------- Pinceau continu d'une face à l'autre ----------
     Chaque face a sa texture. Ses coordonnées (u, v) suivent la longueur de la surface,
     arrondis compris : on peut donc « déplier » une face voisine à plat à côté de la face
     touchée, et une tache qui déborde d'une arête se prolonge sur la face d'à côté. */
  const FRAMES = [
    { n: ['x', 1], u: ['z', -1], v: ['y', 1] },
    { n: ['x', -1], u: ['z', 1], v: ['y', 1] },
    { n: ['y', 1], u: ['x', 1], v: ['z', -1] },
    { n: ['y', -1], u: ['x', 1], v: ['z', 1] },
    { n: ['z', 1], u: ['x', 1], v: ['y', 1] },
    { n: ['z', -1], u: ['x', -1], v: ['y', 1] },
  ];
  // Coordonnées « surface » centrées (-0.5 → 0.5) d'un point (u, v) de la face g
  const toSurface = (g, u, v) => {
    const F = FRAMES[g], c = {};
    c[F.u[0]] = (u - 0.5) * F.u[1];
    c[F.v[0]] = (v - 0.5) * F.v[1];
    return c;
  };
  // Le même point exprimé dans le repère déplié de la face f (voisine de g)
  const unfold = (g, c, f) => {
    const G = FRAMES[g], F = FRAMES[f];
    const a = F.n[0];
    const d = 0.5 - F.n[1] * c[a]; // distance au bord commun, côté g
    const cf = { ...c };
    delete cf[a];
    cf[G.n[0]] = G.n[1] * (0.5 + d);
    return { u: 0.5 + F.u[1] * cf[F.u[0]], v: 0.5 + F.v[1] * cf[F.v[0]], d };
  };
  const neighbours = (g) => FRAMES.map((F, i) => i).filter((i) => FRAMES[i].n[0] !== FRAMES[g].n[0]);
  const touched = new Set();
  const disc = (f, u, v) => {
    const fc = faces[f];
    for (const ctx of [fc.pctx, fc.vctx]) {
      ctx.fillStyle = state.brushColor;
      ctx.beginPath(); ctx.arc(u * TEX, (1 - v) * TEX, state.brush, 0, Math.PI * 2); ctx.fill();
    }
    touched.add(f);
  };
  // Une touche de pinceau en (u, v) dans le repère de la face g, débordements compris
  const dab = (g, u, v) => {
    const r = state.brush / TEX;
    if (u > -r && u < 1 + r && v > -r && v < 1 + r) disc(g, u, v);
    const c = toSurface(g, u, v);
    for (const f of neighbours(g)) {
      const w = unfold(g, c, f);
      if (w.d < r && w.u > -r && w.u < 1 + r && w.v > -r && w.v < 1 + r) disc(f, w.u, w.v);
    }
  };

  const paintAt = (h) => {
    if (!h || !h.uv) { lastPaint = null; return; }
    const g = h.face, u = h.uv.x, v = h.uv.y;
    // Point précédent ramené dans le repère de la face actuelle, pour tracer un trait continu
    let from = null;
    if (lastPaint) {
      if (lastPaint.face === g) from = lastPaint;
      else if (FRAMES[lastPaint.face].n[0] !== FRAMES[g].n[0]) from = unfold(lastPaint.face, toSurface(lastPaint.face, lastPaint.u, lastPaint.v), g);
    }
    const len = from ? Math.hypot(u - from.u, v - from.v) : 0;
    if (from && len < 0.6) {
      const step = Math.max(state.brush / TEX * 0.3, 1 / TEX);
      const n = Math.min(200, Math.ceil(len / step));
      for (let i = 1; i <= n; i++) dab(g, from.u + (u - from.u) * i / n, from.v + (v - from.v) * i / n);
    } else dab(g, u, v);
    touched.forEach((f) => { faces[f].tex.needsUpdate = true; });
    touched.clear();
    lastPaint = { face: g, u, v };
  };

  canvas.addEventListener('pointerdown', (e) => {
    const h = pick(e);
    // En mode pinceau, un trait peut commencer à côté de l'objet
    if (state.mode === 'paint') { idle = false; canvas.setPointerCapture(e.pointerId); drag = { type: 'paint' }; lastPaint = null; paintAt(h); return; }
    if (!h) return;
    idle = false;
    canvas.setPointerCapture(e.pointerId);
    drag = { type: h.zone, x: e.clientX, y: e.clientY, d0: distTo(e), s: { ...state } };
    canvas.style.cursor = h.zone === 'face' ? 'grabbing' : cursorFor(h, e);
    drag.cursor = canvas.style.cursor;
  });

  canvas.addEventListener('pointermove', (e) => {
    if (state.mode === 'paint') showBrush(e, pick(e));
    if (!drag) {
      if (state.mode === 'paint') return;
      const h = pick(e);
      canvas.style.cursor = h ? cursorFor(h, e) : 'default';
      if (h) {
        hint.textContent = tr(HINT[h.zone]);
        const r = stage.getBoundingClientRect();
        hint.style.transform = `translate(${e.clientX - r.left + 16}px, ${e.clientY - r.top + 16}px)`;
        hint.classList.add('on');
      } else hint.classList.remove('on');
      return;
    }
    hint.classList.remove('on');
    if (drag.type === 'paint') { paintAt(pick(e)); return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (drag.type === 'face') {
      state.rot = THREE.MathUtils.euclideanModulo(drag.s.rot + dx * 0.5 + 180, 360) - 180;
      state.tilt = THREE.MathUtils.clamp(drag.s.tilt + dy * 0.5, -90, 90);
      apply('other');
    } else if (drag.type === 'corner') {
      // Vers le centre = plus rond, vers l'extérieur = plus carré
      state.round = THREE.MathUtils.clamp(drag.s.round + (drag.d0 - distTo(e)) * 0.6, 0, 100);
      apply('round');
    } else if (drag.type === 'edge') {
      state.size = THREE.MathUtils.clamp(drag.s.size * (distTo(e) / Math.max(drag.d0, 20)), 50, 150);
      apply('other');
    }
  });

  const end = () => { drag = null; lastPaint = null; canvas.style.cursor = state.mode === 'paint' ? 'none' : 'grab'; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', () => { hint.classList.remove('on'); hideBrush(); lastPointer = null; });
  // Le cercle suit aussi les changements de taille du pinceau ou de l'objet
  root.addEventListener('input', () => { if (state.mode === 'paint' && lastPointer) showBrush(lastPointer, pick(lastPointer)); });

  /* ---------- Rendu ---------- */
  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Recule la caméra pour que l'objet à sa taille maximale tienne toujours dans le cadre
    const half = Math.min(THREE.MathUtils.degToRad(camera.fov / 2), Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect));
    camera.position.z = 2.9 / Math.sin(half);
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    if (!visible) return;
    const t = clock.getElapsedTime();
    // Léger flottement tant que personne n'a touché l'objet
    mesh.position.y = idle && !reduce ? Math.sin(t * 1.2) * 0.08 : 0;
    renderer.render(scene, camera);
  });

  apply('all');
  setMode('move');
  root.classList.add('ready');
}
