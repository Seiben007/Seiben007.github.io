"""Recherche adverse : une machine cherche les forêts qui piègent Scout.

Recuit simulé sur la grille : à chaque pas, on ouvre ou ferme quelques passages, on
garde les forêts solvables qui respectent les contraintes du défi, et on note chaque
candidate en faisant réellement marcher Scout (réseau + marche guidée).
Sert à calibrer les défis et fournit les « indices » du jeu (web/public/model/traps.json).

    python adversarial.py            # utilise checkpoint.pt
"""
import json, os
import numpy as np
import torch

from maze import DIRS, bfs, encode, label, walk
from model import MazeNet

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("OUT", os.path.join(ROOT, "..", "web", "public", "model", "traps.json"))

# Mêmes défis que web/src/i18n.js (CHALLENGES) ; -1 = bac à sable (12 tours par défaut)
CHALLENGES = [
    {"iters": 12},
    {"iters": 8, "start": (3, 0), "goal": (3, 6), "lock": True},
    {"iters": 4, "total": 20},
    {"iters": 6, "max": {"carrefour": 0, "te": 5}},
    {"iters": 16, "start": (3, 2), "goal": (3, 4), "lock": True},
    {"iters": 40},
]
TOKENS = [((6, 0), (0, 6)), ((5, 1), (1, 4)), ((3, 0), (3, 4)), ((6, 3), (2, 3))]


def tile_type(v):
    n = bin(int(v)).count("1")
    return None if n == 0 else "impasse" if n == 1 else "te" if n == 3 else "carrefour" if n == 4 else ("droit" if v in (5, 10) else "virage")


def fits(g, c):
    counts, total = {}, 0
    for v in g.flat:
        k = tile_type(v)
        if k:
            counts[k] = counts.get(k, 0) + 1
            total += 1
    if c.get("total") and total > c["total"]:
        return False
    return all(counts.get(k, 0) <= v for k, v in c.get("max", {}).items())


class Judge:
    def __init__(self, ckpt):
        self.m = MazeNet(48)
        self.m.load_state_dict(torch.load(ckpt))
        self.m.eval()

    @torch.no_grad()
    def score(self, gs, s, t, K):
        x = torch.tensor(np.stack([encode(g, s, t) for g in gs]))
        probs = torch.sigmoid(self.m(x, K)[0]).numpy()
        out = []
        for g, p in zip(gs, probs):
            D = label(g, s, t)[1]
            steps, ok = walk(g, s, t, p, limit=3 * D + 10)
            out.append(steps / D + (0 if ok else 1))  # bonus si Scout abandonne
        return out


def carve_line(g, s, t):
    """Point de départ : un chemin en L du camp à la cabane."""
    cells = [(s[0], c) for c in range(s[1], t[1] + (1 if t[1] >= s[1] else -1), 1 if t[1] >= s[1] else -1)]
    step = 1 if t[0] >= s[0] else -1
    cells += [(r, t[1]) for r in range(s[0] + step, t[0] + step, step)]
    for (a, b), (a2, b2) in zip(cells, cells[1:]):
        for bit, dr, dc, opp in DIRS:
            if (a + dr, b + dc) == (a2, b2):
                g[a, b] |= bit
                g[a2, b2] |= opp


