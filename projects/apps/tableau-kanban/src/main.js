import '@fontsource-variable/inter';
import '@fontsource-variable/bricolage-grotesque';
import './style.css';
import { T, THEMES, COLORS, EMOJIS, AVATARS, TEMPLATES, DEFAULT_LABELS, WELCOME, guessEmoji } from './i18n.js';
import { openBoard, listBoards, forgetBoard, loadBoardData, uid, between } from './store.js';
import { confetti } from './confetti.js';
import { ic } from './icons.js';

const app = document.getElementById('app');
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const col = (name) => COLORS[name] || COLORS.slate;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Profil (sur cet appareil) ----------
const PROFILE = 'kanban-me';
const me = (() => {
  let p; try { p = JSON.parse(localStorage.getItem(PROFILE)); } catch {}
  const lang = (localStorage.getItem('lang') || navigator.language || 'fr').startsWith('fr') ? 'fr' : 'en'; // langue du portfolio, sinon du navigateur
  p ||= {};
  p.id ||= uid(); p.lang ||= lang; p.emoji ||= pick(AVATARS); p.color ||= pick(['orange', 'violet', 'teal', 'pink', 'blue', 'green']);
  p.name ||= p.lang === 'fr' ? 'Invité' : 'Guest'; p.theme ||= 'auto';
  return p;
})();
const saveMe = () => localStorage.setItem(PROFILE, JSON.stringify(me));
saveMe();
const t = (k, v = {}) => String(T[me.lang][k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
const T_ = () => T[me.lang];
const publicMe = () => ({ id: me.id, name: me.name, emoji: me.emoji, color: me.color });

function applyTheme() {
  const dark = me.theme === 'dark' || (me.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.lang = me.lang;
}
applyTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
const isDark = () => document.documentElement.classList.contains('dark');

// ---------- Petits composants ----------
let toastT = 0;
function toast(msg, undo) {
  let el = $('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.innerHTML = `<span>${esc(msg)}</span>${undo ? `<button type="button">${t('undo')}</button>` : ''}`;
  if (undo) el.querySelector('button').onclick = () => { undo(); el.classList.remove('on'); };
  requestAnimationFrame(() => el.classList.add('on'));
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 5000);
}

// Popover ancré à un bouton ; se ferme au clic extérieur ou avec Échap
let pop = null;
function closePop() { if (!pop) return; pop.el.remove(); pop.anchor?.setAttribute('aria-expanded', 'false'); const a = pop.anchor; pop = null; a?.focus?.({ preventScroll: true }); }
function popover(anchor, html, bind, cls = '') {
  const same = pop?.anchor === anchor; closePop(); if (same) return null;
  const el = document.createElement('div');
  el.className = 'pop ' + cls; el.innerHTML = html; el.setAttribute('role', 'dialog');
  (anchor.closest('dialog') || document.body).append(el);
  const r = anchor.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
  let x = Math.min(Math.max(8, r.left), innerWidth - w - 8), y = r.bottom + 6;
  if (y + h > innerHeight - 8) y = Math.max(8, r.top - h - 6);
  el.style.left = x + 'px'; el.style.top = y + 'px';
  pop = { el, anchor }; anchor.setAttribute('aria-expanded', 'true');
  bind?.(el);
  (el.querySelector('[autofocus]') || el.querySelector('button, input, select'))?.focus({ preventScroll: true });
  return el;
}
document.addEventListener('pointerdown', (e) => { if (pop && !pop.el.contains(e.target) && !pop.anchor.contains(e.target)) closePop(); }, true);

function emojiPicker(anchor, current, onPick, list = EMOJIS) {
  popover(anchor, `<div class="emojis">${list.map((e) => `<button type="button" class="${e === current ? 'on' : ''}" aria-label="${e}">${e}</button>`).join('')}</div>`, (el) => {
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; onPick(b.textContent); closePop(); });
  }, 'emoji-pop');
}
const swatches = (cur, name = 'color') => `<div class="swatches" role="radiogroup" aria-label="${t('color')}">${Object.entries(COLORS).map(([k, v]) => `<button type="button" role="radio" aria-checked="${k === cur}" data-${name}="${k}" style="--s:${v}" aria-label="${k}"></button>`).join('')}</div>`;
const face = (m, extra = '') => `<span class="face ${extra}" style="--f:${col(m.color)}" title="${esc(m.name)}">${esc(m.emoji)}</span>`;

function dlg(cls, html) {
  const d = document.createElement('dialog'); d.className = cls; d.innerHTML = html;
  document.body.append(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.addEventListener('cancel', (e) => { if (pop) { e.preventDefault(); closePop(); } });
  d.showModal();
  return d;
}

// ---------- Création de tableaux ----------
function seed(st, tpl, { name, emoji, theme }) {
  const list = [['meta', { name, emoji, theme, created: Date.now() }]];
  const labelIds = DEFAULT_LABELS[me.lang].map(([n, c], i) => { const id = uid(); list.push(['labels', { id, name: n, color: c, order: i }]); return id; });
  const colIds = tpl.cols.map(([e, n, c, done, wip], i) => { const id = uid(); list.push(['cols', { id, emoji: e, name: n, color: c, done: !!done, wip: wip || 0, order: (i + 1) * 1000 }]); return id; });
  tpl.cards.forEach(([ci, e, title, color, x = {}], i) => list.push(['cards', {
    id: uid(), col: colIds[ci], order: (i + 1) * 1000, emoji: e, title, color, desc: x.desc || '', prio: x.prio || 0,
    labels: (x.labels || []).map((k) => labelIds[k]), due: '', people: [], created: Date.now(),
    checklist: (x.checklist || []).map(([text, done]) => ({ id: uid(), text, done })),
  }]));
  list.push(['members', publicMe()]);
  st.putMany(list, 'seed');
}
function makeBoard(tpl, opts) {
  const id = uid() + uid();
  const st = openBoard(id, me, { online: false });
  seed(st, tpl, opts); st.close();
  return id;
}
if (!listBoards().length && !localStorage.getItem('kanban-welcomed')) {
  localStorage.setItem('kanban-welcomed', '1');
  const w = WELCOME[me.lang];
  makeBoard(w, { name: w.name, emoji: w.emoji, theme: 'mango' });
}

// ---------- Navigation ----------
let st = null, unsub = null;
function route() {
  closePop();
  const m = location.hash.match(/b=([\w-]{6,})/);
  if (st && (!m || m[1] !== st.data.id)) { unsub?.(); st.close(); st = null; }
  if (m) showBoard(m[1]); else showHome();
}
addEventListener('hashchange', route);
addEventListener('pagehide', () => st?.flush());

const themeBtns = () => `
  <button type="button" class="icon-btn" data-act="lang" aria-label="${t('lang')}" title="${t('lang')}">${ic('globe')}<b class="mini">${me.lang === 'fr' ? 'EN' : 'FR'}</b></button>
  <button type="button" class="icon-btn" data-act="theme" aria-label="${isDark() ? t('light') : t('dark')}" title="${isDark() ? t('light') : t('dark')}">${ic(isDark() ? 'sun' : 'moon')}</button>`;
function bindThemeBtns(root, redraw) {
  root.querySelector('[data-act=lang]').onclick = () => { me.lang = me.lang === 'fr' ? 'en' : 'fr'; saveMe(); applyTheme(); redraw(); };
  root.querySelector('[data-act=theme]').onclick = () => { me.theme = isDark() ? 'light' : 'dark'; saveMe(); applyTheme(); redraw(); };
}

// ---------- Accueil ----------
function showHome() {
  document.title = 'Kanban';
  document.body.style.removeProperty('--a'); document.body.style.removeProperty('--b');
  const boards = listBoards();
  app.className = 'home';
  app.innerHTML = `
    <header class="top">
      <div class="brand"><span class="logo" aria-hidden="true"><i></i><i></i><i></i></span>${t('app')}</div>
      <div class="spacer"></div>${themeBtns()}
    </header>
    <section class="hero">
      <h1>${t('myBoards')}</h1>
      <p>${t('tagline')}</p>
    </section>
    <div class="tiles">
      <button type="button" class="tile new" data-act="new"><span class="plus">${ic('plus', 26)}</span><b>${t('newBoard')}</b></button>
      ${boards.map((b) => {
        const [a, c] = THEMES[b.theme] || THEMES.mango, pct = b.cards ? Math.round((b.done / b.cards) * 100) : 0;
        return `<div class="tile" style="--a:${a};--b:${c}">
          <a href="#b=${b.id}" class="tile-link"><span class="tile-emoji">${esc(b.emoji || '🗂️')}</span><b>${esc(b.name)}</b>
            <span class="tile-meta"><span class="bar"><i style="width:${pct}%"></i></span>${b.cards ? t('cardsDone', { d: b.done, n: b.cards }) : t('cardsN', { n: 0 })}</span></a>
          <button type="button" class="tile-del" data-del="${b.id}" aria-label="${t('delBoard')}" title="${t('delBoard')}">${ic('trash', 16)}</button>
        </div>`;
      }).join('')}
    </div>
    <form class="join" novalidate>
      <label for="join">${ic('link', 16)} ${t('join')}</label>
      <div class="join-row"><input id="join" placeholder="${t('joinPh')}" autocomplete="off"><button class="btn">${t('go')}</button>
      <label class="btn ghost file">${ic('upload', 16)} ${t('importJ')}<input type="file" accept="application/json,.json" hidden></label></div>
      <p class="err" hidden></p>
    </form>`;
  bindThemeBtns(app, showHome);
  $('[data-act=new]', app).onclick = newBoardDialog;
  $$('[data-del]', app).forEach((b) => b.onclick = () => {
    if (b.dataset.sure) { forgetBoard(b.dataset.del); showHome(); return; }
    b.dataset.sure = '1'; b.classList.add('sure'); b.title = t('delSure'); b.setAttribute('aria-label', t('delSure'));
    toast(t('delSure'));
    setTimeout(() => { delete b.dataset.sure; b.classList.remove('sure'); }, 3000);
  });
  const form = $('.join', app);
  form.onsubmit = (e) => {
    e.preventDefault();
    const m = form.join.value.match(/b=([\w-]{6,})/) || form.join.value.trim().match(/^([\w-]{12,})$/);
    if (!m) { const er = $('.err', form); er.textContent = t('joinBad'); er.hidden = false; return; }
    location.hash = '#b=' + m[1];
  };
  $('input[type=file]', form).onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data?.meta || !data.cols) throw 0;
      const id = uid() + uid();
      const s = openBoard(id, me, { online: false }); s.replaceAll(data); s.close();
      toast(t('imported')); location.hash = '#b=' + id;
    } catch { const er = $('.err', form); er.textContent = t('importBad'); er.hidden = false; }
  };
}

