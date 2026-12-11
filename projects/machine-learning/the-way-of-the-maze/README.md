# The Way of the Maze

> Statut : ✅ en ligne : **https://seiben007.github.io/maze/**

Un jeu inversé : au lieu de chercher la sortie d'un labyrinthe, on **construit une forêt-labyrinthe pour piéger Scout**, une IA qui doit trouver le chemin du camp ⛺ à la cabane 🏠.

Scout est un réseau de neurones **entraîné de zéro pour ce projet**. Le jeu sert de vitrine à toute la chaîne de création d'un modèle de deep learning :

1. génération des données ;
2. labels automatiques ;
3. entraînement ;
4. évaluation ;
5. export ;
6. inférence dans le navigateur.

Pas de serveur, pas de bibliothèque d'IA côté web, 0 €.

Sur le site, le bouton **« Comment ça marche ? »** affiche des annotations au stylo sur la boîte de céréales. **« Retourner la boîte »** montre la fiche du modèle et les courbes d'entraînement.

## Jouer

- **Piéger Scout** : on dessine les allées au doigt (l'outil *Tracer* déduit les tuiles) ou on pose les tuiles une à une : impasse, droit, virage, T, carrefour. On choisit combien de « tours de réflexion » Scout a droit, puis on la lâche dans la forêt.
  - On voit d'abord **ce que pense le réseau** : une lueur jaune qui se propage tour après tour.
  - Ensuite on voit **comment elle marche** : un trait de crayon, avec les demi-tours en gris.
  - Score = nombre de pas de Scout ÷ longueur du chemin parfait. ★ dès ×1,5, ★★ dès ×2,5, ★★★ si Scout abandonne (plus de 3 × le chemin parfait + 10 pas).
- **Défis** : 5 situations avec contraintes (jetons imposés, nombre de tuiles limité, pas de carrefour, sortie toute proche, Scout qui réfléchit plus longtemps qu'à l'entraînement).
- **Résoudre** (mode bonus) : une forêt aléatoire, et c'est toi qui traces le chemin, comme au dos d'une boîte de céréales. Un mode « forêt dense » cache tout sauf les abords de ton tracé. À la fin, Scout tente la même forêt.

## Comment Scout a été créé

### 1. Les données : générées, pas collectées
`training/maze.py` représente un labyrinthe comme une grille de tuiles (masque 4 bits N/E/S/O). Chaque lot d'entraînement contient des labyrinthes **neufs**, tirés de 4 générateurs, pour ressembler aussi à ce que construisent les joueurs :
- labyrinthes parfaits (backtracker récursif) ;
- parfaits + boucles ;
- « clairières » : une partie de la grille reste en forêt ;
- tuiles posées au hasard, comme un joueur pressé.

Les tailles vont de 4×4 à 9×9. Le départ et la sortie sont tirés au hasard, souvent loin l'un de l'autre.

### 2. Les labels : un BFS sert de professeur
Pour chaque labyrinthe, un parcours en largeur depuis le départ et depuis la sortie donne **tous les plus courts chemins**. La cible est une image où chaque pixel vaut 1 s'il appartient à l'un d'eux. Aucune annotation humaine.

L'entrée du réseau est une image `(2h+1)×(2w+1)` à 3 canaux : passage ouvert, départ, sortie. Elle compte 1 pixel par case et 1 pixel par passage entre deux cases.

### 3. Le modèle : un réseau qui « réfléchit » en boucle
`training/model.py` : un réseau convolutif **récurrent** (famille *Deep Thinking*, Schwarzschild et al. 2021 ; Bansal et al. 2022).
- une convolution projette l'entrée dans un état de 48 canaux ;
- **le même bloc** (rappel de l'entrée + 2 blocs résiduels de convolutions 3×3) est appliqué N fois ;
- une petite tête de 3 convolutions lit l'état et prédit, pour chaque pixel, la probabilité d'être sur le chemin.

Chaque tour propage l'information de quelques pixels. Donner plus de tours permet donc de résoudre des labyrinthes plus grands, y compris plus grands qu'à l'entraînement : c'est l'**extrapolation**, mesurée sur des 11×11 jamais vus.

Points d'entraînement notables :
- **perte progressive** : le réseau doit savoir reprendre son raisonnement depuis un état intermédiaire détaché du graphe, ce qui le stabilise au-delà de 30 tours ;
- **initialisation** Kaiming, 2e convolution résiduelle réduite et biais de sortie calé sur la fréquence des pixels « chemin ». Sans ça, le signal s'éteignait au fil des tours et la perte stagnait (problème diagnostiqué pendant le projet) ;
- Adam, montée progressive puis décroissance en cosinus **sur un budget de temps**, gradient écrêté.

### 4. L'entraînement : sur GitHub Actions, gratuitement
Le workflow `.github/workflows/train-maze.yml` (lancé à la main) :
1. installe PyTorch CPU ;
2. teste le générateur ;
3. entraîne pendant le budget demandé ;
4. évalue le modèle et l'exporte ;
5. **commite le modèle** dans `web/public/model/` ;
6. relance le déploiement du site.

### 5. L'inférence : un moteur maison de 60 lignes
`web/src/net.js` recode le réseau en JavaScript pur (convolutions 3×3, ReLU, résidus), dans un Web Worker. L'export écrit aussi des **vecteurs de test** (`testvec.json`) : l'inférence JavaScript retrouve les probabilités de PyTorch à 5·10⁻⁶ près.

### 6. La marche de Scout
Le réseau donne une « carte de chaleur ». Scout fait alors un parcours en profondeur guidé par cette carte (`walk` en Python et en JS, mêmes règles) :
- elle prend le passage non visité le plus probable ;
- dans le doute, elle file vers la sortie à vol d'oiseau ;
- dans une impasse, elle fait demi-tour.

### 7. Chercher ses failles : la recherche adverse
`training/adversarial.py` fait chercher les pièges par une machine. C'est un recuit simulé : à chaque pas, il ouvre ou ferme des passages et garde les forêts solvables qui respectent les contraintes du défi. Chaque candidate est notée en faisant **réellement** marcher Scout.

Deux points de départ alternent : un simple chemin en L, ou un arbre couvrant aléatoire élagué jusqu'à respecter les contraintes (plein de fausses pistes).

Le script a servi à vérifier que chaque défi est gagnable. Il a aussi forcé un recalibrage : avec le modèle final, « Peu de bois » et « Sans carrefour » restaient imbattables à 8–10 tours. Une forêt pauvre en tuiles est presque un tunnel. Scout y réfléchit donc moins (4 et 6 tours), et un piège existe à nouveau : ×3,75 pour l'un, abandon de Scout pour l'autre. Ses meilleures trouvailles sont les **indices** du jeu (bouton 💡), exportés dans `web/public/model/traps.json`.

**Pourquoi on peut la piéger :** avec peu de tours, l'information n'a pas eu le temps de voyager. Une longue impasse reste « allumée » et Scout s'y engage. Les leurres qui pointent vers la sortie trompent son instinct.

## Résultats

Modèle final : **122 473 paramètres** (478 Ko), entraîné **3 h** sur un runner GitHub Actions gratuit (4 cœurs CPU). Il a vu **357 696 labyrinthes**, en 11 178 pas de 32.

Évaluation sur 200 labyrinthes neufs par taille. Le 11×11 n'a **jamais** été vu à l'entraînement (4×4 à 9×9).

| Taille | Solution parfaite (30 tours) | Solution parfaite (60 tours) | Pas de Scout / chemin optimal (30 tours) |
|---|---|---|---|
| 5×5 | 97,5 % | 98,0 % | ×1,001 |
| 7×7 | 92,5 % | 94,5 % | ×1,003 |
| 9×9 | 89,0 % | 90,0 % | ×1,025 |
| 11×11 (jamais vu) | 84,5 % | 88,0 % | ×1,024 |

« Solution parfaite » signifie que **chaque pixel** est bien classé, chemin compris. La métrique est volontairement stricte.

**L'effet du temps de réflexion** (7×7) :

| Tours | 1 | 4 | 8 | 12 | 20 | 30 |
|---|---|---|---|---|---|---|
| Solution parfaite | 0 % | 11,5 % | 53 % | 84 % | 90,5 % | 92,5 % |
| Pas en trop | +145 % | +44 % | +13,5 % | +1,4 % | +0,3 % | +0,3 % |

Deux comportements typiques d'un réseau récurrent ressortent :
- on gagne en précision en le laissant réfléchir plus longtemps, **même au-delà des 30 tours d'entraînement**, grâce à la perte progressive ;
- il généralise aux labyrinthes plus grands que ceux de l'entraînement.

Sur des forêts aléatoires, Scout est presque parfaite. Il faut une forêt **construite contre elle** (longues impasses, leurres) pour la piéger : c'est le jeu.

Le journal complet de l'entraînement est dans `web/public/model/train-log.txt`, les métriques dans `metrics.json`.

## Lancer en local

```bash
# Entraînement (Python 3.12)
cd training
pip install -r requirements.txt
python test_maze.py
python train.py --minutes 10        # exporte dans ../web/public/model/
python adversarial.py                # pièges pour les indices (traps.json)

# Jeu
cd ../web
npm install
npm run dev
```

## Structure

```
training/   maze.py (tuiles, BFS, générateurs, marche), model.py, train.py, adversarial.py, test_maze.py
web/        jeu Vite sans framework : board.js (forêt SVG), net.js + worker.js (inférence),
            maze.js (même logique qu'en Python), back.js (dos de la boîte, graphiques)
```

## Stack
- PyTorch, NumPy
- GitHub Actions (entraînement)
- Vite et JavaScript sans framework
- SVG dessiné à la main
- Polices Lilita One, Caveat et Nunito

Hébergement : GitHub Pages, 0 €.
