// Réponses rédigées par une IA générative. Ordre d'essai, tout gratuit :
// 1. le relais Cloudflare Workers d'Aymeric (config.js) : rapide, sans attente ;
//    il appelle Groq puis l'IA de Cloudflare, avec des clés jamais visibles ici ;
// 2. en secours, Pollinations.AI (sans compte) : environ 1 réponse toutes les 45 s
//    par visiteur, une question posée pendant la pause attend son tour.
import { buildMessages, parseAnswer } from './prompt.js';
import { API } from './config.js';

const POLLINATIONS = 'https://text.pollinations.ai/openai';
const TIMEOUT = 30000;
let pauseUntil = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function post(url, body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    return await fetch(url, { method: 'POST', signal: ctrl.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } finally {
    clearTimeout(timer);
  }
}

// 1. Relais personnel
async function viaRelay(question, history) {
  const res = await post(API, { question, history });
  if (!res.ok) throw new Error(`relais ${res.status}`);
  const data = await res.json();
  return parseAnswer(data.content);
}

// 2. Pollinations (null = pause imposée, à refaire)
async function viaPollinations(question, history) {
  const res = await post(POLLINATIONS, { model: 'openai', response_format: { type: 'json_object' }, messages: buildMessages(question, history, 15000) });
  if (res.status === 402 || res.status === 429) {
    const body = await res.text();
    const wait = Number(res.headers.get('Retry-After')) || Number(body.match(/after (\d+)\s*s/i)?.[1]) || 45;
    pauseUntil = Date.now() + wait * 1000 + 500;
    return null;
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return parseAnswer(data.choices?.[0]?.message?.content ?? '');
}

// Lève une erreur seulement si aucune IA ne répond.
// history : échanges précédents [{ q, a }]
export async function askAI(question, history) {
  if (API) {
    try { return await viaRelay(question, history); } catch { /* relais indisponible : secours */ }
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = pauseUntil - Date.now();
    if (wait > 0) await sleep(wait);
    try {
      const r = await viaPollinations(question, history);
      if (r) return r;
    } catch (e) {
      if (attempt >= 1) throw e;
      await sleep(1500);
    }
  }
  throw new Error('indisponible');
}
