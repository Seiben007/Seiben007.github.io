// Petits sons 8-bit générés à la volée (aucun fichier audio)
let ctx = null;
let on = localStorage.getItem('fm-sound') !== 'off';
export const soundOn = () => on;
export function toggleSound() { on = !on; localStorage.setItem('fm-sound', on ? 'on' : 'off'); return on; }

function tone(freq, dur, { type = 'square', vol = 0.06, at = 0, slide = 0 } = {}) {
  if (!on) return;
  ctx ||= new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  const t0 = ctx.currentTime + at;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

export const sfx = {
  click: () => tone(660, 0.05, { vol: 0.03 }),
  count: () => tone(440, 0.16),
  go: () => { tone(523, 0.1); tone(784, 0.1, { at: 0.1 }); tone(1046, 0.25, { at: 0.2 }); },
  found: () => { tone(880, 0.08, { type: 'triangle', vol: 0.09 }); tone(1320, 0.18, { type: 'triangle', vol: 0.09, at: 0.08 }); },
  close: () => tone(330, 0.12, { type: 'triangle', slide: 1.3 }),
  msg: () => tone(990, 0.03, { vol: 0.02 }),
  turn: () => { tone(392, 0.09); tone(523, 0.14, { at: 0.09 }); },
  tick: () => tone(1200, 0.03, { vol: 0.025 }),
  end: () => { tone(523, 0.12); tone(392, 0.12, { at: 0.12 }); tone(262, 0.3, { at: 0.24, slide: 0.8 }); },
  win: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.14, { at: i * 0.11, type: 'square', vol: 0.05 })),
  join: () => tone(740, 0.08, { type: 'triangle', slide: 1.5 }),
};
