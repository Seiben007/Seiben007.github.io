// Labyrinthes en tuiles : même encodage que training/maze.py (le réseau en dépend).
// Tuile = masque 4 bits : N=1, E=2, S=4, O=8 ; 0 = forêt.
export const N = 1, E = 2, S = 4, W = 8;
export const DIRS = [[N, -1, 0, S], [E, 0, 1, W], [S, 1, 0, N], [W, 0, -1, E]];
export const TILES = { impasse: N, droit: N | S, virage: N | E, te: E | S | W, carrefour: 15 };
export const TYPES = Object.keys(TILES);

export const rot = (m, k = 1) => { for (let i = 0; i < ((k % 4) + 4) % 4; i++) m = ((m << 1) | (m >> 3)) & 15; return m; };
export const bits = (m) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);
export function typeOf(m) {
  if (!m) return null;
  const n = bits(m);
  if (n === 1) return 'impasse';
  if (n === 3) return 'te';
  if (n === 4) return 'carrefour';
  return (m === 5 || m === 10) ? 'droit' : 'virage';
}

// g : tableau de lignes (g[r][c])
export function* neighbors(g, r, c) {
  const h = g.length, w = g[0].length, m = g[r][c];
  for (const [bit, dr, dc, opp] of DIRS) {
    const rr = r + dr, cc = c + dc;
    if (m & bit && rr >= 0 && rr < h && cc >= 0 && cc < w && g[rr][cc] & opp) yield [rr, cc];
  }
}
export const connected = (g, r, c, bit) => { for (const [b, dr, dc, opp] of DIRS) if (b === bit) { const rr = r + dr, cc = c + dc; return rr >= 0 && rr < g.length && cc >= 0 && cc < g[0].length && !!(g[r][c] & bit) && !!(g[rr][cc] & opp); } return false; };

export function bfs(g, [sr, sc]) {
  const h = g.length, w = g[0].length;
  const dist = Array.from({ length: h }, () => new Array(w).fill(-1));
  const prev = Array.from({ length: h }, () => new Array(w).fill(null));
  if (!g[sr][sc]) return { dist, prev };
  dist[sr][sc] = 0;
  const q = [[sr, sc]];
  for (let i = 0; i < q.length; i++) {
    const [r, c] = q[i];
    for (const [rr, cc] of neighbors(g, r, c)) if (dist[rr][cc] < 0) { dist[rr][cc] = dist[r][c] + 1; prev[rr][cc] = [r, c]; q.push([rr, cc]); }
  }
  return { dist, prev };
}
export function shortestPath(g, s, t) {
  const { dist, prev } = bfs(g, s);
  if (dist[t[0]][t[1]] < 0) return null;
  const path = [t];
  while (path[0][0] !== s[0] || path[0][1] !== s[1]) path.unshift(prev[path[0][0]][path[0][1]]);
  return path;
}

// Entrée du réseau : 3 canaux (ouvert, départ, sortie) en (2h+1)×(2w+1)
export function encode(g, s, t) {
  const h = g.length, w = g[0].length, H = 2 * h + 1, Wd = 2 * w + 1, P = H * Wd;
  const x = new Float32Array(3 * P);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    if (g[r][c]) x[(2 * r + 1) * Wd + 2 * c + 1] = 1;
    if (c + 1 < w && g[r][c] & E && g[r][c + 1] & W) x[(2 * r + 1) * Wd + 2 * c + 2] = 1;
    if (r + 1 < h && g[r][c] & S && g[r + 1][c] & N) x[(2 * r + 2) * Wd + 2 * c + 1] = 1;
  }
  x[P + (2 * s[0] + 1) * Wd + 2 * s[1] + 1] = 1;
  x[2 * P + (2 * t[0] + 1) * Wd + 2 * t[1] + 1] = 1;
  return { x, H, W: Wd };
}

