// Chatbot « Aymeric ? » : chaque réponse s'écrit à la craie à un endroit libre du
// tableau, une phrase de réponse rédigée par une IA, entourée de quelques mots-clés. De question en question, une carte
// mentale se dessine. Les questions sans réponse partent dans la liste « entretien ».
import { themes } from './knowledge.js';
import { askAI } from './ai.js';

const $ = (s) => document.querySelector(s);
const root = document.documentElement;
const board = $('#board'), world = $('#world'), links = $('#links');
const form = $('#ask'), input = $('#q'), msg = $('#msg'), hint = $('#hint');
const later = $('#later'), laterList = $('#later-list'), live = $('#live');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const embedded = root.classList.contains('embed'); // intégré dans la page d'accueil du portfolio
const simple = (q) => q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const UI = {
  fr: {
    placeholder: 'Une question sur Aymeric ?', label: 'Votre question sur Aymeric', send: 'Envoyer',
    later: 'À lui demander en entretien', back: 'Retour au portfolio', theme: 'Changer de thème',
    offtopic: 'Je ne réponds qu’aux questions sur Aymeric.',
    unknown: 'Je ne sais pas. Question gardée pour l’entretien.',
    hello: 'Bonjour ! Demandez-moi ce que vous voulez savoir sur Aymeric.',
    down: 'L’IA ne répond pas pour le moment. Réessayez dans un instant.',
    hints: ['Qui es-tu ?', 'Tes compétences ?', 'Ton expérience ?', 'Tu es disponible ?'],
  },
  en: {
    placeholder: 'A question about Aymeric?', label: 'Your question about Aymeric', send: 'Send',
    later: 'Ask him in an interview', back: 'Back to the portfolio', theme: 'Switch theme',
    offtopic: 'I only answer questions about Aymeric.',
    unknown: 'I don’t know. Question saved for the interview.',
    hello: 'Hello! Ask me anything you want to know about Aymeric.',
    down: 'The AI is not answering right now. Please try again shortly.',
    hints: ['Who are you?', 'Your skills?', 'Your experience?', 'Are you available?'],
  },
};
// Pas de bouton de langue : on écrit dans la langue de son choix et l'IA répond
// dans cette langue. Les messages de l'interface suivent la dernière question.
let ui = root.lang === 'en' ? 'en' : 'fr';
const tr = (k, l = ui) => UI[l][k];

function setUi(l) {
  ui = l; root.lang = l;
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = tr(el.dataset.t); });
  document.querySelectorAll('[data-aria]').forEach((el) => el.setAttribute('aria-label', tr(el.dataset.aria)));
}

// L'invitation alterne entre le français et l'anglais.
let phLang = ui;
function showInvite(l) {
  input.placeholder = tr('placeholder', l);
  hint.textContent = '';
  tr('hints', l).forEach((h) => {
    const b = document.createElement('button');
    b.type = 'button'; b.lang = l; b.textContent = h;
    b.addEventListener('click', () => { input.value = h; ask(h); });
    hint.append(b);
  });
}
setInterval(() => {
  if (document.hidden) return;
  form.classList.add('swap');
  setTimeout(() => { phLang = phLang === 'fr' ? 'en' : 'fr'; showInvite(phLang); form.classList.remove('swap'); }, reduce.matches ? 0 : 350);
}, 4000);

// Thème partagé avec le portfolio : suit les changements faits sur l'autre page.
addEventListener('storage', (e) => { if (e.key === 'theme') root.classList.toggle('dark', e.newValue === 'dark'); });
$('#theme').addEventListener('click', () => {
  const dark = root.classList.toggle('dark');
  try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch { /* rien */ }
});

/* ---------- Son : une petite note de musique douce à chaque info ---------- */
let ctx;
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16]; // pentatonique
function chime(i = 0, low = false) {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime + 0.01;
    const f = 440 * 2 ** ((SCALE[i % SCALE.length] - (low ? 12 : 0) + 3) / 12);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.07, t + 0.012);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    out.connect(ctx.destination);
    for (const [mult, type, g] of [[1, 'sine', 1], [2, 'triangle', 0.18]]) {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = type; o.frequency.value = f * mult; og.gain.value = g;
      o.connect(og).connect(out); o.start(t); o.stop(t + 1);
    }
    // Petit grain de craie
    const len = Math.floor(ctx.sampleRate * 0.05), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let k = 0; k < len; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / len) ** 2;
    const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
    src.buffer = buf; bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.8; ng.gain.value = 0.05;
    src.connect(bp).connect(ng).connect(ctx.destination); src.start(t);
  } catch { /* audio indisponible : tant pis */ }
}

