// Le tableau : une timeline (temps de gauche à droite, hauteur de bas en haut) sur laquelle on dessine.
// Chaque couleur est un instrument ; chaque hauteur est une note de la gamme de la musique.
import { rowsOf, rowMidi, SCALES, instById, drumStep, withStyle, drawingToEvents } from './music.js';

const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

const rrect = (ctx, x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
function paintBlocks(ctx, w, h, ev, rows, steps, playhead) {
  const cw = w / steps, rh = h / (rows - 1), yOf = (r) => h - (r / (rows - 1)) * h;
  const now = playhead == null ? -1 : playhead * steps;
  const block = (color, x, y, bw, bh, on, alpha = 0.5) => {
    ctx.globalAlpha = on ? 0.95 : alpha; ctx.fillStyle = color;
    rrect(ctx, x, y, bw, bh, Math.min(4, bh / 3)); ctx.fill();
    ctx.globalAlpha = on ? 1 : 0.85; ctx.lineWidth = 1; ctx.strokeStyle = color; ctx.stroke();
  };
  for (const e of ev) {
    const color = instById[e.i]?.color || '#888', on = now >= e.t && now < e.t + e.len;
    if (e.i === 'drums') {
      // un coup de batterie : grosse caisse en bloc plein, caisse claire au-dessus, charleston en petit carré
      const sz = { kick: 0.9, snare: 0.7, open: 0.55, roll: 0.5, hat: 0.42 }[e.d] || 0.5, off = { kick: 0, snare: -0.75, hat: -1.4, open: -1.4, roll: -1.4 }[e.d] || 0;
      const s = Math.min(cw, rh) * sz, x = (e.t + (e.sw || 0)) * cw + (cw - s) / 2, y = yOf(e.row) + off * rh * 0.6 - s / 2;
      block(color, x, Math.max(0, Math.min(h - s, y)), s, s, on, e.d === 'kick' ? 0.6 : 0.45);
      continue;
    }
    const x = e.t * cw + 1, bw = Math.max(2, e.len * cw - 2), bh = Math.max(3, rh - 2);
    block(color, x, yOf(e.row) - bh / 2, bw, bh, on);
    // accords : les deux autres notes de l'accord, plus claires
    if (e.i === 'pad') for (const d of [2, 4]) if (e.row + d < rows) block(color, x, yOf(e.row + d) - bh / 2, bw, bh, on, 0.22);
  }
  ctx.globalAlpha = 1;
}

// Dessine une timeline (sert aussi aux miniatures de l'écran de révélation)
export function paintBoard(ctx, w, h, drawing, key, bars, { playhead = null, grid = true, line = null, eraser = null, drumGuide = false, blocks = true, events = null, groove = null } = {}) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = css('--paper') || '#fff';
  ctx.fillRect(0, 0, w, h);
  const rows = rowsOf(key), n = SCALES[key.mode].length, steps = bars * 16;
  if (grid) {
    for (let r = 0; r < rows; r++) {
      const y = h - (r / (rows - 1)) * h;
      ctx.fillStyle = r % n === 0 ? css('--grid-strong') : css('--grid');
      ctx.fillRect(0, Math.round(y) - (r % n === 0 ? 1 : 0.5), w, r % n === 0 ? 2 : 1);
    }
    for (let c = 0; c <= steps; c += 4) {
      const x = (c / steps) * w;
      ctx.fillStyle = c % 16 === 0 ? css('--grid-strong') : css('--grid');
      ctx.fillRect(Math.round(x) - (c % 16 === 0 ? 1 : 0.5), 0, c % 16 === 0 ? 2 : 1, h);
    }
  }
  if (drumGuide) { // batterie choisie : une jauge sur le bord droit, du plus calme (bas) au plus fourni (haut)
    const gw = Math.max(10, w * 0.014), col = instById.drums.color, gr = ctx.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(239, 71, 111, 0.08)');
    ctx.globalAlpha = 0.5; ctx.fillStyle = gr; ctx.fillRect(w - gw - 4, 6, gw, h - 12); ctx.globalAlpha = 1;
    ctx.fillStyle = col; ctx.font = `700 ${Math.round(gw * 1.5)}px sans-serif`; ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    ctx.fillText('+', w - gw - 10, 6); ctx.textBaseline = 'bottom'; ctx.fillText('−', w - gw - 10, h - 6); ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  }
  // Les notes que le jeu entend, en blocs dans la grille (comme un fichier MIDI) : le trait reste par-dessus pour les guider
  const ev = blocks ? events || drawingToEvents(drawing, key, bars, groove) : [];
  if (ev.length) paintBlocks(ctx, w, h, ev, rows, steps, playhead);
  const lw = (line || Math.max(3, Math.min(w, h * 1.6) * 0.012)) * (ev.length ? 0.62 : 1);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of drawing?.strokes || []) {
    const p = s.p, color = instById[s.i]?.color || '#888';
    ctx.strokeStyle = ctx.fillStyle = color;
    if (p.length === 2) { ctx.beginPath(); ctx.arc((p[0] / 1000) * w, (p[1] / 1000) * h, lw * 0.75, 0, 7); ctx.fill(); continue; }
    const path = new Path2D();
    for (let k = 0; k < p.length; k += 2) { const x = (p[k] / 1000) * w, y = (p[k + 1] / 1000) * h; k ? path.lineTo(x, y) : path.moveTo(x, y); }
    // Encre « faite main » : un trait plein, puis deux bordures de petits points translucides,
    // tirées au hasard mais toujours pareilles pour un même trait (graine = son premier point).
    let seed = ((p[0] * 7919 + p[1] * 104729 + p.length) >>> 0) || 1;
    const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    ctx.globalAlpha = 1; ctx.setLineDash([]); ctx.lineWidth = lw; ctx.stroke(path);
    ctx.globalAlpha = 0.35 + rand() * 0.2; ctx.lineWidth = lw * (1.5 + rand() * 0.25);
    ctx.setLineDash([lw * (0.25 + rand() * 0.2), lw * (1 + rand() * 0.6)]); ctx.lineDashOffset = rand() * 10; ctx.stroke(path);
    ctx.globalAlpha = 0.16 + rand() * 0.12; ctx.lineWidth = lw * (1.9 + rand() * 0.35);
    ctx.setLineDash([lw * (0.2 + rand() * 0.15), lw * (2.2 + rand() * 1.4)]); ctx.lineDashOffset = rand() * 10; ctx.stroke(path);
    ctx.globalAlpha = 1; ctx.setLineDash([]);
  }
  if (playhead != null) {
    const x = Math.round(playhead * w);
    ctx.fillStyle = css('--head') || '#111';
    ctx.fillRect(x - 1.5, 0, 3, h);
    // Les notes qui sonnent s'allument là où la tête de lecture croise un trait
    for (const s of drawing?.strokes || []) {
      const p = s.p, color = instById[s.i]?.color || '#888';
      let lastY = null;
      const lit = (y) => {
        if (lastY != null && Math.abs(y - lastY) < lw * 2) return; lastY = y;
        ctx.globalAlpha = 0.3; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, lw * 2.4, 0, 7); ctx.fill();
        ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(x, y, lw * 1.25, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, lw * 0.55, 0, 7); ctx.fill();
      };
      if (p.length === 2) { const px = (p[0] / 1000) * w; if (Math.abs(px - x) < w / (bars * 16)) lit((p[1] / 1000) * h); continue; }
      for (let k = 2; k < p.length; k += 2) {
        const ax = (p[k - 2] / 1000) * w, bx = (p[k] / 1000) * w;
        if ((ax - x) * (bx - x) > 0 || ax === bx) continue;
        const ay = (p[k - 1] / 1000) * h, by = (p[k + 1] / 1000) * h;
        lit(ay + ((by - ay) * (x - ax)) / (bx - ax));
      }
    }
    ctx.globalAlpha = 1;
  }
  if (eraser) { // le rond de la gomme, à la taille de ce qu'elle efface
    ctx.strokeStyle = 'rgba(22, 18, 31, .55)'; ctx.fillStyle = 'rgba(255, 255, 255, .35)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(eraser[0], eraser[1], eraser[2], 0, 7); ctx.fill(); ctx.stroke();
  }
}

