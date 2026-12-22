// « Oreille » des bots : relève dans un passage audio la basse, la mélodie, les accords et la batterie,
// pour en faire un dessin du jeu (pas de 16e de temps, notes de la gamme).
// Comme une oreille humaine, on s'appuie sur la répétition : on trouve la longueur du motif qui revient
// (1, 2 ou 4 mesures), on superpose toutes ses répétitions (ce qui est joué à chaque fois ressort, le reste
// s'efface), puis on suit une ligne de basse et une ligne de mélodie (pas de saut au hasard d'une note à l'autre).
import { fft } from './analyze.js';
import { rowsOf, rowMidi, SCALES } from './music.js';

const N = 8192;
const fOf = (m) => 440 * 2 ** ((m - 69) / 12);

function monoOf(buffer) {
  const len = buffer.length, mono = new Float32Array(len);
  for (let c = 0; c < buffer.numberOfChannels; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < len; i++) mono[i] += d[i] / buffer.numberOfChannels; }
  return mono;
}

// Énergie de bandes par trames de 10 ms (calage de la grille et batterie)
function bands(mono, sr) {
  const hop = Math.round(sr * 0.01), n = Math.floor(mono.length / hop);
  const low = new Float32Array(n), mid = new Float32Array(n), high = new Float32Array(n);
  let lp = 0, lp2 = 0, hp = 0, prev = 0;
  const aL = 1 - Math.exp((-2 * Math.PI * 150) / sr), aM = 1 - Math.exp((-2 * Math.PI * 2500) / sr), aH = Math.exp((-2 * Math.PI * 7000) / sr);
  for (let f = 0; f < n; f++) {
    let eL = 0, eM = 0, eH = 0;
    for (let i = f * hop; i < (f + 1) * hop; i++) {
      const x = mono[i];
      lp += aL * (x - lp); lp2 += aM * (x - lp2);
      hp = aH * (hp + x - prev); prev = x;
      eL += lp * lp; eM += (lp2 - lp) ** 2; eH += hp * hp;
    }
    low[f] = Math.sqrt(eL / hop); mid[f] = Math.sqrt(eM / hop); high[f] = Math.sqrt(eH / hop);
  }
  const flux = (a) => a.map((v, i) => (i ? Math.max(0, v - a[i - 1]) : 0));
  return { low, mid, high, fl: flux(low), fm: flux(mid), fh: flux(high) };
}

// Saillance d'une hauteur : somme pondérée de ses harmoniques dans le spectre
function salience(mag, sr, m, harm, fmax) {
  let s = 0;
  for (let h = 1; h <= harm; h++) {
    const f = fOf(m) * h;
    if (f > fmax) break;
    const k = (f * N) / sr, k0 = Math.floor(k);
    let best = 0;
    for (let j = k0 - 1; j <= k0 + 2; j++) if (mag[j] > best) best = mag[j];
    s += best * 0.8 ** (h - 1);
  }
  return s;
}

const quant = (arr, p) => { const a = [...arr].sort((x, y) => x - y); return a[Math.floor(p * (a.length - 1))] || 0; };
const cos = (a, b) => { let s = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return na && nb ? s / Math.sqrt(na * nb) : 0; };

// Suivi d'une ligne (Viterbi) : à chaque position, une note parmi C ou un silence.
// Rester sur la même note ne coûte rien, changer coûte un peu (plus si le saut est grand) : la ligne
// obtenue est celle qu'on chanterait, pas une suite de notes qui sautent au moindre bruit.
function track(S, C, rest, jump, change = 0.1) {
  const T = S.length, K = C.length + 1, R = K - 1;
  let score = new Float32Array(K);
  const from = [];
  for (let k = 0; k < K; k++) score[k] = k === R ? rest : S[0][k];
  for (let t = 1; t < T; t++) {
    const nxt = new Float32Array(K), arg = new Int16Array(K);
    for (let k = 0; k < K; k++) {
      let best = -1e9, bi = 0;
      for (let j = 0; j < K; j++) {
        let tr = 0;
        if (j !== k) tr = j === R || k === R ? 0.06 : change + jump * Math.abs(C[j] - C[k]);
        const v = score[j] - tr;
        if (v > best) { best = v; bi = j; }
      }
      nxt[k] = best + (k === R ? rest : S[t][k]); arg[k] = bi;
    }
    from.push(arg); score = nxt;
  }
  let k = 0; for (let j = 1; j < K; j++) if (score[j] > score[k]) k = j;
  const out = new Array(T);
  for (let t = T - 1; t >= 0; t--) { out[t] = k === R ? null : C[k]; if (t) k = from[t - 1][k]; }
  return out;
}

