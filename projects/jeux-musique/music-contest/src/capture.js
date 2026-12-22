// Écoute des vidéos YouTube par le PC, avec l'accord de l'hôte.
// La page n'a pas le droit de lire le son d'une vidéo intégrée. Le navigateur peut en revanche partager
// le son de l'onglet du jeu (Chrome, Edge) : le PC lit alors chaque vidéo choisie, cachée et coupée pour
// la salle (suppressLocalAudioPlayback), et en tire la tonalité, le tempo et ce qu'écoutent les bots.
// Rien n'est enregistré ni envoyé : le son reste dans la mémoire de l'onglet, le temps de l'analyse.
import { embedUrl } from './source.js';

let stream = null, ctx = null;
const onChange = new Set();
const changed = () => onChange.forEach((f) => f(captureOn()));

export const canCapture = () => !!navigator.mediaDevices?.getDisplayMedia && !!navigator.mediaDevices.getSupportedConstraints?.().suppressLocalAudioPlayback && !/Mobi|Android/i.test(navigator.userAgent);
export const captureOn = () => !!stream && stream.getAudioTracks().some((t) => t.readyState === 'live');
export const onCaptureChange = (f) => onChange.add(f);

// À appeler depuis un clic (le navigateur l'exige).
export async function askCapture() {
  ctx = ctx || new AudioContext();
  ctx.resume?.();
  const s = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: 1, width: 320, height: 180 },
    audio: { suppressLocalAudioPlayback: true, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    preferCurrentTab: true, selfBrowserSurface: 'include', surfaceSwitching: 'exclude', systemAudio: 'exclude', monitorTypeSurfaces: 'exclude',
  });
  if (!s.getAudioTracks().length) { s.getTracks().forEach((t) => t.stop()); throw new Error('noaudio'); }
  // Seul le son sert. Tant qu'une capture vidéo de l'onglet tourne, Chrome affiche son plein écran
  // à la taille de cette capture (énorme zoom, affichage cassé) : on coupe donc la vidéo tout de suite.
  s.getVideoTracks().forEach((t) => { t.stop(); s.removeTrack(t); });
  stopCapture();
  stream = s;
  s.getAudioTracks().forEach((t) => t.addEventListener('ended', () => { if (stream === s) { stream = null; document.querySelectorAll('iframe.yt-probe').forEach((f) => f.remove()); changed(); } }));
  changed();
  return true;
}
export function stopCapture() {
  // aucun lecteur caché ne doit continuer sans le partage : il deviendrait audible
  document.querySelectorAll('iframe.yt-probe').forEach((f) => { try { f.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'stopVideo', args: [], id: 1, channel: 'widget' }), '*'); } catch { /* déjà parti */ } f.remove(); });
  if (!stream) return;
  const s = stream; stream = null;
  s.getTracks().forEach((t) => t.stop());
  changed();
}

// Enregistre `sec` secondes du son de l'onglet (mono) dans un AudioBuffer.
export function recordTab(sec) {
  return new Promise((ok, ko) => {
    if (!captureOn()) return ko(new Error('off'));
    const src = ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
    const sp = ctx.createScriptProcessor(4096, 2, 1), mute = ctx.createGain();
    // en stéréo : l'IA qui sépare les pistes (voix, basse…) s'appuie aussi sur la place de chaque instrument
    mute.gain.value = 0;
    const chunks = [], need = Math.round(sec * ctx.sampleRate);
    let n = 0, done = false;
    const finish = (err) => {
      if (done) return; done = true;
      src.disconnect(); sp.disconnect(); mute.disconnect(); clearTimeout(guard);
      if (err) return ko(err);
      const buf = ctx.createBuffer(2, n, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); let o = 0; for (const c of chunks) { d.set(c[ch].subarray(0, Math.min(c[ch].length, n - o)), o); o += c[ch].length; if (o >= n) break; } }
      ok(buf);
    };
    sp.onaudioprocess = (e) => {
      const ib = e.inputBuffer, a = ib.getChannelData(0), b = ib.numberOfChannels > 1 ? ib.getChannelData(1) : a;
      chunks.push([a.slice(), b.slice()]); n += a.length;
      if (n >= need) { n = need; finish(); }
    };
    src.connect(sp); sp.connect(mute); mute.connect(ctx.destination);
    const guard = setTimeout(() => finish(new Error('timeout')), sec * 1000 + 8000);
  });
}

const rms = (buf) => { const d = buf.getChannelData(0); let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * d[i]; return Math.sqrt(s / (d.length / 4)); };
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Lit la vidéo dans un lecteur caché et en enregistre un passage.
// Sans minutage donné par le joueur, on part au tiers du morceau : l'intro est passée et on tombe en général
// sur le premier refrain, le passage que les gens retiennent.
export async function listenVideo(id, start = 0, sec = 24) {
  if (!captureOn()) throw new Error('off');
  const fr = document.createElement('iframe');
  fr.className = 'yt-probe'; fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1;
  fr.allow = 'autoplay; encrypted-media';
  fr.src = embedUrl(id, start, `&autoplay=1&controls=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`);
  const info = {};
  const onMsg = (e) => {
    if (e.source !== fr.contentWindow) return;
    try { const d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; if (d?.info && typeof d.info === 'object') Object.assign(info, d.info); } catch { /* autre message */ }
  };
  const cmd = (func, args = []) => fr.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args, id: 1, channel: 'widget' }), '*');
  window.addEventListener('message', onMsg);
  document.body.append(fr);
  try {
    await new Promise((ok) => { fr.onload = ok; setTimeout(ok, 6000); });
    const listen = setInterval(() => fr.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*'), 400);
    try {
      for (let i = 0; i < 20 && !info.duration; i++) await wait(250);
      if (!start && info.duration > 75) cmd('seekTo', [Math.round(info.duration / 3), true]);
      cmd('unMute'); cmd('setVolume', [100]); cmd('playVideo');
      // on attend que la lecture avance vraiment (chargement, publicité éventuelle)
      let t0 = null;
      for (let i = 0; i < 60; i++) {
        await wait(250);
        if (!captureOn() || !fr.isConnected) throw new Error('off');
        if (info.playerState === 1 && info.currentTime != null) { if (t0 == null) t0 = info.currentTime; else if (info.currentTime > t0 + 0.3) break; }
      }
      if (info.playerState !== 1) throw new Error('noplay');
    } finally { clearInterval(listen); }
    const at = Math.max(0, Math.floor(info.currentTime || 0)); // le passage écouté : les joueurs entendront le même
    const buf = await recordTab(sec);
    buf.at = at;
    if (rms(buf) < 0.004) throw new Error('silent'); // autre onglet partagé, ou vidéo muette
    return buf;
  } finally {
    window.removeEventListener('message', onMsg);
    cmd('stopVideo'); fr.remove();
  }
}
