// Boîte à outils commune des projets data : thème et langue partagés avec le portfolio,
// info-bulle, formats de nombres et quelques graphiques SVG faits main (sans bibliothèque).

const NS = 'http://www.w3.org/2000/svg';
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignoré */ } } };

/* ---------- Thème, langue, textes ---------- */
let lang = store.get('lang') === 'en' ? 'en' : 'fr';
const langListeners = [];
export const L = () => lang;
export function onLang(fn) { langListeners.push(fn); }

export function initChrome(dict) {
  const html = document.documentElement;
  if (store.get('theme') === 'dark') html.classList.add('dark');
  const apply = () => {
    html.lang = lang;
    const d = dict[lang];
    document.querySelectorAll('[data-t]').forEach((el) => { const v = d[el.dataset.t]; if (v != null) el.innerHTML = v; });
    document.querySelectorAll('[data-t-aria]').forEach((el) => { const v = d[el.dataset.tAria]; if (v != null) el.setAttribute('aria-label', v); });
    if (d.title) document.title = d.title;
    const lb = document.getElementById('lang');
    if (lb) { lb.textContent = lang === 'fr' ? 'EN' : 'FR'; lb.setAttribute('aria-label', lang === 'fr' ? 'Switch to English' : 'Passer en français'); }
  };
  document.getElementById('lang')?.addEventListener('click', () => {
    lang = lang === 'fr' ? 'en' : 'fr'; store.set('lang', lang); apply(); langListeners.forEach((f) => f());
  });
  document.getElementById('theme')?.addEventListener('click', () => {
    const dark = html.classList.toggle('dark'); store.set('theme', dark ? 'dark' : 'light'); langListeners.forEach((f) => f());
  });
  apply();
  return (k) => dict[lang][k] ?? k;
}

/* ---------- Nombres ---------- */
export const fmt = (n, d = 0) => (n == null || Number.isNaN(n) ? '–' : n.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB', { maximumFractionDigits: d, minimumFractionDigits: d }));
export const pct = (n, d = 0) => `${fmt(n * 100, d)} %`.replace(' %', lang === 'fr' ? ' %' : '%');

/* ---------- Info-bulle ---------- */
const tip = document.createElement('div');
tip.className = 'tip'; tip.setAttribute('role', 'status');
document.addEventListener('DOMContentLoaded', () => document.body.appendChild(tip));
export function showTip(html, e) {
  if (!tip.isConnected) document.body.appendChild(tip);
  tip.innerHTML = html; tip.classList.add('on');
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let x = e.clientX + 14, y = e.clientY - h - 12;
  if (x + w > innerWidth - 8) x = e.clientX - w - 14;
  if (y < 8) y = e.clientY + 18;
  tip.style.left = `${x}px`; tip.style.top = `${y}px`;
}
export const hideTip = () => tip.classList.remove('on');


/* ---------- Sélection façon BI ----------
   Un filtre est un Set de clés. Clic : ne garder que cet élément (ou tout désélectionner s'il était seul) ;
   Ctrl, Cmd ou Maj + clic : ajouter ou retirer l'élément de la sélection. */
export function pick(sel, key, e) {
  const multi = !!(e && (e.ctrlKey || e.metaKey || e.shiftKey));
  if (!multi) return sel.size === 1 && sel.has(key) ? new Set() : new Set([key]);
  const s = new Set(sel); if (s.has(key)) s.delete(key); else s.add(key); return s;
}
const on = (active, key) => !active || (active instanceof Set ? active.size === 0 || active.has(key) : active === key);
const isSel = (active, key) => active != null && (active instanceof Set ? active.has(key) : active === key);
// Rend un élément SVG cliquable au clavier comme à la souris
function clickable(node, label, pressed, fn) {
  node.style.cursor = 'pointer';
  node.setAttribute('tabindex', '0'); node.setAttribute('role', 'button');
  node.setAttribute('aria-label', label); node.setAttribute('aria-pressed', pressed ? 'true' : 'false');
  node.addEventListener('click', (e) => { hideTip(); fn(e); });
  node.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(e); } });
}
/** Pastilles des filtres actifs, chacune avec sa croix. items: [{label, clear}] */
export function pills(host, items, opts = {}) {
  host.innerHTML = '';
  if (!items.length) { host.innerHTML = `<span class="pill-none">${opts.none || ''}</span>`; return; }
  for (const it of items) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pill'; b.innerHTML = `${it.label}<span aria-hidden="true">×</span>`;
    b.setAttribute('aria-label', `${opts.remove || 'Retirer'} : ${it.label.replace(/<[^>]+>/g, '')}`);
    b.addEventListener('click', it.clear);
    host.appendChild(b);
  }
}

