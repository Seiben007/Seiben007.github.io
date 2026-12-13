import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/latin-600.css';
import '@fontsource/pixelify-sans/latin-700.css';
import '@fontsource/rubik-spray-paint/latin-400.css';
import '@fontsource/press-start-2p/latin-400.css';
import './style.css';

import { t, applyI18n, setLang, getLang, onLang } from './i18n.js';
import { icon } from './icons.js';
import { PARTS, randomAvatar, avatarEl, drawAvatar } from './avatar.js';
import { connect, isLocal } from './net.js';
import { createSession, LIMITS } from './session.js';
import { parseCustom } from './words.js';
import { sfx, toggleSound, soundOn } from './sound.js';

const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Profil (gardé sur cet appareil) ---------- */
const profile = (() => {
  try { const p = JSON.parse(localStorage.getItem('fm-profile')); if (p?.avatar) return p; } catch { /* rien */ }
  return { name: '', avatar: randomAvatar() };
})();
const saveProfile = () => localStorage.setItem('fm-profile', JSON.stringify(profile));

const roomFromHash = () => (location.hash.match(/r=([A-Z0-9]{4,8})/i)?.[1] || '').toUpperCase();
const newCode = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
const inviteLink = (code) => `${location.origin}${location.pathname}${isLocal ? '?local' : ''}#r=${code}`;

/* ---------- En-tête ---------- */
const soundBtn = document.querySelector('[data-sound]');
const langBtn = document.querySelector('[data-lang]');
const leaveBtn = document.querySelector('[data-leave]');
const paintSound = () => { soundBtn.innerHTML = icon(soundOn() ? 'sound' : 'mute'); soundBtn.setAttribute('aria-pressed', String(soundOn())); };
soundBtn.addEventListener('click', () => { toggleSound(); paintSound(); sfx.click(); });
langBtn.addEventListener('click', () => setLang(getLang() === 'fr' ? 'en' : 'fr'));
leaveBtn.innerHTML = `${icon('door')}<span data-i18n="ui.leave"></span>`;
leaveBtn.addEventListener('click', () => { session?.leave(); location.href = location.pathname + location.search; });
const paintLang = () => { langBtn.textContent = getLang() === 'fr' ? 'EN' : 'FR'; langBtn.title = t('ui.lang'); };
paintSound(); paintLang();
onLang(() => { paintLang(); rerenderChat(); if (screen === 'lobby') { renderPlayers(); renderSettings(); renderTuto(); } if (screen === 'game') updateGame(true); });

let session = null, screen = '', editor = null, tutoEditor = null;

