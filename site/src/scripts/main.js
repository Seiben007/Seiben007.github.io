import { initPlayground3D } from './playground3d.js';
import { initEarth } from './earth3d.js';
// Toutes les interactions du site. Chaque fonction est indépendante et
// ne fait rien si les éléments qu'elle cherche ne sont pas sur la page.

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

/* ---------- Langue ---------- */
function splitWords(el, text) {
  el.textContent = '';
  text.split(' ').forEach((w, i, arr) => {
    const s = document.createElement('span');
    s.className = 'w';
    s.textContent = w + (i < arr.length - 1 ? ' ' : '');
    el.appendChild(s);
  });
}

export function applyLang(lang) {
  const d = window.__dict?.[lang] ?? window.__dict?.fr;
  if (!d) return;
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const v = d[el.dataset.i18n];
    if (v != null) el.textContent = v;
  });
  document.querySelectorAll('[data-i18n-words]').forEach((el) => {
    const v = d[el.dataset.i18nWords];
    if (v != null) splitWords(el, v);
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    const v = d[el.dataset.i18nAria];
    if (v != null) el.setAttribute('aria-label', v);
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const v = d[el.dataset.i18nTitle];
    if (v != null) el.setAttribute('title', v);
  });
  const ds = document.documentElement.dataset;
  if (ds.titleEn) document.title = lang === 'en' ? ds.titleEn : ds.titleFr;
  // images avec du texte : une version par langue
  document.querySelectorAll('img[data-src-en]').forEach((el) => {
    const src = lang === 'en' ? el.dataset.srcEn : el.dataset.srcFr;
    if (el.getAttribute('src') !== src) el.setAttribute('src', src);
    const set = lang === 'en' ? el.dataset.srcsetEn : el.dataset.srcsetFr;
    if (set && el.getAttribute('srcset') !== set) el.setAttribute('srcset', set);
  });
  document.querySelectorAll('img[data-alt-en]').forEach((el) => {
    if (el.dataset.altFr == null) el.dataset.altFr = el.alt;
    el.alt = lang === 'en' ? el.dataset.altEn : el.dataset.altFr;
  });
  const btn = document.getElementById('lang-toggle');
  if (btn) {
    btn.textContent = lang === 'en' ? 'FR' : 'EN';
    btn.setAttribute('aria-label', lang === 'en' ? 'FR, passer en français' : 'EN, switch to English'); // le nom lu contient le texte affiché
  }
  window.dispatchEvent(new Event('scroll'));
}

export function initLang() {
  applyLang(localStorage.getItem('lang') || 'fr');
  document.getElementById('lang-toggle')?.addEventListener('click', () => {
    const next = document.documentElement.lang === 'en' ? 'fr' : 'en';
    localStorage.setItem('lang', next);
    applyLang(next);
  });
}

/* ---------- Mode sombre ---------- */
export function initTheme() {
  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    const dark = document.documentElement.classList.toggle('dark');
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  });
}

/* ---------- Apparition au scroll ---------- */
export function initReveal() {
  const els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window) || reduceMotion()) { els.forEach((e) => e.classList.add('in')); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.15 });
  els.forEach((e) => io.observe(e));
}