def pruned_tree(s, t, c, rng):
    """Autre point de départ : un arbre couvrant aléatoire, élagué feuille par feuille
    (jamais le camp ni la cabane) jusqu'à respecter les contraintes du défi.
    Donne des forêts pleines de fausses pistes, là où le chemin en L n'en a aucune."""
    g = np.zeros((7, 7), np.int64)
    seen, stack = {s}, [s]
    while stack:  # croissance « à la Prim » : chemins plus courts qu'un parcours en profondeur
        r, cc = stack[rng.integers(len(stack))]
        nxt = [(bit, opp, (r + dr, cc + dc)) for bit, dr, dc, opp in DIRS
               if 0 <= r + dr < 7 and 0 <= cc + dc < 7 and (r + dr, cc + dc) not in seen]
        if not nxt:
            stack.remove((r, cc))
            continue
        bit, opp, n = nxt[rng.integers(len(nxt))]
        g[r, cc] |= bit
        g[n] |= opp
        seen.add(n)
        stack.append(n)
    while not fits(g, c):
        leaves = [(r, cc) for r in range(7) for cc in range(7)
                  if bin(int(g[r, cc])).count("1") == 1 and (r, cc) not in (s, t)]
        if not leaves:  # le seul chemin dépasse déjà la limite : on se rabat sur le L
            return None
        r, cc = leaves[rng.integers(len(leaves))]
        for bit, dr, dc, opp in DIRS:
            if g[r, cc] & bit:
                g[r + dr, cc + dc] &= ~opp
        g[r, cc] = 0
    return g


def mutate(g, rng):
    g = g.copy()
    for _ in range(rng.integers(1, 4)):
        r, c = rng.integers(7), rng.integers(7)
        bit, dr, dc, opp = DIRS[rng.integers(4)]
        rr, cc = r + dr, c + dc
        if not (0 <= rr < 7 and 0 <= cc < 7):
            continue
        if g[r, c] & bit and g[rr, cc] & opp:
            g[r, c] &= ~bit
            g[rr, cc] &= ~opp
        else:
            g[r, c] |= bit
            g[rr, cc] |= opp
    return g


def anneal(judge, c, s, t, steps, seed):
    rng = np.random.default_rng(seed)
    g = pruned_tree(s, t, c, rng) if seed % 2 else None
    if g is None:
        g = np.zeros((7, 7), np.int64)
        carve_line(g, s, t)
    cur = judge.score([g], s, t, c["iters"])[0]
    best, best_g = cur, g
    for it in range(steps):
        cands = [h for h in (mutate(g, rng) for _ in range(24)) if bfs(h, s)[t] >= 0 and fits(h, c)]
        if not cands:
            continue
        sc = judge.score(cands, s, t, c["iters"])
        i = int(np.argmax(sc))
        temp = 0.2 * (1 - it / steps) + 1e-3
        if sc[i] >= cur or rng.random() < np.exp((sc[i] - cur) / temp) * 0.3:
            g, cur = cands[i], sc[i]
        if sc[i] > best:
            best, best_g = sc[i], cands[i]
    return best, best_g


def main(steps=int(os.environ.get("STEPS", 300)), restarts=int(os.environ.get("RESTARTS", 2))):
    judge = Judge(os.environ.get("CKPT", os.path.join(ROOT, "checkpoint.pt")))
    only = os.environ.get("ONLY")  # ex. ONLY=1,2 : ne recalcule que ces défis
    traps = json.load(open(OUT)) if only and os.path.exists(OUT) else {}
    for idx, c in enumerate(CHALLENGES):
        key = str(idx - 1)
        if only and key not in only.split(","):
            continue
        options = [(c["start"], c["goal"])] if c.get("lock") else TOKENS
        best = (-1, None, None, None)
        for s, t in options:
            for k in range(restarts):
                sc, g = anneal(judge, c, s, t, steps, seed=k)
                if sc > best[0]:
                    best = (sc, g, s, t)
        sc, g, s, t = best
        D = label(g, s, t)[1]
        trapped = sc >= (3 * D + 10) / D + 1  # le score inclut un bonus de 1 quand Scout abandonne
        traps[key] = {"g": g.tolist(), "start": list(s), "goal": list(t), "ratio": round(float(sc - trapped), 2), "trapped": bool(trapped), "iters": c["iters"], "D": D}
        print(f"{'bac à sable' if idx == 0 else f'défi {idx}'} (K={c['iters']}) : meilleur piège x{sc:.2f} (chemin parfait {D})", flush=True)
    with open(OUT, "w") as f:
        json.dump(traps, f)
    print("Pièges exportés dans", os.path.abspath(OUT))


if __name__ == "__main__":
    main()
