// RaceTraining : on dessine un circuit, puis des voitures pilotées par de petits réseaux de neurones
// apprennent à le boucler, essai après essai, par neuro-évolution.
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './style.css';
import { T as DICT } from './i18n.js';
import { createScene, BOARD_W, BOARD_H } from './scene.js';
import { buildTrack, randomLoop, HALF, snapObstacle, withObstacles } from './track.js';
import { createSim, step, nextGen, leaderPct, createRace, standings, ranked } from './sim.js';

let lang = localStorage.getItem('lang') === 'en' ? 'en' : 'fr';
const t = (k, ...a) => { const v = DICT[lang][k]; return typeof v === 'function' ? v(...a) : v; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const canvas = document.getElementById('stage');
const ui = document.getElementById('ui');
const S3 = createScene(canvas);

const state = {
  mode: 'draw',          // draw | setup | train | race
  purpose: 'train',      // le circuit dessiné sert à entraîner, ou à tester les champions
  stroke: [], drawing: false,
  base: null, obst: [], obstType: 'block', track: null, sim: null, count: 100,
  speed: 1, paused: false, celebrated: false, lapCard: false, toast: '', howOpen: false,
  champs: null,          // les 12 meilleurs pilotes : [{ w, name, color }]
  qual: null,            // qualifications en cours avant la course
  saved: null,           // l'entraînement en pause pendant une course
  race: null,            // { sim, kind: 'final' | 'test', count: compte à rebours, done }
};
const MAX_OBST = 6;
const CHAMP_COLORS = ['#ff7a1a', '#22c55e', '#ffd23f', '#3ec6ff', '#ff5d8f', '#a78bfa', '#f5f1e6', '#e0262b', '#14b8a6', '#8b5a2b', '#334155', '#84cc16'];

// ---------- dessin ----------
const margin = HALF + 2;
const clampPt = (x, z) => [Math.max(-BOARD_W / 2 + margin, Math.min(BOARD_W / 2 - margin, x)), Math.max(-BOARD_H / 2 + margin, Math.min(BOARD_H / 2 - margin, z))];

canvas.addEventListener('pointermove', (e) => {
  const p = S3.boardPoint(e.clientX, e.clientY);
  if (!p) return;
  S3.penTo(p[0], p[1], state.drawing);
  if (state.drawing) {
    const q = clampPt(p[0], p[1]), last = state.stroke[state.stroke.length - 1];
    if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) > 0.4) { state.stroke.push(q); S3.setInk(state.stroke); }
  }
});
canvas.addEventListener('pointerdown', (e) => {
  if (state.mode === 'setup') { placeObstacle(e); return; }
  if (state.mode !== 'draw') return;
  const p = S3.boardPoint(e.clientX, e.clientY);
  if (!p || !p[2]) return;
  canvas.setPointerCapture(e.pointerId);
  state.drawing = true; state.stroke = [clampPt(p[0], p[1])];
  S3.penTo(p[0], p[1], true); S3.setTrack(null); S3.setInk([]);
  hideToast();
});
const endStroke = () => {
  if (!state.drawing) return;
  state.drawing = false;
  finishTrack(state.stroke);
};
canvas.addEventListener('pointerup', endStroke);
canvas.addEventListener('pointercancel', endStroke);

function finishTrack(pts) {
  const T = buildTrack(pts);
  if (!T) { showToast(t('tooShort')); return; }
  state.base = T; state.obst = []; state.track = T; state.mode = 'setup';
  S3.setObstacles([], T);
  // la piste reprend le trait (bordure rouge) : on efface le trait brut, qui garde les petites boucles retirées
  S3.setInk([]);
  S3.setTrack(T);
  S3.parkPencil(true);
  render();
}

function randomTrack() {
  const pts = randomLoop(BOARD_W, BOARD_H).map(([x, z]) => clampPt(x, z));
  state.stroke = pts;
  finishTrack(pts);
}

