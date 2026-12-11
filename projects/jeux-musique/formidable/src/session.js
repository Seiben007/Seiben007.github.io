// Logique de partie. L'hôte (celui qui a créé la room) arbitre : il tient le score, le chrono,
// choisit les mots et vérifie les réponses. Les autres joueurs envoient leurs actions à l'hôte.
// Si l'hôte part, le joueur suivant dans la liste reprend le rôle et la room revient au salon.

import { WORDS, parseCustom, norm, levenshtein } from './words.js';
import { getLang } from './i18n.js';

export const DEFAULT_SETTINGS = { rounds: 3, time: 90, choices: 3, hints: 2, max: 8, lang: getLang(), custom: '', customOnly: false };
export const LIMITS = { rounds: [1, 8], time: [30, 240], choices: [1, 5], hints: [0, 4], max: [2, 12] };
const CHOOSE_MS = 15000, REVEAL_MS = 6500, COUNT_MS = 3800;

export function createSession(net, profile, { host = false, ui }) {
  const me = net.id;
  let state = null; // dernier état public reçu
  let H = null; // état complet (hôte seulement)
  let joinTimer = null;
  const pendingOps = new Map();
  let myWord = null, myChoices = null;
  let lastChat = 0;

  /* ---------- Acheminement ---------- */
  const deliver = (msg, from) => (H ? onHostMsg(msg, from) : null);
  const toHost = (msg) => {
    if (H) onHostMsg(msg, me);
    else if (state) net.send(msg, state.hostId);
    else net.send(msg);
  };
  const toAll = (msg) => { net.send(msg); onClientMsg(msg, me); };
  const toPeer = (msg, id) => (id === me ? onClientMsg(msg, me) : net.send(msg, id));

  net.onMsg((msg, from) => {
    if (!msg || typeof msg !== 'object') return;
    if (H && ['hello', 'guess', 'pick', 'settings', 'start', 'again'].includes(msg.k)) { deliver(msg, from); return; }
    onClientMsg(msg, from);
  });
  net.onJoin((peer) => net.send({ k: 'hello', profile }, peer));
  net.onLeave((peer) => {
    if (H) { removePlayer(peer); return; }
    if (state && peer === state.hostId) migrate();
  });

  /* ---------- Côté joueur ---------- */
  function onClientMsg(msg, from) {
    switch (msg.k) {
      case 'state': {
        if (!H && state && from !== state.hostId && from !== msg.s.hostId) return;
        clearTimeout(joinTimer);
        const prev = state;
        state = { ...msg.s, at: performance.now() };
        if (!state.players.some((p) => p.id === me) && !H) net.send({ k: 'hello', profile }, state.hostId);
        // Nouvelle manche de sculpture : on rattrape ce qui a déjà été fait si on arrive en cours
        if (state.turnId !== prev?.turnId) { myWord = null; myChoices = null; }
        if (state.phase === 'draw' && state.drawerId !== me && (prev?.turnId !== state.turnId || prev?.phase !== 'draw') && prev?.phase !== 'choose') {
          toPeer({ k: 'needlog', turnId: state.turnId }, state.drawerId);
        }
        ui.onState(state, prev);
        const buf = pendingOps.get(state.turnId);
        if (buf && (state.phase === 'draw' || state.phase === 'reveal')) { pendingOps.delete(state.turnId); ui.onOps(buf); }
        break;
      }
      case 'chat': ui.onChat(msg.m); break;
      case 'choices': myChoices = msg.words; ui.onChoices(msg.words); break;
      case 'word': myWord = msg.word; ui.onWord(msg.word); break;
      case 'ops':
        if (from === me) return;
        if (state && msg.turnId === state.turnId && (state.phase === 'draw' || state.phase === 'reveal')) ui.onOps(msg.ops);
        else { const b = pendingOps.get(msg.turnId) || []; b.push(...msg.ops); pendingOps.set(msg.turnId, b); }
        break;
      case 'needlog':
        if (state && state.drawerId === me && msg.turnId === state.turnId) net.send({ k: 'log', turnId: msg.turnId, ops: ui.getLog() }, from);
        break;
      case 'log': if (state && msg.turnId === state.turnId) ui.onLog(msg.ops); break;
      case 'full': ui.onError('full'); break;
      default: break;
    }
  }

  // L'hôte est parti : le premier joueur encore là reprend la room
  function migrate() {
    const old = state.hostId;
    const alive = new Set([...net.peers(), me]);
    const next = state.players.find((p) => p.id !== old && alive.has(p.id));
    if (!next) return;
    if (next.id !== me) { state = { ...state, hostId: next.id }; return; }
    H = {
      players: state.players.filter((p) => p.id !== old).map((p) => ({ ...p, guessed: false })),
      settings: { ...state.settings }, phase: 'lobby', round: 0, order: [], idx: -1, turnId: state.turnId + 1, used: new Set(),
      turn: null, ends: 0, reveal: null,
    };
    sys('g.newHost', profileOf(me).name);
    broadcast();
    startTick();
  }

  /* ---------- Côté hôte ---------- */
  const profileOf = (id) => H.players.find((p) => p.id === id) || { name: '?' };
  function sys(key, name, extra = {}) { toAll({ k: 'chat', m: { kind: 'sys', key, name, ...extra } }); }

  function publicState() {
    const tr = H.turn;
    return {
      hostId: me, phase: H.phase, settings: H.settings, round: H.round,
      players: H.players.map(({ id, name, avatar, score, guessed, gain }) => ({ id, name, avatar, score, guessed, gain })),
      turnId: H.turnId, drawerId: tr?.drawer ?? null,
      mask: tr?.mask ?? null, remaining: Math.max(0, H.ends - Date.now()), duration: H.duration || 0,
      reveal: H.reveal,
    };
  }
  const broadcast = () => toAll({ k: 'state', s: publicState() });

  function addPlayer(id, prof) {
    const name = String(prof?.name || '???').slice(0, 16);
    const avatar = prof?.avatar || { color: 0, eyes: 0, mouth: 0, hat: 0 };
    const ex = H.players.find((p) => p.id === id);
    if (ex) { Object.assign(ex, { name, avatar }); broadcast(); return; }
    if (H.players.length >= H.settings.max) { net.send({ k: 'full' }, id); return; }
    H.players.push({ id, name, avatar, score: 0, guessed: false, gain: 0 });
    // Arrivé en cours de partie : il sculptera aussi pendant cette manche
    if (H.phase !== 'lobby' && H.phase !== 'podium' && !H.order.includes(id)) H.order.push(id);
    if (id !== me) sys('g.joined', name);
    broadcast();
  }
  function removePlayer(id) {
    const p = H.players.find((x) => x.id === id);
    if (!p) return;
    H.players = H.players.filter((x) => x.id !== id);
    sys('g.left', p.name);
    if (H.phase !== 'lobby' && H.phase !== 'podium' && H.players.length < 2) {
      H.phase = 'lobby'; H.turn = null; H.reveal = null;
      sys('g.backLobby');
    } else if (H.turn && H.turn.drawer === id && (H.phase === 'draw' || H.phase === 'choose')) endTurn('g.drawerLeft');
    else if (H.phase === 'draw' && H.players.filter((x) => x.id !== H.turn.drawer).every((x) => x.guessed)) endTurn('g.allFound');
    broadcast();
  }

  function onHostMsg(msg, from) {
    switch (msg.k) {
      case 'hello': addPlayer(from, msg.profile); break;
      case 'settings': if (from === me && H.phase === 'lobby') { H.settings = clampSettings({ ...H.settings, ...msg.patch }); broadcast(); } break;
      case 'start': if (from === me) start(); break;
      case 'again': if (from === me) { H.phase = 'lobby'; H.turn = null; H.reveal = null; broadcast(); } break;
      case 'pick': if (H.phase === 'choose' && H.turn.drawer === from && msg.turnId === H.turnId) startDraw(H.turn.choices[msg.i] ?? H.turn.choices[0]); break;
      case 'guess': guess(from, String(msg.text || '').slice(0, 100)); break;
      default: break;
    }
  }

  function clampSettings(s) {
    for (const [k, [lo, hi]] of Object.entries(LIMITS)) s[k] = Math.min(hi, Math.max(lo, Math.round(Number(s[k]) || lo)));
    s.lang = s.lang === 'en' ? 'en' : 'fr';
    s.custom = String(s.custom || '').slice(0, 4000);
    s.customOnly = !!s.customOnly;
    return s;
  }

  function start() {
    if (H.players.length < 2 || (H.phase !== 'lobby' && H.phase !== 'podium')) return;
    H.players.forEach((p) => { p.score = 0; p.guessed = false; p.gain = 0; });
    H.used = new Set();
    H.round = 1; H.order = H.players.map((p) => p.id); H.idx = -1;
    H.phase = 'countdown'; H.ends = Date.now() + COUNT_MS; H.duration = COUNT_MS; H.turn = null; H.reveal = null;
    broadcast();
  }

  function pickWords(n) {
    const custom = parseCustom(H.settings.custom);
    const base = WORDS[H.settings.lang];
    let pool = H.settings.customOnly && custom.length >= n ? custom : [...base, ...custom, ...custom];
    let fresh = pool.filter((w) => !H.used.has(norm(w)));
    if (fresh.length < n) { H.used.clear(); fresh = pool; }
    const out = [];
    while (out.length < n && fresh.length) {
      const w = fresh.splice(Math.floor(Math.random() * fresh.length), 1)[0];
      if (!out.some((o) => norm(o) === norm(w))) out.push(w);
    }
    return out;
  }

  function nextTurn() {
    H.idx++;
    if (H.idx >= H.order.length) {
      H.round++; H.idx = 0; H.order = H.players.map((p) => p.id);
      if (H.round > H.settings.rounds) { H.players.forEach((p) => { p.guessed = false; }); H.phase = 'podium'; H.turn = null; H.reveal = null; broadcast(); return; }
    }
    const drawer = H.order[H.idx];
    if (!H.players.some((p) => p.id === drawer)) { nextTurn(); return; }
    H.players.forEach((p) => { p.guessed = false; p.gain = 0; });
    H.turnId++;
    H.turn = { drawer, choices: pickWords(H.settings.choices), word: null, mask: null, found: 0 };
    H.phase = 'choose'; H.ends = Date.now() + CHOOSE_MS; H.duration = CHOOSE_MS; H.reveal = null;
    broadcast();
    toPeer({ k: 'choices', words: H.turn.choices, turnId: H.turnId }, drawer);
  }

  function startDraw(word) {
    const tr = H.turn;
    tr.word = word;
    tr.mask = [...word].map((c) => (/[\p{L}\p{N}]/u.test(c) ? '_' : c));
    const letters = tr.mask.map((c, i) => (c === '_' ? i : -1)).filter((i) => i >= 0);
    const n = Math.min(H.settings.hints, Math.floor(letters.length / 2));
    tr.hints = Array.from({ length: n }, (_, k) => ({ at: (k + 1) / (n + 1), done: false }));
    tr.letters = letters;
    H.phase = 'draw'; H.duration = H.settings.time * 1000; H.ends = Date.now() + H.duration;
    H.used.add(norm(word));
    toPeer({ k: 'word', word, turnId: H.turnId }, tr.drawer);
    broadcast();
  }

  function guess(from, text) {
    const p = H.players.find((x) => x.id === from);
    if (!p || !text.trim()) return;
    const now = Date.now();
    if (p.lastMsg && now - p.lastMsg < 250) return;
    p.lastMsg = now;
    const msg = { kind: 'msg', id: from, name: p.name, text };
    if (H.phase !== 'draw') { toAll({ k: 'chat', m: msg }); return; }
    const tr = H.turn;
    // Le sculpteur et ceux qui ont trouvé discutent entre eux
    if (from === tr.drawer || p.guessed) {
      const scope = [tr.drawer, ...H.players.filter((x) => x.guessed).map((x) => x.id)];
      if (from === tr.drawer && norm(text).includes(norm(tr.word))) return;
      scope.forEach((id) => toPeer({ k: 'chat', m: { ...msg, kind: 'found-msg' } }, id));
      return;
    }
    const a = norm(text), b = norm(tr.word);
    if (a === b) {
      p.guessed = true;
      const left = Math.max(0, H.ends - now) / H.duration;
      const pts = Math.round((100 + 400 * left + (tr.found === 0 ? 50 : 0)) / 5) * 5;
      tr.found++;
      p.score += pts; p.gain = pts;
      const d = H.players.find((x) => x.id === tr.drawer);
      if (d) { const dp = Math.round(250 / Math.max(1, H.players.length - 1) / 5) * 5; d.score += dp; d.gain = (d.gain || 0) + dp; }
      sys('g.found', p.name, { good: true });
      toPeer({ k: 'chat', m: { kind: 'sys', key: 'g.youFound', good: true } }, from);
      if (H.players.filter((x) => x.id !== tr.drawer).every((x) => x.guessed)) endTurn('g.allFound');
      else broadcast();
      return;
    }
    toAll({ k: 'chat', m: msg });
    if (b.length >= 4 && levenshtein(a, b) === 1) toPeer({ k: 'chat', m: { kind: 'close', text } }, from);
  }

  function endTurn(reason) {
    const tr = H.turn;
    if (!tr) return;
    if (!tr.word) reason = reason === 'g.drawerLeft' ? reason : 'g.skipped';
    const gains = Object.fromEntries(H.players.map((p) => [p.id, p.gain || 0]));
    H.reveal = { word: tr.word, reason, gains, drawer: tr.drawer };
    H.phase = 'reveal'; H.ends = Date.now() + REVEAL_MS; H.duration = REVEAL_MS;
    broadcast();
  }

  let tick = null, lastBroadcast = 0;
  function startTick() {
    clearInterval(tick);
    tick = setInterval(() => {
      if (!H) return;
      const now = Date.now();
      if (H.phase === 'countdown' && now >= H.ends) { nextTurn(); return; }
      if (H.phase === 'choose' && now >= H.ends) { startDraw(H.turn.choices[0]); return; }
      if (H.phase === 'draw') {
        const tr = H.turn, el = 1 - (H.ends - now) / H.duration;
        let changed = false;
        tr.hints.forEach((h) => {
          if (h.done || el < h.at) return;
          h.done = true;
          const hidden = tr.letters.filter((i) => tr.mask[i] === '_');
          if (hidden.length > 1) { const i = hidden[Math.floor(Math.random() * hidden.length)]; tr.mask[i] = tr.word[i]; changed = true; }
        });
        if (now >= H.ends) { endTurn('g.timeUp'); return; }
        if (changed) { broadcast(); lastBroadcast = now; return; }
      }
      if (H.phase === 'reveal' && now >= H.ends) { nextTurn(); return; }
      if (['countdown', 'choose', 'draw', 'reveal'].includes(H.phase) && now - lastBroadcast > 2000) { broadcast(); lastBroadcast = now; }
    }, 200);
  }

  /* ---------- Démarrage ---------- */
  if (host) {
    H = { players: [], settings: clampSettings({ ...DEFAULT_SETTINGS, lang: getLang() }), phase: 'lobby', round: 0, order: [], idx: -1, turnId: 0, used: new Set(), turn: null, ends: 0, reveal: null };
    // Attend que l'interface ait reçu l'objet session avant le premier état
    setTimeout(() => { addPlayer(me, profile); startTick(); }, 0);
  } else {
    net.send({ k: 'hello', profile });
    joinTimer = setTimeout(() => { if (!state) ui.onError('noRoom'); }, 20000);
  }

  return {
    me,
    get state() { return state; },
    get isHost() { return !!H; },
    get word() { return myWord; },
    get choices() { return myChoices; },
    setSettings: (patch) => toHost({ k: 'settings', patch }),
    start: () => toHost({ k: 'start' }),
    again: () => toHost({ k: 'again' }),
    pick: (i) => toHost({ k: 'pick', i, turnId: state?.turnId }),
    guess: (text) => {
      const now = Date.now();
      if (now - lastChat < 250) return;
      lastChat = now;
      toHost({ k: 'guess', text });
    },
    sendOps: (ops) => { if (state) net.send({ k: 'ops', turnId: state.turnId, ops }); },
    leave: () => { clearInterval(tick); clearTimeout(joinTimer); net.leave(); },
  };
}
