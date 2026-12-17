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
    older: 'Réponse précédente', newer: 'Réponse suivante',
  },
  en: {
    placeholder: 'A question about Aymeric?', label: 'Your question about Aymeric', send: 'Send',
    later: 'Ask him in an interview', back: 'Back to the portfolio', theme: 'Switch theme',
    offtopic: 'I only answer questions about Aymeric.',
    unknown: 'I don’t know. Question saved for the interview.',
    hello: 'Hello! Ask me anything you want to know about Aymeric.',
    down: 'The AI is not answering right now. Please try again shortly.',
    hints: ['Who are you?', 'Your skills?', 'Your experience?', 'Are you available?'],
    older: 'Previous answer', newer: 'Next answer',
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

/* ---------- Tableau : placement libre, les anciennes notes s'éloignent ---------- */
// Chaque note : { el, group, x, y (centre), z (taille), w0, h0 (taille à z = 1), rot, parent, path, k }
const notes = [];
let scale = 1, pan = { x: 0, y: 0 };
const rnd = (a, b) => a + Math.random() * (b - a);
const area = () => ({ w: board.clientWidth, h: board.clientHeight });
const box = (n) => ({ x: n.x, y: n.y, w: n.w0 * n.z, h: n.h0 * n.z });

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
  if (onForm(x, y, w, h, Math.min(scale, 0.9))) return true;
  return notes.some((n) => {
    if (n === self) return false;
    const o = box(n);
    return Math.abs(x - o.x) < (w + o.w) / 2 + pad && Math.abs(y - o.y) < (h + o.h) / 2 + pad;
  });
}

// Placement en couronnes : la plus petite distance libre, d'abord du côté de l'angle voulu.
function place(w, h, angle, o = { x: 0, y: 0 }, self) {
  const { w: W, h: H } = area();
  const ratio = Math.max(0.9, Math.min(1.9, W / H));
  const steps = [0];
  for (let k = 1; k <= 12; k++) steps.push(k * 0.13, -k * 0.13);
  for (const spread of [1.2, Math.PI]) {
    for (let r = o.x || o.y ? 20 : 40; r < 1400; r += 14) {
      for (const d of steps) {
        if (Math.abs(d) > spread) continue;
        const a = angle + d;
        const x = o.x + Math.cos(a) * r * ratio, y = o.y + Math.sin(a) * r;
        if (!collides(x, y, w, h, 14, self)) return { x, y };
      }
    }
  }
  return { x: rnd(-400, 400), y: rnd(-300, 300) };
}

/* Affichage : chaque note est dessinée à sa position « vue » (r), qui glisse vers sa cible. */
function draw(n) {
  n.el.style.transform = `translate(${n.r.x}px, ${n.r.y}px) translate(-50%, -50%) rotate(${n.rot}deg) scale(${n.r.z})`;
}
function drawLinks() {
  notes.forEach((n) => {
    if (!n.path) return;
    const view = (m) => ({ x: m.r.x, y: m.r.y, w: m.w0 * m.r.z, h: m.h0 * m.r.z });
    n.path.setAttribute('d', curve(view(n.parent), view(n), n.k));
    n.path.style.strokeWidth = 1.6 * Math.max(0.35, n.r.z);
  });
}
let anim = 0;
function glide() {
  cancelAnimationFrame(anim);
  if (reduce.matches) { notes.forEach((n) => { n.r = { x: n.x, y: n.y, z: n.z }; draw(n); }); drawLinks(); return; }
  const from = new Map(notes.map((n) => [n, { ...n.r }]));
  const t0 = performance.now(), dur = 900;
  (function step(now) {
    const p = Math.min(1, (now - t0) / dur), e = 1 - (1 - p) ** 3;
    notes.forEach((n) => {
      const f = from.get(n);
      n.r = { x: f.x + (n.x - f.x) * e, y: f.y + (n.y - f.y) * e, z: f.z + (n.z - f.z) * e };
      draw(n);
    });
    drawLinks();
    if (p < 1) anim = requestAnimationFrame(step);
  })(t0);
}