/* ---------- Tableau : placement libre et zoom automatique ---------- */
const notes = []; // { el, id, theme, text, x, y, w, h }
let scale = 1, pan = { x: 0, y: 0 };
const rnd = (a, b) => a + Math.random() * (b - a);
const area = () => ({ w: board.clientWidth, h: board.clientHeight });

function writeNote(el, text, animate) {
  el.textContent = '';
  text.split(' ').forEach((word, i) => {
    const s = document.createElement('span');
    s.textContent = word;
    if (animate) s.style.animationDelay = `${i * 55}ms`;
    else Object.assign(s.style, { animation: 'none', opacity: 1, transform: 'none' });
    el.append(s, ' ');
  });
}

// La zone de la question (fixe à l'écran) est plus grande sur le tableau quand il rétrécit.
function onForm(x, y, w, h, s) {
  const fw = form.offsetWidth / s / 2 + 24 / s, fh = 80 / s;
  return Math.abs(x) < w / 2 + fw && Math.abs(y) < h / 2 + fh;
}
function collides(x, y, w, h, pad, self) {
  // Zone de la question comptée un peu large : le tableau peut encore rétrécir après coup.
  if (onForm(x, y, w, h, Math.min(scale, 0.75))) return true;
  return notes.some((n) => n !== self && Math.abs(x - n.x) < (w + n.w) / 2 + pad && Math.abs(y - n.y) < (h + n.h) / 2 + pad);
}

// Placement en couronnes autour du centre : on cherche la plus petite distance
// libre, d'abord du côté de l'angle voulu (près de la réponse), puis tout autour.
function place(w, h, angle, o = { x: 0, y: 0 }, self) {
  const { w: W, h: H } = area();
  const ratio = Math.max(0.9, Math.min(1.9, W / H));
  const steps = [0];
  for (let k = 1; k <= 12; k++) steps.push(k * 0.13, -k * 0.13);
  for (const spread of [1.2, Math.PI]) {
    for (let r = o.x || o.y ? 20 : 40; r < 1400; r += 18) {
      for (const d of steps) {
        if (Math.abs(d) > spread) continue;
        const a = angle + d;
        const x = o.x + Math.cos(a) * r * ratio, y = o.y + Math.sin(a) * r;
        if (!collides(x, y, w, h, 16, self)) return { x, y };
      }
    }
  }
  return { x: rnd(-400, 400), y: rnd(-300, 300) };
}

function fit() {
  const { w: W, h: H } = area();
  for (let pass = 0; pass < 8; pass++) {
    let mx = 1, my = 1;
    notes.forEach((n) => { mx = Math.max(mx, Math.abs(n.x) + n.w / 2); my = Math.max(my, Math.abs(n.y) + n.h / 2); });
    const fits = Math.min(1, (W / 2 - 24) / mx, (H / 2 - (embedded ? 30 : 70)) / my);
    scale = Math.max(0.5, fits);
    // Même au plus petit, ça déborde : on efface la réponse la plus ancienne (jamais la dernière).
    const oldest = notes[0]?.group;
    if (fits < 0.5 && oldest !== group) { notes.filter((n) => n.group === oldest).forEach(erase); continue; }
    // En rétrécissant, la question peut recouvrir une note : on la déplace un peu plus loin.
    const hidden = notes.filter((n) => onForm(n.x, n.y, n.w, n.h, scale));
    if (!hidden.length) break;
    hidden.forEach((n) => {
      Object.assign(n, place(n.w, n.h, Math.atan2(n.y, n.x), undefined, n));
      n.el.style.left = `${n.x}px`; n.el.style.top = `${n.y}px`;
    });
    notes.forEach((n) => { if (n.parent && n.path) n.path.setAttribute('d', curve(n.parent, n, n.k)); });
  }
  world.style.transform = `translate(${pan.x}px, ${pan.y}px) scale(${scale})`;
}