// Obstacles : un clic sur la route pose une pile de pneus ou une caisse, un clic dessus l'enlève
// Point de la route sous le curseur, en tenant compte de la hauteur : sur un pont, c'est le tablier qu'on vise,
// pas la route du dessous qui est cachée. On garde la route la plus haute que le rayon touche.
function roadUnder(e) {
  const T = state.base;
  let best = null;
  for (let i = 0; i < T.n; i++) {
    const p = S3.boardPoint(e.clientX, e.clientY, T.h[i]);
    if (!p) continue;
    const d = Math.hypot(p[0] - T.center[i][0], p[1] - T.center[i][1]);
    if (d > HALF + 0.5) continue;
    if (!best || T.h[i] > best.h + 0.5 || (Math.abs(T.h[i] - best.h) <= 0.5 && d < best.d)) best = { i, d, h: T.h[i], x: p[0], z: p[1] };
  }
  return best;
}
function placeObstacle(e) {
  if (!state.base) return;
  const g = S3.boardPoint(e.clientX, e.clientY);
  if (!g) return;
  const at = roadUnder(e), p = at ? [at.x, at.z] : g;
  const T = state.base;
  const hit = state.obst.findIndex((o) => Math.hypot(o.x - p[0], o.z - p[1]) < Math.max(2.2, o.r) && (!at || Math.abs(T.h[o.idx] - at.h) < 1));
  if (hit >= 0) state.obst.splice(hit, 1);
  else if (state.obst.length >= MAX_OBST) { showToast(t('obstMax', MAX_OBST)); return; }
  else {
    const o = snapObstacle(state.base, p[0], p[1], state.obst, state.obstType, at ? at.i : -1);
    if (o && o.under) { showToast(t('obstUnder')); return; }
    if (!o) { showToast(t('obstNo')); return; }
    state.obst.push(o);
  }
  applyObstacles();
  render();
}
function applyObstacles() {
  state.track = state.obst.length ? withObstacles(state.base, state.obst) : state.base;
  S3.setObstacles(state.obst, state.base);
}

function clearAll(purpose = 'train') {
  state.mode = 'draw'; state.purpose = purpose; state.sim = null; state.base = state.track = null; state.obst = []; state.stroke = [];
  state.paused = false; state.celebrated = false; state.lapCard = false; state.race = null; state.qual = null;
  if (purpose === 'train') { state.champs = null; state.saved = null; }
  S3.setInk([]); S3.setTrack(null); S3.setObstacles([]); S3.drawCars(null); S3.parkPencil(false);
  render();
}

// seeds : les champions repartent de ce qu'ils savent (entraînement sur un nouveau tracé)
function startTraining(seeds = []) {
  state.sim = createSim(state.track, state.count, seeds);
  state.mode = 'train'; state.purpose = 'train'; state.celebrated = false; state.lapCard = false; state.paused = false; state.race = null;
  state.saved = null;
  render();
}