export function transcribe(buffer, key, bpm, bars, instruments) {
  const sr = buffer.sampleRate, mono = monoOf(buffer), B = bands(mono, sr);
  const total = mono.length / sr;
  // 1. Calage de la grille. Le tempo du jeu est arrondi au BPM : pour superposer les mesures sans dériver,
  //    on cherche ici le tempo exact (à ±1,5 %) et le décalage qui mettent le plus d'attaques sur les temps.
  const fluxAt = (t) => { const f = Math.round(t * 100); return (B.fl[f] || 0) + 0.6 * (B.fm[f] || 0) + 0.3 * (B.fh[f] || 0); };
  let beat = 60 / bpm, t0 = 0, bestO = -1;
  for (let k = -30; k <= 30; k++) {
    const bt = 60 / (bpm * (1 + k * 0.0005));
    for (let o = 0; o < bt; o += 0.005) {
      let s = 0; for (let t = o; t < total - 0.1; t += bt) s += fluxAt(t) + 0.35 * fluxAt(t + bt / 2);
      if (s > bestO) { bestO = s; t0 = o; beat = bt; }
    }
  }
  const step = beat / 4;
  const nBars = Math.floor((total - t0 - 0.2) / (16 * step));
  if (nBars < 1) return null;
  const nSteps = nBars * 16;

  // 2. Spectre à chaque double croche, « blanchi » (chaque pic comparé à son voisinage) pour que
  //    les notes ressortent même sous une batterie ou une voix forte.
  const inKey = new Set(SCALES[key.mode].map((d) => (key.root + d) % 12));
  const cands = (lo, hi) => { const a = []; for (let m = lo; m <= hi; m++) if (inKey.has(m % 12)) a.push(m); return a; };
  const bassC = cands(31, 55), melC = cands(57, 84);
  const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const re = new Float32Array(N), im = new Float32Array(N), half = 24, kMax = Math.ceil((5000 * N) / sr);
  const mag = new Float32Array(kMax + half + 2), wm = new Float32Array(kMax + 2);
  const SB = [], SM = [], CH = [];
  for (let s = 0; s < nSteps; s++) {
    const c = Math.round((t0 + (s + 0.5) * step) * sr) - N / 2;
    for (let i = 0; i < N; i++) { re[i] = (mono[c + i] || 0) * win[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k < kMax + half + 2; k++) mag[k] = Math.hypot(re[k], im[k]);
    // moyenne glissante autour de chaque case (fenêtre de 2 × 24 cases)
    let acc = 0; for (let k = 0; k <= half; k++) acc += mag[k];
    for (let k = 0; k < kMax; k++) {
      if (k + half + 1 < mag.length) acc += mag[k + half + 1];
      if (k - half - 1 >= 0) acc -= mag[k - half - 1];
      wm[k] = Math.max(0, mag[k] / (acc / (2 * half + 1) + 1e-9) - 1);
    }
    const sb = bassC.map((m) => salience(wm, sr, m, 4, 700));
    // mélodie : une harmonique d'une note plus grave ne compte pas comme une note (on retire la part
    // qu'explique l'octave du dessous)
    const sm = melC.map((m) => Math.max(0, salience(wm, sr, m, 5, 5000) - 0.55 * salience(wm, sr, m - 12, 5, 5000)));
    const ch = new Float32Array(12);
    bassC.forEach((m, i) => { ch[m % 12] += sb[i]; }); melC.forEach((m, i) => { ch[m % 12] += sm[i]; });
    SB.push(sb); SM.push(sm); CH.push(ch);
  }

  // 3. Longueur du motif : 1, 2 ou 4 mesures, celle qui se répète le mieux (la plus courte si c'est serré)
  const BV = Array.from({ length: nBars }, (_, b) => { const v = []; for (let s = b * 16; s < b * 16 + 16; s++) v.push(...CH[s]); return v; });
  const blockVec = (b, P) => BV.slice(b, b + P).flat();
  const reps = {};
  for (const P of [1, 2, 4]) {
    if (P > bars || nBars < 2 * P) continue;
    let s = 0, n = 0; for (let b = 0; b + 2 * P <= nBars; b++) { s += cos(blockVec(b, P), blockVec(b + P, P)); n++; }
    reps[P] = n ? s / n : 0;
  }
  const bestRep = Math.max(0, ...Object.values(reps));
  const P = [1, 2, 4].find((p) => reps[p] != null && reps[p] >= bestRep - 0.02) || Math.min(bars, nBars);

  // 4. Le bloc de référence (celui qui ressemble le plus aux autres, et assez fort), puis toutes ses
  //    répétitions fidèles, superposées.
  const energy = (b) => { let e = 0; for (let f = Math.round((t0 + b * 16 * step) * 100), end = Math.round((t0 + (b + P) * 16 * step) * 100); f < end; f++) e += (B.low[f] || 0) + (B.mid[f] || 0); return e; };
  const starts = []; for (let b = 0; b + P <= nBars; b++) starts.push(b);
  const eMax = Math.max(...starts.map(energy), 1e-9);
  let ref = 0, refS = -1;
  for (const b of starts) {
    let s = 0, n = 0;
    for (let o = b % P; o + P <= nBars; o += P) if (o !== b) { s += cos(blockVec(b, P), blockVec(o, P)); n++; }
    const sc = (n ? s / n : 0) + 0.25 * (energy(b) / eMax);
    if (sc > refS) { refS = sc; ref = b; }
  }
  const group = [ref];
  for (let o = ref % P; o + P <= nBars; o += P) if (o !== ref && cos(blockVec(ref, P), blockVec(o, P)) > 0.8) group.push(o);
  const L = P * 16;
  const avg = (M) => Array.from({ length: L }, (_, i) => M[0].map((_, k) => group.reduce((a, b) => a + M[b * 16 + i][k], 0) / group.length));
  const aB = avg(SB), aM = avg(SM), aC = avg(CH);
  const avgFlux = (arr) => Array.from({ length: L }, (_, i) => group.reduce((a, b) => { const f = Math.round((t0 + (b * 16 + i) * step) * 100); return a + Math.max(arr[f - 1] || 0, arr[f] || 0, arr[f + 1] || 0); }, 0) / group.length);

  // 5. Lignes de basse (à la croche) et de mélodie (à la double croche)
  const norm = (S) => { const mx = Math.max(1e-9, ...S.map((r) => Math.max(...r))); return S.map((r) => r.map((v) => v / mx)); };
  const b8 = norm(Array.from({ length: L / 2 }, (_, e) => aB[2 * e].map((v, k) => (v + aB[2 * e + 1][k]) / 2)));
  const bassLine = track(b8, bassC, quant(b8.map((r) => Math.max(...r)), 0.15) * 0.9, 0.003, 0.03).flatMap((m) => [m, m]);
  const m16 = norm(aM);
  const melLine = track(m16, melC, quant(m16.map((r) => Math.max(...r)), 0.4), 0.02);
  const onsetM = avgFlux(B.fm), onTh = quant(onsetM, 0.7);

  // 6. Accords (pour la nappe) : à chaque demi-mesure, l'accord de la gamme qui colle le mieux aux notes entendues
  const sc = SCALES[key.mode];
  const chords = [];
  if (sc.length === 7) for (let hb = 0; hb < L / 8; hb++) {
    const v = new Float32Array(12); for (let i = hb * 8; i < hb * 8 + 8; i++) for (let k = 0; k < 12; k++) v[k] += aC[i][k];
    let bd = 0, bs = -1;
    for (let d = 0; d < 7; d++) { const pcs = [0, 2, 4].map((x) => (key.root + sc[(d + x) % 7]) % 12); const s2 = pcs.reduce((a, p, j) => a + v[p] * (j ? 1 : 1.3), 0); if (s2 > bs) { bs = s2; bd = d; } }
    chords.push(bd);
  }

  // 7. Vers la grille du jeu (le jeu joue la basse une octave plus bas, la mélodie une octave plus haut)
  const rows = rowsOf(key), n = sc.length, rowMidis = Array.from({ length: rows }, (_, r) => rowMidi(key, r));
  const toRow = (m, shift, lo, hi) => {
    let t = m + shift;
    while (t < rowMidis[lo]) t += 12;
    while (t > rowMidis[hi]) t -= 12;
    let best = lo; for (let r = lo; r <= hi; r++) if (Math.abs(rowMidis[r] - t) < Math.abs(rowMidis[best] - t)) best = r;
    return best;
  };
  const steps = bars * 16, tile = (i) => i % L;
  const y = (r) => Math.round((1 - r / (rows - 1)) * 1000), x = (s) => Math.round((s / steps) * 1000);
  const strokes = [];
  const lines = (seq, inst, shift, lo, hi, maxLen, split) => {
    let s = 0;
    while (s < steps) {
      const m = seq[tile(s)];
      if (m == null) { s++; continue; }
      const r = toRow(m, shift, lo, hi);
      let e = s + 1;
      while (e < steps && seq[tile(e)] === m && e - s < maxLen && !(split && split(tile(e)))) e++;
      strokes.push({ i: inst, p: [x(s) + 4, y(r), Math.max(x(s) + 8, x(e) - 4), y(r)] });
      s = e;
    }
  };
  const has = (i) => instruments.includes(i);
  const top = rows - 1, third = Math.floor(rows / 3);
  if (has('bass')) lines(bassLine, 'bass', 12, 0, Math.min(top, third + 3), 8, (i) => i % 8 === 0);
  const melInst = ['melody', 'pluck', 'strings'].find(has);
  if (melInst) lines(melLine, melInst, -12, third, top, 6, (i) => onsetM[i] > onTh);
  if (has('pad') && chords.length) {
    for (let s = 0; s < steps; s += 8) {
      const d = chords[Math.floor(tile(s) / 8)], r = toRow(rowMidi(key, n + d), 0, Math.max(0, n - 2), Math.min(top, 2 * n));
      strokes.push({ i: 'pad', p: [x(s) + 6, y(r), x(s + 8) - 6, y(r)] });
    }
  }
  if (has('drums')) {
    const K = avgFlux(B.fl), Sn = avgFlux(B.fm), Hh = avgFlux(B.fh);
    const kTh = quant(K, 0.75), sTh = quant(Sn, 0.8), hTh = quant(Hh, 0.55);
    const peak = (A, j) => A[j] >= (A[j - 1] ?? 0) && A[j] >= (A[j + 1] ?? 0);
    for (let s = 0; s < steps; s++) {
      const i = tile(s);
      if (K[i] >= kTh && K[i] > 0 && peak(K, i)) strokes.push({ i: 'drums', p: [x(s) + 4, 940] });
      else if (Sn[i] >= sTh && Sn[i] > 0 && peak(Sn, i) && s % 2 === 0) strokes.push({ i: 'drums', p: [x(s) + 4, 500] });
      if (Hh[i] >= hTh && s % 2 === 0) strokes.push({ i: 'drums', p: [x(s) + 4, 80] });
    }
  }
  return { strokes: strokes.slice(0, 400), from: t0 + ref * 16 * step, period: P, debug: { bassLine, melLine, chords, group, reps } };
}
