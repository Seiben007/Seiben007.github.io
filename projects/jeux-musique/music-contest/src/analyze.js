// Analyse audio intégrée au jeu, sur le principe des analyseurs comme Tunebat :
// on mesure l'énergie de chaque note (chromagramme), puis on la compare aux profils de
// tonalité de Krumhansl-Kessler (24 tonalités majeures et mineures). Le tempo vient de
// l'autocorrélation des attaques. Tout tourne dans le navigateur, sans service extérieur.

const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function pearson(a, b) {
  const n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; num += x * y; da += x * x; db += y * y; }
  return num / Math.sqrt(da * db || 1);
}

// Tonalité la plus probable pour un chromagramme (12 valeurs, Do = 0)
export function keyFromChroma(chroma) {
  const scores = [];
  for (let r = 0; r < 12; r++) {
    const rot = (p) => p.map((_, i) => p[(i - r + 12) % 12]);
    scores.push({ root: r, mode: 'major', s: pearson(chroma, rot(MAJOR)) });
    scores.push({ root: r, mode: 'minor', s: pearson(chroma, rot(MINOR)) });
  }
  scores.sort((a, b) => b.s - a.s);
  const [best, second] = scores;
  return { root: best.root, mode: best.mode, confidence: Math.max(0, Math.min(1, (best.s - second.s) * 6 + best.s * 0.4)) };
}

// FFT réelle (radix 2, en place) : re et im de taille N (puissance de 2)
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const u = i + k, v = u + len / 2;
        const tr = re[v] * cr - im[v] * ci, ti = re[v] * ci + im[v] * cr;
        re[v] = re[u] - tr; im[v] = im[u] - ti; re[u] += tr; im[u] += ti;
        const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}

// Correspondance case de FFT → classe de note (0-11), entre 55 Hz et 2 kHz
function binMap(N, sr) {
  const map = new Int8Array(N / 2).fill(-1);
  for (let k = 1; k < N / 2; k++) {
    const f = (k * sr) / N;
    if (f < 55 || f > 2000) continue;
    map[k] = ((Math.round(69 + 12 * Math.log2(f / 440)) % 12) + 12) % 12;
  }
  return map;
}

export function analyzeBuffer(buffer) {
  const sr = buffer.sampleRate, len = buffer.length;
  const mono = new Float32Array(len);
  for (let c = 0; c < buffer.numberOfChannels; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < len; i++) mono[i] += d[i] / buffer.numberOfChannels; }
  // Chromagramme
  const N = 8192, hop = 4096, map = binMap(N, sr), win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const chroma = new Array(12).fill(0), re = new Float32Array(N), im = new Float32Array(N);
  for (let s = 0; s + N <= len; s += hop) {
    for (let i = 0; i < N; i++) { re[i] = mono[s + i] * win[i]; im[i] = 0; }
    fft(re, im);
    const frame = new Array(12).fill(0);
    for (let k = 1; k < N / 2; k++) if (map[k] >= 0) frame[map[k]] += Math.sqrt(re[k] * re[k] + im[k] * im[k]);
    const tot = frame.reduce((a, b) => a + b, 0) || 1;
    for (let i = 0; i < 12; i++) chroma[i] += frame[i] / tot;
  }
  return { ...keyFromChroma(chroma), bpm: tempo(mono, sr), chroma };
}

// Tempo : enveloppe des attaques, puis on cherche la période qui revient le plus
// (autocorrélation renforcée par ses multiples), entre 75 et 165 BPM.
export function tempo(mono, sr) {
  const hop = 256, n = Math.floor(mono.length / hop), env = new Float32Array(n);
  let prev = 0;
  for (let f = 0; f < n; f++) {
    let e = 0; for (let i = f * hop; i < (f + 1) * hop; i++) e += mono[i] * mono[i];
    e = Math.sqrt(e / hop); env[f] = Math.max(0, e - prev); prev = e;
  }
  const mean = env.reduce((a, b) => a + b, 0) / n;
  for (let i = 0; i < n; i++) env[i] = Math.max(0, env[i] - mean);
  const rate = sr / hop;
  const ac = (lag) => { const l0 = Math.floor(lag), fr = lag - l0; let s = 0; let c = 0; for (let i = 0; i + l0 + 1 < n; i++, c++) s += env[i] * (env[i + l0] * (1 - fr) + env[i + l0 + 1] * fr); return c ? s / c : 0; };
  let best = -1, bpm = 100;
  for (let b = 75; b <= 165; b += 0.5) {
    const lag = (60 * rate) / b;
    const s = (ac(lag) + 0.5 * ac(lag * 2) + 0.25 * ac(lag * 4)) * (1 - Math.abs(b - 120) / 600);
    if (s > best) { best = s; bpm = b; }
  }
  return Math.round(bpm);
}

// Écoute par le micro (si l'extrait n'a pas été trouvé) : on accumule le chromagramme en direct.
export async function listenWithMic(seconds = 12, onProgress) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser();
  an.fftSize = 16384; an.smoothingTimeConstant = 0;
  src.connect(an);
  const data = new Float32Array(an.frequencyBinCount), map = binMap(an.fftSize, ctx.sampleRate), chroma = new Array(12).fill(0);
  const t0 = performance.now();
  await new Promise((done) => {
    const id = setInterval(() => {
      an.getFloatFrequencyData(data);
      const frame = new Array(12).fill(0);
      for (let k = 1; k < data.length; k++) if (map[k] >= 0) frame[map[k]] += 10 ** (data[k] / 20);
      const tot = frame.reduce((a, b) => a + b, 0);
      if (tot > 1e-4) for (let i = 0; i < 12; i++) chroma[i] += frame[i] / tot;
      const p = (performance.now() - t0) / (seconds * 1000);
      onProgress?.(Math.min(1, p));
      if (p >= 1) { clearInterval(id); done(); }
    }, 120);
  });
  stream.getTracks().forEach((t) => t.stop());
  ctx.close();
  return keyFromChroma(chroma);
}