/* =================================================================== */
/*  ACCUEIL                                                             */
/* =================================================================== */
function renderHome(error = '') {
  screen = 'home';
  leaveBtn.hidden = true;
  const code = roomFromHash();
  app.innerHTML = `
  <section class="home">
    <div class="hero">
      <h1 class="logo" aria-label="The Master of the Shapes"><span>THE MASTER</span><span>OF THE SHAPES</span></h1>
      <p class="tag" data-i18n="app.tag"></p>
    </div>
    <div class="home-grid">
      <div class="card c-orange you">
        <h2 class="h" data-i18n="home.you"></h2>
        <div class="av-edit">
          <div class="av-big"><canvas></canvas>
            <button type="button" class="icon-btn dice" data-i18n-title="home.random">${icon('dice')}</button>
          </div>
          <div class="av-rows">
            ${['color', 'eyes', 'mouth', 'hat'].map((k) => `
              <div class="av-row" data-part="${k}">
                <button type="button" class="arrow" data-dir="-1" data-i18n-title="av.prev">${icon('arrowL')}</button>
                <span data-i18n="av.${k}"></span>
                <button type="button" class="arrow" data-dir="1" data-i18n-title="av.next">${icon('arrowR')}</button>
              </div>`).join('')}
          </div>
        </div>
        <input class="name-in" maxlength="16" autocomplete="nickname" data-i18n-ph="home.name" value="${esc(profile.name)}">
        ${error ? `<p class="err">${esc(error)}</p>` : ''}
        ${code ? `
          <p class="invited"><span data-i18n="home.invited"></span> <b>${esc(code)}</b></p>
          <button type="button" class="btn big red" data-go="join">${icon('arrowR')}<span data-i18n="home.join"></span></button>
          <button type="button" class="link-btn" data-go="create" data-i18n="home.other"></button>` : `
          <button type="button" class="btn big red" data-go="create">${icon('plus')}<span data-i18n="home.create"></span></button>`}
      </div>
      <div class="card c-violet how">
        <h2 class="h" data-i18n="home.how"></h2>
        <ol>
          <li><b>1</b><span data-i18n="home.how1"></span></li>
          <li><b>2</b><span data-i18n="home.how2"></span></li>
          <li><b>3</b><span data-i18n="home.how3"></span></li>
        </ol>
        <div class="how-demo"></div>
      </div>
    </div>
  </section>`;
  applyI18n(app);
  const cv = app.querySelector('.av-big canvas');
  const redraw = () => drawAvatar(cv, profile.avatar);
  redraw();
  app.querySelectorAll('.av-row').forEach((row) => row.addEventListener('click', (e) => {
    const b = e.target.closest('[data-dir]');
    if (!b) return;
    const k = row.dataset.part, n = PARTS[k];
    profile.avatar[k] = (profile.avatar[k] + Number(b.dataset.dir) + n) % n;
    saveProfile(); redraw(); sfx.click();
  }));
  app.querySelector('.dice').addEventListener('click', () => { profile.avatar = randomAvatar(); saveProfile(); redraw(); sfx.click(); });
  const nameIn = app.querySelector('.name-in');
  nameIn.addEventListener('input', () => { profile.name = nameIn.value.trim(); saveProfile(); nameIn.classList.remove('shake'); });
  app.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
    if (!profile.name) { nameIn.classList.remove('shake'); void nameIn.offsetWidth; nameIn.classList.add('shake'); nameIn.placeholder = t('home.nameNeeded'); nameIn.focus(); return; }
    sfx.click();
    if (b.dataset.go === 'create') { const c = newCode(); history.replaceState(null, '', `#r=${c}`); enterRoom(c, true); } else enterRoom(code, false);
  }));
  // Petite démo animée de l'éditeur sur l'accueil
  import('./engine/editor.js').then(({ createEditor }) => {
    if (screen !== 'home') return;
    const demo = createEditor(app.querySelector('.how-demo'), { interactive: false, float: true });
    demo.el.classList.add('demo');
    homeDemo = demo;
  });
}
let homeDemo = null;

/* =================================================================== */
/*  CONNEXION                                                           */
/* =================================================================== */
async function enterRoom(code, host) {
  homeDemo?.dispose(); homeDemo = null;
  screen = 'connecting';
  app.innerHTML = `<section class="center"><div class="card c-violet loading"><div class="spinner"></div><p data-i18n="home.connecting"></p><code>${esc(code)}</code></div></section>`;
  applyI18n(app);
  let net;
  try { net = await connect(code); } catch (e) { console.error(e); renderHome(t('err.noRoom')); return; }
  session = createSession(net, { name: profile.name, avatar: profile.avatar }, {
    host,
    ui: {
      onState, onChat, onError,
      onChoices: () => screen === 'game' && updateGame(),
      onWord: () => screen === 'game' && updateGame(),
      onOps: (ops) => editor?.apply(ops),
      onLog: (ops) => editor?.load(ops),
      getLog: () => editor?.getLog() || [],
    },
  });
  window.__fm = session; // pratique pour les tests
}

function onError(code) {
  if (screen === 'error') return;
  screen = 'error';
  session?.leave(); session = null;
  app.innerHTML = `<section class="center"><div class="card c-red loading">
    <p class="err-big">${t(code === 'full' ? 'err.full' : 'err.noRoom')}</p>
    <div class="row"><button type="button" class="btn" data-retry>${t('err.retry')}</button>
    <button type="button" class="btn red" data-own>${t('home.other')}</button></div></div></section>`;
  app.querySelector('[data-retry]').addEventListener('click', () => location.reload());
  app.querySelector('[data-own]').addEventListener('click', () => { history.replaceState(null, '', location.pathname + location.search); renderHome(); });
}

let prevPhase = null;
function onState(s, prev) {
  if (s.phase === 'lobby') { if (screen !== 'lobby') renderLobby(); else updateLobby(); }
  else { if (screen !== 'game') renderGame(); updateGame(false, prev); }
  if (prev && s.players.length > prev.players.length) sfx.join();
  prevPhase = s.phase;
}

