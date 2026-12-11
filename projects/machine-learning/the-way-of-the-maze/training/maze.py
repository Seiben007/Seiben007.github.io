"""Labyrinthes en tuiles : représentation, générateurs et labels.

Une tuile est un masque de 4 bits : N=1, E=2, S=4, O=8 (0 = forêt, pas de tuile).
Deux cases voisines communiquent si leurs deux tuiles s'ouvrent l'une vers l'autre.

Pour le réseau, la grille h×w de tuiles devient une image (2h+1)×(2w+1) :
case (r, c) -> pixel (2r+1, 2c+1), passage entre deux cases -> pixel entre les deux.
Le même encodage est réimplémenté en JavaScript dans web/src/maze.js.
"""
from collections import deque
import numpy as np

N, E, S, W = 1, 2, 4, 8
DIRS = [(N, -1, 0, S), (E, 0, 1, W), (S, 1, 0, N), (W, 0, -1, E)]  # (bit, dr, dc, bit opposé)

# Types de tuiles (dans leur orientation de base) : impasse, droit, virage, T, carrefour
TILES = {"impasse": N, "droit": N | S, "virage": N | E, "te": E | S | W, "carrefour": 15}


def rot(m, k=1):
    """Tourne une tuile d'un quart de tour dans le sens horaire, k fois."""
    for _ in range(k % 4):
        m = ((m << 1) | (m >> 3)) & 15
    return m


def neighbors(g, r, c):
    h, w = g.shape
    m = g[r, c]
    for bit, dr, dc, opp in DIRS:
        rr, cc = r + dr, c + dc
        if m & bit and 0 <= rr < h and 0 <= cc < w and g[rr, cc] & opp:
            yield rr, cc


def bfs(g, start):
    h, w = g.shape
    dist = np.full((h, w), -1, np.int32)
    dist[start] = 0
    q = deque([start])
    while q:
        r, c = q.popleft()
        for v in neighbors(g, r, c):
            if dist[v] < 0:
                dist[v] = dist[r, c] + 1
                q.append(v)
    return dist


def encode(g, start, goal):
    """Entrée du réseau : 3 canaux (passage ouvert, départ, sortie)."""
    h, w = g.shape
    x = np.zeros((3, 2 * h + 1, 2 * w + 1), np.float32)
    for r in range(h):
        for c in range(w):
            if g[r, c]:
                x[0, 2 * r + 1, 2 * c + 1] = 1
            if c + 1 < w and g[r, c] & E and g[r, c + 1] & W:
                x[0, 2 * r + 1, 2 * c + 2] = 1
            if r + 1 < h and g[r, c] & S and g[r + 1, c] & N:
                x[0, 2 * r + 2, 2 * c + 1] = 1
    x[1, 2 * start[0] + 1, 2 * start[1] + 1] = 1
    x[2, 2 * goal[0] + 1, 2 * goal[1] + 1] = 1
    return x


def label(g, start, goal):
    """Cible : 1 sur chaque pixel qui appartient à AU MOINS un plus court chemin."""
    h, w = g.shape
    ds, dg = bfs(g, start), bfs(g, goal)
    D = ds[goal]
    assert D >= 0, "labyrinthe sans solution"
    y = np.zeros((2 * h + 1, 2 * w + 1), np.float32)
    on = (ds >= 0) & (dg >= 0) & (ds + dg == D)
    for r in range(h):
        for c in range(w):
            if not on[r, c]:
                continue
            y[2 * r + 1, 2 * c + 1] = 1
            for rr, cc in neighbors(g, r, c):
                if on[rr, cc] and ds[rr, cc] == ds[r, c] + 1:
                    y[r + rr + 1, c + cc + 1] = 1
    return y, int(D)


# ---------- Générateurs (variés, pour ressembler aussi aux labyrinthes des joueurs) ----------

def _carve(g, cells, rng):
    """Labyrinthe parfait (backtracker récursif) sur un ensemble de cases autorisées."""
    allowed = set(cells)
    start = cells[rng.integers(len(cells))]
    seen, stack = {start}, [start]
    while stack:
        r, c = stack[-1]
        opts = [(bit, r + dr, c + dc, opp) for bit, dr, dc, opp in DIRS if (r + dr, c + dc) in allowed and (r + dr, c + dc) not in seen]
        if not opts:
            stack.pop()
            continue
        bit, rr, cc, opp = opts[rng.integers(len(opts))]
        g[r, c] |= bit
        g[rr, cc] |= opp
        seen.add((rr, cc))
        stack.append((rr, cc))