/* ---------- SVG ---------- */
export function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}
function svgIn(host, h) {
  host.innerHTML = '';
  const w = Math.max(240, host.clientWidth);
  const s = el('svg', { class: 'chart', viewBox: `0 0 ${w} ${h}`, width: w, height: h, role: 'img' }, host);
  return [s, w];
}
function text(parent, x, y, str, attrs = {}) { const t = el('text', { x, y, ...attrs }, parent); t.textContent = str; return t; }
// Rectangle aux extrémités arrondies (4 px) côté valeur, ancré à la ligne de base
function barPath(x, y, w, h, dir = 'h') {
  const r = Math.min(4, dir === 'h' ? w / 2 : h / 2, dir === 'h' ? h / 2 : w / 2);
  if (dir === 'h') return `M${x},${y}h${w - r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${-(w - r)}z`;
  return `M${x},${y + h}v${-(h - r)}a${r},${r} 0 0 1 ${r},${-r}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - r}z`;
}

/** Barres horizontales. items: [{label, value, key, color?, tip?}] ; opts: {format, active, onClick, labelW, max} */
export function barsH(host, items, opts = {}) {
  const row = opts.row || 28, gap = 6, labelW = opts.labelW ?? 132;
  const [s, w] = svgIn(host, items.length * row + 4);
  s.setAttribute('aria-label', opts.aria || '');
  const max = opts.max ?? Math.max(1, ...items.map((d) => d.value));
  const plotW = w - labelW - 64;
  items.forEach((d, i) => {
    const y = i * row + 2, bw = Math.min(plotW, Math.max(d.value > 0 ? 2 : 0, (d.value / max) * plotW));
    const g = el('g', {}, s);
    const dim = !on(opts.active, d.key);
    text(g, labelW - 10, y + row / 2 + 4, d.label, { 'text-anchor': 'end', class: isSel(opts.active, d.key) ? 'lbl sel' : 'lbl' });
    el('path', { d: barPath(labelW, y + gap / 2, bw, row - gap), style: `fill:${d.color || 'var(--d1)'};opacity:${dim ? 0.28 : 1}` }, g);
    text(g, labelW + bw + 8, y + row / 2 + 4, (opts.format || fmt)(d.value), { class: 'val' });
    const hit = el('rect', { x: 0, y, width: w, height: row, class: 'hit' }, g);
    if (opts.onClick) clickable(hit, d.label, isSel(opts.active, d.key), (e) => opts.onClick(d, e));
    hit.addEventListener('pointermove', (e) => showTip(d.tip || `<b>${d.label}</b><br>${(opts.format || fmt)(d.value)}`, e));
    hit.addEventListener('pointerleave', hideTip);
  });
  return s;
}

/** Colonnes verticales. items: [{label, value, color?, tip?}] */
export function columns(host, items, opts = {}) {
  const h = opts.height || 220, padB = 26, padT = 18;
  const [s, w] = svgIn(host, h);
  s.setAttribute('aria-label', opts.aria || '');
  const max = opts.max ?? Math.max(1, ...items.map((d) => d.value));
  const n = items.length, slot = (w - 8) / n, bw = Math.max(3, slot - (n > 30 ? 2 : 6));
  el('line', { x1: 0, x2: w, y1: h - padB + 0.5, y2: h - padB + 0.5, class: 'grid-l' }, s);
  const every = opts.every || Math.ceil(n / Math.floor(w / 42));
  items.forEach((d, i) => {
    const x = 4 + i * slot + (slot - bw) / 2, bh = Math.max(d.value > 0 ? 1 : 0, (d.value / max) * (h - padB - padT));
    const key = d.key ?? i;
    el('path', { d: barPath(x, h - padB - bh, bw, bh, 'v'), style: `fill:${d.color || 'var(--d1)'};opacity:${on(opts.active, key) ? 1 : 0.28}` }, s);
    if (i % every === 0 && d.label) text(s, x + bw / 2, h - 8, d.label, { 'text-anchor': 'middle' });
    if (opts.showValues) text(s, x + bw / 2, h - padB - bh - 6, (opts.format || fmt)(d.value), { 'text-anchor': 'middle', class: 'val' });
    const hit = el('rect', { x: 4 + i * slot, y: 0, width: slot, height: h, class: 'hit' }, s);
    if (opts.onClick) clickable(hit, d.name || d.label || String(key), isSel(opts.active, key), (e) => opts.onClick({ ...d, key }, e));
    hit.addEventListener('pointermove', (e) => showTip(d.tip || `<b>${d.label}</b><br>${(opts.format || fmt)(d.value)}`, e));
    hit.addEventListener('pointerleave', hideTip);
  });
  return s;
}