/* ---------- Traînée d'encre orange (pinceau) + guide « ensō » autour des éléments interactifs ---------- */
// Un pinceau suit la souris et laisse une trace qui s'estompe. Près d'un lien ou d'un bouton,
// la pointe quitte la souris et tourne vite autour de l'élément, comme un cercle zen tracé à l'encre.
const INK_TARGETS = 'a[href], button:not(:disabled), input:not([type=hidden]), textarea, select, label[for], summary, [role="button"], [data-magnetic]';
export function initInkTrail() {
  if (!finePointer() || reduceMotion()) return;
  const cv = document.createElement('canvas');
  cv.className = 'ink-trail';
  cv.setAttribute('aria-hidden', 'true');
  document.body.append(cv);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize(); addEventListener('resize', resize);

  let ink = '#ff7a1a';
  const readInk = () => { ink = getComputedStyle(document.documentElement).getPropertyValue('--orange').trim() || ink; };
  readInk(); new MutationObserver(readInk).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  // Poils du pinceau : décalages fixes de part et d'autre du tracé, épaisseurs et opacités variées.
  const bristles = Array.from({ length: 7 }, (_, i) => ({ off: (i - 3) / 3, w: 0.35 + Math.random() * 0.5, a: 0.35 + Math.random() * 0.55 }));
  const LIFE = 650; // durée de vie d'un point de la traînée (ms)
  // L'encre passe sous l'en-tête, sauf le trait tracé pendant que la souris est dans l'en-tête.
  const topbar = document.querySelector('.topbar');
  const headerBottom = () => { const r = topbar?.getBoundingClientRect(); return r && r.bottom > 0 ? r.bottom : 0; };
  const pts = []; // { x, y, t, w }
  let mx = -100, my = -100, hx = -100, hy = -100, seen = false, lastMove = 0;

  // Cibles interactives, relues de temps en temps (le DOM change peu).
  let targets = [], targetsAt = 0;
  const near = (hb) => {
    const now = performance.now();
    if (now - targetsAt > 800) { targets = [...document.querySelectorAll(INK_TARGETS)]; targetsAt = now; }
    // Souris dans l'en-tête : seuls ses boutons comptent ; ailleurs, seulement la partie visible
    // des éléments (ce qui est caché sous l'en-tête ne peut pas être visé).
    const inHeader = my < hb;
    // La plus proche (34 px max) ; si la souris est dedans, la plus petite (un bouton dans une carte).
    let best = null, bd = 34, ba = Infinity;
    for (const el of targets) {
      const r = el.getBoundingClientRect();
      if (!r.width || r.width > W * 0.96 || r.height > H * 1.2 || r.bottom < 0 || r.top > H) continue;
      const ofHeader = !!topbar?.contains(el);
      if (inHeader !== ofHeader && hb > 0) continue;
      const top = ofHeader ? r.top : Math.max(r.top, hb);
      if (r.bottom <= top) continue;
      const dx = Math.max(r.left - mx, 0, mx - r.right), dy = Math.max(top - my, 0, my - r.bottom);
      const d = Math.hypot(dx, dy), area = r.width * r.height;
      if (d < bd || (d === bd && area < ba)) { bd = d; ba = area; best = el; }
    }
    return best;
  };

  let focus = null, pending = null, pendingAt = 0, ang = 0, orbitU = 0, since = 0, loopT = Math.PI / 2;
  // Contour arrondi d'une grande carte, parcouru par une fraction u de 0 à 1.
  const PAD = 10;
  const isBig = (r) => r.width > 240 || r.height > 110;
  const radiusOf = (r) => Math.min(30, r.width / 2 + PAD, r.height / 2 + PAD);
  const rrPerimeter = (r) => { const R = radiusOf(r); return 2 * (r.width + r.height + 4 * PAD - 4 * R) + 2 * Math.PI * R; };
  function rrPoint(r, u) {
    const R = radiusOf(r), x0 = r.left - PAD, y0 = r.top - PAD, w = r.width + 2 * PAD, h = r.height + 2 * PAD;
    const sw = w - 2 * R, sh = h - 2 * R, arc = Math.PI * R / 2;
    let d = u * (2 * (sw + sh) + 4 * arc);
    const segs = [
      [sw, (t) => [x0 + R + t, y0]], [arc, (t) => corner(x0 + w - R, y0 + R, -Math.PI / 2 + t / R)],
      [sh, (t) => [x0 + w, y0 + R + t]], [arc, (t) => corner(x0 + w - R, y0 + h - R, t / R)],
      [sw, (t) => [x0 + w - R - t, y0 + h]], [arc, (t) => corner(x0 + R, y0 + h - R, Math.PI / 2 + t / R)],
      [sh, (t) => [x0, y0 + h - R - t]], [arc, (t) => corner(x0 + R, y0 + R, Math.PI + t / R)],
    ];
    function corner(cx, cy, a) { return [cx + Math.cos(a) * R, cy + Math.sin(a) * R]; }
    for (const [len, f] of segs) { if (d <= len) return f(d); d -= len; }
    return [x0 + R, y0];
  }
  function startOrbit(r) {
    // On part du point du tracé le plus proche de la pointe du pinceau.
    ang = Math.atan2(hy - (r.top + r.height / 2), hx - (r.left + r.width / 2));
    let bestD = Infinity;
    for (let i = 0; i < 64; i++) { const [x, y] = rrPoint(r, i / 64); const d = (x - hx) ** 2 + (y - hy) ** 2; if (d < bestD) { bestD = d; orbitU = i / 64; } }
  }
  const moveTo = (x, y) => {
    mx = x; my = y; lastMove = performance.now();
    if (!seen) { hx = mx; hy = my; seen = true; }
  };
  let inFrame = null; // zone interactive survolée dans le chatbot intégré (sinon null)
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    inFrame = null; moveTo(e.clientX, e.clientY);
  }, { passive: true });
  document.addEventListener('pointerleave', () => { seen = false; });
  // Le chatbot intégré (iframe) transmet la position de la souris : la traînée le traverse sans à-coups.
  const virtual = new Map(); // un objet stable par zone, pour que l'orbite ne reparte pas à chaque mouvement
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.data?.type !== 'ink-pointer') return;
    const frame = [...document.querySelectorAll('iframe')].find((f) => f.contentWindow === e.source);
    if (!frame) return;
    const fr = frame.getBoundingClientRect(), ox = fr.left + frame.clientLeft, oy = fr.top + frame.clientTop;
    moveTo(ox + e.data.x, oy + e.data.y);
    const t = e.data.target;
    if (!t) { inFrame = false; return; }
    const key = String(t.key).slice(0, 80);
    if (!virtual.has(key)) { if (virtual.size > 50) virtual.clear(); virtual.set(key, { r: null, getBoundingClientRect() { return this.r; } }); }
    inFrame = virtual.get(key);
    inFrame.r = { left: ox + t.x, top: oy + t.y, width: t.w, height: t.h, right: ox + t.x + t.w, bottom: oy + t.y + t.h };
  });

  let prev = performance.now();
  (function frame(now) {
    const dt = Math.min(50, now - prev); prev = now;
    const hb = headerBottom();
    const inHeader = my < hb;
    const hidden = document.documentElement.classList.contains('hide-cursor') || !seen;
    const still = now - lastMove; // depuis quand la souris est immobile (ms)
    const idle = still > 120;
    if (seen) {
      // On ne s'enroule autour d'un élément qu'après ~100 ms à proximité (pas en le frôlant).
      const cand = inFrame === null ? near(hb) : inFrame || null;
      if (cand !== pending) { pending = cand; pendingAt = now; }
      const el = pending && now - pendingAt < 100 ? focus : pending;
      if (el !== focus) {
        focus = el; since = now;
        if (el) startOrbit(el.getBoundingClientRect());
      }
      if (!idle) loopT = Math.PI / 2; // le 8 repartira du centre, là où est la souris
      let tx = mx, ty = my, k = 0.45;
      if (focus) {
        // Guide « ensō » : la pointe tourne autour de l'élément, vite puis de plus en plus calmement.
        const r = focus.getBoundingClientRect();
        const age = (now - since) / 1000;
        const boost = Math.exp(-age * 2.2);
        if (isBig(r)) {
          // Grande carte (veille, projet) : on suit son contour arrondi.
          const per = rrPerimeter(r);
          orbitU = (orbitU + (500 + 1700 * boost) * dt / 1000 / per) % 1; // px/s : 2200 → 500
          [tx, ty] = rrPoint(r, orbitU);
        } else {
          ang += 2 * Math.PI * (0.6 + 2.2 * boost) * dt / 1000; // tours/s : 2,8 → 0,6
          const wobble = 1 + 0.05 * Math.sin(ang * 3 + age);
          tx = r.left + r.width / 2 + Math.cos(ang) * (r.width / 2 + 14) * wobble;
          ty = r.top + r.height / 2 + Math.sin(ang) * (r.height / 2 + 12) * wobble;
        }
        k = 0.55;
      } else if (idle) {
        // Souris immobile : un 8 couché (symbole infini) naît sous elle et s'élargit en douceur.
        const g = Math.min(1, (still - 120) / 700), A = 46 * g * g * (3 - 2 * g);
        loopT += 2 * Math.PI * dt / (1500 + 900 * (1 - g)); // démarre lentement, puis trouve son rythme
        const sn = Math.sin(loopT), cs = Math.cos(loopT), q = 1 + sn * sn;
        tx = mx + (A * cs) / q; ty = my + (A * sn * cs) / q; k = 0.35 + 0.15 * g;
      }
      const ox = hx, oy = hy;
      hx += (tx - hx) * k; hy += (ty - hy) * k;
      const v = Math.hypot(hx - ox, hy - oy);
      // Pinceau : épais quand il ralentit, fin quand il file.
      const w = Math.max(2.6, Math.min(10, 11 - v * 0.3));
      if (!hidden && v <= 0.25 && !focus && pts.length) {
        // Pinceau posé : la pointe reste humide sous la souris au lieu de sécher.
        pts[pts.length - 1].t = now;
      } else if (!hidden) {
        // On intercale des points pour un trait continu même lors d'un geste rapide.
        const last = pts[pts.length - 1];
        const steps = last ? Math.min(6, Math.ceil(v / 6)) : 1;
        for (let i = 1; i <= steps; i++) {
          const f = i / steps;
          pts.push({ x: ox + (hx - ox) * f, y: oy + (hy - oy) * f, t: now, life: idle && !focus ? 1500 : LIFE, w: last ? last.w + (w - last.w) * f : w, top: inHeader });
        }
        // Petites éclaboussures quand le geste est vif.
        if (v > 28 && Math.random() < 0.35) pts.push({ x: hx + (Math.random() - 0.5) * 30, y: hy + (Math.random() - 0.5) * 30, t: now, w: 1 + Math.random() * 2.5, drop: true, top: inHeader });
      }
    }
    while (pts.length && now - pts[0].t > (pts[0].life || LIFE)) pts.shift();
    if (pts.length > 900) pts.splice(0, pts.length - 900);
    if (!pts.length && cv.dataset.empty) { requestAnimationFrame(frame); return; } // rien à peindre
    cv.dataset.empty = pts.length ? '' : '1';

    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = ink; ctx.fillStyle = ink;
    // Deux passes : le trait « de la page » est coupé à la hauteur de l'en-tête (il passe dessous),
    // le trait « de l'en-tête » est peint partout, par-dessus.
    for (const top of [false, true]) {
    ctx.save();
    if (!top && hb > 0) { ctx.beginPath(); ctx.rect(0, hb, W, H - hb); ctx.clip(); }
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (!!b.top !== top) continue;
      const life = 1 - (now - b.t) / (b.life || LIFE);
      if (life <= 0) continue;
      if (b.drop) { ctx.globalAlpha = life * 0.6; ctx.beginPath(); ctx.arc(b.x, b.y, b.w * life, 0, 7); ctx.fill(); continue; }
      if (a.drop) continue;
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const width = b.w * (0.25 + 0.75 * life); // la queue s'amincit en séchant
      for (const br of bristles) {
        const o = br.off * width * 0.6;
        ctx.globalAlpha = life * life * br.a;
        ctx.lineWidth = Math.max(0.4, width * br.w);
        ctx.beginPath();
        ctx.moveTo(a.x + nx * o, a.y + ny * o);
        ctx.lineTo(b.x + nx * o, b.y + ny * o);
        ctx.stroke();
      }
    }
    ctx.restore();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  })(prev);
}