function newBoardDialog() {
  const tpls = TEMPLATES[me.lang];
  const f = { tpl: 'simple', theme: pick(Object.keys(THEMES)), emoji: tpls.simple.emoji, name: '' };
  const d = dlg('modal new-board', '');
  const draw = () => {
    const [a, b] = THEMES[f.theme];
    d.style.setProperty('--a', a); d.style.setProperty('--b', b);
    d.innerHTML = `<form method="dialog" class="nb">
      <div class="nb-banner"><button type="button" class="nb-emoji" aria-label="${t('emoji')}">${f.emoji}</button>
        <input name="name" placeholder="${esc(tpls[f.tpl].name)}" value="${esc(f.name)}" aria-label="${t('boardName')}" maxlength="40" autocomplete="off"></div>
      <h3>${t('template')}</h3>
      <div class="tpls" role="radiogroup" aria-label="${t('template')}">${Object.entries(tpls).map(([k, v]) => `
        <button type="button" role="radio" aria-checked="${k === f.tpl}" data-tpl="${k}"><span>${v.emoji}</span><b>${esc(v.name)}</b><small>${esc(v.desc)}</small>
        <i class="mini-cols">${v.cols.map((c) => `<em style="--c:${col(c[2])}"></em>`).join('')}</i></button>`).join('')}</div>
      <h3>${t('theme')}</h3>
      <div class="themes" role="radiogroup" aria-label="${t('theme')}">${Object.entries(THEMES).map(([k, [x, y]]) => `<button type="button" role="radio" aria-checked="${k === f.theme}" data-theme="${k}" style="--a:${x};--b:${y}" aria-label="${k}"></button>`).join('')}</div>
      <div class="row-end"><button type="button" class="btn ghost" data-close>${t('close')}</button><button class="btn primary" value="ok">${t('create')}</button></div>
    </form>`;
    const form = $('form', d);
    form.name.oninput = () => { f.name = form.name.value; };
    $$('[data-tpl]', d).forEach((b) => b.onclick = () => { if (f.emoji === tpls[f.tpl].emoji) f.emoji = tpls[b.dataset.tpl].emoji; f.tpl = b.dataset.tpl; draw(); $(`[data-tpl=${f.tpl}]`, d).focus(); });
    $$('[data-theme]', d).forEach((b) => b.onclick = () => { f.theme = b.dataset.theme; draw(); $(`[data-theme=${f.theme}]`, d).focus(); });
    $('.nb-emoji', d).onclick = (e) => emojiPicker(e.currentTarget, f.emoji, (x) => { f.emoji = x; draw(); });
    $('[data-close]', d).onclick = () => d.close();
    form.onsubmit = (e) => {
      e.preventDefault();
      const tpl = tpls[f.tpl];
      const id = makeBoard(tpl, { name: f.name.trim() || tpl.name, emoji: f.emoji, theme: f.theme });
      d.close(); location.hash = '#b=' + id;
    };
  };
  draw();
  $('input[name=name]', d).focus();
}

