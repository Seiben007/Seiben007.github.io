// La Terre de l'accueil (Three.js). À l'arrivée (4 s et demie) : elle surgit de loin en
// tournant, plonge sur Lille où un coup de pinceau orange (le style de la traînée d'encre)
// marque l'endroit où vit Aymeric, puis se pose à droite de l'écran, qu'elle déborde.
// Le texte d'accueil s'écrit alors à côté, en suivant sa courbe.
// Sur la planète, chaque démonstration est à sa place logique :
//  - Animations : l'Atlantique, dont les vagues bougent, éclaboussent puis laissent sortir
//    une queue de baleine (bouger, surprendre, convaincre) ;
//  - Interactions : une fusée sur la base de Kourou, à survoler et à lancer d'un clic ;
//  - 100/100 : un satellite qui file autour du globe, au-dessus du Sahara ;
//  - Effets fluides en cascade : des aurores boréales au-dessus de l'Atlantique nord.
// Cartes : Natural Earth (domaine public), via le paquet world-atlas, préparées dans
// public/earth/earth.json (monde simplifié + Europe détaillée pour le zoom).

const D = Math.PI / 180;
const LILLE = { lat: 50.63, lon: 3.06 };
const KOUROU = { lat: 5.2, lon: -52.8 };
const WHALE = { lat: 22, lon: -40 };
const REST = { lat: 28, lon: -22 };           // vue posée : l'Atlantique, l'Europe et l'Afrique
const GLOW = 1.14;                            // le cadre rond laisse de la place au halo
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const easeOut = (t) => 1 - (1 - t) ** 3;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const tr = (k) => window.__dict?.[document.documentElement.lang]?.[k] ?? window.__dict?.fr?.[k] ?? k;

