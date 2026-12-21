// Réseau du jeu, gratuit :
//  - D'abord un salon WebSocket sur le worker Cloudflare du portfolio (fiable, même en 4G).
//  - En secours : WebRTC pair-à-pair via Trystero (mise en relation par des relais Nostr publics).
//  - « ?local » dans l'adresse : onglets du même navigateur reliés par BroadcastChannel (tests).
// L'écran (hôte) écoute sur les deux voies à la fois ; un téléphone prend la première qui marche.
// Interface commune : { id, send(msg, to?), onMsg(cb), onJoin(cb), onLeave(cb), peers(), leave(), via }
import { RELAY } from './source.js';

const q = new URLSearchParams(location.search);
export const isLocal = q.has('local');
const SALON = (q.get('salon') || RELAY).replace(/^http/, 'ws');

export async function connect(roomId, { host = false } = {}) {
  if (isLocal && !q.has('salon')) return localNet(roomId);
  const ws = await wsNet(roomId).catch(() => null);
  if (isLocal) return ws;
  if (!ws) return p2pNet(roomId);
  // L'écran ajoute la voie pair-à-pair en arrière-plan, sans attendre ses relais.
  return host ? both(ws, p2pNet(roomId).catch(() => null)) : ws;
}

// Salon WebSocket : se reconnecte tout seul si la connexion tombe.
function wsNet(roomId, timeout = 7000) {
  const id = sessionStorage.getItem('mc-net-id') || Math.random().toString(36).slice(2, 12);
  try { sessionStorage.setItem('mc-net-id', id); } catch { /* stockage indisponible */ }
  const url = `${SALON}/salon/${roomId}?id=${id}`;
  const peers = new Set(), msg = new Set(), join = new Set(), leave = new Set(), back = new Set();
  let ws = null, closed = false, ping = 0, retry = 0, again = 0;
  // Messages envoyés pendant une coupure (téléphone en veille, passage par l'app YouTube…) : gardés puis envoyés au retour.
  const outbox = [];
  const flush = () => { while (outbox.length && ws?.readyState === 1) ws.send(outbox.shift()); };
  const add = (p) => { if (p === id || peers.has(p)) return; peers.add(p); join.forEach((f) => f(p)); };
  const del = (p) => { if (peers.delete(p)) leave.forEach((f) => f(p)); };
  const api = {
    id, via: 'ws',
    send: (d, to) => {
      const s = JSON.stringify(to ? { to, d } : { d });
      if (ws?.readyState === 1) ws.send(s); else { outbox.push(s); if (outbox.length > 200) outbox.shift(); wake(); }
      return Promise.resolve();
    },
    onReconnect: (cb) => back.add(cb),
    onMsg: (cb) => msg.add(cb), onJoin: (cb) => join.add(cb), onLeave: (cb) => leave.add(cb),
    peers: () => [...peers],
    leave: () => { closed = true; clearInterval(ping); ws?.close(); },
  };
  return new Promise((resolve, reject) => {
    let first = true;
    // Au retour sur la page, on se reconnecte tout de suite au lieu d'attendre le prochain essai.
    var wake = () => { if (closed || first || (ws && ws.readyState <= 1)) return; clearTimeout(again); retry = 0; open(); };
    addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); });
    addEventListener('online', wake);
    addEventListener('pageshow', wake);
    const fail = setTimeout(() => { if (first) { closed = true; ws?.close(); reject(new Error('timeout')); } }, timeout);
    const open = () => {
      ws = new WebSocket(url);
      ws.onopen = () => {
        retry = 0;
        if (first) { first = false; clearTimeout(fail); resolve(api); } else back.forEach((f) => f());
        flush();
        clearInterval(ping); ping = setInterval(() => ws.readyState === 1 && ws.send('{"t":"ping"}'), 25000);
      };
      ws.onmessage = ({ data }) => {
        let m; try { m = JSON.parse(data); } catch { return; }
        if (m.t === 'peers') { const now = new Set(m.ids); [...peers].forEach((p) => !now.has(p) && del(p)); m.ids.forEach(add); }
        else if (m.t === 'join') add(m.id);
        else if (m.t === 'leave') del(m.id);
        else if (m.from && m.d !== undefined) { if (!peers.has(m.from)) add(m.from); msg.forEach((f) => f(m.d, m.from)); }
      };
      ws.onclose = () => {
        clearInterval(ping);
        if (first) { if (!closed) { first = false; clearTimeout(fail); reject(new Error('closed')); } return; }
        if (!closed) again = setTimeout(open, Math.min(5000, 400 * 2 ** retry++));
      };
    };
    open();
  });
}

