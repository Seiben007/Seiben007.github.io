// Le tableau : une timeline (temps de gauche à droite, hauteur de bas en haut) sur laquelle on dessine.
// Chaque couleur est un instrument ; chaque hauteur est une note de la gamme de la musique.
import { rowsOf, rowMidi, SCALES, instById } from './music.js';

const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

// Dessine une timeline (sert aussi aux miniatures de l'écran de révélation)
export function paintBoard(ctx, w, h, drawing, key, bars, { playhead = null, grid = true, line = null } = {}) {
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
  const lw = line || Math.max(3, Math.min(w, h * 1.6) * 0.012);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of drawing?.strokes || []) {
    const p = s.p;
    ctx.strokeStyle = ctx.fillStyle = instById[s.i]?.color || '#888';
    ctx.lineWidth = lw;
    if (p.length === 2) { ctx.beginPath(); ctx.arc((p[0] / 1000) * w, (p[1] / 1000) * h, lw * 0.75, 0, 7); ctx.fill(); continue; }
    ctx.beginPath();
    for (let k = 0; k < p.length; k += 2) { const x = (p[k] / 1000) * w, y = (p[k + 1] / 1000) * h; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
  }
  if (playhead != null) {
    const x = Math.round(playhead * w);
    ctx.fillStyle = css('--head') || '#111';
    ctx.fillRect(x - 1.5, 0, 3, h);
  }
}

export class Board {
  constructor(canvas, { key, bars, engine, editable = true, onChange }) {
    Object.assign(this, { canvas, key, bars, engine, editable, onChange });
    this.ctx = canvas.getContext('2d');
    this.strokes = []; this.history = []; this.tool = 'melody'; this.playhead = null;
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas);
    if (editable) this.bind();
    this.resize();
  }
  setKey(key, bars) { this.key = key; this.bars = bars; this.paint(); }
  get drawing() { return { strokes: this.strokes.map((s) => ({ i: s.i, p: s.p.slice() })) }; }
  set drawing(d) { this.strokes = (d?.strokes || []).map((s) => ({ i: s.i, p: s.p.slice() })); this.history = []; this.paint(); }
  resize() {
    // Taille de mise en page (sans la rotation éventuelle du mode paysage forcé)
    const r = { width: this.canvas.clientWidth, height: this.canvas.clientHeight }, dpr = Math.min(devicePixelRatio || 1, 2);
    if (!r.width) return;
    this.w = r.width; this.h = r.height;
    this.canvas.width = Math.round(r.width * dpr); this.canvas.height = Math.round(r.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.paint();
  }
  paint() { if (this.w) paintBoard(this.ctx, this.w, this.h, { strokes: this.strokes }, this.key, this.bars, { playhead: this.playhead }); }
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
        const r = row / (rows - 1);
        this.engine.hit('drums', r < 0.34 ? 'kick' : r < 0.67 ? 'snare' : 'hat', 0.1, 0.6);
      } else {
        if (row === lastRow || now - lastHit < 70) return;
        this.engine.hit(this.tool, rowMidi(this.key, row), 0.22, 0.55);
      }
      lastRow = row; lastCol = col; lastHit = now;
    };
    const erase = ([x, y]) => {
      const ax = this.w / 1000, ay = this.h / 1000, R = 14;
      const before = this.strokes.length;
      this.strokes = this.strokes.filter((s) => { for (let k = 0; k < s.p.length; k += 2) if (Math.hypot((s.p[k] - x) * ax, (s.p[k + 1] - y) * ay) < R) return false; return true; });
      if (this.strokes.length !== before) { this.paint(); this.onChange?.(); }
    };
    c.addEventListener('pointerdown', (e) => {
      if (pid !== null || !this.editable) return;
      e.preventDefault(); pid = e.pointerId; c.setPointerCapture(pid);
      this.engine?.ensure();
      this.snapshot();
      const p = pos(e); lastRow = lastCol = -1;
      if (this.tool === 'eraser') { erase(p); return; }
      cur = { i: this.tool, p: [...p] }; this.strokes.push(cur); sound(...p); this.paint();
    });
    c.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pid) return;
      const evs = e.getCoalescedEvents?.() || [e];
      for (const ev of evs) {
        const p = pos(ev);
        if (this.tool === 'eraser') { erase(p); continue; }
        const n = cur.p.length, dx = (p[0] - cur.p[n - 2]) * this.w, dy = (p[1] - cur.p[n - 1]) * this.h;
        if (Math.hypot(dx, dy) < 4000) continue; // moins de 4 px : on ignore
        cur.p.push(...p); sound(...p);
      }
      this.paint();
    });
    const end = (e) => {
      if (e.pointerId !== pid) return;
      pid = null;
      if (cur) { if (cur.p.length > 600) cur.p = simplify(cur.p); cur = null; this.onChange?.(); }
      this.paint();
    };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
  }
  destroy() { this.ro.disconnect(); }
}

// Allège un long trait (un point sur deux au-delà de 300 points) pour garder des envois légers
function simplify(p) { const out = []; for (let k = 0; k < p.length; k += 2) if ((k / 2) % 2 === 0 || k === p.length - 2) out.push(p[k], p[k + 1]); return out; }
