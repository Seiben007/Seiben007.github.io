// Moteur d'inférence maison : le réseau entraîné en PyTorch, recodé en JavaScript pur.
// Convolutions 3×3 (un seul biais, en sortie), ReLU, connexions résiduelles : rien d'autre n'est nécessaire.
export function loadNet(meta, buffer) {
  const f = new Float32Array(buffer);
  const L = {};
  let off = 0;
  for (const { name, shape, bias } of meta.layers) {
    const n = shape.reduce((a, b) => a * b, 1);
    L[name] = { w: f.subarray(off, off + n), o: shape[0], i: shape[1] };
    off += n;
    if (bias) { L[name].b = f.subarray(off, off + shape[0]); off += shape[0]; }
  }
  return { meta, L };
}

// Convolution 3×3, « same padding » (corrélation croisée, comme nn.Conv2d)
function conv(inp, C, H, W, { w, o: O, b }) {
  const P = H * W, out = new Float32Array(O * P);
  if (b) for (let o = 0; o < O; o++) out.fill(b[o], o * P, (o + 1) * P);
  for (let o = 0; o < O; o++) {
    const ob = o * P;
    for (let i = 0; i < C; i++) {
      const ib = i * P, wb = (o * C + i) * 9;
      for (let ky = 0; ky < 3; ky++) {
        const dy = ky - 1, y0 = Math.max(0, -dy), y1 = Math.min(H, H - dy);
        for (let kx = 0; kx < 3; kx++) {
          const wv = w[wb + ky * 3 + kx];
          const dx = kx - 1, x0 = Math.max(0, -dx), x1 = Math.min(W, W - dx);
          for (let y = y0; y < y1; y++) {
            const orow = ob + y * W, irow = ib + (y + dy) * W + dx;
            for (let x = x0; x < x1; x++) out[orow + x] += wv * inp[irow + x];
          }
        }
      }
    }
  }
  return out;
}
const relu = (a) => { for (let i = 0; i < a.length; i++) if (a[i] < 0) a[i] = 0; return a; };

export function* think(net, x, H, W, iters) {
  const { L, meta } = net, C = meta.width, P = H * W;
  let h = relu(conv(x, 3, H, W, L.proj));
  const cat = new Float32Array((C + 3) * P);
  for (let k = 1; k <= iters; k++) {
    cat.set(h, 0); cat.set(x, C * P);
    h = relu(conv(cat, C + 3, H, W, L.inject));
    for (let b = 0; b < meta.blocks; b++) {
      const t = relu(conv(h, C, H, W, L[`res${2 * b}`]));
      const u = conv(t, C, H, W, L[`res${2 * b + 1}`]);
      for (let i = 0; i < u.length; i++) u[i] = Math.max(0, u[i] + h[i]);
      h = u;
    }
    yield { k, prob: read(net, h, H, W) };
  }
}
export function read({ L, meta }, h, H, W) {
  const a = relu(conv(h, meta.width, H, W, L.head0));
  const b = relu(conv(a, 32, H, W, L.head1));
  const c = conv(b, 8, H, W, L.head2);
  for (let i = 0; i < c.length; i++) c[i] = 1 / (1 + Math.exp(-c[i]));
  return c;
}
