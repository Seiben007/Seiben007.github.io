import '@fontsource/lilita-one';
import '@fontsource-variable/caveat';
import '@fontsource-variable/nunito';
import './style.css';
import { T, CHALLENGES } from './i18n.js';
import { TILES, TYPES, rot, typeOf, shortestPath, encode, walk, perfectMaze, farPair, bestRotation, connected, DIRS } from './maze.js';
import { createBoard, tileIcon } from './board.js';
import { renderBack } from './back.js';

const BASE = import.meta.env.BASE_URL;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const SIZE = 7;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const empty = (n = SIZE) => Array.from({ length: n }, () => new Array(n).fill(0));
const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];

// ---------- État (sauvegardé sur l'appareil) ----------
const KEY = 'way-of-the-maze';
const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
const S = {
  lang: saved.lang || ((localStorage.getItem('lang') || navigator.language || 'fr').startsWith('fr') ? 'fr' : 'en'),
  mode: 'build', chall: saved.chall ?? -1, iters: saved.iters || 12, tool: 'trace',
  boards: saved.boards || {}, stars: saved.stars || {}, best: saved.best || {},
  notes: false, running: false, result: null,
  solve: { size: 7, dense: false, g: null, start: null, goal: null, path: [], t0: 0, done: false },
};
const save = () => localStorage.setItem(KEY, JSON.stringify({ lang: S.lang, chall: S.chall, iters: S.iters, boards: S.boards, stars: S.stars, best: S.best }));
const t = (k, v = {}) => { let s = k.split('.').reduce((o, x) => o?.[x], T[S.lang]) ?? k; return typeof s === 'string' ? s.replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '') : s; };
const fmt = (n, d = 1) => n.toLocaleString(S.lang, { maximumFractionDigits: d, minimumFractionDigits: d });

function defaultBoard(i) {
  const c = CHALLENGES[i];
  const g = empty();
  const start = c?.start || [SIZE - 1, 0], goal = c?.goal || [0, SIZE - 1];
  if (i < 0) {
    const m = perfectMaze(SIZE, SIZE, 3);
    return { g: m, start, goal };
  }
  g[start[0]][start[1]] = facing(start, goal);
  g[goal[0]][goal[1]] = facing(goal, start);
  return { g, start, goal };
}
// Une impasse ouverte vers l'autre jeton
function facing([r, c], [r2, c2]) {
  const dr = r2 - r, dc = c2 - c;
  if (Math.abs(dc) >= Math.abs(dr)) return dc > 0 ? 2 : 8;
  return dr > 0 ? 4 : 1;
}
const bitTo = ([r, c], [r2, c2]) => DIRS.find(([, dr, dc]) => dr === r2 - r && dc === c2 - c);
const cur = () => (S.boards[S.chall] ||= defaultBoard(S.chall));
const chall = () => CHALLENGES[S.chall] || null;
const iters = () => chall()?.iters ?? S.iters;

let traps = null;
// ---------- Réseau (Web Worker) ----------
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
let netReady = false, meta = null, reqId = 0;
const ready = new Promise((res) => worker.addEventListener('message', ({ data }) => { if (data.type === 'ready') { netReady = true; meta = data.meta; res(); } }));
worker.postMessage({ type: 'load', base: BASE });
function think(g, s, goal, n, onIter) {
  const { x, H, W } = encode(g, s, goal);
  const id = ++reqId;
  return new Promise((res) => {
    const h = ({ data }) => {
      if (data.id !== id) return;
      if (data.type === 'iter') onIter?.(data.k, data.prob);
      if (data.type === 'done') { worker.removeEventListener('message', h); res(data); }
    };
    worker.addEventListener('message', h);
    worker.postMessage({ type: 'think', id, x, H, W, iters: n });
  });
}

