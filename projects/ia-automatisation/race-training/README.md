# RaceTraining

On trace un circuit au crayon rouge sur un grand tableau bleu d'atelier, puis on regarde une IA apprendre à le boucler, essai après essai. Le circuit change à chaque fois, puisque c'est l'utilisateur qui le dessine.

En ligne : https://seiben007.github.io/race-training/

## Déroulé

1. **Dessin.** Un crayon de bois en 3D suit la souris (ou le doigt). On trace une boucle : le trait est lissé, refermé et devient une piste avec ses vibreurs, sa ligne de départ, des plots dans les virages et quelques arbres.
2. **Réglage.** Un panneau demande combien de voitures lancer à chaque essai (100 par défaut, de 10 à 300). Un clic sur la route pose jusqu'à 6 obstacles (piles de pneus, caisses) ; un clic dessus les enlève. Les capteurs les voient comme des murs.
3. **Entraînement.** Les voitures partent autour de la ligne (un peu derrière, décalées sur la largeur), pour apprendre à démarrer de n'importe où. La meilleure de l'essai porte une couronne et reste opaque avec ses rayons ; les autres deviennent des fantômes semi-transparents. Un graphique montre la meilleure distance de chaque essai. Au premier tour complet, la scène se fige sur la voiture dorée et indique le nombre d'essais qu'il a fallu.
4. **Course des 12 champions.** Des qualifications prolongent l'entraînement en accéléré jusqu'à ce que 12 voitures bouclent le tour dans le même essai (40 essais au plus). Elles reçoivent un nom d'outil (Turbo, Boulon, Écrou…) et une couleur, partent sur une grille après un compte à rebours et font 3 tours. Classement en direct, étiquettes de position au-dessus des voitures, podium à l'arrivée.
5. **Test sur un tracé inconnu.** On dessine (ou tire au hasard) un nouveau circuit, avec ou sans obstacles, et les 12 champions en font un tour **sans nouvel entraînement**. Le verdict dit s'ils ont appris à conduire (au moins la moitié boucle le tour), à moitié, ou s'ils avaient appris le premier circuit par cœur (surapprentissage). On peut ensuite les entraîner sur ce tracé : ils servent de point de départ à la nouvelle population.

Il n'y a pas de voiture pilotée par le joueur : tout reste une simulation qu'on observe.

## Comment l'IA apprend

- **Capteurs** (`src/sim.js`) : 7 rayons partent du centre de chaque voiture (de −90° à +90°) et mesurent la distance aux bords, jusqu'à 26 unités. Une grille spatiale (`src/track.js`) limite les murs testés.
- **Cerveau** (`src/brain.js`) : un réseau de neurones 8 → 10 → 2 (7 distances + la vitesse, puis volant et accélérateur), activation `tanh`.
- **Neuro-évolution** : pas de rétropropagation. À la fin d'un essai, chaque voiture reçoit un score (la distance parcourue le long du circuit, plus un bonus si elle boucle le tour vite). Les 5 % meilleures repartent telles quelles, les autres naissent de deux parents tirés parmi le meilleur quart, mélangés gène par gène puis légèrement mutés, et 5 % de voitures neuves gardent de la diversité. Si le record ne progresse plus pendant plusieurs essais, la mutation devient plus forte.
- **Fin de course** pour une voiture : sortie de piste, choc contre un obstacle, arrêt de plus de 2,5 s, marche arrière, ou tour terminé.
- **Affinage** : dès qu'une voiture a bouclé le tour, la mutation devient plus faible, pour que de plus en plus de voitures y arrivent sans perdre ce qui marche.
- **Ponts** : quand le tracé se croise, une des deux routes monte sur un pont ; chaque mur a une hauteur et les capteurs ignorent ceux de l'autre niveau.

Sur des circuits tracés à la main, le premier tour complet arrive en général entre 5 et 40 essais. Au test sur un nouveau tracé, le résultat varie : souvent 7 à 12 champions sur 12 bouclent le tour, parfois aucun quand le premier circuit était trop particulier.

## Technique

- Three.js : tableau, établi et textures dessinés en Canvas (aucune image à charger), voitures en `InstancedMesh` pour garder 300 voitures fluides.
- La simulation tourne à pas fixes de 1/60 s, avec au plus 12 ms de calcul par image (vitesses ×1, ×3, ×10).
- Respecte `prefers-reduced-motion`, bilingue FR/EN (`src/i18n.js`), mode sombre.

```bash
npm install
npm run dev      # http://localhost:5173/race-training/
npm run build
```
