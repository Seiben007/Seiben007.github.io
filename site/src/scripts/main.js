import { initPlayground3D } from './playground3d.js';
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
  document.querySelectorAll('img[data-alt-en]').forEach((el) => {
    if (el.dataset.altFr == null) el.dataset.altFr = el.alt;
    el.alt = lang === 'en' ? el.dataset.altEn : el.dataset.altFr;
  });
  const btn = document.getElementById('lang-toggle');
  if (btn) {
    btn.textContent = lang === 'en' ? 'FR' : 'EN';
    btn.setAttribute('aria-label', lang === 'en' ? 'Passer en français' : 'Switch to English');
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

/* ---------- Curseur personnalisé ---------- */
export function initCursor() {
  if (!finePointer() || reduceMotion()) return;
  const dot = document.createElement('div');
  const ring = document.createElement('div');
  dot.className = 'cursor-dot'; ring.className = 'cursor-ring';
  dot.setAttribute('aria-hidden', 'true'); ring.setAttribute('aria-hidden', 'true');
  document.body.append(dot, ring);
  document.documentElement.classList.add('has-cursor');
  let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y;
  addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY; dot.style.transform = `translate(${x}px, ${y}px)`; });
  addEventListener('pointerover', (e) => {
    ring.classList.toggle('big', !!e.target.closest('a, button, input, textarea, label, [data-magnetic]'));
  });
  (function loop() {
    rx += (x - rx) * 0.18; ry += (y - ry) * 0.18;
    ring.style.transform = `translate(${rx}px, ${ry}px)`;
    requestAnimationFrame(loop);
  })();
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
  form.addEventListener('submit', (e) => {
    if (total() > MAX_FILES_BYTES) { e.preventDefault(); setStatus('contact.tooBig', 'err'); return; }
    form.querySelectorAll('.file-out').forEach((el) => el.remove());
    files.forEach((f, i) => {
      const out = document.createElement('input');
      out.type = 'file'; out.hidden = true; out.className = 'file-out';
      out.name = i === 0 ? 'attachment' : `attachment${i + 1}`;
      const dt = new DataTransfer(); dt.items.add(f); out.files = dt.files;
      form.append(out);
    });
    form.querySelector('#c-next').value = `${location.origin}${location.pathname}?envoye=1`;
    submit.disabled = true;
    setStatus('contact.sending');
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
  initTheme(); initLang(); initReveal(); initCursor(); initMagnetic();
  initTilt(); initCounters(); initScrollWords(); initSteps(); initPlayground3D(); initMusicSection(); initProgress(); initVeilleToc(); initContactForm(); initCopyButtons();
}