/* ---------- Boutons magnétiques ---------- */
export function initMagnetic() {
  if (!finePointer() || reduceMotion()) return;
  document.querySelectorAll('[data-magnetic]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      el.style.transform = `translate(${dx * 0.25}px, ${dy * 0.35}px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}

/* ---------- Inclinaison 3D des tuiles ---------- */
export function initTilt() {
  if (!finePointer() || reduceMotion()) return;
  document.querySelectorAll('[data-tilt]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      el.style.transform = `perspective(900px) rotateX(${-py * 8}deg) rotateY(${px * 10}deg) scale(1.02)`;
      el.style.setProperty('--gx', `${(px + 0.5) * 100}%`);
      el.style.setProperty('--gy', `${(py + 0.5) * 100}%`);
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}

/* ---------- Compteurs animés ---------- */
export function initCounters() {
  const els = document.querySelectorAll('[data-count]');
  const run = (el) => {
    const end = Number(el.dataset.count);
    if (reduceMotion()) { el.textContent = end; return; }
    const t0 = performance.now(), dur = 1600;
    (function step(t) {
      const p = Math.min(1, (t - t0) / dur);
      el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  };
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { run(e.target); io.unobserve(e.target); } });
  }, { threshold: 0.6 });
  els.forEach((e) => io.observe(e));
}

/* ---------- Mots qui s'allument au scroll ---------- */
export function initScrollWords() {
  const box = document.querySelector('[data-scroll-words]');
  if (!box) return;
  const update = () => {
    const words = box.querySelectorAll('.w');
    const r = box.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.4)));
    const lit = reduceMotion() ? words.length : Math.round(p * words.length);
    words.forEach((w, i) => w.classList.toggle('lit', i < lit));
  };
  addEventListener('scroll', update, { passive: true });
  update();
}