// La marche de Scout : parcours en profondeur guidé par la carte du réseau (identique à maze.walk en Python).
// Renvoie la liste des cases visitées dans l'ordre (demi-tours compris).
export function walk(g, s, t, prob, Wd, limit = Infinity) {
  const h = g.length, w = g[0].length, span = h + w;
  const key = (r, c) => r * w + c;
  const visited = new Set([key(...s)]);
  const stack = [s], trail = [s];
  let steps = 0;
  const P = (i, j) => prob[i * Wd + j];
  while (stack.at(-1)[0] !== t[0] || stack.at(-1)[1] !== t[1]) {
    const [r, c] = stack.at(-1);
    let best = null, bs = -1e9;
    for (const [rr, cc] of neighbors(g, r, c)) {
      if (visited.has(key(rr, cc))) continue;
      const p = 0.5 * P(r + rr + 1, c + cc + 1) + 0.5 * P(2 * rr + 1, 2 * cc + 1);
      const sc = p + 0.1 * (1 - (Math.abs(rr - t[0]) + Math.abs(cc - t[1])) / span);
      if (sc > bs) { best = [rr, cc]; bs = sc; }
    }
    if (best) { visited.add(key(...best)); stack.push(best); } else stack.pop();
    steps++;
    if (!stack.length) return { trail, steps, ok: false };
    trail.push(stack.at(-1));
    if (steps > limit) return { trail, steps, ok: false };
  }
  return { trail, steps, ok: true };
}

// ---------- Générateur (mode « Résoudre ») ----------
const rint = (n) => Math.floor(Math.random() * n);
export function perfectMaze(h, w, loops = 0) {
  const g = Array.from({ length: h }, () => new Array(w).fill(0));
  const seen = new Set(), st = [[rint(h), rint(w)]];
  seen.add(st[0][0] * w + st[0][1]);
  while (st.length) {
    const [r, c] = st.at(-1);
    const opts = DIRS.filter(([, dr, dc]) => { const rr = r + dr, cc = c + dc; return rr >= 0 && rr < h && cc >= 0 && cc < w && !seen.has(rr * w + cc); });
    if (!opts.length) { st.pop(); continue; }
    const [bit, dr, dc, opp] = opts[rint(opts.length)];
    g[r][c] |= bit; g[r + dr][c + dc] |= opp; seen.add((r + dr) * w + c + dc); st.push([r + dr, c + dc]);
  }
  for (let i = 0; i < loops; i++) {
    const r = rint(h), c = rint(w), [bit, dr, dc, opp] = DIRS[rint(4)];
    if (r + dr >= 0 && r + dr < h && c + dc >= 0 && c + dc < w) { g[r][c] |= bit; g[r + dr][c + dc] |= opp; }
  }
  return g;
}
// Choisit un départ et une sortie éloignés (aux bords opposés de préférence)
export function farPair(g) {
  const h = g.length, w = g[0].length;
  const s = [h - 1 - rint(Math.max(1, h >> 2)), 0];
  const { dist } = bfs(g, s);
  let best = [0, w - 1], bd = -1;
  for (let r = 0; r < h; r++) for (let c = Math.floor(w / 2); c < w; c++) if (dist[r][c] > bd) { bd = dist[r][c]; best = [r, c]; }
  return [s, best];
}
// Oriente une tuile pour qu'elle se connecte au mieux à ses voisines
export function bestRotation(g, r, c, base) {
  let best = base, bn = -1;
  for (let k = 0; k < 4; k++) {
    const m = rot(base, k);
    let n = 0;
    for (const [bit, dr, dc, opp] of DIRS) {
      const rr = r + dr, cc = c + dc;
      const nb = rr >= 0 && rr < g.length && cc >= 0 && cc < g[0].length ? g[rr][cc] : 0;
      if (m & bit) n += nb & opp ? 2 : nb ? -0.5 : (rr < 0 || cc < 0 || rr >= g.length || cc >= g[0].length) ? -1 : 0;
    }
    if (n > bn) { bn = n; best = m; }
  }
  return best;
}
