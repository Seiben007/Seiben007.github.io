// La simulation, sans aucun affichage : physique des voitures, capteurs, score de chaque essai
// et passage d'une génération à la suivante. main.js la fait avancer et scene.js la dessine.
import { HALF, castRay, nearest, gateShut, PUDDLE_K } from './track.js';
import { shape, randomBrain, think, evolve } from './brain.js';

// Les capteurs : 7 rayons partant du centre de la voiture (en degrés, 0 = droit devant)
export const RAYS = [-90, -50, -22, 0, 22, 50, 90].map((d) => (d * Math.PI) / 180);
export const RAY_MAX = 26;
// entrées : les 7 rayons, la vitesse, le temps avant le mur droit devant, la glissade, une flaque devant
const S = shape(RAYS.length + 4);

const MAX_V = 26, ACCEL = 22, BRAKE = 40, DRAG = 0.5, TURN = 2.6;
export const CAR_W = 0.8;
const SCRAPE = 7;                   // au-dessous de cette vitesse, toucher un bord ne fait que frotter           // demi-largeur, pour sortir de piste
export const DT = 1 / 60;

// seeds : cerveaux déjà entraînés (les champions) dont repart la population, sinon tout est tiré au hasard
export function createSim(T, count, seeds = []) {
  const sim = {
    T, count, gen: 1, t: 0, pop: [], cars: [], best: 0, bestGen: [], laps: 0, firstLap: 0,
    history: [], leader: 0, lapThisGen: false, bestPct: 0, stuck: 0, boost: 1,
    // à l'entraînement, les voitures continuent un quart de tour après la ligne : elles apprennent ainsi
    // à aborder le premier virage lancées, comme au 2e tour d'une course
    goal: T.n + Math.min(45, Math.round(T.n * 0.25)),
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
  // toutes les voitures partent du même point, sur la ligne de départ (elles ne se gênent pas entre elles)
  sim.cars = sim.pop.map((w, i) => ({
    x: p[0], z: p[1], a, v: 0, w, alive: true, idx: 0, prog: 0, stall: 0, lap: false,
    rays: new Float32Array(RAYS.length), steer: 0, i, t: 0, start: 0, ft: 0,
  }));
  // limite de temps : de quoi faire un tour à vitesse moyenne, avec de la marge
  sim.limit = Math.max(25, (T.length / (MAX_V * 0.45)) * 1.3) * (sim.goal / T.n);
}

const inp = new Float32Array(16), out = new Float32Array(2);

const gauss = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };
function mutate(w) { const c = w.slice(); for (let i = 0; i < c.length; i++) if (Math.random() < 0.12) c[i] += gauss() * 0.3; return c; }

// Obstacle touché (rend l'obstacle, ou null) : pile de pneus ou caisse, ou barrière fermée en travers de la route
function hitObstacle(T, c) {
  if (!T.obst) return null;
  for (const o of T.obst) {
    if (o.type === 'puddle' || Math.abs(T.h[o.idx] - T.h[c.idx]) > 1.2) continue;
    if (o.type === 'gate') {
      const d = Math.abs(c.idx - o.idx); if (Math.min(d, T.n - d) > 3) continue;
      const p = T.center[o.idx], dd = T.dir[o.idx], lon = (c.x - p[0]) * dd[0] + (c.z - p[1]) * dd[1];
      if (Math.abs(lon) < 1 && gateShut(o, T.clock) >= 0.5) return o;
      continue;
    }
    if ((o.x - c.x) ** 2 + (o.z - c.z) ** 2 < (o.r + CAR_W) ** 2) return o;
  }
  return null;
}
// Flaque sous la voiture (ou null) : elle barre toute la route, on la repère par l'index le long du circuit
const idxGap = (T, a, b) => { const d = (a - b + T.n) % T.n; return d > T.n / 2 ? d - T.n : d; };
function puddleAt(T, c) {
  if (!T.obst) return null;
  for (const o of T.obst) if (o.type === 'puddle' && Math.abs(idxGap(T, c.idx, o.idx)) <= PUDDLE_K && Math.abs(T.h[o.idx] - T.h[c.idx]) < 1.2) return o;
  return null;
}
// Distance à la prochaine flaque devant, le long de la route (capteur), au plus RAY_MAX
function puddleAhead(T, c) {
  if (!T.obst) return RAY_MAX;
  let best = RAY_MAX;
  for (const o of T.obst) {
    if (o.type !== 'puddle') continue;
    const d = idxGap(T, o.idx, c.idx);
    if (Math.abs(d) <= PUDDLE_K) return 0;
    if (d > 0) best = Math.min(best, (d - PUDDLE_K) * T.step);
  }
  return best;
}

