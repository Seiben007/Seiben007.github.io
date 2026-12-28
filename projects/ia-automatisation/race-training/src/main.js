// RaceTraining : on dessine un circuit, puis des voitures pilotées par de petits réseaux de neurones
// apprennent à le boucler, essai après essai, par neuro-évolution.
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './style.css';
import { T as DICT } from './i18n.js';
import { createScene, BOARD_W, BOARD_H } from './scene.js';
import { buildTrack, randomLoop, HALF } from './track.js';
import { createSim, step, nextGen, leaderPct } from './sim.js';

let lang = localStorage.getItem('lang') === 'en' ? 'en' : 'fr';
const t = (k, ...a) => { const v = DICT[lang][k]; return typeof v === 'function' ? v(...a) : v; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const canvas = document.getElementById('stage');
const ui = document.getElementById('ui');
const S3 = createScene(canvas);

const state = {
  mode: 'draw',          // draw | setup | train
  stroke: [], drawing: false,
  track: null, sim: null, count: 100,
  speed: 1, paused: false, celebrated: false, lapCard: false, toast: '', howOpen: false,
};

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
  state.track = T; state.mode = 'setup';
  // la piste reprend le trait (bordure rouge) : on efface le trait brut, qui garde les petites boucles retirées
  S3.setInk([]);
  S3.setTrack(T);
  render();
}

function randomTrack() {
  const pts = randomLoop(BOARD_W, BOARD_H).map(([x, z]) => clampPt(x, z));
  state.stroke = pts;
  finishTrack(pts);
}

function clearAll() {
  state.mode = 'draw'; state.sim = null; state.track = null; state.stroke = [];
  state.paused = false; state.celebrated = false; state.lapCard = false;
  S3.setInk([]); S3.setTrack(null); S3.drawCars(null);
  render();
}

function startTraining() {
  state.sim = createSim(state.track, state.count);
  state.mode = 'train'; state.celebrated = false; state.lapCard = false; state.paused = false;
  render();
}

// ---------- boucle : la simulation avance à pas fixes, l'affichage suit ----------
let acc = 0, lastT = performance.now(), hudTick = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  const sim = state.sim;
  if (sim && state.mode === 'train' && !state.paused && !state.lapCard) {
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
  S3.drawCars(state.mode === 'train' ? sim : null);
  S3.render();
  if (sim && ++hudTick % 6 === 0) liveHud();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// place prise par les panneaux, pour cadrer le tableau dans la zone libre
let lastReserve = '';
const reserve = () => {
  const mobile = innerWidth <= 760;
  if (state.mode === 'train') return mobile ? { top: 64, right: 0, bottom: 190 } : { top: 0, right: 320, bottom: 0 };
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

function render() {
  let body = '';
  if (state.mode === 'draw') {
    body = `
      <div class="hint card"><p class="g">${t('hintDraw')}</p><p class="sub">${t('hintKeys')}</p>
        <div class="row"><button class="btn primary" data-act="random">${t('random')}</button></div></div>`;
  } else if (state.mode === 'setup') {
    body = `
      <div class="setup card" role="dialog" aria-labelledby="st">
        <h2 id="st" class="g">${t('setupTitle')}</h2>
        <p>${t('setupText')}</p>
        <label class="count"><span>${t('cars')}</span><output id="cv">${state.count}</output>
          <input id="count" type="range" min="10" max="300" step="10" value="${state.count}" aria-label="${t('cars')}"></label>
        <div class="row"><button class="btn ghost" data-act="clear">${t('redraw')}</button><button class="btn primary" data-act="start">${t('start')}</button></div>
      </div>`;
  } else {
    const s = state.sim;
    body = `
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
        <div class="row speed" role="group" aria-label="${t('speed')}">
          ${[1, 3, 10].map((v) => `<button class="chip ${state.speed === v ? 'on' : ''}" data-speed="${v}" aria-pressed="${state.speed === v}">×${v}</button>`).join('')}
          <button class="chip" data-act="pause">${state.paused ? '▶ ' + t('play') : '❚❚ ' + t('pause')}</button>
          <button class="chip new" data-act="clear">${t('newTrack')}</button>
        </div>
      </aside>
      ${state.lapCard ? `
      <div class="lap-card card" role="dialog" aria-labelledby="lt">
        <div class="flag" aria-hidden="true">🏁</div>
        <h2 id="lt" class="g">${t('lapTitle', s.firstLap)}</h2>
        <p>${t('lapText', s.laps, s.firstLap)}</p>
        <div class="row"><button class="btn ghost" data-act="clear">${t('newTrack')}</button><button class="btn primary" data-act="continue">${t('keepGoing')}</button></div>
      </div>` : ''}`;
  }
  ui.innerHTML = top() + body + how() + `<div class="toast ${state.toast ? 'on' : ''}" role="status">${esc(state.toast)}</div>`;
  canvas.classList.toggle('drawing', state.mode === 'draw');
  ui.className = 'mode-' + state.mode;
  const rs = JSON.stringify(reserve());
  if (rs !== lastReserve) { lastReserve = rs; S3.resize(reserve()); }
  canvas.setAttribute('aria-label', t('pencil'));
  const r = document.getElementById('count');
  if (r) r.addEventListener('input', () => { state.count = +r.value; document.getElementById('cv').textContent = r.value; });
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
  if (a === 'random') randomTrack();
  else if (a === 'clear') clearAll();
  else if (a === 'start') startTraining();
  else if (a === 'pause') { state.paused = !state.paused; render(); }
  else if (a === 'continue') { state.lapCard = false; render(); }
  else if (a === 'lang') { lang = lang === 'fr' ? 'en' : 'fr'; localStorage.setItem('lang', lang); document.documentElement.lang = lang; render(); }
  else if (a === 'theme') { const d = document.documentElement.classList.toggle('dark'); localStorage.setItem('theme', d ? 'dark' : 'light'); }
});
ui.addEventListener('toggle', (e) => { if (e.target.matches('.how')) state.howOpen = e.target.open; }, true);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.mode === 'setup') clearAll();
  if (e.key === ' ' && state.mode === 'train' && e.target === document.body) { e.preventDefault(); state.paused = !state.paused; render(); }
});

document.documentElement.lang = lang;
render();
// pour les tests automatisés
window.raceTraining = { state };
