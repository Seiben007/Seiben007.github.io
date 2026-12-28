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

export function createSim(T, count) {
  const sim = {
    T, count, gen: 1, t: 0, pop: [], cars: [], best: 0, bestGen: [], laps: 0, firstLap: 0,
    history: [], leader: 0, lapThisGen: false, bestPct: 0, stuck: 0, boost: 1,
  };
  for (let i = 0; i < count; i++) sim.pop.push(randomBrain(S));
  reset(sim);
  return sim;
}

function reset(sim) {
  const { T } = sim, p = T.center[0], d = T.dir[0];
  const a = Math.atan2(d[1], d[0]);
  sim.t = 0; sim.lapThisGen = false;
  sim.cars = sim.pop.map((w, i) => ({
    x: p[0], z: p[1], a, v: 0, w, alive: true, idx: 0, prog: 0, stall: 0, lap: false,
    rays: new Float32Array(RAYS.length), steer: 0, i, t: 0,
  }));
  // limite de temps : de quoi faire un tour à vitesse moyenne, avec de la marge
  sim.limit = Math.max(25, (T.length / (MAX_V * 0.45)) * 1.3);
}

const inp = new Float32Array(16), out = new Float32Array(2);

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
    if (near.d > HALF - CAR_W || c.stall > 2.5 || c.prog < -8) c.alive = false;
    else if (c.prog >= T.n) { c.lap = true; c.alive = false; sim.lapThisGen = true; }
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
  const boost = Math.min(3, 1 + Math.floor(sim.stuck / 3) * 0.6);
  sim.boost = boost;
  const { pop } = evolve(sim.pop, f, S, { rate: 0.12 * boost, sigma: 0.35 * boost });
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
