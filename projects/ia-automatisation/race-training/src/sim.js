// La simulation, sans aucun affichage : physique des voitures, capteurs, score de chaque essai
// et passage d'une génération à la suivante. main.js la fait avancer et scene.js la dessine.
import { HALF, castRay, nearest } from './track.js';
import { shape, randomBrain, think, evolve } from './brain.js';

// Les capteurs : 7 rayons partant du centre de la voiture (en degrés, 0 = droit devant)
export const RAYS = [-90, -50, -22, 0, 22, 50, 90].map((d) => (d * Math.PI) / 180);
export const RAY_MAX = 26;
const S = shape(RAYS.length + 1);   // + la vitesse

const MAX_V = 26, ACCEL = 22, BRAKE = 40, DRAG = 0.5, TURN = 2.6;
export const CAR_W = 0.8;           // demi-largeur, pour sortir de piste
export const DT = 1 / 60;

// seeds : cerveaux déjà entraînés (les champions) dont repart la population, sinon tout est tiré au hasard
export function createSim(T, count, seeds = []) {
  const sim = {
    T, count, gen: 1, t: 0, pop: [], cars: [], best: 0, bestGen: [], laps: 0, firstLap: 0,
    history: [], leader: 0, lapThisGen: false, bestPct: 0, stuck: 0, boost: 1, goal: T.n,
  };
  for (let i = 0; i < count; i++) {
    if (!seeds.length) sim.pop.push(randomBrain(S));
    else if (i < seeds.length) sim.pop.push(seeds[i].slice());
    else sim.pop.push(mutate(seeds[i % seeds.length]));
  }
  reset(sim);
  return sim;
}

function reset(sim) {
  const { T } = sim, p = T.center[0], d = T.dir[0];
  const a = Math.atan2(d[1], d[0]);
  sim.t = 0; sim.lapThisGen = false;
  // départ varié : un peu derrière la ligne et décalé sur la largeur de la piste. Les pilotes apprennent
  // à partir de n'importe où (comme sur la grille de la course) au lieu de retenir un départ par cœur.
  const spread = Math.min(17, Math.floor(T.n * 0.08));
  sim.cars = sim.pop.map((w, i) => {
    const back = Math.floor(Math.random() * (spread + 1)), idx = (T.n - back) % T.n, lat = (Math.random() * 2 - 1) * 1.2;
    const q = T.center[idx], nr = T.nor[idx], dd = T.dir[idx];
    return {
    x: q[0] + nr[0] * lat, z: q[1] + nr[1] * lat, a: Math.atan2(dd[1], dd[0]) + (Math.random() - 0.5) * 0.16, v: 0, w, alive: true, idx, prog: -back, stall: 0, lap: false,
    rays: new Float32Array(RAYS.length), steer: 0, i, t: 0, start: -back, ft: 0,
  }; });
  // limite de temps : de quoi faire un tour à vitesse moyenne, avec de la marge
  sim.limit = Math.max(25, (T.length / (MAX_V * 0.45)) * 1.3);
}

const inp = new Float32Array(16), out = new Float32Array(2);

const gauss = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };
function mutate(w) { const c = w.slice(); for (let i = 0; i < c.length; i++) if (Math.random() < 0.12) c[i] += gauss() * 0.3; return c; }

// Obstacles posés sur la route : la voiture qui en touche un est éliminée (et ses capteurs les voient comme des murs)
function hitObstacle(T, c) {
  if (!T.obst) return false;
  for (const o of T.obst) {
    if (Math.abs(T.h[o.idx] - T.h[c.idx]) > 1.2) continue;
    if ((o.x - c.x) ** 2 + (o.z - c.z) ** 2 < (o.r + CAR_W) ** 2) return true;
  }
  return false;
}

// La course des champions (ou leur test sur un nouveau tracé) : pas d'évolution, une grille de départ,
// plusieurs tours, un classement.
export function createRace(T, brains, laps) {
  const n = T.n, step0 = T.step;
  const cars = brains.map((w, k) => {
    const back = Math.round((Math.floor(k / 2) * 3.6 + 2) / step0), idx = (n - back) % n;
    const lat = k % 2 ? -1.1 : 1.1, p = T.center[idx], nr = T.nor[idx], d = T.dir[idx];
    return {
      x: p[0] + nr[0] * lat, z: p[1] + nr[1] * lat, a: Math.atan2(d[1], d[0]), v: 0, w, alive: true, idx, prog: -back, start: -back,
      stall: 0, lap: false, rays: new Float32Array(RAYS.length), steer: 0, i: k, t: 0, ft: 0,
    };
  });
  const lapTime = Math.max(25, (T.length / (MAX_V * 0.45)) * 1.3);
  return { T, cars, t: 0, leader: 0, alive: cars.length, goal: n * laps, laps, limit: lapTime * laps + 10, race: true, count: cars.length };
}

// Classement : arrivés d'abord (au temps), puis en course ou sortis, à la distance parcourue
export function standings(race) {
  return [...race.cars].sort((a, b) => (b.lap - a.lap) || (a.lap ? a.ft - b.ft : b.prog - a.prog));
}