// « Dézoom » : à chaque nouvelle réponse, les anciennes notes rapetissent et glissent vers
// les bords du tableau. Le centre se libère pour la nouvelle réponse ; rien ne s'efface.
const SHRINK = 0.84, PUSH = 0.6; // taille gardée ; part de la distance au bord gardée
function recede() {
  const { w: W, h: H } = area();
  const Ex = W / 2 - 20, Ey = H / 2 - (embedded ? 24 : 60); // le cadre visible, sans zoom
  notes.forEach((n) => {
    n.z = Math.max(0.62, n.z * SHRINK); // les plus anciennes restent lisibles
    const ex = Math.max(40, Ex - n.w0 * n.z / 2), ey = Math.max(30, Ey - n.h0 * n.z / 2);
    const rho = Math.hypot(n.x / ex, n.y / ey) || 1e-6;
    const next = 1 - (1 - Math.min(rho, 1)) * PUSH; // celles qui débordaient reviennent au bord
    n.x *= next / rho; n.y *= next / rho;
  });
  // Au bord, les notes se tassent : on les écarte doucement les unes des autres.
  for (let it = 0; it < 40; it++) {
    let moved = false;
    for (let i = 0; i < notes.length; i++) for (let j = i + 1; j < notes.length; j++) {
      const a = box(notes[i]), b = box(notes[j]);
      const ox = (a.w + b.w) / 2 + 6 - Math.abs(a.x - b.x), oy = (a.h + b.h) / 2 + 6 - Math.abs(a.y - b.y);
      if (ox <= 0 || oy <= 0) continue;
      moved = true;
      // On sépare selon l'axe qui demande le moins de mouvement.
      if (ox < oy) { const d = (a.x < b.x ? -1 : 1) * ox / 2; notes[i].x += d; notes[j].x -= d; }
      else { const d = (a.y < b.y ? -1 : 1) * oy / 2; notes[i].y += d; notes[j].y -= d; }
    }
    if (!moved) break;
  }
}

function fit() {
  const { w: W, h: H } = area();
  for (let pass = 0; pass < 6; pass++) {
    let mx = 1, my = 1;
    notes.forEach((n) => { const o = box(n); mx = Math.max(mx, Math.abs(o.x) + o.w / 2); my = Math.max(my, Math.abs(o.y) + o.h / 2); });
    scale = Math.max(0.3, Math.min(1, (W / 2 - 20) / mx, (H / 2 - (embedded ? 24 : 60)) / my));
    // En rétrécissant, la question peut recouvrir une note : on la déplace un peu plus loin,
    // et ses mots-clés la suivent pour que les traits restent courts.
    const hidden = notes.filter((n) => { const o = box(n); return onForm(o.x, o.y, o.w, o.h, scale); });
    if (!hidden.length) break;
    const move = (n, pos) => { n.x = pos.x; n.y = pos.y; };
    hidden.forEach((n) => { const o = box(n); move(n, place(o.w, o.h, Math.atan2(o.y, o.x), undefined, n)); });
    notes.filter((c) => c.parent && hidden.includes(c.parent) && !hidden.includes(c))
      .forEach((c) => { const o = box(c); move(c, place(o.w, o.h, Math.atan2(c.parent.y, c.parent.x), c.parent, c)); });
  }
  world.style.transform = `translate(${pan.x}px, ${pan.y}px) scale(${scale})`;
  glide();
}