// ---------- la course des 12 champions, et leur test sur un nouveau tracé ----------
// Qualifications : l'entraînement continue en accéléré jusqu'à ce que 12 voitures bouclent le tour
// dans le même essai (40 essais au plus). Ce sont elles, les 12 champions.
const QUAL_MAX = 40;
function startQualif() {
  state.qual = { gens: 0, laps: 0 };
  state.lapCard = false;
  render();
}
function qualifStep() {
  const sim = state.sim, q = state.qual, budget = performance.now() + 28;
  while (performance.now() < budget) {
    if (!step(sim)) continue;
    // qualifiée : la voiture boucle le tour et tient encore le début du suivant, lancée
    const laps = sim.cars.filter((c) => c.prog >= sim.goal).length;
    q.laps = Math.max(q.laps, laps); q.gens++;
    if (laps >= 12 || q.gens >= QUAL_MAX) {
      const best = ranked(sim);
      nextGen(sim);
      const names = DICT[lang].names;
      state.champs = best.map((b, k) => ({ w: b.w, name: names[k], color: CHAMP_COLORS[k] }));
      state.saved = { sim, base: state.base, obst: state.obst.slice() };
      state.qual = null;
      startRace('final', true);
      return;
    }
    nextGen(sim);
  }
  const e = document.getElementById('q-txt'); if (e) e.textContent = t('qualText', q.gens, Math.min(12, q.laps));
  const bar = document.getElementById('q-bar'); if (bar) bar.style.transform = `scaleX(${Math.min(12, q.laps) / 12})`;
}
function startRace(kind, qualified = false) {
  // depuis l'entraînement, on passe d'abord par les qualifications
  if (kind === 'final' && state.mode === 'train' && !qualified) { startQualif(); return; }
  const laps = kind === 'final' ? 3 : 1;
  const r = createRace(state.track, state.champs.map((c) => c.w), laps);
  r.colors = state.champs.map((c) => c.color);
  state.race = { sim: r, kind, count: 3.5, done: false };
  state.mode = 'race'; state.lapCard = false; state.paused = false;
  render();
}
function backToTraining() {
  const sv = state.saved;
  if (!sv) { clearAll(); return; }
  state.sim = sv.sim; state.base = sv.base; state.obst = sv.obst.slice();
  state.track = state.obst.length ? withObstacles(state.base, state.obst) : state.base;
  S3.setTrack(state.base); S3.setObstacles(state.obst, state.base);
  state.mode = 'train'; state.race = null; state.lapCard = false;
  render();
}