// ---------- Tableau ----------
const UI = { q: '', mine: false, late: false, high: false, label: null, adding: null, selected: null, openCard: null };
const todayIso = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
function dueInfo(due, done) {
  if (!due) return null;
  const diff = Math.round((new Date(due + 'T00:00') - new Date(todayIso() + 'T00:00')) / 864e5);
  const label = diff === 0 ? t('today') : diff === 1 ? t('tomorrow') : diff === -1 ? t('yesterday')
    : new Date(due + 'T00:00').toLocaleDateString(me.lang, { day: 'numeric', month: 'short' });
  return { label, cls: done ? 'ok' : diff < 0 ? 'late' : diff <= 1 ? 'soon' : '' };
}
const doneCols = () => new Set(st.cols().filter((c) => c.done).map((c) => c.id));
function matches(c, done) {
  if (UI.q) { const q = UI.q.toLowerCase(); if (!(`${c.title} ${c.desc} ${c.emoji}`.toLowerCase().includes(q) || c.labels?.some((l) => st.data.labels[l]?.name.toLowerCase().includes(q)))) return false; }
  if (UI.mine && !c.people?.includes(me.id)) return false;
  if (UI.late && !(c.due && c.due < todayIso() && !done.has(c.col))) return false;
  if (UI.high && (c.prio || 0) < 3) return false;
  if (UI.label && !c.labels?.includes(UI.label)) return false;
  return true;
}
const filtering = () => UI.q || UI.mine || UI.late || UI.high || UI.label;

function showBoard(id) {
  if (!st) {
    st = openBoard(id, me);
    Object.assign(UI, { q: '', mine: false, late: false, high: false, label: null, adding: null, selected: null, openCard: null });
    unsub = st.on((why) => {
      if (why === 'online' || why === 'remote') ensureMember();
      if (drag) { drag.dirty = true; return; }
      if (why === 'peers') { drawPresence(); drawBoard(); return; }
      drawAll();
      if (UI.openCard && why === 'remote') cardRedraw?.();
    });
    ensureMember();
  }
  drawAll();
}
function ensureMember() {
  if (!st?.meta) return;
  const m = st.data.members[me.id], p = publicMe();
  if (!m || m.del || m.name !== p.name || m.emoji !== p.emoji || m.color !== p.color) st.put('members', p, 'members');
}

function drawAll() {
  if (!st) return;
  const meta = st.meta;
  if (!meta) {
    app.className = 'board-view waiting';
    app.innerHTML = `<header class="top"><a href="#" class="icon-btn" aria-label="${t('back')}">${ic('back')}</a><div class="spacer"></div></header>
      <div class="wait"><span class="spinner" aria-hidden="true"></span><p>${t('waiting')}</p></div>`;
    return;
  }
  document.title = `${meta.emoji || ''} ${meta.name} · Kanban`;
  const [a, b] = THEMES[meta.theme] || THEMES.mango;
  document.body.style.setProperty('--a', a); document.body.style.setProperty('--b', b);
  if (!app.classList.contains('board-view') || app.classList.contains('waiting')) {
    app.className = 'board-view';
    app.innerHTML = `
      <header class="top">
        <a href="#" class="icon-btn back" aria-label="${t('back')}" title="${t('back')}">${ic('back')}</a>
        <button type="button" class="b-emoji" aria-label="${t('emoji')}"></button>
        <input class="b-name" aria-label="${t('boardName')}" maxlength="40" autocomplete="off">
        <div class="prog" title="${t('progress')}"><span class="ring"></span><b></b></div>
        <div class="spacer"></div>
        <div class="presence"></div>
        <button type="button" class="btn share">${ic('share', 16)}<span>${t('share')}</span></button>
        <button type="button" class="icon-btn b-menu" aria-label="${t('menu')}" title="${t('menu')}" aria-haspopup="true">${ic('more')}</button>
      </header>
      <div class="tools"></div>
      <main class="board" id="board"></main>`;
    bindBoardChrome();
  }
  const name = $('.b-name');
  if (document.activeElement !== name) name.value = meta.name;
  $('.b-emoji').textContent = meta.emoji || '🗂️';
  drawProgress(); drawPresence(); drawTools(); drawBoard();
}

function drawProgress() {
  const { total, done } = st.counts();
  const pct = total ? Math.round((done / total) * 100) : 0;
  $('.prog .ring').style.setProperty('--p', pct);
  $('.prog b').textContent = `${done}/${total}`;
  $('.prog').setAttribute('aria-label', `${t('progress')} ${pct}%`);
}
function drawPresence() {
  const el = $('.presence'); if (!el) return;
  const others = st.peers().filter((p, i, arr) => p && p.id !== me.id && arr.findIndex((q) => q.id === p.id) === i);
  const live = st.online();
  el.innerHTML = `<span class="live ${live && others.length ? 'on' : ''}" title="${others.length ? t('online') : t('alone')}"><i></i>${others.length ? t('online') : ''}</span>
    <span class="faces">${others.slice(0, 4).map((p) => face(p)).join('')}${others.length > 4 ? `<span class="face more">+${others.length - 4}</span>` : ''}
    <button type="button" class="face me" style="--f:${col(me.color)}" title="${esc(me.name)} (${t('you')})" aria-label="${t('profile')}">${esc(me.emoji)}</button></span>`;
  $('.face.me', el).onclick = shareDialog;
}
function drawTools() {
  const el = $('.tools');
  const labels = st.labels();
  el.innerHTML = `
    <label class="search">${ic('search', 16)}<input type="search" placeholder="${t('search')}" value="${esc(UI.q)}" aria-label="${t('search')}"><kbd>/</kbd></label>
    <button type="button" class="chip" aria-pressed="${UI.mine}" data-f="mine">${esc(me.emoji)} ${t('mine')}</button>
    <button type="button" class="chip" aria-pressed="${UI.late}" data-f="late">⏰ ${t('late')}</button>
    <button type="button" class="chip" aria-pressed="${UI.high}" data-f="high">🔥 ${t('high')}</button>
    ${labels.map((l) => `<button type="button" class="chip lb" style="--l:${col(l.color)}" aria-pressed="${UI.label === l.id}" data-l="${l.id}">${esc(l.name)}</button>`).join('')}
    ${filtering() ? `<button type="button" class="chip clear" data-f="clear">${ic('x', 14)} ${t('clear')}</button>` : ''}`;
  const s = $('input', el);
  s.oninput = () => { UI.q = s.value.trim(); drawBoard(); const has = !!filtering(); if (has !== !!$('.chip.clear', el)) { drawTools(); const n = $('.search input'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); } };
  $$('[data-f]', el).forEach((b) => b.onclick = () => {
    const f = b.dataset.f;
    if (f === 'clear') Object.assign(UI, { q: '', mine: false, late: false, high: false, label: null }); else UI[f] = !UI[f];
    drawTools(); drawBoard(); $(`[data-f=${f}]`, el)?.focus();
  });
  $$('[data-l]', el).forEach((b) => b.onclick = () => { UI.label = UI.label === b.dataset.l ? null : b.dataset.l; drawTools(); drawBoard(); $(`[data-l="${b.dataset.l}"]`, el)?.focus(); });
}