// Point où le segment centre→cible sort du rectangle (w × h) autour du centre, plus une marge.
function edge(c, target, w, h, m = 8) {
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

// item : { theme, text, reply? } ; parent : la réponse dont découle un mot-clé
let group = 0;
function addNote(item, i, parent) {
  // Même texte déjà au tableau : dans la même réponse on l'ignore ; sinon il rejoint la nouvelle.
  const twin = notes.find((n) => simple(n.el.textContent) === simple(item.text));
  if (twin?.group === group) return twin;
  if (twin) erase(twin);
  const el = document.createElement('p');
  el.className = item.reply ? 'note r' : 'note';
  const color = `var(--c${themes[item.theme] ?? 0})`;
  el.style.setProperty('--ink', color);
  el.style.visibility = 'hidden';
  writeNote(el, item.text, !reduce.matches);
  world.append(el);
  const w0 = el.offsetWidth, h0 = el.offsetHeight;
  // La réponse se place au plus près du centre ; ses mots-clés, autour d'elle, plutôt vers l'extérieur.
  const { x, y } = parent
    ? place(w0, h0, Math.atan2(parent.y, parent.x) + rnd(-0.6, 0.6), parent)
    : place(w0, h0, rnd(0, Math.PI * 2));
  const note = { el, group, x, y, z: 1, w0, h0, rot: rnd(-2.5, 2.5).toFixed(1), r: { x, y, z: 1 }, parent: null, path: null };
  notes.push(note);
  draw(note);
  if (parent) {
    // Seuls les mots-clés sont reliés (à leur réponse) : pas de trait qui traverse le tableau.
    note.parent = parent; note.k = rnd(-0.12, 0.12);
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.style.stroke = color;
    p.style.animationDelay = `${reduce.matches ? 0 : i}ms`;
    links.append(p);
    note.path = p;
  }
  // Les mots s'écrivent les uns après les autres ; chaque note attend la précédente.
  const delay = reduce.matches ? 0 : i;
  el.querySelectorAll('span').forEach((s) => { s.style.animationDelay = `${delay + parseFloat(s.style.animationDelay || 0)}ms`; });
  setTimeout(() => { el.style.visibility = ''; chime(notes.length); }, delay);
  return note;
}

function erase(n) {
  const k = notes.indexOf(n);
  if (k >= 0) notes.splice(k, 1);
  notes.forEach((c) => { if (c.parent === n) { c.path?.remove(); c.path = null; c.parent = null; } });
  n.el.classList.add('gone'); n.path?.classList.add('gone');
  setTimeout(() => { n.el.remove(); n.path?.remove(); }, reduce.matches ? 0 : 700);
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

// La réponse rédigée s'écrit près du centre, ses mots-clés autour d'elle. Les réponses
// précédentes s'estompent, rapetissent et s'éloignent vers les bords (molette ou doigts pour les relire).
function showAnswer(r) {
  pan = { x: 0, y: 0 };
  view = null;
  notes.forEach((n) => n.el.classList.remove('focus', 'dim'));
  recede();
  group++;
  // Plus une réponse est ancienne, plus elle s'estompe, mais doucement : on peut la relire.
  notes.forEach((n) => { n.el.classList.add('old'); n.el.style.setProperty('--fade', Math.max(0.5, 1 - (group - n.group) * 0.14).toFixed(2)); });
  const main = addNote({ theme: r.notes[0]?.theme || 'profil', text: r.reply, reply: true }, 0);
  let t = reduce.matches ? 0 : r.reply.split(' ').length * 55 + 250;
  r.notes.forEach((n) => { addNote({ theme: n.theme, text: n.text }, t, main); t += reduce.matches ? 0 : 380; });
  fit();
  updateNav();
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

/* ---------- Se déplacer et zoomer : souris, molette, doigts ---------- */
const show = () => { world.style.transform = `translate(${pan.x}px, ${pan.y}px) scale(${scale})`; };
// Zoom centré sur un point de l'écran, pour relire les anciennes notes. Double-clic : vue d'ensemble.
function zoomAt(x, y, next) {
  const b = board.getBoundingClientRect();
  const cx = x - b.left - b.width / 2, cy = y - b.top - b.height / 2;
  next = Math.max(0.3, Math.min(4, next));
  pan = { x: cx - (cx - pan.x) * next / scale, y: cy - (cy - pan.y) * next / scale };
  scale = next;
  world.classList.add('free'); show();
  clearTimeout(zoomAt.t); zoomAt.t = setTimeout(() => world.classList.remove('free'), 150);
}
// La molette remonte le fil des réponses : vers le haut, la réponse précédente revient au
// premier plan ; vers le bas, on revient aux plus récentes. Aux deux bouts, la page défile
// normalement. Le pincement (ctrl + molette) garde le zoom libre.
let wheelSum = 0, wheelLock = 0;
board.addEventListener('wheel', (e) => {
  if (e.ctrlKey) {
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, scale * Math.exp(-e.deltaY * 0.01));
    return;
  }
  const dir = Math.sign(e.deltaY);
  const cur = view ?? group;
  const can = dir < 0 ? cur > firstGroup() : dir > 0 && cur < group;
  if (!can) { wheelSum = 0; return; }
  e.preventDefault();
  if (performance.now() < wheelLock) return;
  wheelSum += e.deltaY;
  if (Math.abs(wheelSum) < 40) return;
  wheelSum = 0; wheelLock = performance.now() + 450;
  step(dir < 0 ? -1 : 1);
}, { passive: false });
board.addEventListener('dblclick', (e) => { if (!e.target.closest('form')) { pan = { x: 0, y: 0 }; view = null; focusGroup(null); } });

/* ---------- Relire les réponses précédentes ---------- */
let view = null; // null : la dernière réponse ; sinon le numéro de la réponse mise en avant
const firstGroup = () => Math.min(group, ...notes.map((n) => n.group));
const nav = document.getElementById('nav'), olderBtn = document.getElementById('older'), newerBtn = document.getElementById('newer'), pos = document.getElementById('pos');
function updateNav() {
  const groups = [...new Set(notes.map((n) => n.group))].sort((a, b) => a - b);
  nav.hidden = groups.length < 2;
  const cur = view ?? group;
  pos.textContent = `${groups.indexOf(cur) + 1} / ${groups.length}`;
  olderBtn.disabled = cur <= groups[0];
  newerBtn.disabled = cur >= group;
}
function step(d) {
  const groups = [...new Set(notes.map((n) => n.group))].sort((a, b) => a - b);
  const k = groups.indexOf(view ?? group) + d;
  if (k < 0 || k >= groups.length) return;
  focusGroup(groups[k] === group ? null : groups[k]);
}
// Met une réponse au premier plan : on zoome dessus pour qu'elle retrouve sa taille,
// elle redevient bien visible, les autres s'estompent un peu plus.
function focusGroup(g) {
  view = g;
  if (g === null) {
    notes.forEach((n) => n.el.classList.remove('focus', 'dim'));
    pan = { x: 0, y: 0 }; fit(); updateNav();
    return;
  }
  const mine = notes.filter((n) => n.group === g);
  notes.forEach((n) => { n.el.classList.toggle('focus', n.group === g); n.el.classList.toggle('dim', n.group !== g); });
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, zMax = 0.1;
  mine.forEach((n) => { const o = box(n); x0 = Math.min(x0, o.x - o.w / 2); x1 = Math.max(x1, o.x + o.w / 2); y0 = Math.min(y0, o.y - o.h / 2); y1 = Math.max(y1, o.y + o.h / 2); zMax = Math.max(zMax, n.z); });
  const { w: W, h: H } = area();
  scale = Math.max(0.3, Math.min(1.6, 1 / zMax, (W - 80) / (x1 - x0 || 1), (H - (embedded ? 120 : 220)) / (y1 - y0 || 1)));
  // La réponse se place au-dessus de la question, qui reste au centre de l'écran.
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const below = Math.min(H / 2 - 40, (embedded ? 50 : 90) + (y1 - y0) * scale / 2);
  pan = { x: -cx * scale, y: -cy * scale - below };
  show(); updateNav();
}
olderBtn.addEventListener('click', () => step(-1));
newerBtn.addEventListener('click', () => step(1));

const touches = new Map();
let drag = null, pinch = null;
board.addEventListener('pointerdown', (e) => {
  if (e.target.closest('form')) return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  board.setPointerCapture(e.pointerId);
  if (touches.size === 2) {
    const [a, b] = [...touches.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: scale }; drag = null;
  } else {
    drag = { x: e.clientX - pan.x, y: e.clientY - pan.y };
    board.classList.add('drag');
  }
});
board.addEventListener('pointermove', (e) => {
  if (!touches.has(e.pointerId)) return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && touches.size === 2) {
    const [a, b] = [...touches.values()];
    zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinch.s * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d);
  } else if (drag) {
    pan = { x: e.clientX - drag.x, y: e.clientY - drag.y };
    show();
  }
});
const stop = (e) => {
  touches.delete(e.pointerId);
  if (touches.size < 2) pinch = null;
  drag = null; board.classList.remove('drag');
};
board.addEventListener('pointerup', stop);
board.addEventListener('pointercancel', stop);
addEventListener('resize', () => (view === null ? fit() : focusGroup(view)));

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