export function initEarth() {
  const root = document.querySelector('[data-earth]');
  if (!root) return;
  const giveUp = () => document.documentElement.classList.remove('earth-intro');
  const io = new IntersectionObserver(async ([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    try {
      const [THREE, data] = await Promise.all([import('three'), fetch(root.dataset.earth).then((r) => r.json())]);
      await Promise.all(['700 80px "Space Grotesk"', '600 40px "Space Grotesk"'].map((f) => document.fonts.load(f))).catch(() => {});
      if (!setup(root, THREE, data)) giveUp();
    } catch { giveUp(); /* 3D ou cartes indisponibles : l'accueil reste en texte seul */ }
  }, { threshold: 0.1 });
  io.observe(root);
  setTimeout(() => { if (!root.classList.contains('live')) giveUp(); }, 5000); // filet de sécurité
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
  const globe = root.querySelector('.globe');
  const shape = root.querySelector('.globe-shape');
  const canvas = root.querySelector('.earth-canvas');
  const inkCv = root.querySelector('.earth-ink');
  const lilleLabel = root.querySelector('.globe-lille');
  const lead = root.querySelector('.lead');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { return false; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  root.classList.add('live');

  const colors = {
    sea: css('--earth-sea'), deep: css('--earth-deep'), land: css('--earth-land'), france: css('--earth-france'),
    ice: css('--earth-ice'), coast: css('--earth-coast'), border: css('--earth-border'),
  };
  const { globe: globeTex, detail: detailTex } = makeTextures(THREE, data, colors, renderer.capabilities.maxTextureSize);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.005, 400);
  const earth = new THREE.Group();
  scene.add(earth);
  const ground = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), new THREE.MeshStandardMaterial({ map: globeTex, roughness: 0.82, metalness: 0 }));
  earth.add(ground);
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
  // Pose un objet debout sur la planète : son axe Y suit la verticale du lieu.
  const standOn = (obj, lat, lon) => {
    const n = ll(lat, lon);
    obj.position.copy(n);
    obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    return n;
  };
  let clock = 0; // temps des animations (s)

  /* ---------- Textes peints sur la planète ---------- */
  // Un morceau de sphère transparent, juste au-dessus du sol, avec sa propre petite texture.
  const labels = [];
  const REF = 360; // rayon de référence (px) pour donner aux textes une taille lisible à l'écran
  function label(lat0, lat1, lon0, lon1, draw) {
    const mid = (lat0 + lat1) / 2, w = 1024;
    const h = Math.round(w * (lat1 - lat0) / ((lon1 - lon0) * Math.cos(mid * D)));
    const k = w / ((lon1 - lon0) * Math.cos(mid * D) * D * REF); // px de texture par px d'écran
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1.0016, 48, 24, (lon0 + 180) * D, (lon1 - lon0) * D, (90 - lat1) * D, (lat1 - lat0) * D), mat);
    mesh.renderOrder = 3;
    earth.add(mesh);
    const l = { mat, redraw() { ctx.clearRect(0, 0, w, h); draw(ctx, w, h, k); tex.needsUpdate = true; } };
    l.redraw();
    labels.push(l);
    return l;
  }
  const ink = { text: css('--earth-label'), shade: css('--earth-label-shade') };
  function write(ctx, str, x, y, size, { weight = 600, color = ink.text, align = 'left', maxW = Infinity, lh = 1.12 } = {}) {
    ctx.font = `${weight} ${size}px "Space Grotesk", Inter, sans-serif`;
    ctx.textAlign = align; ctx.textBaseline = 'top';
    ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.2; ctx.strokeStyle = ink.shade; ctx.fillStyle = color;
    // Retour à la ligne si besoin
    const lines = [];
    let line = '';
    for (const word of str.split(' ')) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = word; } else line = test;
    }
    lines.push(line);
    lines.forEach((l, i) => { ctx.strokeText(l, x, y + i * size * lh); ctx.fillText(l, x, y + i * size * lh); });
    return y + lines.length * size * lh;
  }
  const WORDS = ['home.m1', 'home.m2', 'home.m3'];
  let word = 0;
  // Les tailles ci-dessous sont en pixels à l'écran (multipliées par k pour la texture).
  const anim = label(27, 49, -72, -20, (ctx, w, h, k) => {
    const y = write(ctx, `${tr('home.k1').toUpperCase()} · ${tr(WORDS[word]).toUpperCase()}`, 20, 14, 15 * k, { weight: 700, color: css('--orange') });
    write(ctx, tr('home.t1'), 20, y + 4 * k, 19 * k, { maxW: w - 40 });
  });
  const click = label(7, 23, -50, -16, (ctx, w, h, k) => {
    const y = write(ctx, tr('home.t3'), 16, 10, 17 * k, { maxW: w - 30 });
    write(ctx, `↙ ${tr('home.earth.rocket')}`, 16, y + 4 * k, 13 * k, { weight: 500, color: css('--orange') });
  });
  const perf = label(13, 31, -17, 13, (ctx, w, h, k) => {
    const y = write(ctx, '100/100', w / 2, 6, 40 * k, { weight: 700, align: 'center' });
    write(ctx, tr('home.t2'), w / 2, y, 14 * k, { align: 'center', maxW: w - 20 });
  });
  const flow = label(50, 64, -62, -2, (ctx, w, h, k) => {
    const y = write(ctx, tr('home.t4'), 16, 10, 17 * k, { maxW: w - 30 });
    write(ctx, `↑ ${tr('home.earth.aurora')}`, 16, y + 2 * k, 13 * k, { weight: 500, color: css('--green') });
  });
  new MutationObserver(() => labels.forEach((l) => l.redraw())).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  /* ---------- Animations : l'Atlantique bouge, éclabousse, et une baleine en sort ---------- */
  const SEA = [0, 55, -78, -8]; // lat0, lat1, lon0, lon1
  const seaMask = (() => {
    const w = 512, h = Math.round(512 * (SEA[1] - SEA[0]) / (SEA[3] - SEA[2]));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
    c.filter = 'blur(2px)'; c.fillStyle = '#000';
    c.beginPath();
    for (const r of data.world) {
      for (let i = 0; i < r.length; i += 2) {
        const x = (r[i] / 10 - SEA[2]) / (SEA[3] - SEA[2]) * w, y = (SEA[1] - r[i + 1] / 10) / (SEA[1] - SEA[0]) * h;
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.closePath();
    }
    c.fill('evenodd');
    const t = new THREE.CanvasTexture(cv);
    return t;
  })();
  const seaAspect = (SEA[3] - SEA[2]) * Math.cos(28 * D) / (SEA[1] - SEA[0]);
  const waves = new THREE.Mesh(
    new THREE.SphereGeometry(1.001, 96, 64, (SEA[2] + 180) * D, (SEA[3] - SEA[2]) * D, (90 - SEA[1]) * D, (SEA[1] - SEA[0]) * D),
    new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPhase: { value: 0 }, uBoost: { value: 0 }, uMask: { value: seaMask }, uAspect: { value: new THREE.Vector2(seaAspect, 1) }, uRings: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, 0, -99)) }, uShow: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float uTime, uPhase, uBoost, uShow; uniform sampler2D uMask; uniform vec2 uAspect; uniform vec3 uRings[6];
        varying vec2 vUv;
        void main(){
          float m = texture2D(uMask, vUv).r;
          vec2 p = vUv * uAspect * 6.0;
          // Des crêtes de vagues courtes et irrégulières qui avancent (plus vives quand « ça bouge »)
          float n = sin(p.x * 2.1 + p.y * 1.3) * sin(p.y * 2.9 - p.x * 0.7 + uTime * 0.3);
          float w1 = sin(p.x * 7.0 + p.y * 2.0 + n * 2.5 - uPhase * 2.0);
          float crest = smoothstep(0.965 - uBoost * 0.05, 1.0, w1) * smoothstep(-0.2, 0.6, n);
          float sparkle = smoothstep(0.985, 1.0, sin(p.x * 23.0 + uPhase * 1.3) * sin(p.y * 19.0 - uPhase * 1.1));
          float a = crest * (0.45 + uBoost * 0.35) + sparkle * 0.5;
          for (int i = 0; i < 6; i++) {
            vec3 r = uRings[i]; float age = uTime - r.z;
            if (age > 0.0 && age < 2.4) {
              float d = length((vUv - r.xy) * uAspect); float rad = age * 0.09; float f = 1.0 - age / 2.4;
              a += smoothstep(0.008, 0.0, abs(d - rad)) * f + smoothstep(0.006, 0.0, abs(d - rad * 0.6)) * f * 0.6;
            }
          }
          vec2 e = min(vUv, 1.0 - vUv); float edge = smoothstep(0.0, 0.1, min(e.x, e.y));
          gl_FragColor = vec4(1.0, 1.0, 1.0, clamp(a, 0.0, 1.0) * m * edge * 0.85 * uShow);
        }`,
      transparent: true, depthWrite: false,
    }),
  );
  waves.renderOrder = 2;
  earth.add(waves);
  const seaUv = (lat, lon) => new THREE.Vector2((lon - SEA[2]) / (SEA[3] - SEA[2]), (lat - SEA[0]) / (SEA[1] - SEA[0]));
  let ringIdx = 0;
  const splash = (lat, lon, delay = 0) => {
    const uv = seaUv(lat, lon);
    waves.material.uniforms.uRings.value[ringIdx++ % 6].set(uv.x, uv.y, clock + delay);
  };

  // Queue de baleine, en relief
  const fluke = new THREE.Shape();
  fluke.moveTo(-0.08, 0); fluke.lineTo(-0.06, 0.45);
  fluke.quadraticCurveTo(-0.35, 0.52, -0.58, 0.86); fluke.quadraticCurveTo(-0.3, 0.74, -0.03, 0.7);
  fluke.lineTo(0.03, 0.7); fluke.quadraticCurveTo(0.3, 0.74, 0.58, 0.86);
  fluke.quadraticCurveTo(0.35, 0.52, 0.06, 0.45); fluke.lineTo(0.08, 0);
  const tailGeo = new THREE.ExtrudeGeometry(fluke, { depth: 0.07, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
  tailGeo.translate(0, 0, -0.035);
  const tail = new THREE.Mesh(tailGeo, new THREE.MeshStandardMaterial({ color: css('--earth-whale'), roughness: 0.5 }));
  const whale = new THREE.Group();
  whale.add(tail);
  standOn(whale, WHALE.lat, WHALE.lon);
  earth.add(whale);
  tail.scale.setScalar(0.07);
  tail.visible = false;
  let whaleAt = -99;

  /* ---------- Interactions : une fusée à Kourou ---------- */
  const rocket = new THREE.Group();
  const body = new THREE.Group(); // ce qui décolle
  const metal = new THREE.MeshStandardMaterial({ color: css('--earth-metal'), roughness: 0.35, metalness: 0.3 });
  const orange = new THREE.MeshStandardMaterial({ color: css('--orange'), roughness: 0.5 });
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.06, 20), metal); hull.position.y = 0.04;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.028, 20), orange); nose.position.y = 0.084;
  body.add(hull, nose);
  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.02, 0.016), orange);
    fin.position.set(Math.cos(i * 2.09) * 0.016, 0.018, Math.sin(i * 2.09) * 0.016);
    fin.rotation.y = -i * 2.09;
    body.add(fin);
  }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.04, 14), new THREE.MeshBasicMaterial({ color: css('--orange'), transparent: true, opacity: 0.9 }));
  flame.rotation.x = Math.PI; flame.position.y = -0.008; flame.visible = false;
  body.add(flame);
  rocket.add(body);
  // Anneau qui pulse au sol : « on peut cliquer ici »
  const pad = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.036, 40), new THREE.MeshBasicMaterial({ color: css('--orange'), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  pad.rotation.x = -Math.PI / 2; pad.position.y = 0.002;
  rocket.add(pad);
  // Fumée
  const puffs = Array.from({ length: 10 }, () => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), new THREE.MeshBasicMaterial({ color: css('--earth-ice'), transparent: true, opacity: 0, depthWrite: false }));
    rocket.add(m);
    return { m, born: -99, dir: new THREE.Vector3() };
  });
  let puff = 0;
  const smoke = () => {
    const p = puffs[puff++ % puffs.length];
    p.born = clock; p.dir.set((Math.random() - 0.5) * 0.06, 0.005, (Math.random() - 0.5) * 0.06);
    p.m.position.copy(body.position);
  };
  rocket.scale.setScalar(1.5);
  standOn(rocket, KOUROU.lat, KOUROU.lon);
  earth.add(rocket);
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 0.05;
  rocket.add(hit);
  let launchAt = -99, landAt = -99, launching = false, hover = false;
  const launch = () => {
    if (reduce || launching || flight || clock - landAt < 1.2) return;
    launchAt = clock; launching = true;
  };

  /* La fusée sort de la planète et fait un tour de la page avant de revenir se poser.
     Hors du globe, c'est une petite fusée dessinée en SVG qui vole au-dessus de tout. */
  const fly = document.createElement('div');
  fly.className = 'rocket-fly';
  fly.setAttribute('aria-hidden', 'true');
  fly.innerHTML = '<svg viewBox="0 0 24 52" width="24" height="52"><path class="rf-flame" d="M8.5 38 Q12 52 15.5 38 Z"/><path class="rf-fin" d="M7 25 L1.5 37 L7 35.5 Z M17 25 L22.5 37 L17 35.5 Z"/><path class="rf-hull" d="M7 14 Q12 1 17 14 L16.5 38 L7.5 38 Z"/><path class="rf-nose" d="M7.9 11.5 Q12 1 16.1 11.5 Z"/><circle class="rf-win" cx="12" cy="21" r="2.6"/></svg>';
  document.body.appendChild(fly);
  const wp = new THREE.Vector3();
  const screenOf = (y) => {   // position à l'écran d'un point situé à la hauteur y au-dessus du pas de tir
    wp.set(0, y, 0); rocket.localToWorld(wp);
    const q = toPx(wp), gr = canvas.getBoundingClientRect();
    return { x: gr.left + q.x, y: gr.top + q.y };
  };
  const upOf = (y0, y1) => { const a = screenOf(y0), b = screenOf(y1), n = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { a, ux: (b.x - a.x) / n, uy: (b.y - a.y) / n }; };
  // Courbe lisse (Catmull-Rom) qui passe par tous les points
  const curve = (P, u) => {
    const n = P.length - 1, f = Math.max(0, Math.min(n - 1e-6, u * n)), i = Math.floor(f), t = f - i;
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n, i + 2)];
    const c = (k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
    return [c(0), c(1)];
  };
  const turn = (a, b, k) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };
  const FLY = 6.5;
  let flight = null, lastPuff = 0;
  function startFlight() {
    const { a, ux, uy } = upOf(0.3, 0.6);
    const vw = document.documentElement.clientWidth, vh = innerHeight;
    const cl = ([x, y]) => [Math.max(40, Math.min(vw - 40, x)), Math.max(70, Math.min(vh - 40, y))];
    // Un grand tour : vers le haut, au-dessus du titre, le long du bord gauche, une boucle au milieu, puis retour.
    const pts = [[a.x, a.y], [a.x + ux * 170, a.y + uy * 170], [vw * 0.6, vh * 0.14], [vw * 0.2, vh * 0.2], [vw * 0.08, vh * 0.55],
      [vw * 0.3, vh * 0.85], [vw * 0.52, vh * 0.5], [vw * 0.36, vh * 0.32], [vw * 0.24, vh * 0.55], [vw * 0.45, vh * 0.7]].map(cl);
    pts[0] = [a.x, a.y];
    flight = { t0: null, pts };
    fly.classList.add('on');
    requestAnimationFrame(stepFlight);
  }
  // Quoi qu'il arrive, la fusée revient se poser (jamais de fusée perdue).
  const endFlight = () => { flight = null; fly.classList.remove('on'); landAt = clock; };
  function stepFlight(now) {
    if (!flight) return;
    try { flyFrame(now); } catch (err) { endFlight(); }
  }
  function flyFrame(now) {
    // Le temps de l'image peut précéder l'instant du décollage : on part de la première image.
    if (flight.t0 === null) flight.t0 = now;
    const u = Math.max(0, Math.min(1, (now - flight.t0) / 1000 / FLY));
    const { a: end, ux, uy } = upOf(0.22, 0.6);   // le point de retour suit la Terre si elle tourne
    const P = [...flight.pts, [end.x + ux * 230, end.y + uy * 230], [end.x, end.y]];
    const s = u - Math.sin(u * 2 * Math.PI) / (2 * Math.PI) * 0.35; // départ et arrivée en douceur
    const [x, y] = curve(P, s), [x2, y2] = curve(P, Math.min(1, s + 0.003));
    let ang = Math.atan2(x2 - x, -(y2 - y));
    ang = turn(ang, Math.atan2(ux, -uy), smooth(0.86, 0.96, s)); // pour atterrir, la fusée se redresse et descend sur sa flamme
    const k = Math.max(0.45, Math.min(1.3, (canvas.clientWidth / 2 / GLOW) * 0.15 / 52 * 1.4));
    fly.style.transform = `translate(${(x - 12).toFixed(1)}px, ${(y - 26).toFixed(1)}px) rotate(${ang.toFixed(3)}rad) scale(${k.toFixed(3)})`;
    if (now - lastPuff > 34) {
      lastPuff = now;
      const d = document.createElement('i');
      d.className = 'rf-puff';
      d.style.setProperty('--x', `${(x - Math.sin(ang) * 22 * k).toFixed(1)}px`);
      d.style.setProperty('--y', `${(y + Math.cos(ang) * 22 * k).toFixed(1)}px`);
      d.addEventListener('animationend', () => d.remove());
      document.body.appendChild(d);
    }
    if (u >= 1) { endFlight(); return; }
    requestAnimationFrame(stepFlight);
  }
  root.querySelector('.globe-launch').addEventListener('click', launch);

  /* ---------- 100/100 : un satellite qui file autour du globe ---------- */
  const orbit = new THREE.Group();
  orbit.rotation.set(0.35, 0, 0.95); // orbite inclinée
  const spin = new THREE.Group();
  orbit.add(spin);
  earth.add(orbit);
  const RO = 1.1;
  const sat = new THREE.Group();
  sat.add(new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.03), metal));
  const panelMat = new THREE.MeshStandardMaterial({ color: css('--earth-deep'), roughness: 0.3, metalness: 0.4 });
  for (const s of [-1, 1]) { const pnl = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.05, 0.022), panelMat); pnl.position.y = s * 0.038; sat.add(pnl); }
  sat.position.set(RO, 0, 0);
  spin.add(sat);
  // Traînée : un arc de l'orbite derrière le satellite, de plus en plus transparent
  const arc = new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => { const a = i / 23 * 1.1; return new THREE.Vector3(RO * Math.cos(a), 0, RO * Math.sin(a)); }));
  const trail = new THREE.Mesh(new THREE.TubeGeometry(arc, 64, 0.004, 6, false), new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(css('--orange')) } },
    vertexShader: 'varying float vA; void main(){ vA = 1.0 - uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 color; varying float vA; void main(){ gl_FragColor = vec4(color, vA * vA * 0.9); }',
    transparent: true, depthWrite: false,
  }));
  spin.add(trail);

  /* ---------- Effets fluides en cascade : des aurores boréales ---------- */
  const auroraGeo = (() => {
    const N = 180, pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const lon = -180 + i / N * 360, lat = 66 + 2.5 * Math.sin(lon * D * 3) + 1.5 * Math.sin(lon * D * 7);
      const a = ll(lat, lon, 1.004), b = ll(lat + 2, lon, 1.05);
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      uv.push(i / N, 0, i / N, 1);
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  })();
  const aurora = new THREE.Mesh(auroraGeo, new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uShow: { value: 0 } },
    vertexShader: 'varying vec2 vUv; varying float vFace; void main(){ vUv = uv; vFace = dot(normalize(position), normalize(cameraPosition)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uTime, uShow; varying vec2 vUv; varying float vFace;
      void main(){
        float u = vUv.x, v = vUv.y;
        float curtain = 0.5 + 0.5 * sin(u * 140.0 + uTime * 1.1 + sin(u * 23.0 - uTime * 0.5) * 3.0);
        float fall = 0.55 + 0.45 * sin(v * 18.0 + uTime * 4.5 + u * 60.0);   // des bandes qui descendent en cascade
        float body = smoothstep(0.0, 0.15, v) * pow(1.0 - v, 1.4);
        vec3 col = mix(vec3(0.25, 1.0, 0.55), vec3(0.55, 0.45, 1.0), smoothstep(0.3, 1.0, v));
        float a = curtain * fall * body * uShow * smoothstep(0.05, 0.3, vFace) * 0.9;
        gl_FragColor = vec4(col, a);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  aurora.renderOrder = 4;
  earth.add(aurora);

  /* ---------- Taille et place ---------- */
  // Grand écran : la Terre à droite, qui déborde de l'écran ; le texte suit sa courbe (shape-outside).
  // Petit écran : la Terre sous le titre, un peu décalée vers la droite.
  let S = 1, dpr = 1, dRest = 3.5;
  const inkCtx = inkCv.getContext('2d');
  function layout() {
    const wide = innerWidth >= 860;
    if (wide) {
      const hr = root.getBoundingClientRect(), cs = getComputedStyle(root);
      const vw = document.documentElement.clientWidth;
      const padL = parseFloat(cs.paddingLeft), padR = parseFloat(cs.paddingRight), padT = parseFloat(cs.paddingTop), padB = parseFloat(cs.paddingBottom);
      const R = Math.min(hr.height * 0.47, vw * 0.34, 560);
      // Centre, dans le repère de l'accueil : la Terre déborde du bord droit de l'écran sur les écrans moyens,
      // mais sur un grand écran elle reste près du contenu au lieu de partir tout à droite.
      const cx = Math.min(vw - 0.62 * R - hr.left, hr.width - padR - 0.45 * R), cy = hr.height / 2 + 6;
      const Rc = R * GLOW;
      Object.assign(globe.style, { left: `${cx - Rc}px`, top: `${cy - Rc}px`, width: `${2 * Rc}px`, height: `${2 * Rc}px` });
      // Zone que le texte contourne : un cercle un peu plus grand que la Terre
      const gap = 64, contentRight = hr.width - padR;
      const fw = Math.max(0, contentRight - (cx - R - gap));
      const fh = hr.height - padT - padB;
      Object.assign(shape.style, {
        width: `${fw}px`, height: `${fh}px`,
        shapeOutside: `circle(${R + gap}px at ${cx - (contentRight - fw)}px ${cy - padT}px)`,
      });
    } else {
      globe.removeAttribute('style'); shape.removeAttribute('style');
    }
    S = canvas.clientWidth || 1;
    dpr = Math.min(devicePixelRatio || 1, 2);
    renderer.setSize(S, S, false);
    camera.aspect = 1; camera.updateProjectionMatrix();
    inkCv.width = S * dpr; inkCv.height = S * dpr;
    // Distance de repos : la Terre remplit le cercle, en laissant la place du halo.
    const t = Math.tan(camera.fov / 2 * D) / GLOW;
    dRest = Math.sqrt(1 + 1 / (t * t));
  }
  layout();
  new ResizeObserver(layout).observe(root);
  addEventListener('resize', layout);

  /* ---------- Le voyage d'arrivée ---------- */
  const view = { lat: REST.lat, lon: REST.lon, d: dRest };
  const user = { lon: 0, lat: 0, vlon: 0 }; // rotation donnée à la main
  const steps = [
    [0, 1.5, () => ({ lat: 47, lon: 2.6, d: dRest * 1.05 }), easeOut],  // arrive de loin en tournant
    [1.5, 2.6, () => ({ ...LILLE, d: 1.19 }), easeInOut],               // plonge sur Lille
    [3.2, 4.5, () => ({ ...REST, d: dRest }), easeInOut],               // se pose
  ];
  const START = { lat: 8, lon: REST.lon - 250, d: 40 };
  const END = 4.5, PIN = [2.45, 3.15], TEXT = 3.7, FX = 4.0;
  let t0 = null, segStart = { ...START }, seg = -1, skipped = false, written = false;

  function intro(t) {
    if (t >= END) { Object.assign(view, REST, { d: dRest }); return; }
    const i = steps.findIndex(([a, b]) => t >= a && t < b);
    if (i < 0) return; // pause sur Lille, le temps du coup de pinceau
    if (i !== seg) { seg = i; segStart = i === 0 ? { ...START } : { ...view }; }
    const [a, b, target, ease] = steps[i];
    const to = target(), u = (t - a) / (b - a), p = ease(u);
    view.lat = segStart.lat + (to.lat - segStart.lat) * p;
    view.lon = segStart.lon + (to.lon - segStart.lon) * p;
    // La distance varie en échelle logarithmique : l'approche paraît régulière.
    view.d = Math.exp(Math.log(segStart.d) + (Math.log(to.d) - Math.log(segStart.d)) * (i === 0 ? easeInOut(u) : p));
  }

  // Le texte d'accueil s'écrit mot à mot à côté de la Terre, puis redevient un texte normal
  // (pour que le changement de langue continue de fonctionner).
  function writeLead() {
    written = true;
    root.classList.add('ready');
    const html = document.documentElement;
    if (!html.classList.contains('earth-intro')) return;
    const text = lead.textContent;
    lead.textContent = '';
    text.split(' ').forEach((w, i) => {
      const s = document.createElement('span');
      s.className = 'w'; s.textContent = w; s.style.animationDelay = `${i * 28}ms`;
      lead.append(s, ' ');
    });
    html.classList.remove('earth-intro');
    setTimeout(() => { if (lead.querySelector('.w')) lead.textContent = text; }, text.split(' ').length * 28 + 700);
  }

  /* ---------- Pinceau sur Lille ---------- */
  const bristles = Array.from({ length: 6 }, (_, i) => ({ off: (i - 2.5) / 2.5, w: 0.35 + Math.random() * 0.5, a: 0.35 + Math.random() * 0.55 }));
  const wob = Array.from({ length: 64 }, () => 1 + (Math.random() - 0.5) * 0.06);
  const drops = Array.from({ length: 5 }, () => ({ a: Math.random() * 7, r: 1.25 + Math.random() * 0.35, s: 1 + Math.random() * 2 }));
  function drawPin(x, y, p, R) {
    inkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    inkCtx.clearRect(0, 0, S, S);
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

  /* ---------- Survol et clic ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const overRocket = (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects([hit, ground]);
    return hits[0]?.object === hit;
  };
  let drag = null, lastInteract = -Infinity;
  canvas.addEventListener('pointerdown', (e) => {
    if (t0 !== null && !reduce && (performance.now() - t0) / 1000 < END && !skipped) {
      // Un clic pendant l'arrivée : on la termine tout de suite.
      skipped = true; t0 = performance.now() - steps[2][0] * 1000; seg = -1;
      return;
    }
    if (overRocket(e)) { launch(); return; }
    drag = { x: e.clientX, y: e.clientY, lon: user.lon, lat: user.lat, t: performance.now(), px: e.clientX };
    canvas.setPointerCapture(e.pointerId);
    globe.classList.add('grab');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) {
      if (e.pointerType === 'mouse') { hover = overRocket(e); globe.classList.toggle('over', hover); }
      return;
    }
    const k = 0.25;
    user.lon = drag.lon - (e.clientX - drag.x) * k;
    user.lat = Math.max(-40, Math.min(40, drag.lat + (e.clientY - drag.y) * k));
    const now = performance.now();
    user.vlon = -(e.clientX - drag.px) * k / Math.max(1, now - drag.t) * 16;
    drag.px = e.clientX; drag.t = now;
    lastInteract = now;
  });
  canvas.addEventListener('pointerleave', () => { hover = false; globe.classList.remove('over'); });
  const release = () => { if (drag) { drag = null; globe.classList.remove('grab'); lastInteract = performance.now(); } };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  /* ---------- Placement de l'étiquette de Lille ---------- */
  const v = new THREE.Vector3(), camDir = new THREE.Vector3();
  const toPx = (p) => { v.copy(p).project(camera); return { x: (v.x + 1) / 2 * S, y: (1 - v.y) / 2 * S }; };

  /* ---------- Boucle ---------- */
  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(globe);
  let prev = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible) { prev = now; return; }
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    if (t0 === null) t0 = now;
    const t = reduce ? END + 9 : (now - t0) / 1000;
    if (!reduce) clock += dt;
    intro(t);
    if (!written && t >= TEXT) writeLead();

    // Une fois posée : un léger balancement, l'élan de la main, puis un retour doux en place.
    let lat = view.lat, lon = view.lon;
    if (t >= END) {
      if (!drag) {
        user.lon += user.vlon; user.vlon *= 0.92;
        if (now - lastInteract > 3000) { user.lon *= 0.985; user.lat *= 0.985; }
      }
      const sway = reduce ? 0 : smooth(END, END + 2, t);
      lon += user.lon + Math.sin((t - END) * 0.3) * 6 * sway;
      lat += user.lat + Math.sin((t - END) * 0.21) * 2 * sway;
    }
    camera.position.copy(ll(lat, lon, view.d));
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    sun.position.copy(ll(lat + 25, lon - 35, 10)); // la face visible reste éclairée

    // Les démonstrations apparaissent une fois la Terre posée.
    const fx = reduce ? 1 : smooth(FX, FX + 1, t);
    labels.forEach((l) => { l.mat.opacity = fx; });
    waves.material.uniforms.uShow.value = fx;
    aurora.material.uniforms.uShow.value = fx;
    rocket.visible = whale.visible = orbit.visible = fx > 0.01;
    rocket.scale.setScalar(1.5 * Math.max(0.001, fx));
    orbit.scale.setScalar(Math.max(0.001, fx));
    waves.material.uniforms.uTime.value = clock;
    if (!reduce) waves.material.uniforms.uPhase.value += dt * (1 + waves.material.uniforms.uBoost.value * 1.6); // phase accumulée : changer de vitesse ne fait pas sauter les vagues
    aurora.material.uniforms.uTime.value = clock;

    // Bouger, surprendre, convaincre : le mot change toutes les 2,6 s, et l'océan avec lui.
    if (!reduce && fx > 0.5) {
      const w = ((Math.floor(clock / 2.6) % 3) + 3) % 3;
      if (w !== word) {
        word = w; anim.redraw();
        if (w === 1) for (let k = 0; k < 4; k++) splash(30 + Math.random() * 15, -60 + Math.random() * 25, k * 0.25);
        if (w === 2) { whaleAt = clock; splash(WHALE.lat, WHALE.lon, 0.2); splash(WHALE.lat, WHALE.lon, 1.6); }
      }
      const target = w === 0 ? 1 : 0.25;
      waves.material.uniforms.uBoost.value += (target - waves.material.uniforms.uBoost.value) * 0.05;
    }
    // La baleine sort de l'eau, montre sa queue, puis replonge.
    const wa = clock - whaleAt;
    tail.visible = wa > 0 && wa < 2.4;
    if (tail.visible) {
      const up = Math.sin(Math.min(1, wa / 2.4) * Math.PI);
      tail.position.y = -0.06 + up * 0.065;
      tail.rotation.x = (1 - up) * 0.6;
    }
    // La fusée : elle frémit au survol, décolle au clic, puis revient se poser.
    const la = clock - launchAt, ld = clock - landAt;
    body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); body.visible = true; flame.visible = false;
    if (launching && la >= 0.7) { launching = false; startFlight(); }
    if (launching) {
      body.position.y = 0.3 * (la / 0.7) ** 2;
      flame.visible = true; flame.scale.set(1, 0.8 + Math.random() * 0.6, 1);
      if (Math.random() < 0.5) smoke();
    } else if (flight) {
      body.visible = false;   // elle se balade sur la page
    } else if (ld >= 0 && ld < 1.2) {
      const p = 1 - ld / 1.2;
      body.position.y = 0.22 * p * p;
      flame.visible = true; flame.scale.set(1, 0.5 + Math.random() * 0.4, 1);
      if (Math.random() < 0.25) smoke();
    } else if (hover) {
      body.rotation.z = Math.sin(clock * 30) * 0.06;
      body.position.y = 0.004 + Math.abs(Math.sin(clock * 12)) * 0.004;
    }
    const pulse = (clock * 0.8) % 1;
    pad.scale.setScalar(1 + pulse * (hover ? 1.6 : 1.1));
    pad.material.opacity = (1 - pulse) * (hover ? 1 : 0.7);
    puffs.forEach((p) => {
      const age = clock - p.born;
      p.m.visible = age < 1.4;
      if (!p.m.visible) return;
      p.m.position.addScaledVector(p.dir, dt * 2);
      p.m.scale.setScalar(1 + age * 2.5);
      p.m.material.opacity = 0.7 * (1 - age / 1.4);
    });
    // Le satellite fait le tour en 7 s.
    spin.rotation.y = -clock * (2 * Math.PI / 7);

    renderer.render(scene, camera);

    // Lille : le coup de pinceau et son étiquette
    camDir.copy(camera.position).normalize();
    const lp = ll(LILLE.lat, LILLE.lon), lq = toPx(lp), facing = lp.dot(camDir);
    const pin = reduce ? 1 : smooth(PIN[0], PIN[1], t);
    const R = Math.max(12, Math.min(44, 26 / (view.d - 1)));
    drawPin(lq.x, lq.y, facing > 0.1 ? pin : 0, R);
    lilleLabel.style.opacity = (smooth(PIN[1] - 0.3, PIN[1] + 0.2, t) * smooth(0.1, 0.3, facing)).toFixed(3);
    const gr = globe.getBoundingClientRect(), lw = lilleLabel.offsetWidth;
    const lh = lilleLabel.offsetHeight;
    // À droite du point s'il y a la place, sinon au-dessus (pour ne pas cacher les textes de l'océan)
    const right = gr.left + lq.x + R + 8 + lw <= document.documentElement.clientWidth - 8;
    const lx = right ? lq.x + R + 8 : Math.min(lq.x - lw / 2, document.documentElement.clientWidth - 8 - gr.left - lw);
    const ly = right ? lq.y - lh / 2 : lq.y - R - 6 - lh;
    lilleLabel.style.transform = `translate(${lx.toFixed(1)}px, ${ly.toFixed(1)}px)`;
  }
  requestAnimationFrame(frame);
  return true;
}
