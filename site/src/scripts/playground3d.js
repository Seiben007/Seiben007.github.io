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
    const worldRadius = (state.brush / TEX) * 2 * (state.size / 100); // une face fait 2 unités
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
    const [, b, c] = [Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)].map((v) => v / m).sort((x, y) => y - x);
    const zone = c > 0.72 ? 'corner' : b > 0.72 ? 'edge' : 'face';
    return { zone, uv: hit.uv, face: hit.face.materialIndex, dist: hit.distance };
  };
  const CURSOR = { corner: 'nesw-resize', edge: 'ns-resize', face: 'grab' };
  const HINT = { corner: 'home.pg.h.corner', edge: 'home.pg.h.edge', face: 'home.pg.h.face' };

  const center = () => { const r = canvas.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const distTo = (e) => { const [cx, cy] = center(); return Math.hypot(e.clientX - cx, e.clientY - cy); };

  let drag = null, idle = true, lastPaint = null;

  const paintAt = (h) => {
    if (!h || !h.uv) { lastPaint = null; return; }
    const f = faces[h.face];
    const x = h.uv.x * TEX, y = (1 - h.uv.y) * TEX;
    for (const ctx of [f.pctx, f.vctx]) {
      ctx.strokeStyle = ctx.fillStyle = state.brushColor;
      ctx.lineWidth = state.brush * 2; ctx.lineCap = 'round';
      if (lastPaint && lastPaint.face === h.face && Math.hypot(lastPaint.x - x, lastPaint.y - y) < TEX / 3) {
        ctx.beginPath(); ctx.moveTo(lastPaint.x, lastPaint.y); ctx.lineTo(x, y); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(x, y, state.brush, 0, Math.PI * 2); ctx.fill();
      }
    }
    f.tex.needsUpdate = true;
    lastPaint = { face: h.face, x, y };
  };

  canvas.addEventListener('pointerdown', (e) => {
    const h = pick(e);
    if (!h) return;
    idle = false;
    canvas.setPointerCapture(e.pointerId);
    if (state.mode === 'paint') { drag = { type: 'paint' }; lastPaint = null; paintAt(h); return; }
    drag = { type: h.zone, x: e.clientX, y: e.clientY, d0: distTo(e), s: { ...state } };
    canvas.style.cursor = h.zone === 'face' ? 'grabbing' : CURSOR[h.zone];
  });

  canvas.addEventListener('pointermove', (e) => {
    if (state.mode === 'paint') showBrush(e, pick(e));
    if (!drag) {
      if (state.mode === 'paint') return;
      const h = pick(e);
      canvas.style.cursor = h ? CURSOR[h.zone] : 'default';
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