/* =================================================================== */
/*  SALON                                                               */
/* =================================================================== */
let lobbyTab = null;
function renderLobby() {
  teardownGame();
  screen = 'lobby';
  leaveBtn.hidden = false;
  const code = roomFromHash();
  if (!lobbyTab) lobbyTab = session.isHost ? 'settings' : 'tuto';
  app.innerHTML = `
  <section class="lobby">
    <aside class="card c-orange players-card">
      <h2 class="h"><span data-i18n="lobby.players"></span> <span class="count"></span></h2>
      <ul class="plist"></ul>
      <div class="invite">
        <span class="lbl" data-i18n="lobby.room"></span> <code>${esc(code)}</code>
        <button type="button" class="btn small yellow" data-copy>${icon('link')}<span data-i18n="lobby.invite"></span></button>
      </div>
    </aside>
    <div class="card c-violet main-card">
      <div class="tabs" role="tablist">
        <button type="button" role="tab" data-tab="settings" data-i18n="lobby.tab.settings"></button>
        <button type="button" role="tab" data-tab="tuto" data-i18n="lobby.tab.tuto"></button>
      </div>
      <div class="tab" data-pane="settings"></div>
      <div class="tab" data-pane="tuto">
        <div class="tuto">
          <div class="tuto-steps"><h3 class="h3" data-i18n="tuto.title"></h3><p class="lead" data-i18n="tuto.lead"></p><ol></ol>
            <button type="button" class="link-btn" data-tuto-reset data-i18n="tuto.reset"></button></div>
          <div class="tuto-ed"></div>
        </div>
      </div>
      <footer class="lobby-foot"></footer>
    </div>
  </section>`;
  applyI18n(app);
  app.querySelector('[data-copy]').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(inviteLink(code)); } catch { prompt('', inviteLink(code)); }
    b.querySelector('span').textContent = t('lobby.copied'); b.classList.add('done'); sfx.found();
    setTimeout(() => { b.querySelector('span').textContent = t('lobby.invite'); b.classList.remove('done'); }, 1800);
  });
  app.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { lobbyTab = b.dataset.tab; showTab(); sfx.click(); }));
  app.querySelector('[data-tuto-reset]').addEventListener('click', () => { tuto.done.clear(); tutoEditor?.reset(); renderTuto(); });
  renderSettings(true);
  showTab();
  updateLobby();
}
function showTab() {
  app.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === lobbyTab)));
  app.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== lobbyTab; });
  if (lobbyTab === 'tuto') ensureTuto();
}
function updateLobby() {
  renderPlayers();
  renderSettings();
  const s = session.state, foot = app.querySelector('.lobby-foot');
  const n = s.players.length;
  foot.innerHTML = session.isHost
    ? `<button type="button" class="btn big red" data-start ${n < 2 ? 'disabled' : ''}>${icon('arrowR')}<span>${t('lobby.start')}</span></button>${n < 2 ? `<p class="note">${t('lobby.need2')}</p>` : ''}`
    : `<p class="note wait"><span class="dots"></span>${t('lobby.wait')}</p>`;
  foot.querySelector('[data-start]')?.addEventListener('click', () => { sfx.click(); session.start(); });
}
function renderPlayers() {
  const s = session?.state;
  const ul = app.querySelector('.plist');
  if (!s || !ul) return;
  app.querySelector('.count').textContent = `${s.players.length}/${s.settings.max}`;
  ul.innerHTML = '';
  s.players.forEach((p) => {
    const li = document.createElement('li');
    li.className = p.id === session.me ? 'me' : '';
    li.append(avatarEl(p.avatar, 44));
    li.insertAdjacentHTML('beforeend', `<span class="pn">${esc(p.name)}${p.id === session.me ? ` <i>(${t('lobby.you')})</i>` : ''}</span>${p.id === s.hostId ? `<span class="badge" title="${t('lobby.host')}">${icon('crown')}</span>` : ''}`);
    ul.append(li);
  });
}

