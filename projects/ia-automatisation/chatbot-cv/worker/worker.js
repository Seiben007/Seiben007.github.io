// Relais IA du chatbot « Aymeric ? » (Cloudflare Workers, offre gratuite).
// La page envoie seulement { question, history } : les consignes et la fiche sont
// ajoutées ici, donc ce relais ne peut pas servir d'IA « à tout faire » à d'autres.
// Ordre d'essai : Groq (si la clé GROQ_API_KEY existe), puis l'IA de Cloudflare.
import { buildMessages } from '../web/prompt.js';
import { vigie, vigieCron } from './suivi.js';
export { Vigie } from './suivi.js';

const ALLOWED = ['https://seiben007.github.io'];
const GROQ_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3-32b'];
const CF_MODELS = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/openai/gpt-oss-120b', '@cf/meta/llama-3.1-8b-instruct-fast'];
const PER_MINUTE = 15; // par adresse IP, au mieux (mémoire propre à chaque instance)

const hits = new Map();
function tooMany(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 60000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > PER_MINUTE;
}

const json = (data, status, cors) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// Texte de la réponse, quelle que soit la forme renvoyée par le modèle.
function textOf(r) {
  if (!r) return '';
  if (typeof r === 'string') return r;
  if (typeof r.response === 'string') return r.response;
  if (r.response && typeof r.response === 'object') return JSON.stringify(r.response);
  if (r.choices?.[0]?.message?.content) return r.choices[0].message.content;
  if (typeof r.output_text === 'string') return r.output_text;
  for (const o of r.output || []) for (const c of o.content || []) if (c.text) return c.text;
  return '';
}

async function groq(env, messages) {
  for (const model of GROQ_MODELS) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages, temperature: 0.7, max_tokens: 1200, response_format: { type: 'json_object' } }),
      });
      if (res.ok) {
        const t = textOf(await res.json());
        if (t.includes('{')) return { content: t, model };
      }
    } catch { /* réseau : on essaie le modèle suivant */ }
    // quota atteint ou modèle retiré : on essaie le suivant
  }
  return null;
}

async function workersAI(env, messages) {
  for (const model of CF_MODELS) {
    try {
      const input = model.includes('gpt-oss')
        ? { instructions: messages[0].content, input: messages[1].content }
        : { messages, max_tokens: 1200, temperature: 0.7 };
      const t = textOf(await env.AI.run(model, input));
      if (t.includes('{')) return { content: t, model };
    } catch { /* modèle indisponible ou quota du jour atteint */ }
  }
  return null;
}

// Music Contest : extrait de 30 s d'un titre, trouvé sur Deezer (API publique, sans clé).
// Le jeu en a besoin pour analyser la tonalité : la page ne peut pas lire l'extrait directement
// (Deezer n'autorise pas les autres sites à le lire). Réservé aux pages du portfolio.
// Deezer renvoie toujours quelque chose, même quand le morceau n'existe pas chez lui
// (« Squeezie Top 1 » donnait « Canard »). On ne garde un résultat que si tous les mots de son titre
// sont dans la recherche, et au moins un mot de l'artiste (ou un titre assez long pour être sûr).
const words = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\((feat|ft)[^)]*\)|\b(feat|ft)\.? .*$/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
function bestHit(q, list) {
  const qw = new Set(words(q));
  const ok = list.map((d) => {
    const tw = words(d.title_short || d.title), artist = words(d.artist?.name).some((w) => w.length > 1 && qw.has(w));
    if (!d.preview || !tw.length || !tw.every((w) => qw.has(w)) || (!artist && tw.join('').length < 12)) return null;
    return { d, artist, n: tw.length };
  }).filter(Boolean);
  // le bon artiste d'abord (pas une reprise), puis le titre le plus complet (« Get Lucky » plutôt que « Lucky »), puis le plus écouté
  ok.sort((a, b) => b.artist - a.artist || b.n - a.n || (b.d.rank || 0) - (a.d.rank || 0));
  return ok[0]?.d || null;
}

async function extrait(req, cors) {
  const q = (new URL(req.url).searchParams.get('q') || '').trim().slice(0, 160);
  if (!q) return json({ error: 'empty' }, 400, cors);
  const res = await fetch(`https://api.deezer.com/search?limit=15&q=${encodeURIComponent(q)}`);
  const hit = res.ok ? bestHit(q, (await res.json())?.data || []) : null;
  if (!hit?.preview) return json({ error: 'not found' }, 404, cors);
  const url = new URL(hit.preview);
  if (!url.hostname.endsWith('.dzcdn.net')) return json({ error: 'bad source' }, 502, cors);
  const audio = await fetch(url);
  if (!audio.ok) return json({ error: 'unavailable' }, 502, cors);
  return new Response(audio.body, {
    headers: {
      ...cors,
      'Content-Type': 'audio/mpeg',
      'Cache-Control': 'public, max-age=3600',
      'X-Title': encodeURIComponent(hit.title || ''),
      'X-Artist': encodeURIComponent(hit.artist?.name || ''),
      'Access-Control-Expose-Headers': 'X-Title, X-Artist',
    },
  });
}