/* ---------- Méthode : ligne qui se trace au fil du scroll ---------- */
export function initSteps() {
  const sec = document.querySelector('[data-steps]');
  if (!sec) return;
  const update = () => {
    const r = sec.getBoundingClientRect();
    const p = reduceMotion() ? 1 : Math.min(1, Math.max(0, (innerHeight - r.top) / (r.height + innerHeight * 0.3)));
    sec.style.setProperty('--p', p.toFixed(3));
  };
  addEventListener('scroll', update, { passive: true });
  update();
}

/* ---------- Section musique : visualiseur + pads ---------- */
export function initMusicSection() {
  const box = document.querySelector('[data-music-section]');
  const m = window.__music;
  if (!box || !m) return;
  const canvas = box.querySelector('.mu-viz');
  const g = canvas.getContext('2d');
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  const setPlaying = (on) => box.classList.toggle('playing', on);
  m.onChange(setPlaying);
  setPlaying(m.isPlaying());
  box.querySelector('[data-music-play]').addEventListener('click', () => {
    if (m.isPlaying()) { m.stop(); localStorage.setItem('music', 'off'); }
    else { m.start(); localStorage.setItem('music', 'on'); }
  });

  box.querySelectorAll('.pad').forEach((pad) => {
    pad.addEventListener('pointerdown', () => {
      m.playNote(Number(pad.dataset.note));
      pad.classList.add('hit');
      setTimeout(() => pad.classList.remove('hit'), 160);
    });
    pad.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pad.dispatchEvent(new Event('pointerdown')); } });
  });

  // Clavier : 1 à 8 (rangée du haut ou pavé numérique) et la rangée du milieu jouent les pads,
  // seulement quand la section est à l'écran et qu'on n'écrit pas dans un champ.
  // On lit la touche physique (e.code) : ça marche en AZERTY comme en QWERTY.
  const pads = [...box.querySelectorAll('.pad')];
  const ROW = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK'];
  const rowEl = box.querySelector('[data-pad-row]');
  const fallback = (document.documentElement.lang === 'en' ? 'A' : 'Q') + ' S D F G H J K'; // AZERTY ou QWERTY
  if (rowEl) rowEl.textContent = fallback;
  navigator.keyboard?.getLayoutMap?.().then((map) => {
    const keys = ROW.map((c) => (map.get(c) || '').toUpperCase());
    if (rowEl && keys.every((k) => /^\S$/.test(k))) rowEl.textContent = keys.join(' ');
  }).catch(() => {});
  let inView = false;
  new IntersectionObserver(([e]) => { inView = e.isIntersecting; }, { threshold: 0.25 }).observe(box);
  addEventListener('keydown', (e) => {
    if (!inView || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    const m1 = /^(Digit|Numpad)([1-8])$/.exec(e.code);
    const i = m1 ? Number(m1[2]) - 1 : ROW.indexOf(e.code);
    if (i < 0 || !pads[i]) return;
    e.preventDefault();
    pads[i].dispatchEvent(new Event('pointerdown'));
  });

  // Dessin : barres de fréquences (ou une onde calme au repos)
  let visible = false, raf = 0;
  const data = new Uint8Array(128);
  const draw = (t) => {
    const W = canvas.width = canvas.clientWidth * devicePixelRatio;
    const H = canvas.height = canvas.clientHeight * devicePixelRatio;
    g.clearRect(0, 0, W, H);
    const an = m.getAnalyser();
    if (an) an.getByteFrequencyData(data);
    const n = 48, gap = 4 * devicePixelRatio, bw = (W - gap * (n - 1)) / n;
    const orange = css('--orange'), green = css('--green');
    for (let i = 0; i < n; i++) {
      const v = an ? data[Math.floor(i * 1.6)] / 255 : 0;
      const idle = (Math.sin(t / 600 + i * 0.35) + 1) * 0.06 + 0.03;
      const h = Math.max(idle, v) * H * 0.9;
      g.fillStyle = i % 2 ? green : orange;
      g.beginPath();
      g.roundRect(i * (bw + gap), (H - h) / 2, bw, h, bw / 2);
      g.fill();
    }
    if (visible && !reduceMotion()) raf = requestAnimationFrame(draw);
  };
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    cancelAnimationFrame(raf);
    if (visible) raf = requestAnimationFrame(draw); 
  }).observe(canvas);
  draw(0);
}