/* ---------- Paramètres ---------- */
function stepper(k, label, unit = '') {
  return `<div class="set-row"><span class="lbl" data-i18n="${label}"></span>
    <div class="stepper" data-k="${k}"><button type="button" data-d="-1" aria-label="-">−</button><output></output>${unit ? `<em>${unit}</em>` : ''}<button type="button" data-d="1" aria-label="+">+</button></div></div>`;
}
const STEP = { time: 15 };
let customTimer = null;
function renderSettings(first = false) {
  const pane = app.querySelector('[data-pane="settings"]');
  const s = session?.state;
  if (!pane || !s) return;
  if (first || !pane.firstChild) {
    pane.innerHTML = `
      <div class="settings">
        ${stepper('rounds', 'set.rounds')}
        <p class="help" data-i18n="set.rounds.help"></p>
        ${stepper('time', 'set.time', 's')}
        ${stepper('choices', 'set.choices')}
        ${stepper('hints', 'set.hints')}
        ${stepper('max', 'set.max')}
        <div class="set-row"><span class="lbl" data-i18n="set.lang"></span>
          <div class="seg" data-k="lang"><button type="button" data-v="fr">FR</button><button type="button" data-v="en">EN</button></div></div>
        <label class="set-custom"><span class="lbl" data-i18n="set.custom"></span>
          <textarea rows="3" data-i18n-ph="set.custom.ph"></textarea>
          <span class="custom-foot"><span class="ccount"></span>
          <span class="check"><input type="checkbox" id="c-only"><label for="c-only" data-i18n="set.customOnly"></label></span></span>
        </label>
        <p class="note host-note" data-i18n="lobby.hostOnly"></p>
      </div>`;
    applyI18n(pane);
    pane.addEventListener('click', (e) => {
      if (!session.isHost) return;
      const b = e.target.closest('[data-d]');
      if (b) {
        const k = b.closest('[data-k]').dataset.k;
        const v = session.state.settings[k] + Number(b.dataset.d) * (STEP[k] || 1);
        const [lo, hi] = LIMITS[k];
        session.setSettings({ [k]: Math.min(hi, Math.max(lo, v)) }); sfx.click();
      }
      const l = e.target.closest('[data-k="lang"] [data-v]');
      if (l) { session.setSettings({ lang: l.dataset.v }); sfx.click(); }
    });
    const ta = pane.querySelector('textarea');
    const sendCustom = () => { clearTimeout(customTimer); customTimer = null; session.setSettings({ custom: ta.value }); };
    ta.addEventListener('input', () => {
      pane.querySelector('.ccount').textContent = `${parseCustom(ta.value).length} ${t('set.count')}`;
      clearTimeout(customTimer);
      customTimer = setTimeout(sendCustom, 400);
    });
    ta.addEventListener('blur', () => { if (customTimer) sendCustom(); });
    pane.querySelector('#c-only').addEventListener('change', (e) => session.setSettings({ customOnly: e.target.checked }));
  }
  const st = s.settings, host = session.isHost;
  pane.classList.toggle('ro', !host);
  pane.querySelectorAll('.stepper').forEach((el) => {
    el.querySelector('output').textContent = st[el.dataset.k];
    el.querySelectorAll('button').forEach((b) => { b.disabled = !host; });
  });
  pane.querySelectorAll('[data-k="lang"] [data-v]').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.v === st.lang)); b.disabled = !host; });
  const ta = pane.querySelector('textarea');
  if (document.activeElement !== ta && !customTimer) ta.value = st.custom;
  ta.readOnly = !host;
  pane.querySelector('.ccount').textContent = `${parseCustom(ta.value).length} ${t('set.count')}`;
  const co = pane.querySelector('#c-only'); co.checked = st.customOnly; co.disabled = !host;
  pane.querySelector('.host-note').hidden = host;
}

