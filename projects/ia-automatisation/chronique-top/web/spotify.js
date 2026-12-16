// Connexion à Spotify et lecture complète dans la page (Web Playback SDK).
// - Connexion OAuth « Authorization Code + PKCE » : prévue pour les sites sans serveur, aucun secret dans la page.
//   L'utilisateur se connecte sur accounts.spotify.com ; le site ne voit jamais son mot de passe.
// - Le jeton reste dans ce navigateur (localStorage) et se renouvelle seul ; « Se déconnecter » l'efface.
// - Le SDK fait de la page un appareil Spotify : le son est diffusé par Spotify, joué ici. Compte Premium requis.
import { SPOTIFY_CLIENT_ID } from './config.js';

const SCOPES = 'streaming user-read-email user-read-private user-modify-playback-state user-read-playback-state';
const CLE = 'chronique-spotify';
const redirect = () => `${location.origin}${location.pathname}`;
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const lire = () => { try { return JSON.parse(localStorage.getItem(CLE)); } catch { return null; } };

export const spotifyDisponible = () => !!SPOTIFY_CLIENT_ID;
export const spotifyConnecte = () => !!lire()?.refresh;
export const deconnecter = () => localStorage.removeItem(CLE);

export async function connecter() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const state = b64url(crypto.getRandomValues(new Uint8Array(12)));
  sessionStorage.setItem('chronique-pkce', JSON.stringify({ verifier, state }));
  location.assign(`https://accounts.spotify.com/authorize?${new URLSearchParams({
    client_id: SPOTIFY_CLIENT_ID, response_type: 'code', redirect_uri: redirect(),
    code_challenge_method: 'S256', code_challenge: challenge, scope: SCOPES, state,
  })}`);
}

async function jeton(params) {
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: SPOTIFY_CLIENT_ID, ...params }),
  });
  if (!r.ok) { if (r.status === 400) deconnecter(); throw new Error(`jeton ${r.status}`); }
  const j = await r.json();
  const t = { access: j.access_token, refresh: j.refresh_token || lire()?.refresh, exp: Date.now() + (j.expires_in - 60) * 1000 };
  localStorage.setItem(CLE, JSON.stringify(t));
  return t;
}

// Au retour de accounts.spotify.com : échange le code contre un jeton, puis nettoie l'adresse.
// Renvoie 'ok', 'refus' ou null (pas un retour de connexion).
export async function retourConnexion() {
  const q = new URLSearchParams(location.search);
  if (!q.has('code') && !q.has('error')) return null;
  const p = JSON.parse(sessionStorage.getItem('chronique-pkce') || 'null');
  sessionStorage.removeItem('chronique-pkce');
  history.replaceState(null, '', redirect());
  if (q.has('error') || !p || q.get('state') !== p.state) return 'refus';
  try { await jeton({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: redirect(), code_verifier: p.verifier }); return 'ok'; }
  catch { return 'refus'; }
}

export async function accessToken() {
  let t = lire();
  if (!t) throw new Error('non connecté');
  if (Date.now() > t.exp) t = await jeton({ grant_type: 'refresh_token', refresh_token: t.refresh });
  return t.access;
}

export async function api(path, opts = {}) {
  const r = await fetch(`https://api.spotify.com/v1${path}`, {
    ...opts, headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  if (r.status === 204 || r.status === 202) return null;
  if (!r.ok) { const e = new Error(`spotify ${r.status}`); e.status = r.status; throw e; }
  return r.json().catch(() => null);
}

let sdkP = null;
export const chargerSDK = () => sdkP || (sdkP = new Promise((ok, ko) => {
  window.onSpotifyWebPlaybackSDKReady = () => ok(window.Spotify);
  const s = document.createElement('script');
  s.src = 'https://sdk.scdn.co/spotify-player.js';
  s.onerror = () => { sdkP = null; ko(new Error('sdk')); };
  document.head.append(s);
}));
