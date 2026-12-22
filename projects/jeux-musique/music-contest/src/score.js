// Ressemblance entre la musique d'origine (relevée par le PC) et la version d'un joueur, en pourcentage.
// On compare ce que le jeu entend vraiment (les notes en blocs), partie par partie :
// la ligne principale (mélodie ou voix : hauteurs et rythme), la basse, les accords et la batterie.
// Les hauteurs sont comparées en degrés de la gamme, sans tenir compte de l'octave, avec un pas de tolérance
// dans le temps : un joueur qui chante juste mais une octave plus haut, ou un poil en retard, n'est pas puni.
import { drawingToEvents, SCALES } from './music.js';

function parts(d, key, bars, groove) {
  const steps = bars * 16, ev = drawingToEvents(d, key, bars, groove);
  const roll = () => Array(steps).fill(null);
  const P = { lead: roll(), bass: roll(), pad: roll(), on: { lead: new Set(), bass: new Set() }, beats: Array(bars * 4).fill(0), drums: false };
  for (const e of ev) {
    if (e.i === 'drums') { P.drums = true; P.beats[Math.floor(e.t / 4)] += e.d === 'kick' || e.d === 'snare' ? 1 : 0.4; continue; }
    const part = e.i === 'melody' || e.i === 'voice' ? 'lead' : e.i;
    if (!P[part]) continue;
    for (let t = e.t; t < Math.min(steps, e.t + e.len); t++) P[part][t] = P[part][t] == null ? e.row : Math.max(P[part][t], e.row);
    if (P.on[part]) P.on[part].add(e.t);
  }
  return P;
}

// proximité de deux notes (en degrés de la gamme, octave ignorée)
const near = (n) => (a, b) => { const d = Math.abs((a % n) - (b % n)), x = Math.min(d, n - d); return x === 0 ? 1 : x === 1 ? 0.25 : 0; };

function pitch(ref, ver, sim, tol = 1) {
  let s = 0, n = 0;
  for (let t = 0; t < ref.length; t++) {
    if (ref[t] == null) continue;
    n++;
    let best = 0;
    for (let k = -tol; k <= tol; k++) { const v = ver[t + k]; if (v != null) best = Math.max(best, sim(ref[t], v) * (k ? 0.7 : 1)); }
    s += best;
  }
  // notes jouées là où l'original se tait : elles comptent à moitié contre
  let extra = 0;
  for (let t = 0; t < ver.length; t++) if (ver[t] != null && ref[t] == null && ref[t - 1] == null && ref[t + 1] == null) extra++;
  return n ? s / (n + 0.5 * extra) : null;
}
function rhythm(a, b) {
  if (!a.size) return null;
  if (!b.size) return 0;
  const hit = (A, B) => [...A].filter((t) => B.has(t) || B.has(t - 1) || B.has(t + 1)).length;
  const p = hit(b, a) / b.size, r = hit(a, b) / a.size;
  return p + r ? (2 * p * r) / (p + r) : 0;
}
function drums(a, b) {
  if (!a.drums) return null;
  if (!b.drums) return 0;
  // la batterie suit le rythme du morceau : seule compte la densité, mesure par mesure
  let s = 0, n = 0;
  for (let i = 0; i < a.beats.length; i += 4) {
    const da = a.beats.slice(i, i + 4).reduce((x, y) => x + y, 0), db = b.beats.slice(i, i + 4).reduce((x, y) => x + y, 0);
    s += Math.max(0, 1 - Math.abs(da - db) / Math.max(da, db, 1)) ** 2; n++;
  }
  return n ? s / n : 0;
}

// Ce qui fait reconnaître une partie, dans la musique d'origine : la mélodie d'abord, puis la basse
// (« bad guy » se reconnaît à sa basse), la batterie, les accords.
const SALIENCE = { lead: 1, bass: 0.9, drums: 0.2, pad: 0.4 };
// ce qu'une partie dessinée au hasard obtient déjà (mesuré sur de vrais morceaux) : on ne compte que ce qui dépasse
const CHANCE = { lead: 0.3, bass: 0.35, pad: 0.3, drums: 0.45 };
const beyond = (k, v) => (v == null ? null : Math.max(0, (v - CHANCE[k]) / (1 - CHANCE[k])));

// 0 à 100. `ref` : le relevé de la musique d'origine ; `ver` : le dessin d'un joueur.
// Chaque partie dessinée est notée sur sa justesse (hauteurs et rythme). Une partie de l'original qui manque
// coûte modérément : une basse parfaite seule, sur un morceau qui se reconnaît à sa basse, vaut déjà un bon score.
export function similarity(ref, ver, key, bars, groove) {
  return detail(ref, ver, key, bars, groove)?.pct ?? null;
}
export function detail(ref, ver, key, bars, groove) {
  if (!ref?.strokes?.length) return null;
  const A = parts(ref, key, bars, groove), B = parts(ver || { strokes: [] }, key, bars, groove);
  const sim = near(SCALES[key.mode].length);
  const has = (P, k) => (k === 'drums' ? P.drums : P[k].some((v) => v != null));
  const line = (k) => { const p = pitch(A[k], B[k], sim), r = rhythm(A.on[k], B.on[k]); return p == null ? null : r == null ? p : 0.6 * p + 0.4 * r; };
  const rawScore = { lead: line('lead'), bass: line('bass'), pad: pitch(A.pad, B.pad, sim, 2), drums: drums(A, B) };
  const score = Object.fromEntries(Object.entries(rawScore).map(([k, v]) => [k, beyond(k, v)]));
  const inRef = Object.keys(SALIENCE).filter((k) => has(A, k) && score[k] != null);
  const drawn = inRef.filter((k) => has(B, k));
  if (!inRef.length) return null;
  const W = (ks) => ks.reduce((s, k) => s + SALIENCE[k], 0);
  const quality = drawn.length ? drawn.reduce((s, k) => s + SALIENCE[k] * score[k], 0) / W(drawn) : 0;
  const coverage = W(drawn) / W(inRef);
  const pct = Math.round(100 * Math.min(1, quality * (0.62 + 0.38 * coverage)));
  return { pct, quality, coverage, parts: Object.fromEntries(inRef.map((k) => [k, drawn.includes(k) ? Math.round(100 * score[k]) : null])) };
}