/* ---------- Tutoriel interactif ---------- */
const TUTO = [
  ['rotate', (o) => o.o === 'view'],
  ['round', (o) => o.o === 'set' && 'round' in o.props],
  ['size', (o) => o.o === 'set' && 'size' in o.props],
  ['color', (o) => o.o === 'set' && 'color' in o.props],
  ['paint', (o) => o.o === 'dabs'],
  ['add', (o) => o.o === 'add'],
  ['cut', (o) => o.o === 'cut'],
  ['type', (o) => o.o === 'set' && o.id === 'b' && 'type' in o.props],
];
const tuto = { done: new Set() };
async function ensureTuto() {
  renderTuto();
  if (tutoEditor) return;
  const { createEditor } = await import('./engine/editor.js');
  const box = app.querySelector('.tuto-ed');
  if (!box || tutoEditor || screen !== 'lobby') return;
  tutoEditor = createEditor(box, {
    onLocalOp: (op) => {
      const hit = TUTO.find(([k, f]) => !tuto.done.has(k) && f(op));
      if (!hit) return;
      tuto.done.add(hit[0]);
      sfx.found();
      renderTuto();
    },
  });
}
function renderTuto() {
  const ol = app.querySelector('.tuto-steps ol');
  if (!ol) return;
  ol.innerHTML = TUTO.map(([k], i) => `<li class="${tuto.done.has(k) ? 'ok' : ''}"><b>${tuto.done.has(k) ? icon('check') : i + 1}</b><span>${t('tuto.s' + (i + 1))}</span></li>`).join('')
    + (tuto.done.size === TUTO.length ? `<li class="win">${t('tuto.done')}</li>` : '');
}

/* =================================================================== */
/*  PARTIE                                                              */
/* =================================================================== */
const chatLog = [];
function teardownGame() {
  editor?.dispose(); editor = null;
}
async function renderGame() {
  tutoEditor?.dispose(); tutoEditor = null;
  screen = 'game';
  leaveBtn.hidden = false;
  app.innerHTML = `
  <section class="game">
    <div class="topbar card c-orange">
      <div class="timer"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15"></circle><circle class="arc" cx="18" cy="18" r="15"></circle></svg><span class="tnum"></span></div>
      <div class="word"></div>
      <div class="round"></div>
    </div>
    <aside class="card c-violet glist"><ul></ul></aside>
    <div class="board">
      <div class="board-ed"></div>
      <div class="overlay" hidden></div>
      <div class="banner" hidden></div>
    </div>
    <aside class="card c-red chat">
      <h3 class="h3" data-i18n="g.chat"></h3>
      <ul class="log" aria-live="polite"></ul>
      <form class="say"><input maxlength="100" autocomplete="off" data-i18n-ph="g.guessPh"><button type="submit" class="btn small yellow">${icon('arrowR')}</button></form>
    </aside>
  </section>`;
  applyI18n(app);
  rerenderChat();
  app.querySelector('.say').addEventListener('submit', (e) => {
    e.preventDefault();
    const i = e.target.querySelector('input');
    if (i.value.trim()) session.guess(i.value.trim());
    i.value = '';
  });
  const { createEditor } = await import('./engine/editor.js');
  if (screen !== 'game') return;
  editor = createEditor(app.querySelector('.board-ed'), { interactive: false, onOps: (ops) => session.sendOps(ops) });
  turnShown = null;
  updateGame(true);
  requestAnimationFrame(loop);
}

