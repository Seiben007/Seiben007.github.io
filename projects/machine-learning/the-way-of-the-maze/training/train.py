"""Entraîne MazeNet et exporte le modèle pour le navigateur.

    python train.py --minutes 120            # entraînement complet (GitHub Actions)
    python train.py --minutes 2 --out /tmp/m  # essai rapide

Les données sont générées à la volée : chaque lot contient des labyrinthes neufs,
et le label est la solution calculée par BFS (aucune annotation manuelle).
"""
import argparse, json, math, os, struct, time
from datetime import datetime, timezone

import numpy as np
import torch
import torch.nn.functional as F

from maze import batch, generate, encode, label, walk
from model import MazeNet

ROOT = os.path.dirname(os.path.abspath(__file__))
DEFAULT_OUT = os.path.join(ROOT, "..", "web", "public", "model")


def parse():
    p = argparse.ArgumentParser()
    p.add_argument("--minutes", type=float, default=120, help="budget de temps d'entraînement")
    p.add_argument("--width", type=int, default=48)
    p.add_argument("--iters", type=int, default=30, help="tours de réflexion à l'entraînement")
    p.add_argument("--batch", type=int, default=32)
    p.add_argument("--lr", type=float, default=1e-3)
    p.add_argument("--alpha", type=float, default=0.5, help="poids de la perte progressive")
    p.add_argument("--seed", type=int, default=7)
    p.add_argument("--out", default=DEFAULT_OUT)
    p.add_argument("--eval-n", type=int, default=200)
    p.add_argument("--log-every", type=int, default=100)
    return p.parse_args()


def exact(logits, y):
    """Proportion de labyrinthes dont TOUS les pixels sont bien classés."""
    return ((logits > 0) == (y > 0.5)).flatten(1).all(1).float().mean().item()


def test_set(size, n, seed):
    rng = np.random.default_rng(seed)
    return [generate(size, size, rng) for _ in range(n)]


@torch.no_grad()
def evaluate(model, sets, iters_list):
    """Pour chaque taille et chaque nombre de tours : précision exacte et efficacité de la marche."""
    model.eval()
    res = {}
    for size, mazes in sets.items():
        x = torch.tensor(np.stack([encode(*m) for m in mazes]))
        y = torch.tensor(np.stack([label(*m)[0] for m in mazes]))
        Ds = [label(*m)[1] for m in mazes]
        h = model.init_state(x)
        acc, eff, solved, done = [], [], [], 0
        for it in range(1, max(iters_list) + 1):
            h = model.step(h, x)
            if it not in iters_list:
                continue
            logits = model.read(h)
            acc.append(round(exact(logits, y), 4))
            prob = torch.sigmoid(logits).numpy()
            ratios, ok_n = [], 0
            for (g, s, t), p, D in zip(mazes, prob, Ds):
                steps, ok = walk(g, s, t, p, limit=3 * D + 10)
                ok_n += ok
                ratios.append(steps / D)
            eff.append(round(float(np.mean(ratios)), 3))
            solved.append(round(ok_n / len(mazes), 4))
        res[str(size)] = {"acc": acc, "steps_ratio": eff, "solved": solved}
    model.train()
    return res


def export(model, args, history, ev, iters_list, stats, out):
    os.makedirs(out, exist_ok=True)
    layers, blob = [], bytearray()
    for name, m in model.layers():
        w = m.weight.detach().float().contiguous().numpy()
        layers.append({"name": name, "shape": list(w.shape), "bias": m.bias is not None})
        blob += w.astype("<f4").tobytes()
        if m.bias is not None:
            blob += m.bias.detach().float().numpy().astype("<f4").tobytes()
    with open(os.path.join(out, "weights.bin"), "wb") as f:
        f.write(blob)
    meta = {"width": model.width, "blocks": model.blocks, "trainIters": args.iters, "layers": layers,
            "params": sum(p.numel() for p in model.parameters()), "bytes": len(blob)}
    with open(os.path.join(out, "model.json"), "w") as f:
        json.dump(meta, f)
    metrics = {**stats, "params": meta["params"], "width": model.width, "trainIters": args.iters,
               "history": history, "eval": {"iters": iters_list, "sizes": ev},
               "date": datetime.now(timezone.utc).strftime("%Y-%m-%d")}
    with open(os.path.join(out, "metrics.json"), "w") as f:
        json.dump(metrics, f)
    # Vecteurs de test : le JavaScript doit retrouver exactement ces probabilités
    rng = np.random.default_rng(123)
    vecs = []
    with torch.no_grad():
        for size in (5, 7):
            g, s, t = generate(size, size, rng)
            x = torch.tensor(encode(g, s, t))[None]
            outs = {}
            for k in (3, 12):
                outs[k] = torch.sigmoid(model(x, k)[0])[0].numpy().round(5).tolist()
            vecs.append({"grid": g.tolist(), "start": list(s), "goal": list(t), "probs": outs})
    with open(os.path.join(out, "testvec.json"), "w") as f:
        json.dump(vecs, f)
    torch.save(model.state_dict(), os.path.join(ROOT, "checkpoint.pt"))