// ---------- boucle : la simulation avance à pas fixes, l'affichage suit ----------
let acc = 0, lastT = performance.now(), hudTick = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  const sim = state.sim;
  if (state.qual) qualifStep();
  else if (sim && state.mode === 'train' && !state.paused && !state.lapCard) {
    acc += dt * state.speed;
    const budget = performance.now() + 12;  // jamais plus de 12 ms de calcul par image
    while (acc >= 1 / 60 && performance.now() < budget) {
      acc -= 1 / 60;
      const over = step(sim);
      // premier tour bouclé : on fige la scène sur la voiture dorée, à la ligne d'arrivée
      if (sim.lapThisGen && !state.celebrated) {
        state.celebrated = true; state.lapCard = true; acc = 0;
        sim.firstLap = sim.gen; sim.laps = sim.cars.filter((c) => c.lap).length;
        render(); break;
      }
      if (over) { nextGen(sim); render(); }
    }
    if (acc > 0.5) acc = 0;
  }
  const R = state.race;
  if (R && state.mode === 'race' && !state.paused && !R.done) {
    if (R.count > 0) { R.count -= dt; countdown(); }
    else {
      acc += dt * state.speed;
      const budget = performance.now() + 12;
      while (acc >= 1 / 60 && performance.now() < budget) {
        acc -= 1 / 60;
        if (step(R.sim)) { R.done = true; acc = 0; render(); break; }
      }
      if (acc > 0.5) acc = 0;
    }
  }
  const shown = state.mode === 'train' ? sim : state.mode === 'race' && R ? R.sim : null;
  S3.drawCars(shown);
  // barrières : à l'heure de la simulation affichée (aperçu en continu pendant le réglage)
  S3.animateObstacles(shown ? shown.t : now / 1000);
  S3.render();
  if (state.mode === 'race' && R) tags(R.sim);
  if (++hudTick % 6 === 0) { if (state.mode === 'train' && sim) liveHud(); if (state.mode === 'race' && R) raceHud(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// place prise par les panneaux, pour cadrer le tableau dans la zone libre
let lastReserve = '';
const reserve = () => {
  const mobile = innerWidth <= 760;
  if (state.mode === 'train') return mobile ? { top: 64, right: 0, bottom: 190 } : { top: 0, right: 320, bottom: 0 };
  if (state.mode === 'race') return mobile ? { top: 64, right: 0, bottom: 230 } : { top: 0, right: 320, bottom: 0 };
  if (state.mode === 'setup') return mobile ? { top: 64, right: 0, bottom: 250 } : { top: 0, right: 380, bottom: 0 };
  return mobile ? { top: 64, right: 0, bottom: state.mode === 'draw' ? 140 : 0 } : { top: 0, right: 0, bottom: 0 };
};
addEventListener('resize', () => { lastReserve = JSON.stringify(reserve()); S3.resize(reserve()); });

// ---------- interface ----------
const top = () => `
  <header class="top">
    <a class="back" href="/" aria-label="${t('back')}">← <span>${t('back')}</span></a>
    <div class="brand"><h1 class="g">${t('title')}</h1><p>${t('tagline')}</p></div>
    <div class="tools">
      <button class="icon" data-act="lang" aria-label="${t('lang')}">${lang === 'fr' ? 'EN' : 'FR'}</button>
      <button class="icon" data-act="theme" aria-label="${t('theme')}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg></button>
    </div>
  </header>`;

const how = () => `
  <details class="how card" ${state.howOpen ? 'open' : ''}>
    <summary class="g">${t('howTitle')}</summary>
    <ol>${t('how').map(([h, p]) => `<li><b>${h}</b><span>${p}</span></li>`).join('')}</ol>
  </details>`;

function chart(sim) {
  const H = sim.history.slice(-40);
  if (!H.length) return `<div class="chart empty"></div>`;
  const w = 260, h = 64, bw = Math.max(3, Math.min(14, (w - (H.length - 1) * 2) / H.length));
  const bars = H.map((r, i) => {
    const bh = Math.max(3, (r.pct / 100) * (h - 4));
    return `<rect x="${i * (bw + 2)}" y="${h - bh}" width="${bw}" height="${bh}" rx="${Math.min(3, bw / 2)}" class="${r.laps ? 'lap' : ''}"><title>${esc(t('chartTip', r.gen, Math.round(r.pct)))}</title></rect>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${t('chart')}"><line x1="0" x2="${w}" y1="${h - 0.5}" y2="${h - 0.5}" class="base"/>${bars}</svg>`;
}

const fmtT = (x) => (lang === 'fr' ? x.toFixed(1).replace('.', ',') : x.toFixed(1)) + ' s';
const lapOf = (c, r) => Math.max(1, Math.min(r.laps, Math.floor(c.prog / r.T.n) + 1));
function status(c, r) {
  if (c.lap) return fmtT(c.ft);
  if (c.alive) return t('lapN', lapOf(c, r), r.laps);
  return t('out', Math.round(Math.max(0, Math.min(1, c.prog / r.goal)) * 100));
}
function standingsList(r) {
  return standings(r).map((c, k) => {
    const ch = state.champs[c.i];
    return `<li class="${c.alive || c.lap ? '' : 'dnf'}"><span class="pos g">${k + 1}</span><i style="background:${ch.color}"></i><span class="nm">${esc(ch.name)}</span><span class="st">${status(c, r)}</span></li>`;
  }).join('');
}

function setupCard() {
  const test = state.purpose === 'test';
  return `
      <div class="setup side card" role="dialog" aria-labelledby="st">
        <h2 id="st" class="g">${test ? t('testTitle') : t('setupTitle')}</h2>
        <p>${test ? t('testText') : t('setupText')}</p>
        ${test ? '' : `<label class="count"><span>${t('cars')}</span><output id="cv">${state.count}</output>
          <input id="count" type="range" min="10" max="300" step="10" value="${state.count}" aria-label="${t('cars')}"></label>`}
        <div class="obst">
          <p class="k">${t('obstTitle')} · ${state.obst.length}/${MAX_OBST}</p>
          <div class="row types" role="group" aria-label="${t('obstTitle')}">
            ${['block', 'gate', 'puddle'].map((k) => `<button class="chip ${state.obstType === k ? 'on' : ''}" data-otype="${k}" aria-pressed="${state.obstType === k}">${t('ot_' + k)}</button>`).join('')}
          </div>
          <p class="sub">${t('oh_' + state.obstType)}</p>
          ${state.obst.length ? `<button class="chip" data-act="noobst">${t('obstClear')}</button>` : ''}
        </div>
        <div class="row"><button class="btn ghost" data-act="${test ? 'retest' : 'clear'}">${t('redraw')}</button><button class="btn primary" data-act="${test ? 'runtest' : 'start'}">${test ? t('runTest') : t('start')}</button></div>
      </div>`;
}

function trainHud() {
  const s = state.sim;
  return `
      <aside class="hud card" aria-live="off">
        <div class="stats">
          <div><span class="k">${t('gen')}</span><b class="g" id="h-gen">${s.gen}</b></div>
          <div><span class="k">${t('alive')}</span><b class="g" id="h-alive">${s.alive ?? s.count}/${s.count}</b></div>
          <div><span class="k">${t('lead')}</span><b class="g" id="h-lead">${Math.round(leaderPct(s))} %</b></div>
          <div><span class="k">${t('best')}</span><b class="g" id="h-best">${Math.round(s.best)} %</b></div>
        </div>
        <p class="k">${t('chart')}</p>
        ${chart(s)}
        ${s.history.some((h) => h.laps) ? `<p class="laps">🏁 ${t('laps', s.laps)}</p>` : ''}
        ${s.boost > 1 && !s.firstLap ? `<p class="boost">${t('boost')}</p>` : ''}
        ${s.firstLap && !state.qual ? `<button class="btn primary wide" data-act="final">🏆 ${t('final')}</button>` : ''}
        ${state.qual ? `
        <section class="qual" aria-labelledby="qt">
          <h2 id="qt" class="g">⏱️ ${t('qualTitle')}</h2>
          <p>${t('qualIntro')}</p>
          <div class="qbar"><i id="q-bar" style="transform:scaleX(${Math.min(12, state.qual.laps) / 12})"></i></div>
          <p class="sub" id="q-txt" aria-live="polite">${t('qualText', state.qual.gens, Math.min(12, state.qual.laps))}</p>
        </section>` : ''}
        <div class="row speed" role="group" aria-label="${t('speed')}">
          ${speedChips()}
          <button class="chip new" data-act="clear">${t('newTrack')}</button>
        </div>
      </aside>
      ${state.lapCard ? `
      <div class="lap-card card" role="dialog" aria-labelledby="lt">
        <div class="flag" aria-hidden="true">🏁</div>
        <h2 id="lt" class="g">${t('lapTitle', s.firstLap)}</h2>
        <p>${t('lapText', s.laps, s.firstLap)}</p>
        <p class="next">${t('lapNext')}</p>
        <div class="col">
          <button class="btn primary" data-act="final">🏆 ${t('final')}</button>
          <div class="row"><button class="btn ghost" data-act="continue">${t('keepGoing')}</button><button class="btn ghost" data-act="clear">${t('newTrack')}</button></div>
        </div>
      </div>` : ''}
`;
}
const speedChips = () => [1, 3, 10].map((v) => `<button class="chip ${state.speed === v ? 'on' : ''}" data-speed="${v}" aria-pressed="${state.speed === v}">×${v}</button>`).join('')
  + `<button class="chip" data-act="pause">${state.paused ? '▶ ' + t('play') : '❚❚ ' + t('pause')}</button>`;

function raceView() {
  const R = state.race, r = R.sim, final = R.kind === 'final';
  let out = `
      <aside class="hud race card" aria-live="off">
        <p class="k">${final ? t('finalTitle') : t('testRun')}</p>
        <h2 class="g" id="r-lap">${raceHead(r)}</h2>
        <ol class="board" id="r-board">${standingsList(r)}</ol>
        ${R.done ? '' : `<div class="row speed" role="group" aria-label="${t('speed')}">${speedChips()}</div>`}
      </aside>
      <div class="tags" id="tags" aria-hidden="true">${state.champs.map((c, k) => `<span style="--c:${c.color}" data-k="${k}"></span>`).join('')}</div>
      <div class="go g" id="go" aria-live="assertive"></div>`;
  // le résultat n'apparaît avec son animation qu'une fois : un nouvel affichage (langue, thème) ne le refait pas surgir
  if (R.done) { out += (final ? podium(r) : verdict(r)).replace('lap-card result card', `lap-card result card${R.shown ? ' still' : ''}`); R.shown = true; }
  return out;
}
const raceHead = (r) => { const lead = standings(r)[0]; return lead.lap ? t('finished') : t('lapN', lapOf(lead, r), r.laps); };

function podium(r) {
  const st = standings(r), top3 = st.slice(0, 3), fin = st.filter((c) => c.lap).length;
  const step = (c, k) => { const ch = state.champs[c.i]; return `<div class="pod p${k + 1}"><span class="medal" aria-hidden="true">${['🥇', '🥈', '🥉'][k]}</span><i style="background:${ch.color}"></i><b class="g">${esc(ch.name)}</b><span>${c.lap ? fmtT(c.ft) : t('dnf')}</span><div class="stand g">${k + 1}</div></div>`; };
  return `
      <div class="lap-card result card" role="dialog" aria-labelledby="pt">
        <h2 id="pt" class="g">${t('podium')}</h2>
        <p>${t('podiumText', fin, st.length)}</p>
        <div class="pods">${[1, 0, 2].map((k) => (top3[k] ? step(top3[k], k) : '')).join('')}</div>
        <p class="next">${t('testInvite')}</p>
        <div class="col">
          <button class="btn primary" data-act="newtest">${t('toTest')}</button>
          <div class="row"><button class="btn ghost" data-act="rerace">${t('rerace')}</button><button class="btn ghost" data-act="back">${t('backTrain')}</button></div>
        </div>
      </div>`;
}

function verdict(r) {
  const fin = r.cars.filter((c) => c.lap).length, n = r.cars.length;
  const best = Math.round(Math.max(...r.cars.map((c) => Math.max(0, Math.min(1, c.prog / r.goal)))) * 100);
  const key = fin >= n / 2 ? 'good' : fin > 0 ? 'mid' : 'bad';
  return `
      <div class="lap-card result card" role="dialog" aria-labelledby="vt">
        <div class="flag" aria-hidden="true">${{ good: '🎓', mid: '🔧', bad: '📚' }[key]}</div>
        <h2 id="vt" class="g">${t('v_' + key)}</h2>
        <p class="score g"><b>${fin}</b>/${n} <span>${t('vFinished')}</span></p>
        <p>${t('vt_' + key, fin, best)}</p>
        <div class="col">
          <button class="btn primary" data-act="trainhere">${t('trainHere')}</button>
          <div class="row"><button class="btn ghost" data-act="newtest">${t('otherTest')}</button><button class="btn ghost" data-act="back">${t('backFirst')}</button></div>
        </div>
      </div>`;
}

function render() {
  let body = '';
  if (state.mode === 'draw') {
    const test = state.purpose === 'test';
    body = `
      <div class="hint card"><p class="g">${test ? t('hintTest') : t('hintDraw')}</p><p class="sub">${t('hintKeys')}</p>
        <div class="row"><button class="btn primary" data-act="random">${t('random')}</button>${test ? `<button class="btn ghost" data-act="back">${t('backFirst')}</button>` : ''}</div></div>`;
  } else if (state.mode === 'setup') body = setupCard();
  else if (state.mode === 'train') body = trainHud();
  else body = raceView();
  ui.innerHTML = top() + body + how() + `<div class="toast ${state.toast ? 'on' : ''}" role="status">${esc(state.toast)}</div>`;
  canvas.classList.toggle('drawing', state.mode === 'draw');
  canvas.classList.toggle('placing', state.mode === 'setup');
  ui.className = 'mode-' + state.mode;
  const rs = JSON.stringify(reserve());
  if (rs !== lastReserve) { lastReserve = rs; S3.resize(reserve()); }
  canvas.setAttribute('aria-label', t('pencil'));
  const r = document.getElementById('count');
  if (r) r.addEventListener('input', () => { state.count = +r.value; document.getElementById('cv').textContent = r.value; });
}

// compte à rebours avant le départ
let lastGo = '';
function countdown() {
  const e = document.getElementById('go'); if (!e) return;
  const c = state.race.count, txt = c > 0.5 ? String(Math.ceil(c - 0.5)) : c > 0 ? t('go') : '';
  if (txt !== lastGo) { lastGo = txt; e.textContent = txt; e.classList.remove('pop'); void e.offsetWidth; if (txt) e.classList.add('pop'); }
}
// petites étiquettes de position au-dessus des voitures en course
function tags(r) {
  const box = document.getElementById('tags'); if (!box) return;
  const pos = new Map(standings(r).map((c, k) => [c.i, k + 1]));
  for (const el of box.children) {
    const c = r.cars[+el.dataset.k];
    const [x, y] = S3.project(c.x, S3.heightAt(c) + 2.4, c.z);
    el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    el.textContent = c.lap ? '🏁' : pos.get(c.i);
    el.classList.toggle('dnf', !c.alive && !c.lap);
  }
}
function raceHud() {
  const R = state.race; if (!R) return;
  const b = document.getElementById('r-board'); if (b) b.innerHTML = standingsList(R.sim);
  const h = document.getElementById('r-lap'); if (h) h.textContent = raceHead(R.sim);
}

function liveHud() {
  const s = state.sim, set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
  set('h-gen', s.gen); set('h-alive', `${s.alive ?? s.count}/${s.count}`);
  set('h-lead', `${Math.round(leaderPct(s))} %`); set('h-best', `${Math.round(s.best)} %`);
}

let toastTimer = 0;
function showToast(m) { state.toast = m; render(); clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 2600); }
function hideToast() { if (!state.toast) return; state.toast = ''; const e = ui.querySelector('.toast'); if (e) e.classList.remove('on'); }

ui.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const a = b.dataset.act;
  if (b.dataset.speed) { state.speed = +b.dataset.speed; render(); return; }
  if (b.dataset.otype) { state.obstType = b.dataset.otype; render(); return; }
  if (a === 'random') randomTrack();
  else if (a === 'clear') clearAll();
  else if (a === 'start') startTraining();
  else if (a === 'pause') { state.paused = !state.paused; render(); }
  else if (a === 'continue') { state.lapCard = false; render(); }
  else if (a === 'final') startRace('final');
  else if (a === 'rerace') startRace('final');
  else if (a === 'back') backToTraining();
  else if (a === 'newtest' || a === 'retest') { state.race = null; clearAll('test'); }
  else if (a === 'runtest') startRace('test');
  else if (a === 'trainhere') startTraining(state.champs.map((c) => c.w));
  else if (a === 'noobst') { state.obst = []; applyObstacles(); render(); }
  else if (a === 'lang') { lang = lang === 'fr' ? 'en' : 'fr'; localStorage.setItem('lang', lang); document.documentElement.lang = lang; render(); }
  else if (a === 'theme') { const d = document.documentElement.classList.toggle('dark'); localStorage.setItem('theme', d ? 'dark' : 'light'); }
});
ui.addEventListener('toggle', (e) => { if (e.target.matches('.how')) state.howOpen = e.target.open; }, true);
addEventListener('keydown', (e) => {
  if (e.key === ' ' && (state.mode === 'train' || state.mode === 'race') && e.target === document.body) { e.preventDefault(); state.paused = !state.paused; render(); }
});

document.documentElement.lang = lang;
render();
// pour les tests automatisés
window.raceTraining = { state, S3, step, nextGen, finishTrack };