/** Courbes. series: [{name, color, values:[...]}], labels: [...] ; opts: {format, height, yMin} */
export function lines(host, labels, series, opts = {}) {
  const h = opts.height || 240, padL = 46, padR = 14, padT = 12, padB = 26;
  const [s, w] = svgIn(host, h);
  s.setAttribute('aria-label', opts.aria || '');
  const all = series.flatMap((d) => d.values).filter((v) => v != null);
  let min = opts.yMin ?? Math.min(0, ...all), max = Math.max(...all);
  if (max === min) max = min + 1;
  const nice = Math.pow(10, Math.floor(Math.log10(max - min))), step = [1, 2, 2.5, 5, 10].map((k) => k * nice).find((k) => (max - min) / k <= 5);
  max = Math.ceil(max / step) * step; min = Math.floor(min / step) * step;
  const X = (i) => padL + (labels.length === 1 ? 0.5 : i / (labels.length - 1)) * (w - padL - padR);
  const Y = (v) => padT + (1 - (v - min) / (max - min)) * (h - padT - padB);
  for (let v = min; v <= max + 1e-9; v += step) {
    el('line', { x1: padL, x2: w - padR, y1: Y(v), y2: Y(v), class: 'grid-l' }, s);
    text(s, padL - 8, Y(v) + 4, (opts.axisFormat || opts.format || fmt)(v), { 'text-anchor': 'end' });
  }
  const every = Math.ceil(labels.length / Math.floor((w - padL) / 56));
  labels.forEach((l, i) => { if (i % every === 0) text(s, X(i), h - 6, l, { 'text-anchor': 'middle' }); });
  series.forEach((d) => {
    let p = '';
    d.values.forEach((v, i) => { if (v != null) p += `${p ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`; });
    el('path', { d: p, fill: 'none', style: `stroke:${d.color}`, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, s);
  });
  // Points sélectionnés (filtre actif sur l'axe des X)
  if (opts.active && opts.active.size) series.forEach((d) => d.values.forEach((v, i) => {
    if (v != null && opts.active.has(opts.keys ? opts.keys[i] : i)) el('circle', { cx: X(i), cy: Y(v), r: 5.5, style: `fill:${d.color};stroke:var(--card);stroke-width:2` }, s);
  }));
  // Réticule + info-bulle
  const cross = el('line', { y1: padT, y2: h - padB, class: 'grid-l', style: 'stroke:var(--fg);opacity:0' }, s);
  const dots = series.map((d) => el('circle', { r: 4.5, style: `fill:${d.color};stroke:var(--card);stroke-width:2;opacity:0` }, s));
  const hit = el('rect', { x: padL, y: 0, width: w - padL - padR, height: h, class: 'hit' }, s);
  hit.addEventListener('pointermove', (e) => {
    const r = s.getBoundingClientRect(), x = (e.clientX - r.left) * (w / r.width);
    const i = Math.max(0, Math.min(labels.length - 1, Math.round(((x - padL) / (w - padL - padR)) * (labels.length - 1))));
    cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.style.opacity = 0.25;
    dots.forEach((c, k) => { const v = series[k].values[i]; c.style.opacity = v == null ? 0 : 1; if (v != null) { c.setAttribute('cx', X(i)); c.setAttribute('cy', Y(v)); } });
    showTip(`<b>${labels[i]}</b>` + series.map((d) => `<br><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${d.color};margin-right:6px"></i>${d.name} : ${(opts.format || fmt)(d.values[i])}`).join(''), e);
  });
  hit.addEventListener('pointerleave', () => { hideTip(); cross.style.opacity = 0; dots.forEach((c) => { c.style.opacity = 0; }); });
  if (opts.onClick) {
    hit.style.cursor = 'pointer';
    hit.addEventListener('click', (e) => {
      const r = s.getBoundingClientRect(), x = (e.clientX - r.left) * (w / r.width);
      const i = Math.max(0, Math.min(labels.length - 1, Math.round(((x - padL) / (w - padL - padR)) * (labels.length - 1))));
      hideTip(); opts.onClick(opts.keys ? opts.keys[i] : i, e);
    });
  }
  return s;
}

/** Carte de chaleur. matrix[r][c] ; opts: {rows, cols, format, tip(r,c,v)} */
export function heat(host, matrix, opts = {}) {
  const rows = opts.rows, cols = opts.cols, labelW = opts.labelW ?? 44, padT = 4, padB = 22;
  const [s0, w0] = svgIn(host, 10);
  const cw = (w0 - labelW) / cols.length, ch = opts.cell || Math.max(16, Math.min(34, cw));
  const h = rows.length * ch + padT + padB;
  const [s, w] = svgIn(host, h);
  s.setAttribute('aria-label', opts.aria || '');
  const max = Math.max(1e-9, ...matrix.flat());
  rows.forEach((r, i) => {
    const rl = text(s, labelW - 8, padT + i * ch + ch / 2 + 4, r, { 'text-anchor': 'end', class: 'lbl' });
    if (opts.onRow) clickable(rl, r, false, (e) => opts.onRow(i, e));
    cols.forEach((c, j) => {
      const v = matrix[i][j], k = Math.round(Math.sqrt(v / max) * 100);
      const cell = el('rect', { x: labelW + j * cw + 1, y: padT + i * ch + 1, width: Math.max(1, cw - 2), height: ch - 2, rx: 3, style: `fill:color-mix(in oklab, var(--d1) ${k}%, var(--seq0))` }, s);
      if (opts.active && opts.active.size && !opts.active.has(i * cols.length + j)) cell.style.opacity = 0.3;
      if (opts.active && opts.active.has(i * cols.length + j)) { cell.style.stroke = 'var(--fg)'; cell.style.strokeWidth = 2; }
      if (opts.onClick) clickable(cell, `${r} · ${c}`, opts.active?.has(i * cols.length + j), (e) => opts.onClick(i * cols.length + j, e));
      cell.addEventListener('pointermove', (e) => showTip(opts.tip ? opts.tip(i, j, v) : `<b>${r} · ${c}</b><br>${(opts.format || fmt)(v)}`, e));
      cell.addEventListener('pointerleave', hideTip);
    });
  });
  const every = Math.ceil(cols.length / Math.floor((w - labelW) / 30));
  cols.forEach((c, j) => { if (j % every === 0) text(s, labelW + j * cw + cw / 2, h - 6, c, { 'text-anchor': 'middle' }); });
  return s;
}

/** Redessine quand la taille change (graphiques responsives). */
export function onResize(fn) {
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(fn, 120); });
}