function cardHtml(c, done, peersOn) {
  const doneHere = done.has(c.col);
  const di = dueInfo(c.due, doneHere);
  const cl = c.checklist || [], ok = cl.filter((x) => x.done).length;
  const people = (c.people || []).map((p) => st.data.members[p]).filter((m) => m && !m.del);
  const labels = (c.labels || []).map((l) => st.data.labels[l]).filter((l) => l && !l.del);
  const prio = c.prio || 0;
  const viewers = peersOn.filter((p) => p.focus === c.id);
  return `<article class="card ${doneHere ? 'is-done' : ''} ${matches(c, done) ? '' : 'hide'} ${UI.selected === c.id ? 'sel' : ''}" data-card="${c.id}" tabindex="0" style="--c:${col(c.color)}" aria-label="${esc(c.title)}">
    ${viewers.length ? `<span class="viewers">${viewers.map((p) => face(p, 'xs')).join('')}</span>` : ''}
    <div class="c-top"><span class="c-emoji">${esc(c.emoji || '✨')}</span><span class="c-title">${esc(c.title) || `<i>${t('untitled')}</i>`}</span></div>
    ${labels.length ? `<div class="c-labels">${labels.map((l) => `<span class="lb" style="--l:${col(l.color)}">${esc(l.name)}</span>`).join('')}</div>` : ''}
    ${prio || di || c.desc || cl.length || people.length ? `<div class="c-meta">
      ${prio ? `<span class="pr p${prio}" title="${t('prio')}">${ic('flag', 13)}${T_().prios[prio]}</span>` : ''}
      ${di ? `<span class="due ${di.cls}">${ic('cal', 13)}${esc(di.label)}</span>` : ''}
      ${cl.length ? `<span class="cl ${ok === cl.length ? 'full' : ''}">${ic('check', 13)}${ok}/${cl.length}</span>` : ''}
      ${c.desc ? `<span class="ds" title="${t('desc')}">${ic('text', 13)}</span>` : ''}
      ${people.length ? `<span class="faces sm">${people.slice(0, 3).map((m) => face(m, 'sm')).join('')}</span>` : ''}
    </div>` : ''}
  </article>`;
}

function drawBoard() {
  const board = $('#board'); if (!board || !st?.meta) return;
  const focusId = document.activeElement?.closest?.('.card')?.dataset.card;
  const scroll = { x: board.scrollLeft, ys: Object.fromEntries($$('.cards', board).map((c) => [c.dataset.col, c.scrollTop])) };
  const done = doneCols();
  const peersOn = st.peers();
  const cols = st.cols();
  board.innerHTML = cols.map((c) => {
    const cards = st.cards(c.id);
    const over = c.wip && cards.length > c.wip;
    return `<section class="col ${c.done ? 'done-col' : ''}" data-col="${c.id}" style="--c:${col(c.color)}" aria-label="${esc(c.name)}">
      <header class="col-h">
        <button type="button" class="col-emoji" aria-label="${t('emoji')}">${esc(c.emoji || '📌')}</button>
        <input class="col-name" value="${esc(c.name)}" aria-label="${t('colName')}" maxlength="30">
        <span class="count ${over ? 'over' : ''}" title="${over ? t('wipOver') : ''}">${cards.length}${c.wip ? `/${c.wip}` : ''}</span>
        <button type="button" class="icon-btn sm col-menu" aria-label="${t('menu')} : ${esc(c.name)}" aria-haspopup="true">${ic('more', 16)}</button>
      </header>
      <div class="cards" data-col="${c.id}">${cards.map((x) => cardHtml(x, done, peersOn)).join('')}</div>
      ${UI.adding === c.id
        ? `<form class="composer"><textarea rows="2" placeholder="${t('addCardPh')}" aria-label="${t('addCard')}"></textarea>
            <div class="row-end"><button type="button" class="icon-btn sm" data-cancel aria-label="${t('close')}">${ic('x', 16)}</button><button class="btn sm primary">${t('addCard')}</button></div></form>`
        : `<button type="button" class="add-card">${ic('plus', 16)} ${t('addCard')}</button>`}
    </section>`;
  }).join('') + `<button type="button" class="add-col">${ic('plus', 18)}<span>${t('addCol')}</span></button>`;
  board.scrollLeft = scroll.x;
  $$('.cards', board).forEach((c) => { c.scrollTop = scroll.ys[c.dataset.col] || 0; });
  bindColumns(board);
  const comp = $('.composer textarea', board);
  if (comp) { comp.value = composerDraft; comp.focus({ preventScroll: true }); }
  else if (focusId) $(`.card[data-card="${focusId}"]`, board)?.focus({ preventScroll: true });
  drawProgress();
}

let composerDraft = '';
const EMOJI_RE = /^\s*(\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic}|\p{Emoji_Modifier})*)\s*/u;
const CARD_COLORS = ['orange', 'amber', 'lime', 'teal', 'sky', 'blue', 'violet', 'pink', 'red', 'green'];
function addCard(colId, raw) {
  let title = raw.trim(); if (!title) return null;
  let emoji; const m = title.match(EMOJI_RE);
  if (m) { emoji = m[1]; title = title.slice(m[0].length).trim(); }
  const list = st.cards(colId);
  return st.put('cards', { id: uid(), col: colId, order: between(list.at(-1)?.order, null), emoji: emoji || guessEmoji(title), title, color: pick(CARD_COLORS),
    desc: '', prio: 0, labels: [], due: '', people: [], checklist: [], created: Date.now() });
}

function bindColumns(board) {
  $$('.col', board).forEach((sec) => {
    const id = sec.dataset.col, c = st.data.cols[id];
    const name = $('.col-name', sec);
    const commit = () => { const v = name.value.trim(); if (v && v !== c.name) st.put('cols', { ...st.data.cols[id], name: v }); else name.value = st.data.cols[id].name; };
    name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); if (e.key === 'Escape') { name.value = c.name; name.blur(); } };
    name.onblur = commit;
    $('.col-emoji', sec).onclick = (e) => emojiPicker(e.currentTarget, c.emoji, (x) => st.put('cols', { ...st.data.cols[id], emoji: x }));
    $('.col-menu', sec).onclick = (e) => colMenu(e.currentTarget, id);
    const add = $('.add-card', sec);
    if (add) add.onclick = () => { UI.adding = id; composerDraft = ''; drawBoard(); };
    const form = $('.composer', sec);
    if (form) {
      const ta = $('textarea', form);
      ta.oninput = () => { composerDraft = ta.value; };
      const submit = () => { composerDraft = ''; const made = addCard(id, ta.value); if (!made) { ta.focus(); return; } const list = $(`.cards[data-col="${id}"]`); if (list) list.scrollTop = list.scrollHeight; };
      form.onsubmit = (e) => { e.preventDefault(); submit(); };
      ta.onkeydown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
        if (e.key === 'Escape') { e.stopPropagation(); UI.adding = null; drawBoard(); $(`.col[data-col="${id}"] .add-card`)?.focus(); }
      };
      $('[data-cancel]', form).onclick = () => { UI.adding = null; drawBoard(); };
      ta.onblur = () => setTimeout(() => { if (UI.adding === id && !form.contains(document.activeElement) && !ta.value.trim() && document.hasFocus()) { UI.adding = null; drawBoard(); } }, 150);
    }
  });
  $('.add-col', board).onclick = () => {
    const cols = st.cols();
    const used = new Set(cols.map((c) => c.color));
    const color = Object.keys(COLORS).find((k) => !used.has(k) && k !== 'slate') || 'sky';
    const c = st.put('cols', { id: uid(), name: t('colName'), emoji: '📌', color, done: false, wip: 0, order: between(cols.at(-1)?.order, null) });
    requestAnimationFrame(() => { const n = $(`.col[data-col="${c.id}"] .col-name`); n?.focus(); n?.select(); n?.scrollIntoView({ inline: 'end', behavior: reduced() ? 'auto' : 'smooth' }); });
  };
}