export class Board {
  constructor(canvas, { key, bars, engine, editable = true, onChange, groove = null }) {
    Object.assign(this, { canvas, key, bars, engine, editable, onChange, groove });
    this.ctx = canvas.getContext('2d');
    this.strokes = []; this.history = []; this.tool = 'melody'; this.playhead = null;
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas);
    if (editable) this.bind();
    this.resize();
  }
  setKey(key, bars, groove = this.groove) { this.key = key; this.bars = bars; this.groove = groove; this.paint(); }
  get drawing() { return { strokes: this.strokes.map((s) => ({ i: s.i, p: s.p.slice() })), ...(this.style ? { style: this.style } : {}) }; }
  set drawing(d) { this.strokes = (d?.strokes || []).map((s) => ({ i: s.i, p: s.p.slice() })); if (d?.style) this.style = d.style; this.history = []; this.paint(); }
  resize() {
    // Taille de mise en page (sans la rotation éventuelle du mode paysage forcé)
    const r = { width: this.canvas.clientWidth, height: this.canvas.clientHeight }, dpr = Math.min(devicePixelRatio || 1, 2);
    if (!r.width) return;
    this.w = r.width; this.h = r.height;
    this.canvas.width = Math.round(r.width * dpr); this.canvas.height = Math.round(r.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.paint();
  }
  // les blocs ne sont recalculés que si le dessin a changé
  events() {
    const sig = `${this.style}:${this.strokes.length}:${this.strokes.reduce((n, x) => n + x.p.length, 0)}:${this.strokes.at(-1)?.p.at(-1)}:${this.strokes.at(-1)?.p.at(-2)}`;
    if (sig !== this.evSig) { this.evSig = sig; this.evCache = drawingToEvents({ strokes: this.strokes, style: this.style }, this.key, this.bars, this.groove); }
    return this.evCache;
  }
  paint() { if (this.w) paintBoard(this.ctx, this.w, this.h, { strokes: this.strokes }, this.key, this.bars, { playhead: this.playhead, eraser: this.eraserAt, drumGuide: this.editable && this.tool === 'drums', events: this.events() }); }
  setPlayhead(p) { this.playhead = p; this.paint(); }
  snapshot() { this.history.push(this.strokes.map((s) => ({ i: s.i, p: s.p.slice() }))); if (this.history.length > 60) this.history.shift(); }
  undo() { if (!this.history.length) return; this.strokes = this.history.pop(); this.paint(); this.onChange?.(); }
  clear() { if (!this.strokes.length) return; this.snapshot(); this.strokes = []; this.paint(); this.onChange?.(); }

  bind() {
    const c = this.canvas;
    let cur = null, pid = null, lastRow = -1, lastCol = -1, lastHit = 0;
    const clamp = (v) => Math.max(0, Math.min(1000, Math.round(v * 1000)));
    const pos = (e) => {
      const r = c.getBoundingClientRect();
      // Mode paysage forcé : le tableau est tourné d'un quart de tour dans le sens horaire.
      if (document.body.classList.contains('force-land')) return [clamp((e.clientY - r.top) / r.height), clamp((r.right - e.clientX) / r.width)];
      return [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)];
    };
    // Petit aperçu sonore quand on change de note sous le doigt
    const sound = (x, y) => {
      if (!this.engine || this.tool === 'eraser') return;
      const rows = rowsOf(this.key), row = Math.round((1 - y / 1000) * (rows - 1)), col = Math.floor((x / 1000) * this.bars * 16);
      const now = performance.now();
      if (this.tool === 'drums') {
        if (col === lastCol || now - lastHit < 60) return;
        // on entend les coups que ce pas jouera à cette densité (ou un charleston léger s'il n'y en a pas)
        const hits = drumStep(col, row / (rows - 1), withStyle(this.groove, this.style));
        if (hits.length) hits.forEach(([k, v]) => this.engine.hit('drums', k, 0.1, 0.6 * v)); else if (col % 2 === 0) this.engine.hit('drums', 'hat', 0.1, 0.15);
      } else {
        if (row === lastRow || now - lastHit < 70) return;
        this.engine.hit(this.tool, rowMidi(this.key, row), 0.22, 0.55);
      }
      lastRow = row; lastCol = col; lastHit = now;
    };
    // Gomme : un rond qui coupe les traits qu'il touche (on garde les morceaux de chaque côté)
    const R = 18;
    let erased = false;
    const erase = ([x, y]) => {
      const ax = this.w / 1000, ay = this.h / 1000, out = [];
      let changed = false;
      for (const s of this.strokes) {
        let piece = [], hit = false;
        const flush = () => { if (piece.length) out.push({ i: s.i, p: piece }); piece = []; };
        for (let k = 0; k < s.p.length; k += 2) {
          if (Math.hypot((s.p[k] - x) * ax, (s.p[k + 1] - y) * ay) < R) { hit = true; flush(); }
          else piece.push(s.p[k], s.p[k + 1]);
        }
        flush();
        if (hit) changed = true;
      }
      if (changed) { this.strokes = out; erased = true; this.paint(); }
    };
    // Une gomme passée vite : on efface aussi entre deux positions du doigt
    let lastE = null;
    const eraseAlong = (p) => {
      const l = lastE || p, d = Math.hypot((p[0] - l[0]) * this.w, (p[1] - l[1]) * this.h) / 1000, n = Math.max(1, Math.ceil(d / (R * 0.6)));
      for (let i = 1; i <= n; i++) erase([l[0] + ((p[0] - l[0]) * i) / n, l[1] + ((p[1] - l[1]) * i) / n]);
      lastE = p;
    };
    const ring = (p, on) => { this.eraserAt = on ? [(p[0] / 1000) * this.w, (p[1] / 1000) * this.h, R] : null; };
    c.addEventListener('pointerdown', (e) => {
      if (pid !== null || !this.editable) return;
      e.preventDefault(); pid = e.pointerId; c.setPointerCapture(pid);
      this.engine?.ensure();
      this.snapshot();
      const p = pos(e); lastRow = lastCol = -1;
      if (this.tool === 'eraser') { lastE = null; erased = false; ring(p, true); eraseAlong(p); this.paint(); return; }
      cur = { i: this.tool, p: [...p] }; this.strokes.push(cur); sound(...p); this.paint();
    });
    c.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pid) return;
      const evs = e.getCoalescedEvents?.() || [e];
      for (const ev of evs) {
        const p = pos(ev);
        if (this.tool === 'eraser') { ring(p, true); eraseAlong(p); continue; }
        const n = cur.p.length, dx = (p[0] - cur.p[n - 2]) * this.w, dy = (p[1] - cur.p[n - 1]) * this.h;
        if (Math.hypot(dx, dy) < 4000) continue; // moins de 4 px : on ignore
        cur.p.push(...p); sound(...p);
      }
      this.paint();
    });
    const end = (e) => {
      if (e.pointerId !== pid) return;
      pid = null;
      if (this.tool === 'eraser') { ring(null, false); lastE = null; if (erased) this.onChange?.(); }
      if (cur) { if (cur.p.length > 600) cur.p = simplify(cur.p); cur = null; this.onChange?.(); }
      this.paint();
    };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
  }
  destroy() { this.ro.disconnect(); }
}

// Allège un long trait (un point sur deux au-delà de 300 points) pour garder des envois légers
function simplify(p) { const out = []; for (let k = 0; k < p.length; k += 2) if ((k / 2) % 2 === 0 || k === p.length - 2) out.push(p[k], p[k + 1]); return out; }
