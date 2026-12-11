// Le réseau tourne dans un Web Worker : l'interface reste fluide pendant qu'il « réfléchit ».
import { loadNet, think } from './net.js';

let net = null;
self.onmessage = async ({ data }) => {
  if (data.type === 'load') {
    const [meta, buf] = await Promise.all([fetch(data.base + 'model/model.json').then((r) => r.json()), fetch(data.base + 'model/weights.bin').then((r) => r.arrayBuffer())]);
    net = loadNet(meta, buf);
    self.postMessage({ type: 'ready', meta });
  }
  if (data.type === 'think') {
    const t0 = performance.now();
    for (const { k, prob } of think(net, data.x, data.H, data.W, data.iters)) self.postMessage({ type: 'iter', id: data.id, k, prob }, [prob.buffer]);
    self.postMessage({ type: 'done', id: data.id, ms: performance.now() - t0 });
  }
};