function colMenu(anchor, id) {
  const c = st.data.cols[id], cols = st.cols(), i = cols.findIndex((x) => x.id === id);
  const n = st.cards(id).length;
  popover(anchor, `<div class="menu">
      <button type="button" data-a="rename">${ic('text', 16)} ${t('rename')}</button>
      <div class="menu-sec"><small>${t('color')}</small>${swatches(c.color)}</div>
      <label class="menu-row">${ic('col', 16)} ${t('wip')}<select data-a="wip">${[0, 1, 2, 3, 4, 5, 6, 8, 10].map((v) => `<option value="${v}" ${v === (c.wip || 0) ? 'selected' : ''}>${v || t('wipNone')}</option>`).join('')}</select></label>
      <label class="menu-row switch">${ic('done', 16)} <span>${t('doneCol')}<small>${t('doneHint')}</small></span><input type="checkbox" data-a="done" ${c.done ? 'checked' : ''}></label>
      <hr>
      <button type="button" data-a="left" ${i === 0 ? 'disabled' : ''}>${ic('left', 16)} ${t('moveL')}</button>
      <button type="button" data-a="right" ${i === cols.length - 1 ? 'disabled' : ''}>${ic('right', 16)} ${t('moveR')}</button>
      <button type="button" data-a="archive" ${n ? '' : 'disabled'}>${ic('archive', 16)} ${t('clearCol')}</button>
      <button type="button" data-a="del" class="danger">${ic('trash', 16)} ${t('delCol')}</button>
    </div>`, (el) => {
    const upd = (p) => st.put('cols', { ...st.data.cols[id], ...p });
    el.addEventListener('click', (e) => {
      const sw = e.target.closest('[data-color]');
      if (sw) { upd({ color: sw.dataset.color }); $$('[data-color]', el).forEach((b) => b.setAttribute('aria-checked', String(b === sw))); return; }
      const a = e.target.closest('button[data-a]')?.dataset.a; if (!a) return;
      if (a === 'rename') { closePop(); const inp = $(`.col[data-col="${id}"] .col-name`); inp.focus(); inp.select(); }
      if (a === 'left' || a === 'right') {
        const cs = st.cols(), j = cs.findIndex((x) => x.id === id);
        const order = a === 'left' ? between(cs[j - 2]?.order, cs[j - 1].order) : between(cs[j + 1].order, cs[j + 2]?.order);
        upd({ order }); closePop();
      }
      if (a === 'archive') {
        const cards = st.cards(id);
        st.putMany(cards.map((x) => ['cards', { ...x, del: true }]), 'cards'); closePop();
        toast(t('archived', { n: cards.length }), () => st.putMany(cards.map((x) => ['cards', { ...x, del: false }]), 'cards'));
      }
      if (a === 'del') {
        const snap = { ...st.data.cols[id] };
        upd({ del: true }); closePop();
        toast(t('colRemoved'), () => st.put('cols', { ...snap, del: false }));
      }
    });
    $('[data-a=wip]', el).onchange = (e) => upd({ wip: +e.target.value });
    $('[data-a=done]', el).onchange = (e) => upd({ done: e.target.checked });
  });
}

function bindBoardChrome() {
  const name = $('.b-name');
  name.onkeydown = (e) => { if (e.key === 'Enter' || e.key === 'Escape') { if (e.key === 'Escape') name.value = st.meta.name; name.blur(); } };
  name.onblur = () => { const v = name.value.trim(); if (v && v !== st.meta.name) st.put('meta', { ...st.meta, name: v }); else name.value = st.meta.name; };
  $('.b-emoji').onclick = (e) => emojiPicker(e.currentTarget, st.meta.emoji, (x) => st.put('meta', { ...st.meta, emoji: x }));
  $('.share').onclick = shareDialog;
  $('.b-menu').onclick = (e) => boardMenu(e.currentTarget);
  const board = $('#board');
  board.addEventListener('click', (e) => {
    const card = e.target.closest('.card');
    if (card && !justDragged) openCard(card.dataset.card);
  });
  board.addEventListener('keydown', onCardKey);
  board.addEventListener('focusin', (e) => { const c = e.target.closest('.card'); if (c) { UI.selected = c.dataset.card; $$('.card.sel', board).forEach((x) => x !== c && x.classList.remove('sel')); c.classList.add('sel'); } });
  board.addEventListener('pointerdown', onPointerDown);
}

function boardMenu(anchor) {
  popover(anchor, `<div class="menu">
      <div class="menu-sec"><small>${t('theme')}</small><div class="themes sm">${Object.entries(THEMES).map(([k, [x, y]]) => `<button type="button" data-theme="${k}" aria-checked="${k === st.meta.theme}" role="radio" style="--a:${x};--b:${y}" aria-label="${k}"></button>`).join('')}</div></div>
      <button type="button" data-a="theme">${ic(isDark() ? 'sun' : 'moon', 16)} ${isDark() ? t('light') : t('dark')}</button>
      <button type="button" data-a="lang">${ic('globe', 16)} ${t('lang')}</button>
      <button type="button" data-a="export">${ic('down', 16)} ${t('exportJ')}</button>
      <button type="button" data-a="keys">${ic('key', 16)} ${t('shortcuts')}</button>
      <hr><button type="button" data-a="del" class="danger">${ic('trash', 16)} ${t('delBoard')}</button>
    </div>`, (el) => {
    el.addEventListener('click', (e) => {
      const th = e.target.closest('[data-theme]');
      if (th) { st.put('meta', { ...st.meta, theme: th.dataset.theme }); $$('[data-theme]', el).forEach((b) => b.setAttribute('aria-checked', String(b === th))); return; }
      const b = e.target.closest('button[data-a]'); if (!b) return;
      const a = b.dataset.a;
      if (a === 'theme') { me.theme = isDark() ? 'light' : 'dark'; saveMe(); applyTheme(); closePop(); }
      if (a === 'lang') { me.lang = me.lang === 'fr' ? 'en' : 'fr'; saveMe(); applyTheme(); closePop(); app.className = ''; drawAll(); }
      if (a === 'export') {
        const blob = new Blob([JSON.stringify(st.data, null, 2)], { type: 'application/json' });
        const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `kanban-${(st.meta.name || 'board').replace(/[^\w-]+/g, '-').toLowerCase()}.json` });
        link.click(); URL.revokeObjectURL(link.href); closePop();
      }
      if (a === 'keys') { closePop(); const d = dlg('modal keys', `<h2>${t('shortcuts')}</h2><dl>${T_().keys.map(([k, v]) => `<dt><kbd>${k}</kbd></dt><dd>${v}</dd>`).join('')}</dl><div class="row-end"><button class="btn primary" autofocus>${t('close')}</button></div>`); $('button', d).onclick = () => d.close(); }
      if (a === 'del') {
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.innerHTML = `${ic('trash', 16)} ${t('delSure')}`; return; }
        const id = st.data.id; closePop(); unsub?.(); st.close(); st = null; forgetBoard(id); location.hash = '';
      }
    });
  });
}

