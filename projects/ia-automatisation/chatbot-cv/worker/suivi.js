// Vigie : suivi de sites (visites, performance, réseau, disponibilité), sur l'offre gratuite de Cloudflare.
//
// Sécurité :
//  - chaque site a son propre Durable Object : ses données ne sont jamais rangées avec celles d'un autre ;
//  - le propriétaire crée sa paire de clés dans son navigateur et n'envoie ici que la clé publique ;
//    le traceur chiffre la visite avant de l'envoyer, et ce relais chiffre la position (qu'il est seul
//    à connaître) avec la même clé : il ne garde que des blocs illisibles, jamais l'adresse IP ;
//  - pour lire, il faut un jeton secret dont seul le hachage SHA-256 est gardé ici ;
//  - une visite n'est acceptée que si elle vient du site déclaré (en-tête Origin) ;
//  - tailles, débits et nombre de sites sont plafonnés.
// Le site vitrine (DEMO_ORIGIN) est l'exception publique : il n'envoie que des données anonymes
// (aucun identifiant, position arrondie à ~10 km), que tout le monde peut voir dans l'appli.
import { DurableObject } from 'cloudflare:workers';

export const DEMO_ORIGIN = 'https://seiben007.github.io';
const APP_ORIGINS = ['https://seiben007.github.io'];
const DAY = 86400000;
const KEEP_EVENTS = 90 * DAY, MAX_EVENTS = 20000, KEEP_PROBES = 14 * DAY, MAX_SITES = 200, PROBED = 25;

const te = new TextEncoder();
const b64e = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64d = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', te.encode(s)));

// Chiffre pour la clé publique du site : ECDH P-256 éphémère → HKDF-SHA-256 → AES-256-GCM.
// Format : base64url(clé publique éphémère 65 o | IV 12 o | texte chiffré).
async function seal(pubB64, obj) {
  const pub = await crypto.subtle.importKey('raw', b64d(pubB64), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, eph.privateKey, 256);
  const hk = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: te.encode('vigie-v1') }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(obj))));
  const epk = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const out = new Uint8Array(epk.length + 12 + ct.length);
  out.set(epk); out.set(iv, epk.length); out.set(ct, epk.length + 12);
  return b64e(out);
}

const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : undefined);
const num = (v, max) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v * 1000) / 1000, max) : undefined);
// Champs admis pour une visite en clair (vitrine) : rien qui identifie la personne.
function clean(e, kind) {
  if (!e || typeof e !== 'object') return null;
  const o = { p: str(e.p, 80), du: num(e.du, 7200), er: num(e.er, 99) };
  if (kind === 'v') Object.assign(o, {
    r: str(e.r, 60), d: ['m', 't', 'd'].includes(e.d) ? e.d : undefined, l: str(e.l, 2), n: e.n ? 1 : 0,
    ttfb: num(e.ttfb, 60000), load: num(e.load, 120000), lcp: num(e.lcp, 120000), cls: num(e.cls, 10),
    ct: str(e.ct, 8), dl: num(e.dl, 10000), rtt: num(e.rtt, 10000), pr: str(e.pr, 12), dk: e.dk ? 1 : 0,
  });
  return JSON.parse(JSON.stringify(o));
}
// Ce que seul le relais sait : la région du visiteur (selon Cloudflare) et le chemin réseau.
function where(cf, exact) {
  const r = (x, k) => (typeof x === 'string' || typeof x === 'number' ? Math.round(Number(x) * k) / k : undefined);
  const g = { cc: cf?.country, co: cf?.colo, hp: cf?.httpProtocol, tl: cf?.tlsVersion };
  if (exact) Object.assign(g, { la: r(cf?.latitude, 100), lo: r(cf?.longitude, 100), ci: cf?.city, as: cf?.asOrganization });
  else Object.assign(g, { la: r(cf?.latitude, 10), lo: r(cf?.longitude, 10) });
  return JSON.parse(JSON.stringify(g));
}
const key = (p, t) => p + t.toString(36).padStart(9, '0') + Math.random().toString(36).slice(2, 6);