// La course des champions (ou leur test sur un nouveau tracé) : pas d'évolution, une grille de départ,
// plusieurs tours, un classement.
export function createRace(T, brains, laps) {
  const n = T.n, p = T.center[0], d = T.dir[0], a = Math.atan2(d[1], d[0]);
  // même point de départ pour tous, comme à l'entraînement : pas de grille, pas de file
  const cars = brains.map((w, k) => ({
    x: p[0], z: p[1], a, v: 0, w, alive: true, idx: 0, prog: 0, start: 0,
    stall: 0, lap: false, rays: new Float32Array(RAYS.length), steer: 0, i: k, t: 0, ft: 0,
  }));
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

// Sortie de piste : la voiture dépasse le bord de son côté (la route peut être plus étroite d'un côté,
// dans un virage très serré ou le long d'une autre portion). Une voiture sortie d'un côté rétréci
// peut se retrouver sur la portion voisine : on vérifie aussi les points proches avant de l'éliminer.
function offTrack(T, c, i) {
  let seen = false;
  for (let k = -2; k <= 2; k++) {
    const j = (i + k + T.n) % T.n, p = T.center[j], nr = T.nor[j], d = T.dir[j];
    const dx = c.x - p[0], dz = c.z - p[1];
    if (Math.abs(dx * d[0] + dz * d[1]) > T.step * 0.75) continue;
    seen = true;
    const lat = dx * nr[0] + dz * nr[1], w = lat > 0 ? T.wl[j] : T.wr[j];
    if (Math.abs(lat) <= w - CAR_W) return false;
  }
  if (seen) return true;
  // à l'extérieur d'un angle vif, la voiture est entre deux bandes : la route y est un arrondi autour du point
  const p = T.center[i];
  return Math.hypot(c.x - p[0], c.z - p[1]) > HALF - CAR_W;
}

// Contact lent : la voiture glisse le long du bord (ou autour de l'obstacle) au lieu de s'y enfoncer,
// perd de la vitesse et s'oriente un peu dans le sens du bord. Si même en glissant elle sort, elle reste sur place.
function slide(T, c, ox, oz, i) {
  let nx, nz;
  const o = hitObstacle(T, c);
  if (o && o.type === 'gate') {
    // devant une barrière fermée : la voiture s'arrête net et attend
    c.x = ox; c.z = oz; c.v = 0; return;
  }
  if (o) { nx = o.x - c.x; nz = o.z - c.z; }
  else { const p = T.center[i], nr = T.nor[i], lat = (c.x - p[0]) * nr[0] + (c.z - p[1]) * nr[1]; nx = nr[0] * Math.sign(lat || 1); nz = nr[1] * Math.sign(lat || 1); }
  const m = Math.hypot(nx, nz) || 1; nx /= m; nz /= m;
  let mx = c.x - ox, mz = c.z - oz;
  const into = mx * nx + mz * nz;
  if (into > 0) { mx -= into * nx; mz -= into * nz; }
  c.x = ox + mx; c.z = oz + mz;
  const near = nearest(T, c.x, c.z, c.idx);
  if (offTrack(T, c, near.i) || hitObstacle(T, c)) { c.x = ox; c.z = oz; }
  c.v *= 0.85;
  // comme une glissière : le bord remet doucement le nez de la voiture dans son sens
  let tx = -nz, tz = nx;
  if (tx * Math.cos(c.a) + tz * Math.sin(c.a) < 0) { tx = -tx; tz = -tz; }
  let d = Math.atan2(tz, tx) - c.a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  c.a += d * 0.1;
}

// Un pas de simulation (1/60 s)
export function step(sim) {
  const { T } = sim;
  sim.t += DT;
  T.clock = sim.t;   // heure des barrières mobiles
  let alive = 0;
  for (const c of sim.cars) {
    if (!c.alive) continue;
    // 1. capteurs
    for (let k = 0; k < RAYS.length; k++) {
      const ang = c.a + RAYS[k];
      c.rays[k] = castRay(T, c.x, c.z, Math.cos(ang), Math.sin(ang), RAY_MAX, T.h[c.idx], c.idx);
      inp[k] = 1 - c.rays[k] / RAY_MAX;
    }
    inp[RAYS.length] = c.v / MAX_V;
    // temps avant d'atteindre le mur droit devant à la vitesse actuelle (proche de 1 = choc imminent)
    inp[RAYS.length + 1] = 1 - Math.min(1, c.rays[3] / (c.v * 1.2 + 0.5) / 2);
    // glissade : écart entre l'orientation de la voiture et sa trajectoire réelle (sur une flaque)
    const va = c.va ?? c.a;
    inp[RAYS.length + 2] = Math.sin(c.a - va) * 2;
    // une flaque droit devant (1 = dessus)
    inp[RAYS.length + 3] = 1 - puddleAhead(T, c) / RAY_MAX;
    // 2. décision du réseau
    if (sim.pilot) sim.pilot(c, T, out); else think(c.w, S, inp, out);   // pilot : pilote de test écrit à la main
    c.steer = out[0];
    // 3. le réseau choisit la vitesse voulue ; la voiture accélère ou freine pour l'atteindre.
    // « mur proche devant → vitesse basse » est ainsi une relation simple à découvrir par l'évolution.
    const want = MAX_V * (0.5 + 0.5 * out[1]);
    const dv = want - c.v;
    c.v += Math.max(-BRAKE * DT, Math.min(ACCEL * DT, dv));
    c.v = Math.max(0, Math.min(MAX_V, c.v));
    // on peut braquer même presque à l'arrêt (manœuvre lente) : un virage très serré reste toujours faisable
    c.a += c.steer * TURN * Math.min(1, 0.65 + c.v / 6) * DT;
    // adhérence : sur une flaque, la trajectoire ne suit l'orientation que lentement (la voiture glisse)
    const wet = puddleAt(T, c);
    if (wet) {
      let d = c.a - va; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      c.va = va + d * Math.min(1, (wet.oil ? 1.1 : 1.8) * DT);
      c.v *= 1 - 0.15 * DT;
      c.wet = 1.4; c.oil = !!wet.oil;   // traînée laissée par les pneus mouillés
    } else {
      // hors flaque, l'adhérence revient vite
      let d = c.a - va; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      c.va = Math.abs(d) < 0.01 ? c.a : va + d * Math.min(1, 9 * DT);
      if (c.wet > 0) c.wet -= DT;
    }
    const ox = c.x, oz = c.z;
    c.x += Math.cos(c.va) * c.v * DT;
    c.z += Math.sin(c.va) * c.v * DT;
    // 4. bord ou obstacle touché : lentement, la voiture frotte et s'arrête (elle peut repartir en braquant) ;
    // vite, c'est l'accident. C'est ce qui pousse les pilotes à freiner avant un passage étroit.
    let near = nearest(T, c.x, c.z, c.idx), crash = false;
    if (offTrack(T, c, near.i) || hitObstacle(T, c)) {
      if (c.v > SCRAPE) crash = true;
      else { slide(T, c, ox, oz, near.i); c.scrape = (c.scrape || 0) + 1; near = nearest(T, c.x, c.z, c.idx); }
    }
    // 5. progression le long du circuit
    let di = near.i - c.idx;
    if (di > T.n / 2) di -= T.n; else if (di < -T.n / 2) di += T.n;
    c.idx = near.i;
    c.prog += di;
    if (di > 0) c.stall = 0; else c.stall += DT;
    // 6. fin de course : accident, à l'arrêt trop longtemps, à contresens, ou tour terminé
    if (crash) c.crashV = c.v;
    if (crash || c.stall > 3.5 || c.prog < c.start - 8) c.alive = false;
    else {
      if (!c.lap && c.prog >= (sim.race ? sim.goal : T.n)) { c.lap = true; c.ft = sim.t; sim.lapThisGen = true; }
      if (c.prog >= sim.goal) c.alive = false; else { alive++; c.t = sim.t; }
    }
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
// Choc : plus la voiture allait vite en touchant le bord, plus elle perd de points. Entre deux voitures
// arrêtées au même virage, celle qui l'a abordé lentement est préférée : c'est ainsi qu'elles apprennent à freiner.
const fitness = (sim, c) => c.prog + Math.min(c.t, 20) * 0.35 - (c.crashV || 0) * 0.5 + (c.lap ? sim.T.n * 0.5 + (sim.limit - sim.t) * 4 : 0);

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