function shareDialog() {
  const url = `${location.origin}${location.pathname}${location.search.includes('local') ? '?local' : ''}#b=${st.data.id}`;
  const d = dlg('modal share-dlg', '');
  const draw = () => {
    d.innerHTML = `<div class="sh-head"><span class="sh-ic">🔗</span><div><h2>${t('shareTitle')}</h2><p>${t('shareText')}</p></div></div>
      <div class="link-row"><input readonly value="${esc(url)}" aria-label="${t('copyLink')}"><button type="button" class="btn primary" data-copy>${ic('copy', 16)} ${t('copyLink')}</button></div>
      <h3>${t('profile')}</h3>
      <div class="prof"><button type="button" class="face lg" style="--f:${col(me.color)}" data-av aria-label="${t('avatar')}">${esc(me.emoji)}</button>
        <input name="pname" value="${esc(me.name)}" maxlength="20" aria-label="${t('yourName')}" placeholder="${t('yourName')}"></div>
      ${swatches(me.color, 'mc')}
      <div class="row-end"><button type="button" class="btn ghost" data-close>${t('close')}</button></div>`;
    $('[data-copy]', d).onclick = async (e) => {
      const inp = $('.link-row input', d); inp.select();
      try { await navigator.clipboard.writeText(url); } catch { document.execCommand?.('copy'); }
      e.currentTarget.innerHTML = `${ic('check', 16)} ${t('copied')}`;
    };
    const nm = $('[name=pname]', d);
    nm.onchange = () => { me.name = nm.value.trim() || me.name; saveMe(); st.hello(publicMe()); ensureMember(); drawPresence(); };
    $('[data-av]', d).onclick = (e) => emojiPicker(e.currentTarget, me.emoji, (x) => { me.emoji = x; saveMe(); st.hello(publicMe()); ensureMember(); draw(); }, AVATARS);
    $$('[data-mc]', d).forEach((b) => b.onclick = () => { me.color = b.dataset.mc; saveMe(); st.hello(publicMe()); ensureMember(); draw(); $(`[data-mc=${me.color}]`, d).focus(); });
    $('[data-close]', d).onclick = () => d.close();
  };
  draw();
  d.addEventListener('close', () => { const v = $('[name=pname]', d)?.value.trim(); if (v && v !== me.name) { me.name = v; saveMe(); st?.hello(publicMe()); ensureMember(); } drawPresence(); });
  $('[data-copy]', d).focus();
}

