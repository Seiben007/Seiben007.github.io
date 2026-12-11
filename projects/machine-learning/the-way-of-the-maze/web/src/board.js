// Rendu SVG du plateau : forêt dessinée à la main, chemins de terre, lueur du réseau,
// trait de crayon façon jeu au dos d'une boîte de céréales.
import { DIRS, typeOf } from './maze.js';

const NS = 'http://www.w3.org/2000/svg';
const CELL = 80, M = 18;
const el = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent?.append(e);
  return e;
};
// Aléatoire déterministe par case : la forêt ne « saute » pas à chaque rendu
const hash = (a, b, c = 0) => { let x = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; x = (x ^ (x >>> 13)) * 1274126177; return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const DEFS = `
  <filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>
  <filter id="rough"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="4"/></filter>
  <pattern id="grass" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="var(--grass)"/><path d="M6 10l2-5 2 5M26 30l2-5 2 5M30 8l1.5-4 1.5 4M12 32l1.5-4 1.5 4" stroke="var(--grass-ink)" stroke-width="1.6" fill="none" stroke-linecap="round"/></pattern>
  <symbol id="t0" viewBox="-30 -36 60 66" overflow="visible"><path d="M-3 14 L-4 28 L4 28 L3 14Z" fill="var(--trunk)" stroke="var(--ink)" stroke-width="2.2" stroke-linejoin="round"/><path d="M0-30c9 0 14 6 14 11 8 1 13 8 11 15-1 7-8 12-15 11-3 5-10 8-15 5-6 4-15 1-17-5-8-1-12-9-9-15-4-7 2-15 10-14 0-6 6-8 11-8z" fill="currentColor" stroke="var(--ink)" stroke-width="2.4" stroke-linejoin="round"/><path d="M-9-12c3-3 7-4 10-3M5 2c3 0 6-2 7-5" stroke="var(--ink)" stroke-width="1.8" fill="none" stroke-linecap="round" opacity=".6"/></symbol>
  <symbol id="t1" viewBox="-26 -40 52 70" overflow="visible"><path d="M-3 16 L-3 28 L3 28 L3 16Z" fill="var(--trunk)" stroke="var(--ink)" stroke-width="2.2"/><path d="M0-36 L13-14 L7-14 L19 4 L10 4 L22 18 L-22 18 L-10 4 L-19 4 L-7-14 L-13-14Z" fill="currentColor" stroke="var(--ink)" stroke-width="2.4" stroke-linejoin="round"/></symbol>
  <symbol id="t2" viewBox="-24 -18 48 36" overflow="visible"><path d="M-20 10c-5-6 0-14 7-13 2-7 12-9 16-3 6-4 14 0 13 7 6 2 6 10 0 11-10 3-26 3-36-2z" fill="currentColor" stroke="var(--ink)" stroke-width="2.3" stroke-linejoin="round"/></symbol>
  <symbol id="camp" viewBox="-40 -40 80 80" overflow="visible"><ellipse cx="0" cy="24" rx="30" ry="7" fill="rgba(0,0,0,.18)"/><path d="M-28 22 L0-26 L28 22Z" fill="#f07a2b" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/><path d="M0-26 L-9 22 L9 22Z" fill="#ffd46b" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/><path d="M0-26 L0-34" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/></symbol>
  <symbol id="cabin" viewBox="-40 -40 80 80" overflow="visible"><ellipse cx="0" cy="25" rx="30" ry="7" fill="rgba(0,0,0,.18)"/><path d="M-22-2 L-22 22 L22 22 L22-2" fill="#b9733c" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/><path d="M-28 0 L0-22 L28 0Z" fill="#d6362b" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/><rect x="-6" y="8" width="12" height="14" fill="#ffd46b" stroke="var(--ink)" stroke-width="2.5"/><path d="M16-12 L16-38 L32-32 L16-26" fill="#ffd46b" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/></symbol>
  <symbol id="pencil" viewBox="-20 -60 40 70" overflow="visible"><g transform="rotate(35)"><rect x="-7" y="-58" width="14" height="44" rx="2" fill="#ffc93c" stroke="var(--ink)" stroke-width="2.5"/><rect x="-7" y="-62" width="14" height="8" rx="2" fill="#f28ab2" stroke="var(--ink)" stroke-width="2.5"/><path d="M-7-14 L0 4 L7-14Z" fill="#f6dcb5" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/><path d="M-2.5-3 L0 4 L2.5-3Z" fill="var(--crayon)"/></g></symbol>`;

export function createBoard(svg, handlers = {}) {
  svg.setAttribute('xmlns', NS);
  svg.innerHTML = `<defs>${DEFS}</defs>`;
  const L = {};
  for (const k of ['ground', 'paths', 'heat', 'trees', 'optimal', 'trail', 'user', 'fog', 'tokens', 'cursor', 'hit']) L[k] = el('g', { class: 'L-' + k }, svg);
  L.heat.setAttribute('filter', 'url(#glow)');
  let S = null, cursor = null, drag = null, trailRun = 0;

  function cellAt(e) {
    const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    const q = p.matrixTransform(svg.getScreenCTM().inverse());
    const c = Math.floor(q.x / CELL), r = Math.floor(q.y / CELL);
    return S && r >= 0 && c >= 0 && r < S.g.length && c < S.g[0].length ? [r, c] : null;
  }

  function render(state) {
    S = state;
    const { g, start, goal } = S, h = g.length, w = g[0].length;
    svg.setAttribute('viewBox', `${-M} ${-M} ${w * CELL + 2 * M} ${h * CELL + 2 * M}`);
    L.ground.innerHTML = `<rect x="${-M}" y="${-M}" width="${w * CELL + 2 * M}" height="${h * CELL + 2 * M}" rx="22" fill="var(--forest)"/><rect x="-4" y="-4" width="${w * CELL + 8}" height="${h * CELL + 8}" rx="14" fill="url(#grass)" stroke="var(--ink)" stroke-width="3"/>`;
    // Chemins : contour d'encre puis terre claire
    let ink = '', dirt = '';
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      const m = g[r][c]; if (!m) continue;
      const cx = c * CELL + CELL / 2, cy = r * CELL + CELL / 2;
      let d = '';
      for (const [bit, dr, dc] of DIRS) if (m & bit) d += `M${cx} ${cy}L${cx + dc * CELL / 2} ${cy + dr * CELL / 2}`;
      ink += d + `M${cx} ${cy}h0`; dirt += d + `M${cx} ${cy}h0`;
    }
    L.paths.innerHTML = `<path d="${ink}" stroke="var(--ink)" stroke-width="34" stroke-linecap="round" fill="none"/><path d="${dirt}" stroke="var(--dirt)" stroke-width="27" stroke-linecap="round" fill="none"/><path d="${dirt}" stroke="var(--dirt-dark)" stroke-width="2" stroke-dasharray="1 13" stroke-linecap="round" fill="none" opacity=".7"/>`;
    // Arbres : forêt dense sur les cases vides, bosquets dans les coins sinon
    const trees = [];
    const shades = ['var(--leaf1)', 'var(--leaf2)', 'var(--leaf3)'];
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      const x0 = c * CELL, y0 = r * CELL, m = g[r][c];
      const add = (x, y, s, k) => { const v = hash(r, c, k); trees.push({ x: x0 + x + (hash(c, r, k + 9) - 0.5) * 6, y: y0 + y + (hash(r + 3, c, k) - 0.5) * 6, s, t: v < 0.55 ? 0 : v < 0.85 ? 1 : 2, col: shades[Math.floor(hash(c + 7, r, k) * 3)] }); };
      if (!m) {
        add(22, 24, 0.95, 1); add(58, 22, 0.9, 2); add(40, 46, 1.05, 3); add(20, 64, 0.85, 4); add(62, 64, 0.9, 5);
      } else {
        add(12, 12, 0.55, 1); add(68, 12, 0.55, 2); add(12, 70, 0.55, 3); add(68, 70, 0.55, 4);
        const sides = { 1: [40, 10], 2: [70, 42], 4: [40, 72], 8: [10, 42] };
        for (const b of [1, 2, 4, 8]) if (!(m & b)) add(...sides[b], 0.5, 10 + b);
      }
    }
    trees.sort((a, b) => a.y - b.y);
    L.trees.innerHTML = trees.map((t) => `<use href="#t${t.t}" x="${t.x - 30 * t.s}" y="${t.y - 36 * t.s}" width="${60 * t.s}" height="${66 * t.s}" color="${t.col}"/>`).join('');
    // Jetons
    const tok = (id, [r, c], cls) => `<use href="#${id}" class="${cls}" x="${c * CELL + 6}" y="${r * CELL + 2}" width="68" height="68"/>`;
    L.tokens.innerHTML = (start ? tok('camp', start, 'tok-start') : '') + (goal ? tok('cabin', goal, 'tok-goal') : '');
    // Zones cliquables
    if (!L.hit.childNodes.length || L.hit.dataset.size !== `${h}x${w}`) {
      L.hit.innerHTML = '';
      L.hit.dataset.size = `${h}x${w}`;
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) el('rect', { x: c * CELL, y: r * CELL, width: CELL, height: CELL, fill: 'transparent', 'data-r': r, 'data-c': c }, L.hit);
    }
    drawCursor();
    drawFog();
  }

  function drawCursor() {
    L.cursor.innerHTML = cursor && handlers.showCursor?.() ? `<rect x="${cursor[1] * CELL + 3}" y="${cursor[0] * CELL + 3}" width="${CELL - 6}" height="${CELL - 6}" rx="12" fill="none" stroke="var(--crayon)" stroke-width="4" stroke-dasharray="10 7"/>` : '';
  }

  // Brouillard du mode « forêt dense » : seuls les abords du tracé sont visibles
  function drawFog() {
    if (!S?.fog) { L.fog.innerHTML = ''; return; }
    const { g } = S, h = g.length, w = g[0].length;
    const seen = S.reveal || [];
    const holes = seen.map(([r, c]) => `<circle cx="${c * CELL + 40}" cy="${r * CELL + 40}" r="${CELL * 1.45}" fill="#000"/>`).join('');
    L.fog.innerHTML = `<mask id="fogm"><rect x="${-M}" y="${-M}" width="${w * CELL + 2 * M}" height="${h * CELL + 2 * M}" fill="#fff"/>${holes}</mask>
      <rect x="0" y="0" width="${w * CELL}" height="${h * CELL}" fill="var(--canopy)" mask="url(#fogm)" rx="12"/>
      <g mask="url(#fogm)" opacity=".9">${Array.from({ length: h * w }, (_, i) => { const r = Math.floor(i / w), c = i % w; return `<use href="#t${i % 3 === 0 ? 1 : 0}" x="${c * CELL + 6}" y="${r * CELL + 2}" width="68" height="76" color="${['var(--leaf2)', 'var(--leaf3)', 'var(--leaf1)'][(r + c) % 3]}"/>`; }).join('')}</g>`;
  }

  // ----- Interactions -----
  svg.addEventListener('contextmenu', (e) => { const p = cellAt(e); if (p) { e.preventDefault(); handlers.onCell?.(p[0], p[1], { erase: true }); } });
  svg.addEventListener('pointerdown', (e) => {
    const p = cellAt(e); if (!p || e.button > 0) return;
    cursor = p; drawCursor();
    const tok = S.start && p[0] === S.start[0] && p[1] === S.start[1] ? 'start' : S.goal && p[0] === S.goal[0] && p[1] === S.goal[1] ? 'goal' : null;
    if (tok && handlers.canDragToken?.()) { drag = { tok, from: p, moved: false }; svg.setPointerCapture(e.pointerId); return; }
    drag = { paint: true, last: p, first: true };
    handlers.onCell?.(p[0], p[1], { first: true });
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag) { const p = cellAt(e); svg.style.cursor = p && handlers.cursorFor ? handlers.cursorFor(p) : ''; return; }
    const p = cellAt(e); if (!p) return;
    if (drag.tok) { if (p[0] !== drag.from[0] || p[1] !== drag.from[1]) { drag.moved = true; handlers.onDragToken?.(drag.tok, p, false); } return; }
    if (drag.paint && (p[0] !== drag.last[0] || p[1] !== drag.last[1])) { const from = drag.last; drag.last = p; cursor = p; handlers.onCell?.(p[0], p[1], { paint: true, from: Math.abs(from[0] - p[0]) + Math.abs(from[1] - p[1]) === 1 ? from : null }); }
  });
  const end = (e) => {
    if (!drag) return;
    if (drag.tok) { const p = cellAt(e); if (drag.moved && p) handlers.onDragToken?.(drag.tok, p, true); else handlers.onCell?.(drag.from[0], drag.from[1], {}); }
    drag = null;
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', () => { drag = null; });

  // Clavier : un seul arrêt de tabulation, les flèches déplacent le curseur
  svg.setAttribute('tabindex', '0');
  svg.addEventListener('focus', () => { if (!cursor) cursor = [0, 0]; drawCursor(); });
  svg.addEventListener('blur', () => drawCursor());
  svg.addEventListener('keydown', (e) => {
    if (!S) return;
    const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    cursor ||= [0, 0];
    if (mv) { e.preventDefault(); cursor = [Math.max(0, Math.min(S.g.length - 1, cursor[0] + mv[0])), Math.max(0, Math.min(S.g[0].length - 1, cursor[1] + mv[1]))]; drawCursor(); handlers.onCursor?.(cursor); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handlers.onCell?.(cursor[0], cursor[1], { key: true }); }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); handlers.onCell?.(cursor[0], cursor[1], { erase: true }); }
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); handlers.onCell?.(cursor[0], cursor[1], { rotate: true }); }
  });

  // ----- Ce que « pense » le réseau -----
  function heat(prob, H, Wd) {
    let s = '';
    for (let i = 0; i < H; i++) for (let j = 0; j < Wd; j++) {
      const p = prob[i * Wd + j];
      if (p < 0.04) continue;
      s += `<rect x="${j * 40 - 22}" y="${i * 40 - 22}" width="44" height="44" fill="var(--heat)" opacity="${Math.min(1, p * 1.1).toFixed(2)}"/>`;
    }
    L.heat.innerHTML = s;
  }

  // Tracé au crayon, case après case ; les demi-tours sont en gris
  const pts = (trail) => trail.map(([r, c], i) => [c * CELL + 40 + (hash(r, c, i) - 0.5) * 7, r * CELL + 40 + (hash(c, r, i) - 0.5) * 7]);
  async function trail(path, { stepMs = 90, onStep } = {}) {
    const run = ++trailRun;
    L.trail.innerHTML = '';
    const P = pts(path);
    const seen = new Set([path[0].join()]);
    const pencil = el('use', { href: '#pencil', width: 40, height: 70, class: 'pencil' }, L.trail);
    const place = ([x, y]) => pencil.setAttribute('transform', `translate(${x - 20} ${y - 70})`);
    place(P[0]);
    for (let i = 1; i < P.length; i++) {
      if (run !== trailRun) return false;
      const back = seen.has(path[i].join());
      seen.add(path[i].join());
      const seg = el('path', { d: `M${P[i - 1][0]} ${P[i - 1][1]}L${P[i][0]} ${P[i][1]}`, class: back ? 'seg back' : 'seg' });
      L.trail.insertBefore(seg, pencil);
      if (!reduced() && stepMs > 25) {
        const len = 82; seg.style.strokeDasharray = len; seg.style.strokeDashoffset = len;
        seg.getBoundingClientRect();
        seg.style.transition = `stroke-dashoffset ${stepMs}ms linear`; seg.style.strokeDashoffset = 0;
      }
      place(P[i]);
      onStep?.(i, back);
      await sleep(reduced() ? Math.min(stepMs, 20) : stepMs);
    }
    pencil.remove();
    return true;
  }
  function optimal(path) {
    L.optimal.innerHTML = path ? `<path d="${pts(path).map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join('')}" class="opt"/>` : '';
  }
  function user(path, done) {
    L.user.innerHTML = path?.length ? `<path d="${pts(path).map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join('')}" class="userline ${done ? 'done' : ''}"/>${path.length > 0 ? `<circle cx="${path.at(-1)[1] * CELL + 40}" cy="${path.at(-1)[0] * CELL + 40}" r="9" class="userhead"/>` : ''}` : '';
  }
  function clearRun() { trailRun++; L.trail.innerHTML = ''; L.heat.innerHTML = ''; L.optimal.innerHTML = ''; L.user.innerHTML = ''; }

  return { render, heat, trail, optimal, user, clearRun, setCursor(p) { cursor = p; drawCursor(); }, get cursor() { return cursor; }, svg };
}

// Petite vignette de tuile pour la palette
export function tileIcon(m, size = 44) {
  const cx = 20, cy = 20;
  let d = '';
  for (const [bit, dr, dc] of DIRS) if (m & bit) d += `M${cx} ${cy}L${cx + dc * 20} ${cy + dr * 20}`;
  d += `M${cx} ${cy}h0`;
  return `<svg viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true"><rect x="1" y="1" width="38" height="38" rx="8" fill="var(--grass)" stroke="var(--ink)" stroke-width="2"/><path d="${d}" stroke="var(--ink)" stroke-width="15" stroke-linecap="round"/><path d="${d}" stroke="var(--dirt)" stroke-width="10" stroke-linecap="round"/></svg>`;
}
export { typeOf };