let turnShown = null, lastSec = null, countShown = null;
function updateGame(force = false, prev = null) {
  const s = session?.state;
  if (!s || screen !== 'game') return;
  const me = session.me, drawer = s.players.find((p) => p.id === s.drawerId);
  const amDrawer = s.drawerId === me;

  // Nouveau tour : on repart d'une forme vierge
  if (editor && s.turnId !== turnShown) {
    turnShown = s.turnId;
    editor.reset();
    if (s.phase === 'choose' || s.phase === 'draw') sfx.turn();
  }
  editor?.setInteractive(amDrawer && s.phase === 'draw');
  if (!(amDrawer && s.phase === 'draw')) editor?.flush();

  // Joueurs
  const ul = app.querySelector('.glist ul');
  ul.innerHTML = '';
  [...s.players].sort((a, b) => b.score - a.score).forEach((p, i) => {
    const li = document.createElement('li');
    li.className = `${p.guessed ? 'guessed' : ''} ${p.id === s.drawerId ? 'drawer' : ''} ${p.id === me ? 'me' : ''}`;
    li.innerHTML = `<span class="rank">#${i + 1}</span>`;
    li.append(avatarEl(p.avatar, 40));
    li.insertAdjacentHTML('beforeend', `<span class="pinfo"><span class="pn">${esc(p.name)}</span><span class="ps">${p.score} ${t('g.pts')}</span></span>
      <span class="state">${p.id === s.drawerId ? icon('pencil') : p.guessed ? icon('check') : ''}${p.id === s.hostId ? icon('crown') : ''}</span>`);
    ul.append(li);
  });

  // Barre du haut
  app.querySelector('.round').textContent = s.round ? `${t('g.round')} ${Math.min(s.round, s.settings.rounds)}/${s.settings.rounds}` : '';
  const word = app.querySelector('.word');
  if (s.phase === 'draw' && amDrawer && session.word) word.innerHTML = `<span class="lbl">${t('g.yourWord')}</span><b class="secret">${esc(session.word)}</b>`;
  else if ((s.phase === 'draw' || s.phase === 'reveal') && s.mask) {
    const shown = s.phase === 'reveal' && s.reveal?.word ? [...s.reveal.word] : s.mask;
    const n = s.mask.filter((c) => c === '_' || /[\p{L}\p{N}]/u.test(c)).length;
    word.innerHTML = `<span class="mask">${shown.map((c) => (c === ' ' ? '<i class="sp"></i>' : `<i class="${c === '_' ? '' : 'on'}">${c === '_' ? '' : esc(c)}</i>`)).join('')}</span><span class="lbl">${n} ${t('g.letters')}</span>`;
  } else word.innerHTML = '';

  // Placeholder du chat
  const inp = app.querySelector('.say input');
  inp.placeholder = t(amDrawer || s.players.find((p) => p.id === me)?.guessed ? 'g.guessPhDrawer' : 'g.guessPh');

  // Bandeau et fenêtres
  const banner = app.querySelector('.banner');
  banner.hidden = !(s.phase === 'draw' && !amDrawer && drawer);
  if (!banner.hidden) { banner.innerHTML = ''; banner.append(avatarEl(drawer.avatar, 28)); banner.insertAdjacentHTML('beforeend', `<span><b>${esc(drawer.name)}</b> ${t('g.sculpts')}</span>`); }

  const ov = app.querySelector('.overlay');
  // Une fenêtre n'est reconstruite que si son contenu change : l'hôte renvoie l'état toutes les
  // 2 s, et reconstruire à chaque fois relançait l'animation (la page semblait se recharger).
  const show = (cls, html, key) => {
    if (!force && key && ov.dataset.key === key && !ov.hidden) return false;
    ov.dataset.key = key || '';
    ov.hidden = false; ov.className = `overlay ${cls}`; ov.innerHTML = html;
    return true;
  };
  if (s.phase === 'countdown') {
    if (show('count', '<div class="count-num"></div>', `count-${s.turnId}`)) countShown = null;
  } else countShown = null;
  if (s.phase === 'choose') {
    if (amDrawer) {
      const ch = session.choices || [];
      if (show('choose', `<div class="card c-yellow pop"><h2 class="h">${t('g.choose')}</h2><div class="choices">${ch.map((w, i) => `<button type="button" class="btn big ${['red', 'orange', 'violet', 'red', 'orange'][i]}" data-pick="${i}">${esc(w)}</button>`).join('')}</div></div>`, `choose-${s.turnId}-${ch.join('|')}`)) {
        ov.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => { sfx.click(); session.pick(Number(b.dataset.pick)); }));
      }
    } else if (drawer) {
      if (show('choose', `<div class="card c-yellow pop waiting"><div class="av-slot"></div><p><b>${esc(drawer.name)}</b> ${t('g.choosing')}</p></div>`, `wait-${s.turnId}-${drawer.id}`)) {
        ov.querySelector('.av-slot').append(avatarEl(drawer.avatar, 96));
      }
    }
  } else if (s.phase === 'reveal' && s.reveal) {
    const r = s.reveal;
    const gains = s.players.filter((p) => r.gains[p.id] > 0).sort((a, b) => r.gains[b.id] - r.gains[a.id]);
    if (prev?.phase !== 'reveal' || force) {
      show('reveal', `<div class="card c-yellow pop small">
        <p class="reason">${t(r.reason)}</p>
        ${r.word ? `<p class="was">${t('g.wordWas')} <b>${esc(r.word)}</b></p>` : ''}
        <ul class="gains">${gains.length ? gains.map((p) => `<li><span>${esc(p.name)}</span><b>+${r.gains[p.id]}</b></li>`).join('') : `<li class="none">${t('g.nobody')}</li>`}</ul></div>`);
      if (prev?.phase !== 'reveal') sfx.end();
    }
  } else if (s.phase === 'podium') {
    if (prev?.phase !== 'podium' || force) {
      const top = [...s.players].sort((a, b) => b.score - a.score);
      show('podium', `<div class="card c-violet pop">
        <h2 class="h">${t('g.podium')}</h2>
        <div class="stand">${[1, 0, 2].map((i) => (top[i] ? `<div class="step s${i + 1}"><div class="av-slot" data-i="${i}"></div><span class="pn">${esc(top[i].name)}</span><span class="ps">${top[i].score} ${t('g.pts')}</span><div class="block">${i + 1}</div></div>` : '')).join('')}</div>
        ${top[0] ? `<p class="winner"><b>${esc(top[0].name)}</b> ${t('g.winner')}</p>` : ''}
        ${session.isHost ? `<button type="button" class="btn big red" data-again>${t('g.again')}</button>` : `<p class="note">${t('g.waitHost')}</p>`}</div>`);
      ov.querySelectorAll('.av-slot[data-i]').forEach((sl) => sl.append(avatarEl(top[Number(sl.dataset.i)].avatar, sl.dataset.i === '0' ? 84 : 64)));
      ov.querySelector('[data-again]')?.addEventListener('click', () => session.again());
      if (prev?.phase !== 'podium') sfx.win();
    }
  } else if (s.phase === 'draw') { ov.hidden = true; ov.dataset.key = ''; }
}