// Les deux voies à la fois (écran) : les identifiants sont préfixés pour savoir par où répondre.
// `later` est une promesse : la seconde voie se branche quand elle est prête.
function both(first, later) {
  const ways = [{ net: first, pre: 'w:' }];
  const subs = { onMsg: [], onJoin: [], onLeave: [] };
  const attach = (w) => {
    subs.onMsg.forEach((cb) => w.net.onMsg((d, p) => cb(d, w.pre + p)));
    subs.onJoin.forEach((cb) => w.net.onJoin((p) => cb(w.pre + p)));
    subs.onLeave.forEach((cb) => w.net.onLeave((p) => cb(w.pre + p)));
  };
  later.then((n) => { if (n) { const w = { net: n, pre: 'p:' }; ways.push(w); attach(w); } });
  return {
    id: first.id, via: 'ws+p2p',
    send: (d, to) => {
      if (!to) return Promise.all(ways.map((w) => w.net.send(d)));
      const list = Array.isArray(to) ? to : [to];
      return Promise.all(ways.map((w) => {
        const t = list.filter((p) => p.startsWith(w.pre)).map((p) => p.slice(w.pre.length));
        return t.length ? w.net.send(d, t.length === 1 ? t[0] : t) : null;
      }));
    },
    onMsg: (cb) => { subs.onMsg.push(cb); ways.forEach((w) => w.net.onMsg((d, p) => cb(d, w.pre + p))); },
    onJoin: (cb) => { subs.onJoin.push(cb); ways.forEach((w) => w.net.onJoin((p) => cb(w.pre + p))); },
    onLeave: (cb) => { subs.onLeave.push(cb); ways.forEach((w) => w.net.onLeave((p) => cb(w.pre + p))); },
    onReconnect: (cb) => first.onReconnect?.(cb),
    peers: () => ways.flatMap((w) => w.net.peers().map((p) => w.pre + p)),
    leave: () => ways.forEach((w) => w.net.leave()),
  };
}

async function p2pNet(roomId) {
  const { joinRoom } = await import('trystero');
  const room = joinRoom({ appId: 'seiben007-music-contest-v1', identity: 'none' }, `mc-${roomId}`);
  const self = await room.getSelf();
  const act = room.makeAction('m');
  const peers = new Set();
  const join = new Set(), leave = new Set();
  room.onPeerJoin(({ peerId }) => { peers.add(peerId); join.forEach((f) => f(peerId)); });
  room.onPeerLeave(({ peerId }) => { peers.delete(peerId); leave.forEach((f) => f(peerId)); });
  room.onError?.((e) => console.warn('[music-contest]', e.code, e.message));
  return {
    id: self.peerId, via: 'p2p',
    send: (msg, to) => act.send(msg, to ? { target: to } : undefined).catch(() => {}),
    onMsg: (cb) => act.onMessage((data, { peerId }) => cb(data, peerId)),
    onJoin: (cb) => join.add(cb),
    onLeave: (cb) => leave.add(cb),
    peers: () => [...peers],
    leave: () => room.leave(),
  };
}

function localNet(roomId) {
  const id = Math.random().toString(36).slice(2, 10);
  const ch = new BroadcastChannel(`mc-${roomId}`);
  const peers = new Map(); // id → dernier signe de vie
  const msg = new Set(), join = new Set(), leave = new Set();
  const post = (o) => ch.postMessage({ ...o, from: id });
  const seen = (p) => {
    const isNew = !peers.has(p);
    peers.set(p, Date.now());
    if (isNew) join.forEach((f) => f(p));
    return isNew;
  };
  const gone = (p) => { if (peers.delete(p)) leave.forEach((f) => f(p)); };
  ch.onmessage = ({ data }) => {
    if (data.from === id) return;
    if (data.t === 'hi') { if (seen(data.from) || !data.ack) post({ t: 'hi', ack: true }); return; }
    if (data.t === 'bye') { gone(data.from); return; }
    if (data.t === 'ping') { seen(data.from); return; }
    if (data.t === 'm' && (!data.to || data.to === id || (Array.isArray(data.to) && data.to.includes(id)))) {
      seen(data.from);
      msg.forEach((f) => f(structuredClone(data.d), data.from));
    }
  };
  const ping = setInterval(() => {
    post({ t: 'ping' });
    const now = Date.now();
    peers.forEach((tm, p) => { if (now - tm > 6000) gone(p); });
  }, 1500);
  addEventListener('pagehide', () => post({ t: 'bye' }));
  setTimeout(() => post({ t: 'hi' }), 50);
  return {
    id,
    send: (d, to) => post({ t: 'm', d, to }),
    onMsg: (cb) => msg.add(cb),
    onJoin: (cb) => join.add(cb),
    onLeave: (cb) => leave.add(cb),
    peers: () => [...peers.keys()],
    leave: () => { clearInterval(ping); post({ t: 'bye' }); ch.close(); },
  };
}