/* ---------- Barre de progression de lecture ---------- */
export function initProgress() {
  const bar = document.querySelector('.scroll-progress');
  if (!bar) return;
  const update = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  };
  addEventListener('scroll', update, { passive: true });
  update();
}

/* ---------- Sommaire des veilles : surligne la section lue ---------- */
export function initVeilleToc() {
  const links = [...document.querySelectorAll('.toc a[href^="#"]')];
  if (!links.length || !('IntersectionObserver' in window)) return;
  const byId = new Map(links.map((a) => [decodeURIComponent(a.hash.slice(1)), a]));
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      links.forEach((a) => a.classList.remove('on'));
      byId.get(e.target.id)?.classList.add('on');
    });
  }, { rootMargin: '0px 0px -70% 0px' });
  byId.forEach((_, id) => { const h = document.getElementById(id); if (h) io.observe(h); });
}

/* ---------- Formulaire de contact : pièces jointes, envoi, copie ---------- */
const tr = (k) => window.__dict?.[document.documentElement.lang]?.[k] ?? window.__dict?.fr?.[k] ?? k;
const MAX_FILES_BYTES = 10 * 1024 * 1024;
const fmtSize = (b) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} Ko` : `${(b / 1024 / 1024).toFixed(1)} Mo`);

export function initContactForm() {
  const form = document.getElementById('contact-form');
  if (!form) return;
  // FormSubmit plante (erreur 500) avec un champ <input multiple> : le sélecteur
  // n'a donc pas de « name », et chaque fichier part dans son propre champ caché
  // (attachment, attachment2, attachment3…) au moment de l'envoi.
  const input = form.querySelector('#c-files');
  const list = form.querySelector('#c-file-list');
  const drop = form.querySelector('.drop');
  const status = form.querySelector('#c-status');
  const submit = form.querySelector('button[type=submit]');
  let files = [];
  const setStatus = (key, cls = '') => { status.textContent = key ? tr(key) : ''; status.className = cls; };
  const total = () => files.reduce((n, f) => n + f.size, 0);
  const render = () => {
    list.textContent = '';
    files.forEach((f, i) => {
      const li = document.createElement('li');
      const n = document.createElement('span'); n.className = 'fname'; n.textContent = f.name;
      const z = document.createElement('span'); z.className = 'fsize'; z.textContent = fmtSize(f.size);
      const x = document.createElement('button');
      x.type = 'button'; x.className = 'fdel'; x.textContent = '×';
      x.setAttribute('aria-label', `${tr('contact.removeFile')} ${f.name}`);
      x.addEventListener('click', () => { files.splice(i, 1); render(); input.focus(); });
      li.append(n, z, x); list.append(li);
    });
    setStatus(total() > MAX_FILES_BYTES ? 'contact.tooBig' : '', 'err');
  };
  const add = (newFiles) => {
    for (const f of newFiles) if (!files.some((g) => g.name === f.name && g.size === f.size)) files.push(f);
    render();
  };
  input.addEventListener('change', () => { add(input.files); input.value = ''; });
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('over')));
  drop.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer?.files.length) add(e.dataTransfer.files); });
  // Retour après envoi : FormSubmit renvoie vers ?envoye=1
  if (new URLSearchParams(location.search).has('envoye')) {
    setStatus('contact.ok', 'ok');
    history.replaceState(null, '', location.pathname);
  }
  // Envoi classique (la page part chez FormSubmit puis revient) : seulement en secours.
  const nativeSubmit = () => {
    form.querySelectorAll('.file-out').forEach((el) => el.remove());
    files.forEach((f, i) => {
      const out = document.createElement('input');
      out.type = 'file'; out.hidden = true; out.className = 'file-out';
      out.name = i === 0 ? 'attachment' : `attachment${i + 1}`;
      const dt = new DataTransfer(); dt.items.add(f); out.files = dt.files;
      form.append(out);
    });
    form.querySelector('#c-next').value = `${location.origin}${location.pathname}?envoye=1`;
    HTMLFormElement.prototype.submit.call(form);
  };
  // Envoi en arrière-plan (AJAX FormSubmit) : on reste sur la page, la réponse arrive en 1 à 3 s.
  // Si FormSubmit tarde, on le dit ; s'il refuse ou ne répond pas, on bascule sur l'envoi classique.
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (total() > MAX_FILES_BYTES) { setStatus('contact.tooBig', 'err'); return; }
    if (submit.disabled) return;
    submit.disabled = true;
    setStatus('contact.sending');
    const data = new FormData(form);
    data.delete('_next');
    files.forEach((f, i) => data.append(i === 0 ? 'attachment' : `attachment${i + 1}`, f, f.name));
    const slow = setTimeout(() => setStatus('contact.slow'), 6000);
    const ctl = new AbortController(), stop = setTimeout(() => ctl.abort(), 45000);
    try {
      const r = await fetch(form.action.replace('formsubmit.co/', 'formsubmit.co/ajax/'), { method: 'POST', body: data, headers: { Accept: 'application/json' }, signal: ctl.signal });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || String(j.success) !== 'true') throw new Error(j.message || `HTTP ${r.status}`);
      form.reset(); files = []; render();
      setStatus('contact.ok', 'ok');
      submit.disabled = false;
    } catch (err) {
      console.warn('[contact]', err);
      setStatus('contact.sending');
      nativeSubmit();
    } finally { clearTimeout(slow); clearTimeout(stop); }
  });
  // Bouton « Précédent » du navigateur : réactive le bouton
  addEventListener('pageshow', () => { submit.disabled = false; });
}

export function initCopyButtons() {
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(btn.dataset.copy); } catch { return; }
      const label = btn.querySelector('span');
      label.textContent = tr('contact.copied');
      setTimeout(() => { label.textContent = tr('contact.copy'); }, 1600);
    });
  });
}

export function initAll() {
  initTheme(); initLang(); initReveal(); initInkTrail(); initMagnetic();
  initTilt(); initCounters(); initScrollWords(); initSteps(); initPlayground3D(); initEarth(); initMusicSection(); initProgress(); initVeilleToc(); initContactForm(); initCopyButtons(); initStickyHeader();
}

/* En-tête collé en haut : plus compact une fois qu'on a défilé.
   Sur téléphone (en-tête sur plusieurs lignes), il se cache en descendant et revient en remontant. */
function initStickyHeader() {
  const bar = document.querySelector('.topbar');
  if (!bar) return;
  let last = scrollY, ticking = false;
  const update = () => {
    ticking = false;
    const y = scrollY;
    bar.classList.toggle('scrolled', y > 8);
    if (Math.abs(y - last) < 8) return; // ignore les petits à-coups
    const tall = bar.offsetHeight > 100;
    bar.classList.toggle('hide', tall && y > last && y > bar.offsetHeight);
    last = y;
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();
}