// Point où le segment centre→cible sort du rectangle (w × h) autour du centre, plus une marge.
function edge(c, target, w, h, m = 10) {
  const dx = target.x - c.x, dy = target.y - c.y;
  const t = Math.min(Math.abs((w / 2 + m) / (dx || 1e-6)), Math.abs((h / 2 + m) / (dy || 1e-6)), 1);
  return { x: c.x + dx * t, y: c.y + dy * t };
}

function curve(a, b, k) {
  const from = edge(a, b, a.w, a.h), to = edge(b, a, b.w, b.h);
  const mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2;
  const dx = to.x - from.x, dy = to.y - from.y;
  return `M${from.x},${from.y} Q${mx - dy * k},${my + dx * k} ${to.x},${to.y}`;
}

function link(a, b, color) {
  b.k = rnd(-0.12, 0.12);
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', curve(a, b, b.k));
  p.style.stroke = color;
  links.append(p);
}

// item : { theme, text, reply? } ; parent : la note dont elle découle (sinon le centre)
let noteCount = 0;
let group = 0;
function addNote(item, i, parent) {
  // Même texte déjà écrit : dans la même réponse on l'ignore ; ailleurs on l'efface
  // pour le réécrire à côté de la nouvelle réponse.
  const twin = notes.find((n) => simple(n.text) === simple(item.text));
  if (twin?.group === group) return twin;
  if (twin) erase(twin);
  const el = document.createElement('p');
  el.className = item.reply ? 'note r' : 'note';
  const color = `var(--c${themes[item.theme] ?? 0})`;
  el.style.setProperty('--ink', color);
  el.style.visibility = 'hidden';
  writeNote(el, item.text, !reduce.matches);
  world.append(el);
  const w = el.offsetWidth, h = el.offsetHeight;
  // La réponse se place au plus près du centre ; ses mots-clés, autour d'elle.
  const { x, y } = parent
    ? place(w, h, Math.atan2(parent.y, parent.x) + rnd(-0.6, 0.6), parent) // autour de sa réponse, plutôt vers l'extérieur
    : place(w, h, rnd(0, Math.PI * 2));
  el.style.left = `${x}px`; el.style.top = `${y}px`;
  el.style.transform = `translate(-50%, -50%) rotate(${rnd(-2.5, 2.5).toFixed(1)}deg)`;
  const note = { el, id: `n${++noteCount}`, group, theme: item.theme, text: item.text, x, y, w, h, path: null };
  notes.push(note);
  // Seuls les mots-clés sont reliés (à leur réponse) : pas de trait qui traverse le tableau.
  if (parent) { note.parent = parent; link(parent, note, color); note.path = links.lastChild; note.path.style.animationDelay = `${reduce.matches ? 0 : i}ms`; }
  // Les mots s'écrivent les uns après les autres ; chaque note attend la précédente.
  const delay = reduce.matches ? 0 : i;
  el.querySelectorAll('span').forEach((s) => { s.style.animationDelay = `${delay + parseFloat(s.style.animationDelay || 0)}ms`; });
  setTimeout(() => { el.style.visibility = ''; chime(notes.length); }, delay);
  return note;
}

/* ---------- Questions ---------- */
let msgTimer;
function say(text) {
  clearTimeout(msgTimer);
  msg.textContent = text; msg.classList.remove('out');
  msgTimer = setTimeout(() => msg.classList.add('out'), Math.max(4000, text.length * 70));
}

const asked = new Set();
function keepForInterview(q, l) {
  const key = simple(q);
  if (!key || asked.has(key)) return;
  asked.add(key);
  const li = document.createElement('li');
  li.lang = l;
  li.textContent = q.trim().replace(/[\s?]*$/, l === 'fr' ? ' ?' : '?').replace(/^./, (c) => c.toUpperCase());
  laterList.append(li);
  later.hidden = false;
  document.body.classList.add('has-later');
  requestAnimationFrame(fit);
}

const queue = [];
let running = false;
const history = []; // [{ q, a }] : ce qui a été dit, pour suivre la conversation

// La réponse rédigée s'écrit près du centre, ses mots-clés autour d'elle.
// Les réponses précédentes s'estompent un peu pour laisser la vedette à la nouvelle.
function erase(n) {
  const k = notes.indexOf(n);
  if (k >= 0) notes.splice(k, 1);
  n.el.classList.add('gone'); n.path?.classList.add('gone');
  setTimeout(() => { n.el.remove(); n.path?.remove(); }, reduce.matches ? 0 : 700);
}

