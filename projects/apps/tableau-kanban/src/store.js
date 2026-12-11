// Données d'un tableau + synchronisation pair-à-pair.
// Chaque entité (méta, colonne, carte, étiquette, membre) porte une horloge `t` :
// la version la plus récente gagne (« last writer wins »). Les suppressions sont
// des pierres tombales (`del: true`), pour qu'un pair hors-ligne ne les ressuscite pas.
import { connect } from './net.js';

const KINDS = ['cols', 'cards', 'labels', 'members'];
const INDEX = 'kanban-index';
let clock = 0;
const tick = () => (clock = Math.max(Date.now(), clock + 1));
const newer = (a, b) => !b || a.t > b.t || (a.t === b.t && (a.by || '') > (b.by || ''));

export const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

export function listBoards() {
  try { return JSON.parse(localStorage.getItem(INDEX)) || []; } catch { return []; }
}
function saveIndex(list) { localStorage.setItem(INDEX, JSON.stringify(list)); }
export function forgetBoard(id) {
  saveIndex(listBoards().filter((b) => b.id !== id));
  localStorage.removeItem('kanban-b-' + id);
}
export function loadBoardData(id) {
  try { return JSON.parse(localStorage.getItem('kanban-b-' + id)); } catch { return null; }
}

export function openBoard(id, me, { online = true } = {}) {
  const key = 'kanban-b-' + id;
  const empty = () => ({ id, meta: null, cols: {}, cards: {}, labels: {}, members: {} });
  let d = loadBoardData(id) || empty();
  for (const k of KINDS) d[k] ||= {};
  const subs = new Set();
  const peers = new Map(); // peerId → profil
  let net = null, saveT = 0;

  const save = () => { clearTimeout(saveT); saveT = setTimeout(writeNow, 120); };
  function writeNow() {
      clearTimeout(saveT);
      localStorage.setItem(key, JSON.stringify(d));
      if (!d.meta) return;
      const stats = counts();
      const list = listBoards().filter((b) => b.id !== id);
      list.unshift({ id, name: d.meta.name, emoji: d.meta.emoji, theme: d.meta.theme, cards: stats.total, done: stats.done, at: Date.now() });
      saveIndex(list);
  }
  const emit = (why) => subs.forEach((f) => f(why));

  function apply(kind, o) {
    if (kind === 'meta') {
      if (!newer(o, d.meta)) return false;
      d.meta = o; return true;
    }
    if (!KINDS.includes(kind) || !o?.id) return false;
    if (!newer(o, d[kind][o.id])) return false;
    d[kind][o.id] = o; return true;
  }

  // Modification locale : horodatée, appliquée, enregistrée et diffusée
  function put(kind, o, why = kind) {
    const obj = { ...o, t: tick(), by: me.id };
    apply(kind, obj);
    save();
    net?.send({ k: 'put', kind, o: obj });
    emit(why);
    return obj;
  }
  function putMany(list, why) {
    const out = list.map(([kind, o]) => [kind, { ...o, t: tick(), by: me.id }]);
    out.forEach(([kind, o]) => apply(kind, o));
    save();
    net?.send({ k: 'many', list: out });
    emit(why);
  }

  function merge(snap) {
    let changed = false;
    if (snap.meta) changed = apply('meta', snap.meta) || changed;
    for (const k of KINDS) for (const o of Object.values(snap[k] || {})) changed = apply(k, o) || changed;
    return changed;
  }

  const live = (k) => Object.values(d[k]).filter((x) => !x.del);
  const byOrder = (a, b) => a.order - b.order || (a.id < b.id ? -1 : 1);
  function counts() {
    const cols = live('cols');
    const done = new Set(cols.filter((c) => c.done).map((c) => c.id));
    const alive = new Set(cols.map((c) => c.id));
    const cards = live('cards').filter((c) => alive.has(c.col));
    return { total: cards.length, done: cards.filter((c) => done.has(c.col)).length };
  }

  async function goOnline() {
    try { net = await connect(id); } catch (e) { console.warn(e); return; }
    const hello = () => ({ k: 'hi', me });
    net.onJoin((p) => { net.send(hello(), p); net.send({ k: 'snap', d }, p); });
    net.onLeave((p) => { peers.delete(p); emit('peers'); });
    net.onMsg((m, from) => {
      if (!m || typeof m !== 'object') return;
      if (m.k === 'hi') { peers.set(from, m.me); emit('peers'); return; }
      if (m.k === 'bye') { peers.delete(from); emit('peers'); return; }
      if (m.k === 'focus') { const p = peers.get(from); if (p) { p.focus = m.card; emit('peers'); } return; }
      let ch = false;
      if (m.k === 'put') ch = apply(m.kind, m.o);
      else if (m.k === 'many') m.list.forEach(([kind, o]) => { ch = apply(kind, o) || ch; });
      else if (m.k === 'snap') ch = merge(m.d);
      if (ch) { save(); emit('remote'); }
    });
    net.send(hello());
    emit('online');
  }
  if (online) goOnline();

  return {
    get data() { return d; },
    get meta() { return d.meta; },
    cols: () => live('cols').sort(byOrder),
    cards: (col) => live('cards').filter((c) => c.col === col).sort(byOrder),
    card: (cid) => d.cards[cid],
    labels: () => live('labels').sort(byOrder),
    members: () => live('members'),
    counts,
    put, putMany, merge,
    replaceAll(snap) { // import JSON : tout est réécrit avec une horloge neuve
      const list = [];
      if (snap.meta) list.push(['meta', { ...snap.meta }]);
      for (const k of KINDS) for (const o of Object.values(snap[k] || {})) list.push([k, { ...o }]);
      putMany(list, 'import');
    },
    peers: () => [...peers.values()],
    online: () => !!net,
    focus(card) { net?.send({ k: 'focus', card }); },
    hello(profile) { Object.assign(me, profile); net?.send({ k: 'hi', me }); },
    on(f) { subs.add(f); return () => subs.delete(f); },
    flush: writeNow,
    close() { writeNow(); try { net?.send({ k: 'bye' }); net?.leave(); } catch {} subs.clear(); },
  };
}

// Ordre fractionnaire : un nombre entre deux voisins, sans renuméroter les autres
export function between(a, b) {
  if (a == null && b == null) return 1000;
  if (a == null) return b - 1000;
  if (b == null) return a + 1000;
  return (a + b) / 2;
}