def _loops(g, rng, frac):
    """Ouvre des murs au hasard : crée des boucles et des carrefours."""
    h, w = g.shape
    for r in range(h):
        for c in range(w):
            if not g[r, c] or rng.random() > frac:
                continue
            bit, dr, dc, opp = DIRS[rng.integers(4)]
            rr, cc = r + dr, c + dc
            if 0 <= rr < h and 0 <= cc < w and g[rr, cc]:
                g[r, c] |= bit
                g[rr, cc] |= opp


def _stubs(g, rng, frac):
    """Ajoute des ouvertures vers la forêt (sans effet sur le graphe, mais fidèle au jeu)."""
    mask = (g > 0) & (rng.random(g.shape) < frac)
    g[mask] |= (1 << rng.integers(0, 4, g.shape))[mask].astype(g.dtype)


def generate(h, w, rng):
    """Renvoie (grille, départ, sortie) toujours solvable, départ != sortie."""
    while True:
        g = np.zeros((h, w), np.int64)
        kind = rng.random()
        if kind < 0.35:  # parfait
            _carve(g, [(r, c) for r in range(h) for c in range(w)], rng)
        elif kind < 0.6:  # parfait + boucles
            _carve(g, [(r, c) for r in range(h) for c in range(w)], rng)
            _loops(g, rng, rng.uniform(0.05, 0.35))
        elif kind < 0.8:  # clairières : une partie de la grille reste en forêt
            keep = rng.random((h, w)) > rng.uniform(0.1, 0.4)
            cells = [(r, c) for r in range(h) for c in range(w) if keep[r, c]]
            if len(cells) < 4:
                continue
            _carve(g, cells, rng)
            if rng.random() < 0.5:
                _loops(g, rng, rng.uniform(0.05, 0.25))
        else:  # tuiles posées au hasard, comme un joueur pressé
            types = np.array(list(TILES.values()))
            p = np.array([0.15, 0.25, 0.3, 0.2, 0.1])
            for r in range(h):
                for c in range(w):
                    if rng.random() > 0.1:
                        g[r, c] = rot(int(types[rng.choice(5, p=p)]), int(rng.integers(4)))
        _stubs(g, rng, 0.15)
        cells = [(r, c) for r in range(h) for c in range(w) if g[r, c]]
        if len(cells) < 3:
            continue
        start = cells[rng.integers(len(cells))]
        dist = bfs(g, start)
        far = np.argwhere(dist >= 2)
        if len(far) == 0:
            continue
        if rng.random() < 0.35:  # souvent, la sortie la plus lointaine
            d = dist[far[:, 0], far[:, 1]]
            far = far[d >= d.max() * 0.8]
        goal = tuple(int(v) for v in far[rng.integers(len(far))])
        return g, start, goal


def batch(n, h, w, rng):
    xs, ys = [], []
    for _ in range(n):
        g, s, t = generate(h, w, rng)
        xs.append(encode(g, s, t))
        ys.append(label(g, s, t)[0])
    return np.stack(xs), np.stack(ys)


# ---------- L'IA qui marche : parcours en profondeur guidé par le réseau ----------

def walk(g, start, goal, prob, limit=None):
    """Même règle que dans le jeu (web/src/walker.js).
    À chaque case, l'IA prend le passage non visité le plus « probable » selon le réseau ;
    à égalité, son instinct la pousse vers la sortie à vol d'oiseau. Impasse -> demi-tour."""
    h, w = g.shape
    visited = {start}
    stack = [start]
    steps = 0
    span = h + w
    while stack[-1] != goal:
        r, c = stack[-1]
        best, bs = None, -1e9
        for rr, cc in neighbors(g, r, c):
            if (rr, cc) in visited:
                continue
            p = 0.5 * prob[r + rr + 1, c + cc + 1] + 0.5 * prob[2 * rr + 1, 2 * cc + 1]
            s = p + 0.1 * (1 - (abs(rr - goal[0]) + abs(cc - goal[1])) / span)
            if s > bs:
                best, bs = (rr, cc), s
        if best:
            visited.add(best)
            stack.append(best)
        else:
            stack.pop()
        steps += 1
        if limit and steps > limit:
            return steps, False
    return steps, True
