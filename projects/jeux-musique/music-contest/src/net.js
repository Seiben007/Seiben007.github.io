// Réseau pair-à-pair, sans serveur et gratuit.
//  - En ligne : WebRTC via Trystero (la mise en relation passe par des relais Nostr publics).
//  - « ?local » dans l'adresse : onglets du même navigateur reliés par BroadcastChannel
//    (pratique pour tester le jeu seul).
// Interface commune : { id, send(msg, to?), onMsg(cb), onJoin(cb), onLeave(cb), peers(), leave() }

export const isLocal = new URLSearchParams(location.search).has('local');

export async function connect(roomId) {
  return isLocal ? localNet(roomId) : p2pNet(roomId);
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
    id: self.peerId,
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