// Chrono et compte à rebours (animés localement à partir du temps restant envoyé par l'hôte)
function loop() {
  if (screen !== 'game') return;
  requestAnimationFrame(loop);
  const s = session?.state;
  if (!s) return;
  const rem = Math.max(0, s.remaining - (performance.now() - s.at));
  const sec = Math.ceil(rem / 1000);
  const timed = ['choose', 'draw', 'reveal', 'countdown'].includes(s.phase);
  const tn = app.querySelector('.tnum');
  if (tn) {
    tn.textContent = timed && s.phase !== 'countdown' ? sec : '';
    const arc = app.querySelector('.timer .arc');
    const f = s.duration ? rem / s.duration : 0;
    arc.style.strokeDashoffset = String(94.25 * (1 - f));
    app.querySelector('.timer').classList.toggle('hurry', s.phase === 'draw' && sec <= 10);
  }
  if (s.phase === 'draw' && sec <= 10 && sec !== lastSec && sec > 0) sfx.tick();
  lastSec = sec;
  if (s.phase === 'countdown') {
    const n = Math.ceil((rem - 800) / 1000);
    const label = n >= 1 ? String(Math.min(3, n)) : t('g.go');
    if (label !== countShown) {
      countShown = label;
      const el = app.querySelector('.count-num');
      if (el) { el.textContent = label; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
      if (n >= 1) sfx.count(); else sfx.go();
    }
  }
}

/* ---------- Discussion ---------- */
function onChat(m) {
  chatLog.push(m);
  if (chatLog.length > 150) chatLog.shift();
  appendChat(m);
  if (m.key === 'g.youFound' || (m.good && m.key === 'g.found')) sfx.found();
  else if (m.kind === 'close') sfx.close();
  else if (m.kind === 'msg') sfx.msg();
}
function chatHTML(m) {
  if (m.kind === 'sys') return `<li class="sys ${m.good ? 'good' : ''}">${m.name ? `<b>${esc(m.name)}</b> ` : ''}${t(m.key)}</li>`;
  if (m.kind === 'close') return `<li class="close">« ${esc(m.text)} » : ${t('g.close')}</li>`;
  return `<li class="${m.kind === 'found-msg' ? 'fmsg' : ''}"><b>${esc(m.name)}</b> ${esc(m.text)}</li>`;
}
function appendChat(m) {
  const ul = app.querySelector('.chat .log');
  if (!ul) return;
  ul.insertAdjacentHTML('beforeend', chatHTML(m));
  ul.scrollTop = ul.scrollHeight;
}
function rerenderChat() {
  const ul = app.querySelector('.chat .log');
  if (!ul) return;
  ul.innerHTML = chatLog.map(chatHTML).join('');
  ul.scrollTop = ul.scrollHeight;
}

/* ---------- Démarrage ---------- */
renderHome();
addEventListener('hashchange', () => { if (screen === 'home') renderHome(); });
