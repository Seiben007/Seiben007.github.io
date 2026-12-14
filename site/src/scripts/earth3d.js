// La Terre de l'accueil (Three.js). À l'arrivée : elle surgit de loin en tournant, se
// rapproche jusqu'à déborder du cadre, plonge sur la France puis sur Lille, où un coup de
// pinceau orange (le même style que la traînée d'encre) marque l'endroit où vit Aymeric.
// Elle recule ensuite à sa place, et les cinq démonstrations de la page s'y accrochent.
// Cartes : Natural Earth (domaine public), via le paquet world-atlas, préparées dans
// public/earth/earth.json (monde simplifié + Europe détaillée pour le zoom).

const D = Math.PI / 180;
const LILLE = { lat: 50.63, lon: 3.06 };
const REST = { lat: 38, lon: 4 };           // vue posée : l'Europe et l'Afrique du Nord en face
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const easeOut = (t) => 1 - (1 - t) ** 3;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function initEarth() {
  const root = document.querySelector('[data-earth]');
  if (!root) return;
  // Three.js et les cartes ne sont chargés que lorsque la Terre est bien visible.
  const io = new IntersectionObserver(async ([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    try {
      const [THREE, data] = await Promise.all([import('three'), fetch(root.dataset.earth).then((r) => r.json())]);
      setup(root, THREE, data);
    } catch { /* WebGL ou cartes indisponibles : les cinq étiquettes restent affichées en liste */ }
  }, { threshold: 0.3 });
  io.observe(root);
}

/* ---------- Textures : la Terre peinte à plat (projection équirectangulaire) ---------- */
function paintMap(ctx, W, H, box, colors, layers) {
  const [x0, y0, x1, y1] = box;
  const X = (lon) => ((lon - x0) / (x1 - x0)) * W;
  const Y = (lat) => ((y1 - lat) / (y1 - y0)) * H;
  const path = (rings, k) => {
    ctx.beginPath();
    for (const r of rings) {
      // Les terres à cheval sur le méridien 180° (Sibérie, Fidji…) : on « déroule » leurs
      // longitudes et on les dessine aussi décalées d'un tour. L'Antarctique, qui se
      // referme par le pôle, est déjà dessiné d'un bord à l'autre.
      let polar = false, wraps = false;
      for (let i = 1; i < r.length; i += 2) if (Math.abs(r[i] / k) > 89.5) polar = true;
      for (let i = 2; i < r.length; i += 2) if (Math.abs(r[i] - r[i - 2]) / k > 180) wraps = true;
      const shifts = wraps && !polar ? [0, 360, -360] : [0];
      for (const sh of shifts) {
        let prev = null;
        for (let i = 0; i < r.length; i += 2) {
          let lon = r[i] / k;
          if (wraps && !polar && prev !== null) { while (lon - prev > 180) lon -= 360; while (lon - prev < -180) lon += 360; }
          prev = lon;
          const x = X(lon + sh), y = Y(r[i + 1] / k);
          if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.closePath();
      }
    }
  };
  const meanLat = (r, k) => { let s = 0; for (let i = 1; i < r.length; i += 2) s += r[i]; return s / (r.length / 2) / k; };
  const px = W / ((x1 - x0) * 11.4); // épaisseur de trait proportionnelle à la résolution

  for (const { rings, k, clip } of layers) {
    ctx.save();
    if (clip) { ctx.beginPath(); clip(ctx, X, Y); ctx.clip('evenodd'); }
    // Terres, puis glaces (Groenland, Antarctique…), avec un liseré clair sur les côtes.
    const ice = rings.filter((r) => Math.abs(meanLat(r, k)) > 66.5), land = rings.filter((r) => !ice.includes(r));
    for (const [set, fill] of [[land, colors.land], [ice, colors.ice]]) {
      if (!set.length) continue;
      path(set, k);
      ctx.fillStyle = fill; ctx.fill('evenodd');
      ctx.lineWidth = Math.max(1, 0.45 * px); ctx.strokeStyle = colors.coast; ctx.stroke();
    }
    ctx.restore();
  }
  return { path, px };
}

function makeTextures(THREE, data, colors, maxSize) {
  // Océan : plus profond vers les pôles, plus clair à l'équateur. La couleur ne dépend que de la
  // latitude, pour que la zone détaillée se raccorde sans couture au reste du globe.
  const hex = (c) => { const n = parseInt(c.replace('#', ''), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const deep = hex(colors.deep), sea = hex(colors.sea);
  const seaAt = (lat) => { const f = 1 - Math.abs(lat) / 90; return `rgb(${deep.map((d, i) => Math.round(d + (sea[i] - d) * f)).join(',')})`; };
  const ocean = (ctx, W, H, box) => {
    const [, y0, , y1] = box;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    for (let k = 0; k <= 12; k++) { const lat = y1 - (y1 - y0) * k / 12; g.addColorStop(k / 12, seaAt(lat)); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  };
  const B = data.box; // zone détaillée [lonMin, latMin, lonMax, latMax]

  // 1. Le globe entier : monde simplifié, sauf la zone détaillée peinte avec les cartes précises.
  const GW = Math.min(4096, maxSize), GH = GW / 2;
  const g = document.createElement('canvas'); g.width = GW; g.height = GH;
  const gc = g.getContext('2d');
  const world = [-180, -90, 180, 90];
  ocean(gc, GW, GH, world);
  const boxRect = (ctx, X, Y) => ctx.rect(X(B[0]), Y(B[3]), X(B[2]) - X(B[0]), Y(B[1]) - Y(B[3]));
  paintMap(gc, GW, GH, world, colors, [
    { rings: data.world, k: 10, clip: (ctx, X, Y) => { ctx.rect(0, 0, GW, GH); boxRect(ctx, X, Y); } },
    { rings: data.eu, k: 100, clip: boxRect },
  ]);

  // 2. La zone détaillée (Europe), posée par-dessus pour un zoom net jusqu'à Lille.
  const DW = Math.min(4096, maxSize), DH = Math.round(DW * (B[3] - B[1]) / (B[2] - B[0]));
  const d = document.createElement('canvas'); d.width = DW; d.height = DH;
  const dc = d.getContext('2d');
  ocean(dc, DW, DH, B);
  const { path, px } = paintMap(dc, DW, DH, B, colors, [{ rings: data.eu, k: 100 }]);
  path(data.france, 100); dc.fillStyle = colors.france; dc.fill('evenodd');
  dc.lineWidth = 0.5 * px; dc.strokeStyle = colors.coast; dc.stroke();
  // Frontières
  dc.lineWidth = Math.max(1, 0.35 * px); dc.strokeStyle = colors.border; dc.setLineDash([1.6 * px, 1 * px]);
  for (const l of data.borders) {
    dc.beginPath();
    for (let i = 0; i < l.length; i += 2) {
      const x = ((l[i] / 100 - B[0]) / (B[2] - B[0])) * DW, y = ((B[3] - l[i + 1] / 100) / (B[3] - B[1])) * DH;
      if (i) dc.lineTo(x, y); else dc.moveTo(x, y);
    }
    dc.stroke();
  }

  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return { globe: tex(g), detail: tex(d) };
}

/* ---------- Scène ---------- */
function setup(root, THREE, data) {
  const stage = root.querySelector('.earth-stage');
  const canvas = root.querySelector('.earth-canvas');
  const inkCv = root.querySelector('.earth-ink');
  const spots = [...root.querySelectorAll('.spot')].map((el) => ({
    el, card: el.querySelector('.spot-card'), line: el.querySelector('.spot-line'),
    lat: Number(el.dataset.lat), lon: Number(el.dataset.lon),
  }));
  const lilleLabel = root.querySelector('.spot-lille');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  stage.classList.add('live');

  const colors = {
    sea: css('--earth-sea'), deep: css('--earth-deep'), land: css('--earth-land'), france: css('--earth-france'),
    ice: css('--earth-ice'), coast: css('--earth-coast'), border: css('--earth-border'),
  };
  const { globe: globeTex, detail: detailTex } = makeTextures(THREE, data, colors, renderer.capabilities.maxTextureSize);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.005, 400);
  const earth = new THREE.Group();
  scene.add(earth);
  earth.add(new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), new THREE.MeshStandardMaterial({ map: globeTex, roughness: 0.82, metalness: 0 })));
  const B = data.box;
  const patch = new THREE.SphereGeometry(1.0004, 128, 96, (B[0] + 180) * D, (B[2] - B[0]) * D, (90 - B[3]) * D, (B[3] - B[1]) * D);
  earth.add(new THREE.Mesh(patch, new THREE.MeshStandardMaterial({ map: detailTex, roughness: 0.82, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 })));

  // Halo d'atmosphère
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(css('--earth-glow')) } },
    vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 color; varying vec3 vN; void main(){ float i = pow(max(0.0, 0.62 - dot(vN, vec3(0.0, 0.0, 1.0))), 2.2); gl_FragColor = vec4(color, 1.0) * i * 0.9; }',
    side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  });
  earth.add(new THREE.Mesh(new THREE.SphereGeometry(1.07, 64, 48), glowMat));
  new MutationObserver(() => glowMat.uniforms.color.value.set(css('--earth-glow'))).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  scene.add(new THREE.HemisphereLight(0xffffff, 0x2a3440, 1.35));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  scene.add(sun);

  // Point (latitude, longitude) sur la sphère, avec la même convention que SphereGeometry.
  const ll = (lat, lon, r = 1) => {
    const phi = (lon + 180) * D, th = (90 - lat) * D;
    return new THREE.Vector3(-r * Math.cos(phi) * Math.sin(th), r * Math.cos(th), r * Math.sin(phi) * Math.sin(th));
  };

  /* ---------- Taille et cadrage ---------- */
  // Les deux calques couvrent toute la fenêtre : la Terre peut déborder du cadre où elle se pose.
  let W = 1, H = 1, dRest = 3.5, inkCtx = inkCv.getContext('2d'), dpr = 1;
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    dpr = Math.min(devicePixelRatio || 1, 2);
    inkCv.width = W * dpr; inkCv.height = H * dpr;
    // Distance de repos : le globe occupe une bonne part du cadre et laisse de la place aux étiquettes.
    const sw = stage.clientWidth, sh = stage.clientHeight;
    const rpx = Math.min(sh * 0.37, sw * (sw < 700 ? 0.34 : 0.27));
    const t = (rpx / (H / 2)) * Math.tan(camera.fov / 2 * D);
    dRest = Math.sqrt(1 + 1 / (t * t));
  }
  resize();
  addEventListener('resize', resize);

  /* ---------- Le voyage d'arrivée ---------- */
  const view = { lat: REST.lat, lon: REST.lon, d: 3.5 };
  const user = { lon: 0, lat: 0, vlon: 0 }; // rotation donnée à la main
  // Étapes : [début (s), fin (s), cible, courbe]. La cible peut dépendre de la taille (dRest).
  const steps = [
    [0, 2.8, () => ({ lat: 46.5, lon: 2.5, d: dRest * 0.92 }), easeOut],  // arrive de loin en tournant
    [2.8, 4.3, () => ({ lat: 46.8, lon: 2.6, d: 1.55 }), easeInOut],      // se rapproche, déborde du cadre
    [4.3, 5.9, () => ({ ...LILLE, d: 1.17 }), easeInOut],                  // plonge sur Lille
    [7.3, 9.3, () => ({ ...REST, d: dRest }), easeInOut],                  // reprend sa place
  ];
  const START = { lat: 12, lon: REST.lon - 320, d: 60 };
  const END = 9.3, PIN = [5.7, 6.8], SPOTS = 7.9;
  let t0 = null, from = { ...START }, segStart = { ...START }, seg = -1, skipped = false;
  if (reduce) { t0 = -Infinity; Object.assign(view, REST, { d: dRest }); }

  function intro(t) {
    if (t >= END) { Object.assign(view, REST, { d: dRest }); return; }
    // Étape en cours (ou pause entre deux étapes)
    let i = steps.findIndex(([a, b]) => t >= a && t < b);
    if (i < 0) return; // pause : on reste sur Lille
    if (i !== seg) { seg = i; segStart = { ...view }; if (i === 0) segStart = { ...START }; }
    const [a, b, target, ease] = steps[i];
    const to = target(), u = (t - a) / (b - a), p = ease(u);
    view.lat = segStart.lat + (to.lat - segStart.lat) * p;
    view.lon = segStart.lon + (to.lon - segStart.lon) * p;
    // La distance varie en échelle logarithmique : l'approche paraît régulière (et lente au début, quand elle vient de loin).
    const pd = i === 0 ? easeInOut(u) : p;
    view.d = Math.exp(Math.log(segStart.d) + (Math.log(to.d) - Math.log(segStart.d)) * pd);
  }

  /* ---------- Pinceau sur Lille ---------- */
  const bristles = Array.from({ length: 6 }, (_, i) => ({ off: (i - 2.5) / 2.5, w: 0.35 + Math.random() * 0.5, a: 0.35 + Math.random() * 0.55 }));
  const wob = Array.from({ length: 64 }, () => 1 + (Math.random() - 0.5) * 0.06);
  const drops = Array.from({ length: 5 }, () => ({ a: Math.random() * 7, r: 1.25 + Math.random() * 0.35, s: 1 + Math.random() * 2 }));
  function drawPin(x, y, p, R) {
    inkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    inkCtx.clearRect(0, 0, W, H);
    if (p <= 0) return;
    const ink = css('--orange');
    inkCtx.strokeStyle = ink; inkCtx.fillStyle = ink; inkCtx.lineCap = 'round';
    // Ensō : un cercle au pinceau, épais au départ, qui s'affine et ne se referme pas tout à fait.
    const N = 64, end = Math.floor(N * Math.min(1, p / 0.85)), a0 = -1.9;
    for (let i = 1; i <= end; i++) {
      const f0 = (i - 1) / N, f1 = i / N;
      const ang0 = a0 + f0 * Math.PI * 1.88, ang1 = a0 + f1 * Math.PI * 1.88;
      const r0 = R * wob[i - 1], r1 = R * wob[i % N];
      const w = R * 0.32 * (1 - f1 * 0.75);
      const x0 = x + Math.cos(ang0) * r0, y0 = y + Math.sin(ang0) * r0, x1 = x + Math.cos(ang1) * r1, y1 = y + Math.sin(ang1) * r1;
      const nx = Math.cos(ang1), ny = Math.sin(ang1);
      for (const b of bristles) {
        const o = b.off * w * 0.5;
        inkCtx.globalAlpha = b.a; inkCtx.lineWidth = Math.max(0.5, w * b.w);
        inkCtx.beginPath(); inkCtx.moveTo(x0 + nx * o, y0 + ny * o); inkCtx.lineTo(x1 + nx * o, y1 + ny * o); inkCtx.stroke();
      }
    }
    // Le point, puis quelques gouttes projetées
    const dot = smooth(0.7, 1, p);
    inkCtx.globalAlpha = 1;
    inkCtx.beginPath(); inkCtx.arc(x, y, R * 0.16 * dot, 0, 7); inkCtx.fill();
    drops.forEach((d) => { inkCtx.globalAlpha = 0.7 * dot; inkCtx.beginPath(); inkCtx.arc(x + Math.cos(d.a) * R * d.r, y + Math.sin(d.a) * R * d.r, d.s * dot, 0, 7); inkCtx.fill(); });
    inkCtx.globalAlpha = 1;
  }

  /* ---------- Étiquettes accrochées au globe ---------- */
  const v = new THREE.Vector3(), camDir = new THREE.Vector3();
  // Coordonnées dans la fenêtre (px)
  const toScreen = (p) => { v.copy(p).project(camera); return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H }; };
  function place(t, sr) {
    camDir.copy(camera.position).normalize();
    const sw = sr.width, sh = sr.height;
    const toStage = (p) => { const q = toScreen(p); return { x: q.x - sr.left, y: q.y - sr.top }; };
    const cs = toStage(new THREE.Vector3());

    // Lille : le coup de pinceau et son étiquette (à droite du point, ou à gauche s'il n'y a pas la place)
    const lp = ll(LILLE.lat, LILLE.lon);
    const lq = toStage(lp), lv = toScreen(lp), lFacing = lp.dot(camDir);
    const pin = reduce ? 1 : smooth(PIN[0], PIN[1], t);
    const R = Math.max(14, Math.min(46, 30 / (view.d - 1))); // plus gros de près
    drawPin(lv.x, lv.y, lFacing > 0.1 ? pin : 0, R);
    const lw = lilleLabel.offsetWidth, lh = lilleLabel.offsetHeight;
    let lx = lq.x + R + 10;
    if (lx + lw > sw - 6 && lq.x - R - 10 - lw > 6) lx = lq.x - R - 10 - lw;
    const lille = { left: lx, top: lq.y - lh / 2, w: lw, h: lh };
    const lo = smooth(PIN[1] - 0.3, PIN[1] + 0.3, t) * smooth(0.1, 0.3, lFacing);
    lilleLabel.style.opacity = lo.toFixed(3);
    lilleLabel.style.transform = `translate(${lille.left.toFixed(1)}px, ${lille.top.toFixed(1)}px)`;

    // Les cinq étiquettes : chacune part vers l'extérieur du globe depuis son point d'ancrage.
    const boxes = spots.map((s, i) => {
      const p = ll(s.lat, s.lon);
      const q = toStage(p);
      let dx = q.x - cs.x, dy = q.y - cs.y; const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
      const shown = reduce ? 1 : smooth(SPOTS + i * 0.18, SPOTS + i * 0.18 + 0.6, t);
      const o = smooth(0.02, 0.3, p.dot(camDir)) * shown;
      const L = 26 + 14 * (1 - shown), w = s.card.offsetWidth, h = s.card.offsetHeight;
      const left = q.x + dx * L - (dx < -0.2 ? w : dx > 0.2 ? 0 : w / 2);
      const top = q.y + dy * L - (dy < -0.6 ? h : dy > 0.6 ? 0 : h / 2);
      return { s, q, o, left, top, w, h };
    });
    // Pas de chevauchement : on écarte verticalement les étiquettes qui se touchent
    // (celle de Lille ne bouge pas), puis on les garde dans le cadre.
    const live = boxes.filter((b) => b.o > 0.05);
    const fixed = lo > 0.05 ? [lille] : [];
    const hit = (a, b) => a.left < b.left + b.w + 8 && b.left < a.left + a.w + 8 && a.top < b.top + b.h + 8 && b.top < a.top + a.h + 8;
    const clamp = (b) => { b.left = Math.min(Math.max(6, b.left), sw - b.w - 6); b.top = Math.min(Math.max(6, b.top), sh - b.h - 6); };
    for (let it = 0; it < 8; it++) {
      live.forEach(clamp);
      let moved = false;
      for (let i = 0; i < live.length; i++) {
        const a = live[i];
        for (const f of fixed) if (hit(a, f)) { a.top += a.top + a.h / 2 < f.top + f.h / 2 ? f.top - 8 - a.h - a.top : f.top + f.h + 8 - a.top; moved = true; }
        for (let j = i + 1; j < live.length; j++) {
          const b = live[j];
          if (!hit(a, b)) continue;
          const [up, down] = a.top + a.h / 2 <= b.top + b.h / 2 ? [a, b] : [b, a];
          const over = up.top + up.h + 8 - down.top;
          up.top -= over / 2; down.top += over / 2; moved = true;
        }
      }
      if (!moved) break;
    }
    live.forEach(clamp);
    boxes.forEach(({ s, q, o, left, top, w, h }) => {
      s.el.style.opacity = o.toFixed(3);
      s.el.style.pointerEvents = o > 0.4 ? '' : 'none';
      s.el.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px)`;
      s.card.style.transform = `translate(${(left - q.x).toFixed(1)}px, ${(top - q.y).toFixed(1)}px)`;
      // Le trait relie le point au bord le plus proche de l'étiquette.
      const ex = Math.min(Math.max(q.x, left), left + w) - q.x, ey = Math.min(Math.max(q.y, top), top + h) - q.y;
      s.line.style.transform = `rotate(${Math.atan2(ey, ex)}rad) scaleX(${(Math.hypot(ex, ey) / 30).toFixed(3)})`;
    });
  }

  /* ---------- Faire tourner à la main ---------- */
  let drag = null, lastInteract = -Infinity;
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a, button')) return;
    if (t0 !== null && !reduce && (performance.now() - t0) / 1000 < END && !skipped) {
      // Un clic pendant le voyage : on le termine plus vite.
      skipped = true; t0 = performance.now() - 7.3 * 1000; seg = -1;
    }
    drag = { x: e.clientX, y: e.clientY, lon: user.lon, lat: user.lat, t: performance.now(), px: e.clientX };
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('grab');
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const k = 0.22 * (view.d - 1) / (dRest - 1 || 1);
    user.lon = drag.lon - (e.clientX - drag.x) * k;
    user.lat = Math.max(-45, Math.min(35, drag.lat + (e.clientY - drag.y) * k));
    const now = performance.now();
    user.vlon = -(e.clientX - drag.px) * k / Math.max(1, now - drag.t) * 16;
    drag.px = e.clientX; drag.t = now;
    lastInteract = now;
  });
  const release = () => { if (drag) { drag = null; stage.classList.remove('grab'); lastInteract = performance.now(); } };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);

  /* ---------- Boucle ---------- */
  let visible = true;
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    canvas.style.visibility = inkCv.style.visibility = visible ? '' : 'hidden';
  }, { rootMargin: '25% 0px' }).observe(stage);
  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible) return; // hors de l'écran : rien à dessiner
    if (t0 === null) t0 = now;
    const t = reduce ? END + 1 : (now - t0) / 1000;
    intro(t);
    // Après le voyage : un léger balancement, l'élan de la main, puis un retour doux en place.
    let lat = view.lat, lon = view.lon;
    if (t >= END) {
      if (!drag) {
        user.lon += user.vlon; user.vlon *= 0.92;
        if (now - lastInteract > 2500) { user.lon *= 0.985; user.lat *= 0.985; }
      }
      const sway = reduce ? 0 : smooth(END, END + 2, t);
      lon += user.lon + Math.sin((t - END) * 0.35) * 7 * sway;
      lat += user.lat + Math.sin((t - END) * 0.23) * 2.5 * sway;
    }
    // Pendant le voyage, la Terre vient au centre de l'écran ; au repos, au centre de son cadre.
    const sr = stage.getBoundingClientRect();
    const k = reduce ? 0 : smooth(0.6, 2.8, t) * (1 - smooth(7.3, 9.3, t));
    const cx = sr.left + sr.width / 2 + (W / 2 - sr.left - sr.width / 2) * k;
    const cy = sr.top + sr.height / 2 + (H / 2 - sr.top - sr.height / 2) * k;
    camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
    camera.position.copy(ll(lat, lon, view.d));
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    // Le soleil éclaire toujours la face visible, un peu par le haut à gauche.
    sun.position.copy(ll(lat + 25, lon - 35, 10));
    renderer.render(scene, camera);
    place(t, sr);
  }
  requestAnimationFrame(frame);
}