// ---------- Détail d'une carte ----------
let cardRedraw = null;
function openCard(id) {
  const d = dlg('modal card-dlg', '');
  UI.openCard = id; st.focus(id);
  let textT = 0;
  const cur = () => st.card(id);
  const upd = (p) => { const c = cur(); if (c) st.put('cards', { ...c, ...p }); };
  const draw = () => {
    const c = cur();
    if (!c || c.del) { d.close(); return; }
    const done = doneCols();
    const cl = c.checklist || [], ok = cl.filter((x) => x.done).length;
    const members = st.members();
    const di = dueInfo(c.due, done.has(c.col));
    const viewers = st.peers().filter((p) => p.focus === id && p.id !== me.id);
    d.style.setProperty('--c', col(c.color));
    d.innerHTML = `
      <div class="cd-head">
        <button type="button" class="cd-emoji" aria-label="${t('emoji')}">${esc(c.emoji || '✨')}</button>
        <textarea class="cd-title" data-k="title" rows="1" aria-label="${t('title')}" maxlength="140">${esc(c.title)}</textarea>
        <button type="button" class="icon-btn" data-close aria-label="${t('close')}">${ic('x')}</button>
      </div>
      ${viewers.length ? `<p class="viewing">${viewers.map((p) => face(p, 'xs')).join('')} ${esc(t('editing', { n: viewers.map((p) => p.name).join(', ') }))}</p>` : ''}
      <div class="cd-colors">${swatches(c.color)}</div>
      <div class="cd-grid">
        <div class="cd-main">
          <label class="fld"><span>${ic('text', 15)} ${t('desc')}</span><textarea data-k="desc" rows="4" placeholder="${t('descPh')}">${esc(c.desc)}</textarea></label>
          <div class="fld"><span>${ic('check', 15)} ${t('checklist')} ${cl.length ? `<em>${ok}/${cl.length}</em>` : ''}</span>
            ${cl.length ? `<div class="cl-bar"><i style="width:${(ok / cl.length) * 100}%"></i></div>` : ''}
            <ul class="cl-list">${cl.map((x) => `<li data-i="${x.id}" class="${x.done ? 'ok' : ''}"><input type="checkbox" ${x.done ? 'checked' : ''} aria-label="${esc(x.text)}"><input class="cl-text" value="${esc(x.text)}" aria-label="${t('checklist')}"><button type="button" class="icon-btn xs" aria-label="${t('del')}">${ic('x', 14)}</button></li>`).join('')}</ul>
            <form class="cl-add">${ic('plus', 15)}<input placeholder="${t('addItem')}" aria-label="${t('addItem')}"></form>
          </div>
        </div>
        <aside class="cd-side">
          <label class="fld"><span>${ic('col', 15)} ${t('column')}</span><select data-k="col">${st.cols().map((x) => `<option value="${x.id}" ${x.id === c.col ? 'selected' : ''}>${esc(x.emoji)} ${esc(x.name)}</option>`).join('')}</select></label>
          <div class="fld"><span>${ic('flag', 15)} ${t('prio')}</span><div class="prios" role="radiogroup" aria-label="${t('prio')}">${T_().prios.map((p, i) => `<button type="button" role="radio" class="p${i}" aria-checked="${(c.prio || 0) === i}" data-prio="${i}" title="${p}">${i ? p : '—'}</button>`).join('')}</div></div>
          <div class="fld"><span>${ic('cal', 15)} ${t('due')}</span><div class="due-row"><input type="date" data-k="due" value="${c.due || ''}" aria-label="${t('due')}">${c.due ? `<span class="due ${di?.cls}">${esc(di?.label)}</span><button type="button" class="icon-btn xs" data-nodue aria-label="${t('noDue')}">${ic('x', 14)}</button>` : ''}</div></div>
          <div class="fld"><span>${ic('tag', 15)} ${t('labels')}</span><div class="lbls">${st.labels().map((l) => `<button type="button" class="lb tog" style="--l:${col(l.color)}" aria-pressed="${!!c.labels?.includes(l.id)}" data-lab="${l.id}">${esc(l.name)}</button>`).join('')}
            <form class="lb-add"><input placeholder="+ ${t('newLabel')}" maxlength="18" aria-label="${t('newLabel')}"></form></div></div>
          <div class="fld"><span>${ic('people', 15)} ${t('people')}</span><div class="ppl">${members.map((m) => `<button type="button" class="person" aria-pressed="${!!c.people?.includes(m.id)}" data-p="${m.id}">${face(m, 'sm')}<span>${esc(m.name)}${m.id === me.id ? ` (${t('you')})` : ''}</span></button>`).join('')}</div></div>
          <div class="cd-actions"><button type="button" class="btn ghost sm" data-dup>${ic('copy', 15)} ${t('dup')}</button><button type="button" class="btn ghost sm danger" data-del>${ic('trash', 15)} ${t('del')}</button></div>
        </aside>
      </div>`;
    const title = $('.cd-title', d);
    const grow = () => { title.style.height = 'auto'; title.style.height = title.scrollHeight + 'px'; };
    requestAnimationFrame(grow);
    $$('[data-k]', d).forEach((el) => {
      const k = el.dataset.k;
      if (el.tagName === 'TEXTAREA') {
        el.oninput = () => { if (el === title) grow(); clearTimeout(textT); textT = setTimeout(() => upd({ [k]: el.value }), 350); };
        el.onblur = () => { clearTimeout(textT); if ((cur()[k] || '') !== el.value) upd({ [k]: k === 'title' ? el.value.trim() : el.value }); if (pendingRedraw) { pendingRedraw = false; setTimeout(draw); } };
        if (el === title) el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } };
      } else el.onchange = () => {
        const prevCol = cur().col;
        upd({ [k]: el.value });
        if (k === 'col' && el.value !== prevCol) { const dc = doneCols(); if (dc.has(el.value) && !dc.has(prevCol)) celebrate(el); }
        draw();
      };
    });
    $('.cd-emoji', d).onclick = (e) => emojiPicker(e.currentTarget, c.emoji, (x) => { upd({ emoji: x }); draw(); });
    $$('[data-color]', d).forEach((b) => b.onclick = () => { upd({ color: b.dataset.color }); draw(); $(`[data-color=${b.dataset.color}]`, d).focus(); });
    $$('[data-prio]', d).forEach((b) => b.onclick = () => { upd({ prio: +b.dataset.prio }); draw(); $(`[data-prio="${b.dataset.prio}"]`, d).focus(); });
    $('[data-nodue]', d)?.addEventListener('click', () => { upd({ due: '' }); draw(); $('[data-k=due]', d).focus(); });
    $$('[data-lab]', d).forEach((b) => b.onclick = () => { const s = new Set(cur().labels || []); s.has(b.dataset.lab) ? s.delete(b.dataset.lab) : s.add(b.dataset.lab); upd({ labels: [...s] }); draw(); $(`[data-lab="${b.dataset.lab}"]`, d).focus(); });
    $$('[data-p]', d).forEach((b) => b.onclick = () => { const s = new Set(cur().people || []); s.has(b.dataset.p) ? s.delete(b.dataset.p) : s.add(b.dataset.p); upd({ people: [...s] }); draw(); $(`[data-p="${b.dataset.p}"]`, d).focus(); });
    $('.lb-add', d).onsubmit = (e) => {
      e.preventDefault(); const v = e.target[0].value.trim(); if (!v) return;
      const used = new Set(st.labels().map((l) => l.color));
      const l = st.put('labels', { id: uid(), name: v, color: CARD_COLORS.find((x) => !used.has(x)) || pick(CARD_COLORS), order: st.labels().length });
      upd({ labels: [...(cur().labels || []), l.id] }); draw(); $('.lb-add input', d).focus();
    };
    // Checklist
    const setList = (fn) => { upd({ checklist: fn((cur().checklist || []).map((x) => ({ ...x }))) }); };
    $$('.cl-list li', d).forEach((li) => {
      const i = li.dataset.i;
      $('input[type=checkbox]', li).onchange = (e) => { setList((l) => l.map((x) => x.id === i ? { ...x, done: e.target.checked } : x)); draw(); $(`li[data-i="${i}"] input[type=checkbox]`, d)?.focus(); };
      const tx = $('.cl-text', li);
      tx.onchange = () => setList((l) => l.map((x) => x.id === i ? { ...x, text: tx.value } : x));
      tx.onkeydown = (e) => { if (e.key === 'Enter') tx.blur(); };
      $('button', li).onclick = () => { setList((l) => l.filter((x) => x.id !== i)); draw(); $('.cl-add input', d).focus(); };
    });
    $('.cl-add', d).onsubmit = (e) => { e.preventDefault(); const v = e.target[0].value.trim(); if (!v) return; setList((l) => [...l, { id: uid(), text: v, done: false }]); draw(); $('.cl-add input', d).focus(); };
    $('[data-dup]', d).onclick = () => {
      const c0 = cur(), list = st.cards(c0.col), i = list.findIndex((x) => x.id === id);
      const copy = st.put('cards', { ...c0, id: uid(), title: `${c0.title} (${t('copy')})`, order: between(c0.order, list[i + 1]?.order), checklist: (c0.checklist || []).map((x) => ({ ...x, id: uid() })), created: Date.now() });
      d.close(); openCard(copy.id);
    };
    $('[data-del]', d).onclick = () => { const snap = { ...cur() }; upd({ del: true }); d.close(); toast(t('removed'), () => st.put('cards', { ...snap, del: false })); };
    $('[data-close]', d).onclick = () => d.close();
  };
  let pendingRedraw = false;
  cardRedraw = () => {
    const a = document.activeElement;
    if (d.contains(a) && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && a.type !== 'checkbox'))) { pendingRedraw = true; return; }
    draw();
  };
  draw();
  d.addEventListener('close', () => {
    const ti = $('.cd-title', d), de = $('[data-k=desc]', d);
    clearTimeout(textT);
    const c = cur();
    if (c && !c.del && ti && de && (ti.value.trim() !== c.title || de.value !== (c.desc || ''))) upd({ title: ti.value.trim() || c.title, desc: de.value });
    UI.openCard = null; cardRedraw = null; st?.focus(null);
    requestAnimationFrame(() => $(`.card[data-card="${id}"]`)?.focus({ preventScroll: true }));
  });
  if (!cur().title) $('.cd-title', d).focus(); else $('[data-close]', d).focus();
}

function celebrate(el) {
  const r = el.getBoundingClientRect();
  confetti(r.left + r.width / 2, r.top + r.height / 2, ['#ff8a3d', '#ffc94d', '#22c55e', '#8b5cf6', '#ec4899', '#0ea5e9']);
}

