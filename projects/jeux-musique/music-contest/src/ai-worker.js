// Fil de calcul séparé de l'IA d'écoute (voir ai.js) : la page du PC reste fluide pendant la séparation des pistes.
const MODEL_URL = 'https://huggingface.co/timcsy/demucs-web-onnx/resolve/main/htdemucs_embedded.onnx';
const CACHE = 'music-contest-ia-v1';
const SR = 44100;
const say = (m, tr) => self.postMessage(m, tr || []);
// TensorFlow.js (Basic Pitch) teste `window` sans précaution : dans un worker, il désigne le fil lui-même
if (typeof window === 'undefined') self.window = self;

let demucsP = null, pitchP = null;

async function modelBytes() {
  const cache = self.caches ? await caches.open(CACHE).catch(() => null) : null;
  const hit = await cache?.match(MODEL_URL);
  if (hit) return hit.arrayBuffer();
  say({ t: 'state', state: 'download', pct: 0 });
  const res = await fetch(MODEL_URL);
  if (!res.ok || !res.body) throw new Error('model ' + res.status);
  const total = +res.headers.get('Content-Length') || 180534758, reader = res.body.getReader(), chunks = [];
  let n = 0, last = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); n += value.length;
    const p = Math.min(99, Math.floor((100 * n) / total));
    if (p !== last) { last = p; say({ t: 'state', state: 'download', pct: p }); }
  }
  const bytes = new Uint8Array(n); let o = 0; for (const c of chunks) { bytes.set(c, o); o += c.length; }
  await cache?.put(MODEL_URL, new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream' } })).catch(() => {});
  return bytes.buffer;
}

function demucs() {
  return (demucsP ||= (async () => {
    const [ort, { DemucsProcessor }] = await Promise.all([import('onnxruntime-web'), import('demucs-web')]);
    const buf = await modelBytes();
    // la carte graphique si elle est vraie (un adaptateur logiciel serait plus lent que le processeur)
    const ad = self.navigator?.gpu ? await navigator.gpu.requestAdapter().catch(() => null) : null;
    const gpu = !!ad && !(ad.info?.isFallbackAdapter || ad.isFallbackAdapter);
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
    const p = new DemucsProcessor({ ort, sessionOptions: { executionProviders: gpu ? ['webgpu', 'wasm'] : ['wasm'] } });
    await p.loadModel(buf);
    say({ t: 'state', state: 'ready', pct: 100, gpu });
    return p;
  })());
}

function basicPitch() {
  return (pitchP ||= (async () => {
    const { BasicPitch } = await import('@spotify/basic-pitch');
    return new BasicPitch(new URL(import.meta.env.BASE_URL + 'ai/basic-pitch/model.json', self.location.origin).href);
  })().catch((e) => { console.warn('[music-contest] Basic Pitch indisponible', e); return null; }));
}

const rms = (a) => { let s = 0; for (let i = 0; i < a.length; i += 8) s += a[i] * a[i]; return Math.sqrt(s / (a.length / 8)); };
// 44,1 kHz → 22,05 kHz (ce qu'attend Basic Pitch), avec un petit filtre contre le repliement
const half = (x) => { const y = new Float32Array(x.length >> 1); for (let i = 0; i < y.length; i++) y[i] = 0.25 * (x[2 * i - 1] || 0) + 0.5 * x[2 * i] + 0.25 * (x[2 * i + 1] || 0); return y; };

async function run({ id, L, R }) {
  const prog = (pct) => say({ t: 'progress', id, pct });
  const d = await demucs();
  d.onProgress = (x) => prog(Math.round(70 * (x.progress || 0)));
  const st = await d.separate(L, R);
  const mono = (s) => { const m = new Float32Array(s.left.length); for (let i = 0; i < m.length; i++) m[i] = (s.left[i] + s.right[i]) / 2; return m; };
  const stems = { vocals: mono(st.vocals), bass: mono(st.bass), drums: mono(st.drums), other: mono(st.other) };
  const mix = new Float32Array(L.length); for (let i = 0; i < mix.length; i++) mix[i] = (L[i] + R[i]) / 2;
  const out = { sr: SR, mix, stems, voiced: rms(stems.vocals) > 0.2 * rms(mix) && rms(stems.vocals) > 0.006, vocalFrames: null, bassFrames: null };
  const bp = await basicPitch();
  const notes = async (m, a, b) => {
    const frames = [];
    await bp.evaluateModel(half(m), (f) => { for (const r of f) frames.push(Float32Array.from(r)); }, (p) => prog(a + Math.round((b - a) * p)));
    return { fps: 86, frames };
  };
  if (bp) {
    if (out.voiced) out.vocalFrames = await notes(stems.vocals, 70, 85);
    if (rms(stems.bass) > 0.004) out.bassFrames = await notes(stems.bass, 85, 99);
  }
  say({ t: 'done', id, out }, [mix.buffer, ...Object.values(stems).map((x) => x.buffer)]);
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.t === 'load') await demucs();
    else if (m.t === 'run') await run(m);
  } catch (err) {
    if (m.t === 'load') demucsP = null;
    say({ t: m.t === 'load' ? 'state' : 'fail', id: m.id, state: 'off', error: String(err?.message || err) });
  }
};
