"""Vérifications rapides : python -m pytest training/ (ou python test_maze.py)."""
import numpy as np
from maze import generate, encode, label, bfs, rot, walk, N, E, S, W


def test_rot():
    assert rot(N) == E and rot(E) == S and rot(W) == N and rot(N | E, 2) == S | W


def test_labels():
    rng = np.random.default_rng(0)
    for i in range(300):
        h, w = rng.integers(3, 10, 2)
        g, s, t = generate(int(h), int(w), rng)
        x, (y, D) = encode(g, s, t), label(g, s, t)
        assert x.shape[1:] == y.shape == (2 * h + 1, 2 * w + 1)
        assert y[2 * s[0] + 1, 2 * s[1] + 1] == 1 and y[2 * t[0] + 1, 2 * t[1] + 1] == 1
        assert np.all(y <= x[0]), "le chemin passe par un mur"
        # avec une carte parfaite, l'IA arrive toujours ; si le plus court chemin est unique,
        # elle y va sans un pas de trop (dans une boucle à deux chemins égaux, elle peut hésiter)
        steps, ok = walk(g, s, t, y)
        assert ok and steps >= D
        if y.sum() == 2 * D + 1:
            assert steps == D, (steps, D)


if __name__ == "__main__":
    test_rot(); test_labels(); print("ok")