def main():
    args = parse()
    torch.manual_seed(args.seed)
    torch.set_num_threads(os.cpu_count() or 4)
    rng = np.random.default_rng(args.seed)
    model = MazeNet(args.width)
    opt = torch.optim.Adam(model.parameters(), lr=args.lr)
    print(f"MazeNet : {sum(p.numel() for p in model.parameters()):,} paramètres, budget {args.minutes} min")

    budget = args.minutes * 60
    t0, step, samples, history = time.time(), 0, 0, []
    run_loss, run_acc, run_n = 0.0, 0.0, 0
    warmup = 300
    while True:
        frac = (time.time() - t0) / budget
        if frac >= 1:
            break
        # Taux d'apprentissage : montée douce puis décroissance en cosinus sur le budget de temps
        lr = args.lr * min(1, (step + 1) / warmup) * (0.02 + 0.98 * 0.5 * (1 + math.cos(math.pi * frac)))
        for gr in opt.param_groups:
            gr["lr"] = lr
        size = int(rng.integers(4, 10))
        h, w = size, int(np.clip(size + rng.integers(-1, 2), 4, 9))
        x, y = batch(args.batch, h, w, rng)
        x, y = torch.tensor(x), torch.tensor(y)

        # Perte « progressive » (Bansal et al. 2022) : le réseau doit savoir reprendre
        # son raisonnement depuis n'importe quel état intermédiaire -> il généralise
        # à plus de tours de réflexion qu'à l'entraînement.
        out_full, _ = model(x, args.iters)
        loss = F.binary_cross_entropy_with_logits(out_full, y)
        if args.alpha > 0:
            n = int(rng.integers(0, args.iters))
            k = int(rng.integers(1, args.iters - n + 1))
            with torch.no_grad():
                _, hn = model(x, n)
            out_prog, _ = model(x, k, h=hn.detach())
            loss = (1 - args.alpha) * loss + args.alpha * F.binary_cross_entropy_with_logits(out_prog, y)

        opt.zero_grad()
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
        opt.step()
        step += 1
        samples += args.batch
        run_loss += loss.item(); run_acc += exact(out_full, y); run_n += 1
        if step % args.log_every == 0:
            m = (time.time() - t0) / 60
            history.append([step, round(m, 2), round(run_loss / run_n, 5), round(run_acc / run_n, 4)])
            print(f"pas {step:6d}  {m:6.1f} min  perte {run_loss / run_n:.4f}  exact {run_acc / run_n:.3f}  lr {lr:.2e}", flush=True)
            run_loss, run_acc, run_n = 0.0, 0.0, 0

    minutes = (time.time() - t0) / 60
    print(f"Entraînement terminé : {step} pas, {samples:,} labyrinthes, {minutes:.1f} min")
    iters_list = [1, 2, 4, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60]
    sets = {s: test_set(s, args.eval_n, 1000 + s) for s in (5, 7, 9, 11)}
    ev = evaluate(model, sets, iters_list)
    for s, r in ev.items():
        print(f"taille {s:>2} : exact@30 {r['acc'][iters_list.index(30)]:.3f}  exact@60 {r['acc'][-1]:.3f}  pas/optimal@30 {r['steps_ratio'][iters_list.index(30)]}")
    stats = {"steps": step, "samples": samples, "minutes": round(minutes, 1), "batch": args.batch}
    export(model, args, history, ev, iters_list, stats, args.out)
    print("Modèle exporté dans", os.path.abspath(args.out))


if __name__ == "__main__":
    main()
