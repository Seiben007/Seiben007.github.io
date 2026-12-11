"""Réseau convolutif récurrent (« Deep Thinking » avec rappel de l'entrée).

Le même bloc est appliqué en boucle : chaque tour propage l'information de quelques
pixels dans le labyrinthe. Plus on laisse « réfléchir » le réseau (plus de tours),
plus il voit loin. Inspiré de Schwarzschild et al. 2021 et Bansal et al. 2022.
Pas de normalisation et un seul biais (le dernier) : l'inférence JavaScript (web/src/net.js) reste simple.
"""
import torch
import torch.nn as nn
import torch.nn.functional as F


def conv(i, o):
    return nn.Conv2d(i, o, 3, padding=1, bias=False)


class MazeNet(nn.Module):
    def __init__(self, width=48, blocks=2):
        super().__init__()
        self.width, self.blocks = width, blocks
        self.proj = conv(3, width)                   # entrée -> état
        self.inject = conv(width + 3, width)         # état + rappel de l'entrée
        self.res = nn.ModuleList(conv(width, width) for _ in range(2 * blocks))
        self.head = nn.ModuleList([conv(width, 32), conv(32, 8), nn.Conv2d(8, 1, 3, padding=1)])
        # Initialisation adaptée aux ReLU (sinon le signal s'éteint au fil des tours) ;
        # la 2e conv de chaque bloc résiduel démarre petite pour garder la récurrence stable ;
        # le biais final part de la fréquence des pixels « chemin » (~12 %).
        for m in self.modules():
            if isinstance(m, nn.Conv2d):
                nn.init.kaiming_normal_(m.weight, nonlinearity="relu")
        for i in range(blocks):
            self.res[2 * i + 1].weight.data.mul_(0.2)
        nn.init.normal_(self.head[2].weight, std=0.01)
        nn.init.constant_(self.head[2].bias, -2.0)

    def init_state(self, x):
        return F.relu(self.proj(x))

    def step(self, h, x):
        h = F.relu(self.inject(torch.cat([h, x], 1)))
        for i in range(self.blocks):
            h = F.relu(h + self.res[2 * i + 1](F.relu(self.res[2 * i](h))))
        return h

    def read(self, h):
        """Lit l'état courant : logit « ce pixel est sur le chemin »."""
        a, b, c = self.head
        return c(F.relu(b(F.relu(a(h))))).squeeze(1)

    def forward(self, x, iters, h=None):
        if h is None:
            h = self.init_state(x)
        for _ in range(iters):
            h = self.step(h, x)
        return self.read(h), h

    def layers(self):
        """Ordre des poids exportés pour le navigateur."""
        return [("proj", self.proj), ("inject", self.inject)] + [(f"res{i}", m) for i, m in enumerate(self.res)] + [(f"head{i}", m) for i, m in enumerate(self.head)]