// Fin d'essai sans évolution : rend les meilleurs cerveaux de l'essai en cours (après l'avoir terminé)
export function champions(sim, k = 12) {
  while (!step(sim));
  return ranked(sim, k);
}
// les k meilleurs de l'essai qui vient de se terminer (avant nextGen)
export function ranked(sim, k = 12) {
  const f = sim.cars.map((c) => fitness(sim, c));
  return [...sim.cars.keys()].sort((a, b) => f[b] - f[a]).slice(0, k).map((i) => ({ w: sim.cars[i].w.slice(), lap: sim.cars[i].lap }));
}

// Un pas de simulation (1/60 s)
export function step(sim) {
  const { T } = sim;
  sim.t += DT;
  let alive = 0;
  for (const c of sim.cars) {
    if (!c.alive) continue;
    // 1. capteurs
    for (let k = 0; k < RAYS.length; k++) {
      const ang = c.a + RAYS[k];
      c.rays[k] = castRay(T, c.x, c.z, Math.cos(ang), Math.sin(ang), RAY_MAX, T.h[c.idx]);
      inp[k] = 1 - c.rays[k] / RAY_MAX;
    }
    inp[RAYS.length] = c.v / MAX_V;
    // 2. décision du réseau
    think(c.w, S, inp, out);
    c.steer = out[0];
    const thr = out[1];
    // 3. physique simple : accélère, freine, tourne (moins bien à l'arrêt)
    c.v += (thr > 0 ? thr * ACCEL : thr * BRAKE) * DT;
    c.v -= c.v * DRAG * DT;
    c.v = Math.max(0, Math.min(MAX_V, c.v));
    // à basse vitesse on braque plus court : un virage serré reste toujours faisable en ralentissant
    c.a += c.steer * TURN * Math.min(1, c.v / 4) * DT;
    c.x += Math.cos(c.a) * c.v * DT;
    c.z += Math.sin(c.a) * c.v * DT;
    // 4. progression le long du circuit
    const near = nearest(T, c.x, c.z, c.idx);
    let di = near.i - c.idx;
    if (di > T.n / 2) di -= T.n; else if (di < -T.n / 2) di += T.n;
    c.idx = near.i;
    c.prog += di;
    if (di > 0) c.stall = 0; else c.stall += DT;
    // 5. fin de course : sortie de piste, à l'arrêt trop longtemps, à contresens, ou tour terminé
    if (near.d > HALF - CAR_W || c.stall > 2.5 || c.prog < c.start - 8 || hitObstacle(T, c)) c.alive = false;
    else if (c.prog >= sim.goal) { c.lap = true; c.alive = false; c.ft = sim.t; sim.lapThisGen = true; }
    else { alive++; c.t = sim.t; }
  }
  // meneur : la voiture en course la plus avancée (ses capteurs sont mis en avant)
  let lead = -1, lp = -Infinity;
  for (const c of sim.cars) if (c.alive && c.prog > lp) { lp = c.prog; lead = c.i; }
  if (lead >= 0) sim.leader = lead;
  sim.alive = alive;
  return alive === 0 || sim.t >= sim.limit;
}

// Score d'un essai : la distance parcourue, un bonus pour un tour bouclé et pour la vitesse
// Bonus de survie : à distance égale, la voiture qui a ralenti et tenu plus longtemps devant un virage
// difficile est préférée à celle qui y a foncé. C'est ce qui permet de franchir les virages serrés.
const fitness = (sim, c) => c.prog + Math.min(c.t, 20) * 0.35 + (c.lap ? sim.T.n * 0.5 + (sim.limit - sim.t) * 4 : 0);

// Fin d'essai : bilan, puis génération suivante
export function nextGen(sim) {
  const f = sim.cars.map((c) => fitness(sim, c));
  const bestProg = Math.max(...sim.cars.map((c) => c.prog));
  const laps = sim.cars.filter((c) => c.lap).length;
  const pct = Math.max(0, Math.min(100, (bestProg / sim.T.n) * 100));
  sim.history.push({ gen: sim.gen, pct, laps });
  sim.best = Math.max(sim.best, pct);
  if (laps && !sim.firstLap) sim.firstLap = sim.gen;
  sim.laps = laps;
  // pas de progrès depuis plusieurs essais : on mute plus fort pour sortir de l'impasse
  if (pct > sim.bestPct + 1) { sim.bestPct = pct; sim.stuck = 0; } else sim.stuck++;
  // une fois le tour bouclé, on affine : petites mutations pour que de plus en plus de voitures y arrivent
  const done = laps > 0;
  const boost = done ? 1 : Math.min(3, 1 + Math.floor(sim.stuck / 3) * 0.6);
  sim.boost = boost;
  const { pop } = evolve(sim.pop, f, S, done ? { rate: 0.06, sigma: 0.15 } : { rate: 0.12 * boost, sigma: 0.35 * boost });
  sim.pop = pop;
  sim.gen++;
  reset(sim);
  return { pct, laps };
}

// Part du tour faite par le meneur de l'essai en cours, en %
export const leaderPct = (sim) => {
  let m = 0; for (const c of sim.cars) m = Math.max(m, c.prog);
  return Math.max(0, Math.min(100, (m / sim.T.n) * 100));
};