/** Barres divergentes autour de zéro (deux teintes : négatif / positif). items: [{label, value, tip?}] */
export function barsDiv(host, items, opts = {}) {
  const row = opts.row || 26, labelW = opts.labelW ?? 150;
  const [s, w] = svgIn(host, items.length * row + 22);
  s.setAttribute('aria-label', opts.aria || '');
  const max = Math.max(1e-9, ...items.map((d) => Math.abs(d.value)));
  const plotW = w - labelW - 16, zero = labelW + plotW / 2, half = plotW / 2 - 44;
  el('line', { x1: zero, x2: zero, y1: 0, y2: items.length * row, class: 'grid-l', style: 'stroke:var(--fg);opacity:.35' }, s);
  items.forEach((d, i) => {
    const y = i * row, bw = (Math.abs(d.value) / max) * half, pos = d.value >= 0;
    text(s, labelW - 10, y + row / 2 + 4, d.label, { 'text-anchor': 'end', class: 'lbl' });
    const x = pos ? zero + 1 : zero - 1 - bw;
    el('rect', { x, y: y + 4, width: Math.max(1, bw), height: row - 8, rx: 3, style: `fill:${pos ? opts.pos || 'var(--d1)' : opts.neg || 'var(--d2)'};opacity:${on(opts.active, d.key) ? 1 : 0.28}` }, s);
    text(s, pos ? zero + bw + 6 : zero - bw - 6, y + row / 2 + 4, (opts.format || fmt)(d.value), { 'text-anchor': pos ? 'start' : 'end', class: 'val' });
    const hit = el('rect', { x: 0, y, width: w, height: row, class: 'hit' }, s);
    if (opts.onClick) clickable(hit, d.label, isSel(opts.active, d.key), (e) => opts.onClick(d, e));
    hit.addEventListener('pointermove', (e) => showTip(d.tip || `<b>${d.label}</b><br>${(opts.format || fmt)(d.value)}`, e));
    hit.addEventListener('pointerleave', hideTip);
  });
  if (opts.left) text(s, zero - 8, items.length * row + 16, opts.left, { 'text-anchor': 'end' });
  if (opts.right) text(s, zero + 8, items.length * row + 16, opts.right, { 'text-anchor': 'start' });
  return s;
}