// Salon du jeu Music Contest : relais WebSocket gratuit (Durable Object) entre l'écran et les téléphones.
// Chaque salle (code de 4 lettres) a son propre objet ; il ne garde rien, il fait suivre les messages.
// Message reçu : { to?: id | [id], d } → envoyé aux destinataires (ou à tous les autres) sous la forme { from, d }.
export class Salon {
  constructor(ctx) { this.ctx = ctx; }
  async fetch(req) {
    const id = (new URL(req.url).searchParams.get('id') || '').replace(/[^a-z0-9]/gi, '').slice(0, 24);
    if (!id) return new Response('id manquant', { status: 400 });
    const all = this.ctx.getWebSockets();
    if (all.length >= 40) return new Response('salle pleine', { status: 429 });
    for (const old of this.ctx.getWebSockets(id)) { try { old.close(4000, 'remplacé'); } catch { /* déjà fermé */ } }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [id]);
    const others = this.ctx.getWebSockets().filter((w) => w !== server).map((w) => this.ctx.getTags(w)[0]).filter((x) => x && x !== id);
    server.send(JSON.stringify({ t: 'peers', ids: [...new Set(others)] }));
    this.broadcast(server, { t: 'join', id });
    return new Response(null, { status: 101, webSocket: client });
  }
  broadcast(from, obj) {
    const s = JSON.stringify(obj);
    for (const w of this.ctx.getWebSockets()) if (w !== from) { try { w.send(s); } catch { /* fermé */ } }
  }
  webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 400000) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'ping') { ws.send('{"t":"pong"}'); return; }
    const from = this.ctx.getTags(ws)[0];
    const out = JSON.stringify({ from, d: m.d });
    const to = m.to ? (Array.isArray(m.to) ? m.to : [m.to]).slice(0, 40) : null;
    const targets = to ? to.flatMap((id) => this.ctx.getWebSockets(String(id))) : this.ctx.getWebSockets().filter((w) => w !== ws);
    for (const w of targets) { try { w.send(out); } catch { /* fermé */ } }
  }
  webSocketClose(ws) { this.left(ws); }
  webSocketError(ws) { this.left(ws); }
  left(ws) {
    const id = this.ctx.getTags(ws)[0];
    if (this.ctx.getWebSockets(id).some((w) => w !== ws && w.readyState === 1)) return; // reconnecté entre-temps
    this.broadcast(ws, { t: 'leave', id });
  }
}

export default {
  // Sondes de disponibilité de Vigie, toutes les 10 minutes
  async scheduled(_ev, env, ctx) { ctx.waitUntil(vigieCron(env)); },
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const path = new URL(req.url).pathname;
    if (path.startsWith('/vigie/')) return vigie(req, env, path);
    const salle = path.match(/^\/salon\/([A-Z]{4})$/);
    if (salle && req.method === 'GET') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket attendu', { status: 426 });
      if (!ALLOWED.includes(origin) && !(env.DEV && origin.startsWith('http://localhost'))) return new Response('forbidden', { status: 403 });
      if (!env.SALON) return new Response('indisponible', { status: 503 });
      return env.SALON.get(env.SALON.idFromName(salle[1])).fetch(req);
    }
    if (req.method === 'GET' && new URL(req.url).pathname === '/extrait') {
      const c = { 'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0], Vary: 'Origin' };
      if (!ALLOWED.includes(origin)) return json({ error: 'forbidden' }, 403, c);
      if (tooMany(req.headers.get('CF-Connecting-IP') || 'inconnu')) return json({ error: 'slow down' }, 429, c);
      try { return await extrait(req, c); } catch { return json({ error: 'unavailable' }, 502, c); }
    }
    const cors = { 'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0], 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST' || !ALLOWED.includes(origin)) return json({ error: 'forbidden' }, 403, cors);
    if (tooMany(req.headers.get('CF-Connecting-IP') || 'inconnu')) return json({ error: 'slow down' }, 429, cors);

    let body;
    try { body = await req.json(); } catch { return json({ error: 'bad request' }, 400, cors); }
    const question = typeof body?.question === 'string' ? body.question.trim().slice(0, 300) : '';
    const history = (Array.isArray(body?.history) ? body.history.slice(-8) : [])
      .filter((h) => h && typeof h.q === 'string' && typeof h.a === 'string')
      .map((h) => ({ q: h.q.slice(0, 300), a: h.a.slice(0, 700) }));
    if (!question) return json({ error: 'empty' }, 400, cors);

    const messages = buildMessages(question, history, 22000); // reste sous les limites gratuites de Groq
    let out = null;
    if (env.GROQ_API_KEY) out = await groq(env, messages);
    if (!out && env.AI) out = await workersAI(env, messages);
    if (!out) return json({ error: 'unavailable' }, 503, cors);
    return json(out, 200, cors); // { content, model } : le modèle sert au diagnostic
  },
};