// Un site (ou la vitrine, ou le registre des sites) : un Durable Object, une base SQLite à lui.
export class Vigie extends DurableObject {
  // --- un site ---
  async init(origin, pub, th) {
    if (await this.ctx.storage.get('cfg')) return false;
    await this.ctx.storage.put('cfg', { origin, pub, th, at: Date.now() });
    return true;
  }
  async collect(demo, origin, kind, body, cf) {
    const cfg = await this.ctx.storage.get('cfg');
    if (demo ? origin !== DEMO_ORIGIN : !cfg || origin !== cfg.origin) return false;
    const t = Date.now();
    let ev;
    if (demo) {
      const e = clean(body, kind);
      if (!e) return false;
      ev = { t, k: kind, ...e, ...where(cf, false) };
    } else {
      if (typeof body !== 'string' || body.length > 3000) return false;
      ev = { t, k: kind, c: body, g: await seal(cfg.pub, where(cf, true)) };
    }
    await this.ctx.storage.put(key('e', t), ev);
    if (Math.random() < 0.02) await this.prune();
    return true;
  }
  async probe(p) {
    await this.ctx.storage.put(key('p', p.t), p);
    if (p.h) await this.ctx.storage.put('head', p.h);
  }
  async prune() {
    const now = Date.now();
    for (const [pre, keep] of [['e', KEEP_EVENTS], ['p', KEEP_PROBES]]) {
      const old = await this.ctx.storage.list({ prefix: pre, end: pre + (now - keep).toString(36).padStart(9, '0'), limit: 1000 });
      if (old.size) await this.ctx.storage.delete([...old.keys()]);
    }
    const all = await this.ctx.storage.list({ prefix: 'e', limit: MAX_EVENTS + 1000 });
    if (all.size > MAX_EVENTS) await this.ctx.storage.delete([...all.keys()].slice(0, Math.min(1000, all.size - MAX_EVENTS)));
  }
  async read(demo, token, since) {
    const cfg = await this.ctx.storage.get('cfg');
    if (!demo) {
      if (!cfg) return null;
      if (typeof token !== 'string' || token.length < 32) return null;
      const a = te.encode(await sha256(token)), b = te.encode(cfg.th);
      if (a.length !== b.length || !crypto.subtle.timingSafeEqual(a, b)) return null;
    }
    const from = Math.max(Number(since) || 0, Date.now() - KEEP_EVENTS);
    const start = (p) => p + from.toString(36).padStart(9, '0');
    const ev = await this.ctx.storage.list({ prefix: 'e', start: start('e'), limit: 10000 });
    const pr = await this.ctx.storage.list({ prefix: 'p', start: start('p'), limit: 3000 });
    return { origin: cfg ? cfg.origin : DEMO_ORIGIN, events: [...ev.values()], probes: [...pr.values()], head: await this.ctx.storage.get('head') || null };
  }
  async wipe(token) {
    if (!(await this.read(false, token, Date.now()))) return false;
    await this.ctx.storage.deleteAll();
    return true;
  }
  // --- le registre (nom 'registre') : la liste des sites à sonder ---
  async add(id, origin) {
    const list = (await this.ctx.storage.get('sites')) || [];
    if (list.length >= MAX_SITES) return false;
    list.push({ id, origin });
    await this.ctx.storage.put('sites', list);
    return true;
  }
  async remove(id) {
    const list = (await this.ctx.storage.get('sites')) || [];
    await this.ctx.storage.put('sites', list.filter((s) => s.id !== id));
  }
  async sites() { return (await this.ctx.storage.get('sites')) || []; }
}

const site = (env, id) => env.VIGIE.get(env.VIGIE.idFromName(id === 'demo' ? 'demo' : 'site:' + id));
const registry = (env) => env.VIGIE.get(env.VIGIE.idFromName('registre'));

// Une sonde : statut, temps de réponse, et les en-têtes de sécurité HTTP présents.
async function probeOnce(origin) {
  const t = Date.now();
  try {
    const res = await fetch(origin + '/', { redirect: 'manual', signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'Vigie-uptime/1.0' } });
    const ms = Date.now() - t;
    const h = {};
    for (const n of ['strict-transport-security', 'content-security-policy', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'permissions-policy', 'server']) {
      const v = res.headers.get(n); if (v) h[n] = v.slice(0, 120);
    }
    await res.body?.cancel();
    return { t, s: res.status, ms, h };
  } catch { return { t, s: 0, ms: Date.now() - t }; }
}