// ---------- Squelette de la page ----------
const app = document.getElementById('app');
app.innerHTML = `
  <nav class="topnav">
    <a class="back" href="${BASE}../" data-t="portfolio"></a>
    <button type="button" class="lang" id="lang"></button>
  </nav>
  <div class="box" id="box">
    <section class="face front" aria-label="The Way of the Maze">
      <header class="brand">
        <h1 class="logo"><span class="l1">The Way</span><span class="l2">of the</span><span class="l3">Maze</span></h1>
        <p class="slogan" data-t="slogan"></p>
        <div class="burst" aria-hidden="true"><b data-t="badge"></b><small data-t="badgeSub"></small></div>
        <p class="note n-badge" data-t="notes.badge"></p>
      </header>
      <div class="tabs" role="tablist">
        <button type="button" role="tab" data-mode="build"><span aria-hidden="true">🌲</span> <span data-t="tabBuild"></span></button>
        <button type="button" role="tab" data-mode="solve"><span aria-hidden="true">✏️</span> <span data-t="tabSolve"></span></button>
      </div>
      <div class="play">
        <div class="stage">
          <div class="board-wrap"><svg id="board" role="application" aria-label="Plateau"></svg><div class="stamp" hidden></div></div>
          <p class="status" id="status" aria-live="polite"></p>
          <p class="legend-run" aria-hidden="true"><span><i class="lg-heat"></i><span data-t="lgHeat"></span></span><span><i class="lg-pen"></i><span data-t="lgPen"></span></span><span><i class="lg-back"></i><span data-t="lgBack"></span></span></p>
          <p class="note n-board" data-t="notes.board"></p>
          <p class="note n-heat" data-t="notes.heat"></p>
        </div>
        <aside class="panel" id="panel"></aside>
      </div>
      <footer class="box-foot">
        <button type="button" class="sticker" id="how"></button>
        <button type="button" class="sticker alt" id="flip"></button>
      </footer>
    </section>
    <section class="face backface" id="back" hidden></section>
  </div>`;

const board = createBoard($('#board'), {
  onCell, onDragToken, onCursor() {},
  canDragToken: () => S.mode === 'build' && !S.running && !chall()?.lock && S.tool !== 'trace',
  showCursor: () => document.activeElement === $('#board'),
  cursorFor: () => (S.mode === 'build' && !S.running ? 'pointer' : ''),
});

