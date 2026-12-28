// Le « cerveau » de chaque voiture : un petit réseau de neurones (capteurs → 10 neurones → volant et accélérateur).
// Il n'apprend pas par rétropropagation mais par neuro-évolution : à la fin de chaque essai (une génération),
// les voitures qui sont allées le plus loin sont gardées, croisées et légèrement modifiées pour former la suivante.

export const HIDDEN = 10;

export const shape = (inputs) => ({ inputs, size: inputs * HIDDEN + HIDDEN + HIDDEN * 2 + 2 });

// Tirage gaussien (Box-Muller)
const gauss = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };

export function randomBrain(S) {
  const w = new Float32Array(S.size);
  for (let i = 0; i < w.length; i++) w[i] = gauss() * 0.7;
  return w;
}

// Calcul du réseau : rend [volant, accélérateur], chacun entre -1 et 1
const hid = new Float32Array(64);
export function think(w, S, inp, out) {
  const I = S.inputs;
  let o = 0;
  for (let h = 0; h < HIDDEN; h++) {
    let s = 0;
    for (let i = 0; i < I; i++) s += w[o + i] * inp[i];
    o += I;
    hid[h] = Math.tanh(s + w[I * HIDDEN + h]);
  }
  o = I * HIDDEN + HIDDEN;
  for (let k = 0; k < 2; k++) {
    let s = w[o + HIDDEN * 2 + k];
    for (let h = 0; h < HIDDEN; h++) s += w[o + k * HIDDEN + h] * hid[h];
    out[k] = Math.tanh(s);
  }
  return out;
}

// Génération suivante.
//  - les 5 % meilleures voitures repartent telles quelles (on ne perd jamais le meilleur pilote) ;
//  - les autres naissent de deux parents tirés parmi les meilleurs (tournoi), mélangés gène par gène,
//    puis mutés : quelques poids bougent un peu ;
//  - 5 % de voitures toutes neuves gardent de la diversité.
const SCALES = [0.25, 0.6, 1, 1, 2.2];
export function evolve(pop, fitness, S, opts = {}) {
  const N = pop.length, rate = opts.rate ?? 0.12, sigma = opts.sigma ?? 0.35;
  const order = [...pop.keys()].sort((a, b) => fitness[b] - fitness[a]);
  const elite = Math.max(1, Math.round(N * 0.05)), fresh = Math.max(0, Math.round(N * 0.05));
  const pool = order.slice(0, Math.max(2, Math.round(N * 0.25)));
  const pick = () => { const a = pool[Math.floor(Math.random() * pool.length)], b = pool[Math.floor(Math.random() * pool.length)]; return fitness[a] >= fitness[b] ? a : b; };
  const next = [];
  for (let i = 0; i < elite; i++) next.push(pop[order[i]].slice());
  while (next.length < N - fresh) {
    const a = pop[pick()], b = pop[pick()], c = new Float32Array(S.size);
    // intensité tirée pour chaque enfant : petites retouches (affiner) ou gros changements (explorer)
    const sc = SCALES[Math.floor(Math.random() * SCALES.length)];
    for (let i = 0; i < c.length; i++) {
      c[i] = Math.random() < 0.5 ? a[i] : b[i];
      if (Math.random() < rate) c[i] += gauss() * sigma * sc;
    }
    next.push(c);
  }
  while (next.length < N) next.push(randomBrain(S));
  return { pop: next, best: order[0] };
}