// ---------- Clavier ----------
function moveCard(id, dc, dr) {
  const c = st.card(id), cols = st.cols();
  const ci = cols.findIndex((x) => x.id === c.col);
  if (dc) {
    const target = cols[ci + dc]; if (!target) return;
    const list = st.cards(target.id);
    st.put('cards', { ...c, col: target.id, order: between(list.at(-1)?.order, null) });
    if (target.done && !cols[ci].done) requestAnimationFrame(() => celebrate($(`.card[data-card="${id}"]`)));
  } else {
    const list = st.cards(c.col), i = list.findIndex((x) => x.id === id), j = i + dr;
    if (j < 0 || j >= list.length) return;
    const order = dr < 0 ? between(list[j - 1]?.order, list[j].order) : between(list[j].order, list[j + 1]?.order);
    st.put('cards', { ...c, order });
  }
  requestAnimationFrame(() => $(`.card[data-card="${id}"]`)?.focus());
}
function onCardKey(e) {
  const card = e.target.closest('.card'); if (!card || e.target !== card) return;
  const id = card.dataset.card;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCard(id); return; }
  const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!dir) return;
  e.preventDefault();
  if (e.shiftKey || e.altKey) { moveCard(id, ...dir); return; }
  // Flèches seules : se déplacer entre les cartes
  const cols = $$('.cards'); const ci = cols.findIndex((x) => x.contains(card));
  if (dir[1]) { const vis = $$('.card:not(.hide)', cols[ci]); vis[vis.indexOf(card) + dir[1]]?.focus(); }
  else { for (let k = ci + dir[0]; k >= 0 && k < cols.length; k += dir[0]) { const n = $('.card:not(.hide)', cols[k]); if (n) { n.focus(); break; } } }
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && pop) { closePop(); return; }
  if (!st?.meta || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.key === 'n' || e.key === 'N') { const c = st.cols()[0]; if (c) { e.preventDefault(); UI.adding = c.id; composerDraft = ''; drawBoard(); } }
  if (e.key === '/') { e.preventDefault(); $('.search input')?.focus(); }
});

// ---------- Glisser-déposer (souris, stylet, appui long au doigt) ----------
let drag = null, pend = null, justDragged = false;
function onPointerDown(e) {
  const card = e.target.closest('.card');
  if (!card || e.button > 0 || e.target.closest('button, input, textarea, select')) return;
  pend = { id: card.dataset.card, el: card, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch', timer: 0, last: e };
  if (pend.touch) pend.timer = setTimeout(() => { if (pend) begin(pend.last); }, 260);
}
addEventListener('pointermove', (e) => {
  if (drag) { drag.x = e.clientX; drag.y = e.clientY; moveGhost(); return; }
  if (!pend) return;
  pend.last = e;
  const dist = Math.hypot(e.clientX - pend.x, e.clientY - pend.y);
  if (dist > 6) { if (pend.touch) { clearTimeout(pend.timer); pend = null; } else begin(e); }
});
addEventListener('pointerup', () => { if (pend) { clearTimeout(pend.timer); pend = null; } if (drag) drop(); });
addEventListener('pointercancel', () => { if (pend) { clearTimeout(pend.timer); pend = null; } if (drag) drop(true); });
addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });
addEventListener('contextmenu', (e) => { if (drag || pend?.touch) e.preventDefault(); });

function begin(e) {
  const p = pend; pend = null; if (!p || !p.el.isConnected) return;
  const r = p.el.getBoundingClientRect();
  const ghost = p.el.cloneNode(true);
  ghost.classList.add('ghost'); ghost.classList.remove('sel');
  ghost.style.width = r.width + 'px'; ghost.style.left = r.left + 'px'; ghost.style.top = r.top + 'px';
  document.body.append(ghost);
  p.el.classList.add('placeholder');
  document.body.classList.add('dragging');
  navigator.vibrate?.(8);
  drag = { ...p, ghost, ox: p.x - r.left, oy: p.y - r.top, x: e.clientX, y: e.clientY, from: st.card(p.id).col, dirty: false, raf: 0 };
  moveGhost();
  const loop = () => { if (!drag) return; autoScroll(); drag.raf = requestAnimationFrame(loop); };
  drag.raf = requestAnimationFrame(loop);
}
function moveGhost() {
  const { ghost, x, y, ox, oy, el } = drag;
  ghost.style.transform = `translate(${x - ox - parseFloat(ghost.style.left)}px, ${y - oy - parseFloat(ghost.style.top)}px) rotate(${reduced() ? 0 : 2.5}deg)`;
  const under = colAt(x);
  if (!under) return;
  const list = $('.cards', under);
  const sibs = $$('.card:not(.placeholder):not(.hide)', list);
  const next = sibs.find((s) => { const r = s.getBoundingClientRect(); return y < r.top + r.height / 2; });
  if (next) { if (el.nextElementSibling !== next) list.insertBefore(el, next); }
  else if (list.lastElementChild !== el) list.append(el);
  $$('.col.over').forEach((c) => c !== under && c.classList.remove('over'));
  under.classList.add('over');
}
// La colonne visée est celle sous le pointeur horizontalement, sur toute la hauteur de l'écran
const colAt = (x) => $$('.col').find((c) => { const r = c.getBoundingClientRect(); return x >= r.left - 6 && x <= r.right + 6; });
function autoScroll() {
  const board = $('#board'); if (!board) return;
  const r = board.getBoundingClientRect(), edge = 70, { x, y } = drag;
  if (x < r.left + edge) board.scrollLeft -= (r.left + edge - x) / 4;
  else if (x > r.right - edge) board.scrollLeft -= (r.right - edge - x) / 4;
  const list = colAt(x)?.querySelector('.cards');
  if (list) { const lr = list.getBoundingClientRect(); if (y < lr.top + 40) list.scrollTop -= 8; else if (y > lr.bottom - 40) list.scrollTop += 8; }
}
function drop(cancel) {
  const d = drag; drag = null;
  cancelAnimationFrame(d.raf);
  d.ghost.remove(); document.body.classList.remove('dragging');
  $$('.col.over').forEach((c) => c.classList.remove('over'));
  justDragged = true; setTimeout(() => { justDragged = false; }, 0);
  const list = d.el.parentElement;
  if (!cancel && list?.dataset.col) {
    const to = list.dataset.col;
    const prev = d.el.previousElementSibling?.dataset.card, next = d.el.nextElementSibling?.dataset.card;
    const c = st.card(d.id);
    const order = between(prev ? st.card(prev).order : null, next ? st.card(next).order : null);
    if (to !== c.col || order !== c.order) {
      const dc = doneCols();
      if (dc.has(to) && !dc.has(c.col)) celebrate(d.el);
      d.el.classList.remove('placeholder');
      st.put('cards', { ...c, col: to, order });
      return;
    }
  }
  d.el.classList.remove('placeholder');
  if (d.dirty || cancel) drawAll();
}

// ---------- Démarrage ----------
route();
if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {});
window.__kanban = { get store() { return st; }, me };