function texts() {
  document.documentElement.lang = S.lang;
  $$('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); });
  $('#lang').textContent = S.lang === 'fr' ? 'EN' : 'FR';
  $('#board').setAttribute('aria-label', t('boardLabel'));
  $('#lang').setAttribute('aria-label', S.lang === 'fr' ? 'English' : 'Français');
  $('#how').textContent = `🔍 ${S.notes ? t('hideHow') : t('how')}`;
  $('#flip').textContent = `↻ ${t('flip')}`;
  $('.back').textContent = `← ${t('portfolio')}`;
}
$('#lang').onclick = () => { S.lang = S.lang === 'fr' ? 'en' : 'fr'; save(); texts(); panel(); status(); if (!$('#back').hidden) renderBack($('#back'), { t, lang: S.lang, base: BASE, meta, onClose: flip }); };
$('#how').onclick = () => { S.notes = !S.notes; document.body.classList.toggle('notes', S.notes); texts(); };
$('#flip').onclick = () => flip();
$$('[data-mode]').forEach((b) => b.onclick = () => setMode(b.dataset.mode));

async function flip() {
  const box = $('#box'), back = $('#back'), front = $('.front');
  const toBack = back.hidden;
  const swap = () => {
    back.hidden = !toBack; front.hidden = toBack;
    if (toBack) renderBack(back, { t, lang: S.lang, base: BASE, meta, onClose: flip });
  };
  if (reduced()) { swap(); } else {
    await box.animate([{ transform: 'perspective(1600px) rotateY(0)' }, { transform: 'perspective(1600px) rotateY(90deg)' }], { duration: 260, easing: 'ease-in' }).finished;
    swap();
    await box.animate([{ transform: 'perspective(1600px) rotateY(-90deg)' }, { transform: 'perspective(1600px) rotateY(0)' }], { duration: 300, easing: 'ease-out' }).finished;
  }
  window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' });
  (toBack ? back.querySelector('h2') : $('#flip'))?.focus({ preventScroll: true });
}

// ---------- Mode « Piéger Scout » ----------
function counts(g) {
  const n = Object.fromEntries(TYPES.map((k) => [k, 0]));
  let total = 0;
  g.forEach((row) => row.forEach((m) => { const k = typeOf(m); if (k) { n[k]++; total++; } }));
  return { n, total };
}
// Une grille respecte-t-elle les limites du défi ?
function fits(g) {
  const c = chall(); if (!c) return true;
  const { n, total } = counts(g);
  if (c.total && total > c.total) return false;
  if (c.max) for (const k in c.max) if (n[k] > c.max[k]) return false;
  return true;
}
// Oriente une tuile pour qu'elle s'ouvre vers la case d'où vient le glissé
function orientFrom(g, r, c, base, from) {
  const [bit] = bitTo([r, c], from);
  let best = null, bn = -1;
  for (let k = 0; k < 4; k++) { const m = rot(base, k); if (!(m & bit)) continue; const tmp = g.map((row) => row.slice()); tmp[r][c] = m; const sc = [...DIRS].reduce((a, [b, dr, dc, opp]) => a + ((m & b) && tmp[r + dr]?.[c + dc] & opp ? 1 : 0), 0); if (sc > bn) { bn = sc; best = m; } }
  return best ?? bestRotation(g, r, c, base);
}
function canPlace(type, replacing) {
  const c = chall(); if (!c) return true;
  const { n, total } = counts(cur().g);
  if (c.total && !replacing && total >= c.total) return false;
  if (c.max && type in c.max && n[type] - (replacing === type ? 1 : 0) >= c.max[type]) return false;
  return true;
}
function check() {
  const { g, start, goal } = cur();
  if (!start || !goal || !g[start[0]][start[1]] || !g[goal[0]][goal[1]]) return { ok: false, msg: t('needTokens') };
  const p = shortestPath(g, start, goal);
  return p ? { ok: true, path: p, msg: t('okPath', { n: p.length - 1 }) } : { ok: false, msg: t('noPath') };
}

function onCell(r, c, o) {
  if (S.mode === 'solve' || S.running) return;
  const B = cur(), g = B.g, m = g[r][c], ch = chall();
  resetRun();
  if (S.tool === 'trace') {
    // Tracer : chaque passage d'une case à sa voisine creuse une allée ; les tuiles se déduisent
    if (!o.from) { if (!o.erase) return; }
    else {
      const [bit, , , opp] = bitTo(o.from, [r, c]);
      const tmp = g.map((row) => row.slice());
      tmp[o.from[0]][o.from[1]] |= bit; tmp[r][c] |= opp;
      if (!fits(tmp)) { flash(); return; }
      g[o.from[0]][o.from[1]] = tmp[o.from[0]][o.from[1]]; g[r][c] = tmp[r][c];
      delete B.hint; save(); draw(); return;
    }
  }
  if (o.erase || S.tool === 'eraser') {
    if (!m || (ch?.lock && (same([r, c], B.start) || same([r, c], B.goal)))) return;
    g[r][c] = 0;
  } else if (S.tool === 'camp' || S.tool === 'cabin') {
    if (o.paint || ch?.lock) return;
    if (!m) { if (!canPlace('impasse')) return; g[r][c] = bestRotation(g, r, c, TILES.impasse); }
    if (S.tool === 'camp') { if (same([r, c], B.goal)) B.goal = B.start; B.start = [r, c]; }
    else { if (same([r, c], B.start)) B.start = B.goal; B.goal = [r, c]; }
  } else if (o.rotate) {
    if (m) g[r][c] = rot(m);
  } else if (!m) {
    if (!canPlace(S.tool)) { flash(); return; }
    g[r][c] = o.from ? orientFrom(g, r, c, TILES[S.tool], o.from) : bestRotation(g, r, c, TILES[S.tool]);
  } else if (!o.paint) {
    if (typeOf(m) === S.tool) g[r][c] = rot(m);
    else { if (!canPlace(S.tool, typeOf(m))) { flash(); return; } g[r][c] = bestRotation(g, r, c, TILES[S.tool]); }
  } else return;
  delete B.hint; save(); draw();
}
function onDragToken(tok, p, final) {
  const B = cur();
  if (!B.g[p[0]][p[1]]) return;
  if (tok === 'start' && !same(p, B.goal)) B.start = p;
  if (tok === 'goal' && !same(p, B.start)) B.goal = p;
  delete B.hint; resetRun(); draw(); if (final) save();
}
function flash() { const p = $('.palette'); p?.classList.remove('shake'); void p?.offsetWidth; p?.classList.add('shake'); }

function resetRun() { if (S.result || S.mode === 'build') { S.result = null; board.clearRun(); stamp(null); } }
function stamp(text, tier = 0) {
  const s = $('.stamp');
  if (!text) { s.hidden = true; return; }
  s.textContent = text; s.dataset.tier = tier; s.hidden = false;
  if (!reduced()) s.animate([{ transform: 'translate(-50%,-50%) rotate(-12deg) scale(2.2)', opacity: 0 }, { transform: 'translate(-50%,-50%) rotate(-12deg) scale(1)', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,1.4,.5,1)' });
}

function draw() {
  if (S.mode === 'build') board.render({ ...cur() });
  else board.render({ g: S.solve.g, start: S.solve.start, goal: S.solve.goal, fog: S.solve.dense && !S.solve.done, reveal: [S.solve.start, ...S.solve.path] });
  status(); if (S.mode === 'build') panel();
}
function status(msg) {
  const el = $('#status');
  if (msg) { el.textContent = msg; return; }
  if (S.running) return;
  if (S.mode === 'build') { const c = check(); el.textContent = (c.ok ? '✔ ' : '✖ ') + c.msg; el.dataset.ok = c.ok; }
  else { el.textContent = S.solve.done ? '' : t('solveIntro'); el.dataset.ok = 'true'; }
}

function panel() {
  const P = $('#panel');
  if (S.mode === 'solve') return solvePanel(P);
  const c = chall(), { n, total } = counts(cur().g), ok = check().ok;
  const left = (k) => (c?.max && k in c.max ? c.max[k] - n[k] : null);
  P.innerHTML = `
    <div class="chall">
      <label for="chall" data-t="challenge">${t('challenge')}</label>
      <select id="chall">${[-1, ...CHALLENGES.keys()].map((i) => `<option value="${i}" ${i === S.chall ? 'selected' : ''}>${i < 0 ? '🏕️ ' + t('sandbox') : `${i + 1}. ${t('challenges')[i].name} ${'★'.repeat(S.stars[i] || 0)}${'☆'.repeat(3 - (S.stars[i] || 0))}`}</option>`).join('')}</select>
      ${c ? `<p class="cdesc">${t('challenges')[S.chall].desc}${c.total ? ` <b>${t('limit', { u: total, m: c.total })}</b>` : ''}</p>` : ''}
    </div>
    <div class="palette" role="toolbar" aria-label="${t('tools')}">
      <button type="button" class="tool" data-tool="trace" aria-pressed="${S.tool === 'trace'}" title="${t('trace')} (T)"><span class="emo" aria-hidden="true">✏️</span><span>${t('trace')}</span></button>
      ${TYPES.map((k, i) => { const l = left(k); return `<button type="button" class="tool" data-tool="${k}" aria-pressed="${S.tool === k}" ${l === 0 && S.tool !== k ? 'data-empty' : ''} title="${t('tiles.' + k)} (${i + 1})">${tileIcon(rot(TILES[k], k === 'impasse' ? 2 : 0))}<span>${t('tiles.' + k)}</span>${l !== null ? `<em>${l}</em>` : ''}</button>`; }).join('')}
      <button type="button" class="tool" data-tool="camp" aria-pressed="${S.tool === 'camp'}" ${c?.lock ? 'disabled' : ''}><span class="emo" aria-hidden="true">⛺</span><span>${t('camp')}</span></button>
      <button type="button" class="tool" data-tool="cabin" aria-pressed="${S.tool === 'cabin'}" ${c?.lock ? 'disabled' : ''}><span class="emo" aria-hidden="true">🏠</span><span>${t('cabin')}</span></button>
      <button type="button" class="tool" data-tool="eraser" aria-pressed="${S.tool === 'eraser'}"><span class="emo" aria-hidden="true">🧽</span><span>${t('eraser')}</span></button>
    </div>
    <p class="hint">${S.tool === 'trace' ? t('hintTrace') : t('hint')}</p>
    <div class="think">
      <label for="iters">${t('think')} <b id="itv">${t('turns', { n: iters() })}</b></label>
      <input type="range" id="iters" min="1" max="40" value="${iters()}" ${c ? 'disabled' : ''}>
      <div class="scale" aria-hidden="true"><span>${t('fast')}</span><span>${t('wise')}</span></div>
      <p class="note n-think">${t('notes.think')}</p>
    </div>
    <button type="button" class="go" id="go" ${!ok || S.running ? 'disabled' : ''}>${S.running ? '…' : t('go')}</button>
    <div class="row">
      ${c ? '' : `<button type="button" class="small" id="rand">🎲 ${t('random')}</button>`}
      <button type="button" class="small" id="clear">🪓 ${t('clear')}</button>
      <button type="button" class="small" id="hint">💡 ${t('hintBtn')}</button>
    </div>
    ${cur().hint ? `<p class="hint-note">${t('hintLoaded', { r: fmt(cur().hint) })}</p>` : ''}
    <div id="result">${resultHtml()}</div>
    <p class="note n-trap">${t('notes.trap')}</p>
    <p class="rules">${t('rules')}</p>`;
  $('#chall', P).onchange = (e) => { S.chall = +e.target.value; S.result = null; board.clearRun(); stamp(null); save(); draw(); };
  $$('[data-tool]', P).forEach((b) => b.onclick = () => { S.tool = b.dataset.tool; panel(); $(`[data-tool="${S.tool}"]`).focus(); });
  const it = $('#iters', P);
  it.oninput = () => { S.iters = +it.value; $('#itv').textContent = t('turns', { n: S.iters }); resetRun(); };
  it.onchange = save;
  $('#go', P).onclick = run;
  $('#rand', P)?.addEventListener('click', () => { const g = perfectMaze(SIZE, SIZE, 2 + Math.floor(Math.random() * 4)); const [s, gl] = farPair(g); S.boards[-1] = { g, start: s, goal: gl }; resetRun(); save(); draw(); });
  $('#clear', P).onclick = () => { S.boards[S.chall] = defaultBoard(S.chall); if (S.chall < 0) { const B = S.boards[-1]; B.g = empty(); B.g[B.start[0]][B.start[1]] = bestRotation(B.g, ...B.start, TILES.impasse); B.g[B.goal[0]][B.goal[1]] = bestRotation(B.g, ...B.goal, TILES.impasse); } resetRun(); save(); draw(); };
  $('#best', P)?.addEventListener('click', () => board.optimal(check().path));
  $('#hint', P).onclick = async () => {
    traps ||= await fetch(BASE + 'model/traps.json').then((r) => r.json()).catch(() => ({}));
    const tr = traps[S.chall]; if (!tr) return;
    S.boards[S.chall] = { g: tr.g.map((r) => r.slice()), start: tr.start, goal: tr.goal, hint: tr.ratio };
    if (S.chall < 0) S.iters = tr.iters;
    resetRun(); save(); draw();
  };
}
function resultHtml() {
  const R = S.result; if (!R) return '';
  return `<div class="result tier${R.tier}">
    <p class="verdict">${t('verdicts')[R.tier]}</p>
    <dl><div><dt>${t('steps')}</dt><dd>${R.steps}</dd></div><div><dt>${t('best')}</dt><dd>${R.D}</dd></div><div><dt>${t('ratio')}</dt><dd>×${fmt(R.steps / R.D)}</dd></div></dl>
    ${R.ok ? '' : `<p class="small-print">${t('gaveUp', { s: R.steps, l: R.limit })}</p>`}
    <p class="stars" aria-label="${t('stars', { n: R.tier })}">${'★'.repeat(R.tier)}<span>${'★'.repeat(3 - R.tier)}</span></p>
    <button type="button" class="small" id="best">👣 ${t('showBest')}</button>
    <p class="note n-walk">${t('notes.walk')}</p>
  </div>`;
}

async function run() {
  const c = check(); if (!c.ok || S.running) return;
  const B = cur(), n = iters();
  S.running = true; S.result = null; board.clearRun(); stamp(null); panel();
  document.body.classList.add('running');
  const r = $('.board-wrap').getBoundingClientRect();
  if (r.top < 0 || r.bottom > innerHeight) $('.board-wrap').scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
  if (!netReady) { status(t('loading')); await ready; }
  // 1. Réflexion : on affiche la sortie du réseau à chaque tour
  const frames = [];
  let shown = 0, H = 2 * SIZE + 1;
  const job = think(B.g, B.start, B.goal, n, (k, prob) => frames.push({ k, prob }));
  let finished = false; job.then(() => { finished = true; });
  const minFrame = reduced() ? 0 : Math.max(35, Math.min(120, 1800 / n));
  while (!finished || shown < frames.length) {
    if (shown < frames.length) {
      const f = frames[shown++];
      board.heat(f.prob, H, H);
      status(`🧠 ${t('thinking', { k: f.k, n })}`);
      if (minFrame) await sleep(minFrame);
    } else await sleep(16);
  }
  const prob = frames.at(-1).prob;
  $('.L-heat').classList.add('dim');
  // 2. Marche : parcours guidé par la carte de chaleur
  const D = c.path.length - 1, limit = 3 * D + 10;
  const w = walk(B.g, B.start, B.goal, prob, H, limit);
  const stepMs = Math.max(30, Math.min(140, 6500 / w.trail.length));
  await board.trail(w.trail, { stepMs, onStep: (i) => status(`🦊 ${t('walking', { s: i })}`) });
  $('.L-heat').classList.remove('dim');
  const ratio = w.steps / D;
  const tier = !w.ok ? 3 : ratio >= 2.5 ? 2 : ratio >= 1.5 ? 1 : 0;
  S.result = { steps: w.steps, D, ok: w.ok, limit, tier };
  if (S.chall >= 0 && !B.hint && tier > (S.stars[S.chall] || 0)) S.stars[S.chall] = tier;
  S.running = false; save();
  document.body.classList.remove('running');
  status(); panel();
  stamp((S.lang === 'fr' ? ['FACILE', 'HÉSITANTE', 'PERDUE !', 'PIÉGÉE !'] : ['EASY', 'HESITANT', 'LOST!', 'TRAPPED!'])[tier], tier);
  if (innerWidth > 900) $('#result')?.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
}

// ---------- Mode « Résoudre » ----------
function newForest() {
  const n = S.solve.size;
  const g = perfectMaze(n, n, Math.round(n * 0.6));
  const [s, goal] = farPair(g);
  Object.assign(S.solve, { g, start: s, goal, path: [], t0: 0, done: false, scout: null, gaveUp: false });
  board.clearRun(); stamp(null); draw(); solvePanel($('#panel'));
}
function solvePanel(P) {
  const V = S.solve;
  P.innerHTML = `
    <p class="hint big">${t('solveIntro')}</p>
    <div class="seg" role="radiogroup" aria-label="${t('size')}">${[7, 9, 11].map((n) => `<button type="button" role="radio" aria-checked="${V.size === n}" data-size="${n}">${n}×${n}</button>`).join('')}</div>
    <label class="check"><input type="checkbox" id="dense" ${V.dense ? 'checked' : ''}> 🌳 ${t('dense')}</label>
    <div class="row"><button type="button" class="small" id="newf">🎲 ${t('newForest')}</button><button type="button" class="small" id="giveup" ${V.done ? 'disabled' : ''}>👣 ${t('giveUp')}</button></div>
    <div id="sres">${V.done && !V.gaveUp ? `<div class="result tier2"><p class="verdict">${t('solved', { t: fmt(V.time, 1), n: V.path.length - 1, b: V.D })}</p>${V.scout ? `<p>🦊 ${t('scoutTry', { s: V.scout })}</p>` : '<p>🦊 …</p>'}</div>` : ''}</div>`;
  $$('[data-size]', P).forEach((b) => b.onclick = () => { V.size = +b.dataset.size; newForest(); });
  $('#dense', P).onchange = (e) => { V.dense = e.target.checked; draw(); };
  $('#newf', P).onclick = newForest;
  $('#giveup', P).onclick = () => { V.done = true; V.gaveUp = true; board.optimal(shortestPath(V.g, V.start, V.goal)); draw(); solvePanel(P); };
}
function onDraw(p, phase) {
  const V = S.solve;
  if (S.mode !== 'solve' || V.done || !p) return;
  const path = V.path;
  if (phase === 'start') {
    const i = path.findIndex((q) => same(q, p));
    if (i >= 0) path.length = i + 1;
    else if (same(p, V.start)) { path.length = 0; path.push(p); }
    else { status(t('drawHere')); return; }
    if (!V.t0) V.t0 = performance.now();
  } else if (phase === 'move' && path.length) {
    const last = path.at(-1);
    if (same(p, last)) return;
    if (path.length > 1 && same(p, path.at(-2))) path.pop();
    else {
      const dr = p[0] - last[0], dc = p[1] - last[1];
      if (Math.abs(dr) + Math.abs(dc) !== 1) return;
      const bit = DIRS.find(([, a, b]) => a === dr && b === dc)[0];
      if (!connected(V.g, last[0], last[1], bit) || path.some((q) => same(q, p))) return;
      path.push(p);
    }
  }
  board.user(path);
  if (V.dense) board.render({ g: V.g, start: V.start, goal: V.goal, fog: true, reveal: [V.start, ...path] });
  if (same(path.at(-1), V.goal)) finishSolve();
}
async function finishSolve() {
  const V = S.solve;
  V.done = true; V.time = (performance.now() - V.t0) / 1000; V.D = shortestPath(V.g, V.start, V.goal).length - 1;
  board.user(V.path, true); draw(); stamp(S.lang === 'fr' ? 'BRAVO !' : 'WELL DONE!', 2); solvePanel($('#panel'));
  await ready;
  const n = 2 * V.size + 1;
  let last;
  await think(V.g, V.start, V.goal, 30, (k, prob) => { last = prob; });
  V.scout = walk(V.g, V.start, V.goal, last, n, Infinity).steps;
  if (S.mode === 'solve') solvePanel($('#panel'));
}

function setMode(m) {
  if (S.running) return;
  S.mode = m;
  $$('[data-mode]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === m)));
  document.body.dataset.mode = m;
  board.clearRun(); stamp(null); S.result = null;
  if (m === 'solve') { if (!S.solve.g) newForest(); else { draw(); solvePanel($('#panel')); } }
  else draw();
}
// Le tracé au doigt n'est actif qu'en mode « Résoudre »
const svg = $('#board');
svg.addEventListener('pointerdown', (e) => {
  if (S.mode !== 'solve') return;
  e.stopImmediatePropagation();
  svg.setPointerCapture(e.pointerId);
  drawing = true; onDraw(cellOf(e), 'start');
}, true);
let drawing = false;
svg.addEventListener('pointermove', (e) => { if (S.mode === 'solve' && drawing) { e.stopImmediatePropagation(); onDraw(cellOf(e), 'move'); } }, true);
svg.addEventListener('pointerup', (e) => { if (S.mode === 'solve') { e.stopImmediatePropagation(); drawing = false; } }, true);
function cellOf(e) {
  const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
  const q = p.matrixTransform(svg.getScreenCTM().inverse());
  const n = S.solve.size, c = Math.floor(q.x / 80), r = Math.floor(q.y / 80);
  return r >= 0 && c >= 0 && r < n && c < n ? [r, c] : null;
}

document.addEventListener('keydown', (e) => {
  if (S.mode !== 'build' || S.running || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) return;
  const i = '12345'.indexOf(e.key);
  if (i >= 0) { S.tool = TYPES[i]; panel(); }
  if (e.key === 't' || e.key === 'T') { S.tool = 'trace'; panel(); }
});

texts();
setMode('build');
window.__maze = { S, board };