export async function vigieCron(env) {
  if (!env.VIGIE) return;
  const list = [{ id: 'demo', origin: DEMO_ORIGIN }, ...(await registry(env).sites()).slice(0, PROBED)];
  await Promise.all(list.map(async (s) => site(env, s.id).probe(await probeOnce(s.origin))));
}

const hits = new Map();
function tooMany(ip, n, per) {
  const now = Date.now(), k = ip + per;
  const list = (hits.get(k) || []).filter((t) => now - t < per);
  list.push(now); hits.set(k, list);
  if (hits.size > 5000) hits.clear();
  return list.length > n;
}
const json = (data, status, h) => new Response(JSON.stringify(data), { status, headers: { ...h, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const validOrigin = (o, env) => {
  try { const u = new URL(o); return u.origin === o && o.length <= 100 && (u.protocol === 'https:' || (env.DEV && u.hostname === 'localhost')); } catch { return false; }
};

export async function vigie(req, env, path) {
  const origin = req.headers.get('Origin') || '';
  const ip = req.headers.get('CF-Connecting-IP') || 'inconnu';
  if (!env.VIGIE) return json({ error: 'indisponible' }, 503, {});
  // Réception d'une visite (sendBeacon, sans cookie). Origine contrôlée par le site lui-même.
  if (path === '/vigie/c' && req.method === 'POST') {
    const ok = new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
    if (tooMany(ip, 60, 60000)) return ok;
    const raw = await req.text();
    if (raw.length > 4096) return ok;
    let m; try { m = JSON.parse(raw); } catch { return ok; }
    const id = typeof m?.s === 'string' ? m.s : '';
    if (!/^(demo|[a-z0-9]{12})$/.test(id) || !['v', 'x'].includes(m.k)) return ok;
    await site(env, id).collect(id === 'demo', origin, m.k, m.e, req.cf);
    return ok; // toujours la même réponse : rien à apprendre en essayant
  }
  const app = APP_ORIGINS.includes(origin) || (env.DEV && origin.startsWith('http://localhost'));
  const cors = { 'Access-Control-Allow-Origin': app ? origin : APP_ORIGINS[0], 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', Vary: 'Origin' };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (!app) return json({ error: 'forbidden' }, 403, cors);
  if (tooMany(ip, 30, 60000)) return json({ error: 'slow down' }, 429, cors);
  if (path === '/vigie/demo' && req.method === 'GET') {
    return json(await site(env, 'demo').read(true, null, new URL(req.url).searchParams.get('since')), 200, cors);
  }
  // Relier un site : l'appli envoie l'origine, la clé publique et le hachage du jeton de lecture.
  if (path === '/vigie/sites' && req.method === 'POST') {
    if (tooMany(ip, 5, 3600000)) return json({ error: 'slow down' }, 429, cors);
    let b; try { b = await req.json(); } catch { return json({ error: 'bad request' }, 400, cors); }
    const o = typeof b?.origin === 'string' ? b.origin : '';
    if (!validOrigin(o, env) || o === DEMO_ORIGIN) return json({ error: 'origin' }, 400, cors);
    if (typeof b.pub !== 'string' || b.pub.length !== 87 || !/^[0-9a-f]{64}$/.test(b.th || '')) return json({ error: 'bad request' }, 400, cors);
    try { await crypto.subtle.importKey('raw', b64d(b.pub), { name: 'ECDH', namedCurve: 'P-256' }, false, []); } catch { return json({ error: 'key' }, 400, cors); }
    const id = b64e(crypto.getRandomValues(new Uint8Array(9))).toLowerCase().replace(/[^a-z0-9]/g, '0').slice(0, 12);
    if (!(await registry(env).add(id, o))) return json({ error: 'full' }, 507, cors);
    await site(env, id).init(o, b.pub, b.th);
    return json({ id }, 201, cors);
  }
  const m = path.match(/^\/vigie\/s\/([a-z0-9]{12})$/);
  if (m) {
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
    if (req.method === 'GET') {
      const d = await site(env, m[1]).read(false, token, new URL(req.url).searchParams.get('since'));
      return d ? json(d, 200, cors) : json({ error: 'unauthorized' }, 401, cors);
    }
    if (req.method === 'DELETE') {
      if (!(await site(env, m[1]).wipe(token))) return json({ error: 'unauthorized' }, 401, cors);
      await registry(env).remove(m[1]);
      return json({ ok: true }, 200, cors);
    }
  }
  return json({ error: 'not found' }, 404, cors);
}