// Réponses gardées au tableau (moins sur petit écran) ; au-delà, la plus ancienne est effacée.
const keep = () => (board.clientWidth < 600 ? 3 : 5);
function showAnswer(r) {
  pan = { x: 0, y: 0 };
  notes.forEach((n) => n.el.classList.add('old'));
  const groups = [...new Set(notes.map((n) => n.group))];
  groups.slice(0, Math.max(0, groups.length - keep() + 1)).forEach((g) => {
    for (let k = notes.length - 1; k >= 0; k--) {
      const n = notes[k];
      if (n.group !== g) continue;
      erase(n);
    }
  });
  group++;
  const main = addNote({ theme: r.notes[0]?.theme || 'profil', text: r.reply, reply: true }, 0);
  let t = reduce.matches ? 0 : r.reply.split(' ').length * 55 + 250;
  r.notes.forEach((n) => { addNote({ theme: n.theme, text: n.text }, t, main); t += reduce.matches ? 0 : 380; });
  fit();
  live.textContent = [r.reply, ...r.notes.map((n) => n.text)].join('. ');
}

// Les questions passent une par une : le service gratuit impose parfois une pause.
async function ask(q) {
  q = q.trim();
  if (!q) return;
  input.value = '';
  hint.classList.add('out');
  queue.push(q);
  if (running) return;
  running = true;
  clearTimeout(msgTimer);
  msg.textContent = '…'; msg.className = 'think';
  const fonts = Promise.all([document.fonts.load('400 21px Kalam'), document.fonts.load('700 21px Kalam')]).catch(() => {});
  while (queue.length) {
    const question = queue.shift();
    try {
      const r = await askAI(question, history);
      await fonts;
      setUi(r.lang);
      history.push({ q: question, a: [r.reply, ...r.notes.map((n) => n.text)].join(' · ') });
      if (history.length > 8) history.shift();
      if (r.type === 'answer') {
        showAnswer(r);
        if (r.question) keepForInterview(r.question, r.lang);
      } else if (r.type === 'unknown') {
        keepForInterview(r.question || question, r.lang);
        if (!queue.length) say(r.reply || tr('unknown'));
        chime(0, true);
      } else if (!queue.length) say(r.reply || tr(r.type));
    } catch {
      say(tr('down'));
    }
    if (queue.length) { msg.textContent = '…'; msg.className = 'think'; }
  }
  if (msg.classList.contains('think')) msg.className = 'out';
  running = false;
}
form.addEventListener('submit', (e) => { e.preventDefault(); ask(input.value); });

/* ---------- Déplacer le tableau à la souris ou au doigt ---------- */
let drag = null;
board.addEventListener('pointerdown', (e) => {
  if (e.target.closest('form')) return;
  drag = { x: e.clientX - pan.x, y: e.clientY - pan.y, id: e.pointerId };
  board.setPointerCapture(e.pointerId);
  board.classList.add('drag');
});
board.addEventListener('pointermove', (e) => {
  if (!drag) return;
  pan = { x: e.clientX - drag.x, y: e.clientY - drag.y };
  world.style.transform = `translate(${pan.x}px, ${pan.y}px) scale(${scale})`;
});
const stop = () => { drag = null; board.classList.remove('drag'); };
board.addEventListener('pointerup', stop);
board.addEventListener('pointercancel', stop);
addEventListener('resize', fit);

// Intégré au portfolio : la page d'accueil ne voit pas la souris au-dessus du cadre.
// On lui transmet sa position (et la zone interactive survolée) pour que la traînée
// d'encre continue de suivre le pointeur sans à-coups.
if (embedded && window.parent !== window) {
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const t = e.target.closest?.('input, button, a');
    const r = t?.getBoundingClientRect();
    window.parent.postMessage({
      type: 'ink-pointer', x: e.clientX, y: e.clientY,
      target: r ? { x: r.left, y: r.top, w: r.width, h: r.height, key: t.id || t.textContent } : null,
    }, location.origin);
  }, { passive: true });
}

setUi(ui);
showInvite(phLang);
fit();
if (!embedded) input.focus({ preventScroll: true });
