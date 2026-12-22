// IA d'écoute, entièrement dans le navigateur du PC hôte (gratuite, aucun serveur) :
//  - Demucs (htdemucs, Meta, licence MIT, version ONNX de demucs-web) sépare le passage écouté en quatre pistes :
//    voix, basse, batterie et le reste (accords, mélodies jouées) ;
//  - Basic Pitch (Spotify, Apache-2.0) relève les notes de la voix seule et de la basse seule.
// Le jeu relève ensuite chaque partie sur sa propre piste, et le bonus Refrain suit la vraie ligne chantée.
// Le modèle Demucs (180 Mo) est téléchargé une fois depuis Hugging Face puis gardé dans le cache du navigateur.
// Le calcul tourne dans un fil séparé (ai-worker.js) : l'écran du PC et les échanges avec les téléphones restent fluides.
// Si quelque chose manque (pas de WebAssembly, réseau coupé, PC trop lent), le jeu garde son analyse classique.

export const ai = { state: 'idle', pct: 0, gpu: false, error: null }; // idle | download | ready | off
const listeners = new Set();
export const onAi = (f) => { listeners.add(f); return () => listeners.delete(f); };
const emit = () => listeners.forEach((f) => { try { f(ai); } catch { /* ignore */ } });

let worker = null, nextId = 1;
const jobs = new Map();

function start() {
  if (worker) return worker;
  if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') { ai.state = 'off'; emit(); return null; }
  try { worker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' }); } catch { ai.state = 'off'; emit(); return null; }
  worker.onmessage = (e) => {
    const m = e.data, j = jobs.get(m.id);
    if (m.t === 'state') { Object.assign(ai, { state: m.state, pct: m.pct ?? ai.pct, gpu: m.gpu ?? ai.gpu, error: m.error ?? null }); if (m.state === 'off') { console.warn('[music-contest] IA indisponible', m.error); failAll(); } emit(); }
    else if (m.t === 'progress') j?.progress(m.pct);
    else if (m.t === 'done') { jobs.delete(m.id); j?.ok(m.out); }
    else if (m.t === 'fail') { jobs.delete(m.id); console.warn('[music-contest] écoute IA', m.error); j?.ok(null); }
  };
  worker.onerror = (e) => { console.warn('[music-contest] IA', e.message); ai.state = 'off'; emit(); failAll(); };
  return worker;
}
const failAll = () => { for (const [id, j] of jobs) { jobs.delete(id); j.ok(null); } };

// À lancer tôt (dès le salon) : le modèle se télécharge pendant que les joueurs arrivent.
export function prepareAi() {
  if (ai.state !== 'idle') return;
  const w = start();
  if (w) { ai.state = 'download'; emit(); w.postMessage({ t: 'load' }); }
}

async function resample(chans, from, to) {
  if (from === to) return chans.map((c) => c.slice());
  const len = Math.round((chans[0].length * to) / from);
  const b = new AudioBuffer({ length: chans[0].length, sampleRate: from, numberOfChannels: chans.length });
  chans.forEach((c, i) => b.copyToChannel(c, i));
  const oc = new OfflineAudioContext(chans.length, len, to), s = oc.createBufferSource();
  s.buffer = b; s.connect(oc.destination); s.start();
  const r = await oc.startRendering();
  return chans.map((_, i) => r.getChannelData(i).slice());
}

// Écoute « IA » d'un passage enregistré (AudioBuffer stéréo), sur ses 13,6 premières secondes (deux fenêtres du
// modèle : assez pour la boucle du morceau, deux fois plus rapide que tout le passage). Rend les pistes séparées
// (mono, 44,1 kHz), le passage au même format, et l'activité de chaque note de la voix et de la basse
// (Basic Pitch, 86 images par seconde). null si l'IA n'est pas disponible.
export async function listenAi(buffer, onProgress = () => {}) {
  prepareAi();
  if (ai.state === 'off' || !worker) return null;
  const cut = Math.min(buffer.length, Math.round(13.6 * buffer.sampleRate));
  const L0 = buffer.getChannelData(0).subarray(0, cut), R0 = (buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : buffer.getChannelData(0)).subarray(0, cut);
  const [L, R] = await resample([L0, R0], buffer.sampleRate, 44100);
  const id = nextId++;
  return new Promise((ok) => {
    jobs.set(id, { ok, progress: onProgress });
    worker.postMessage({ t: 'run', id, L, R }, [L.buffer, R.buffer]);
  });
}

// PC trop lent : on arrête l'IA pour la suite de la session (le jeu garde l'analyse classique).
export function stopAi() {
  worker?.terminate(); worker = null;
  ai.state = 'off'; failAll(); emit();
}
