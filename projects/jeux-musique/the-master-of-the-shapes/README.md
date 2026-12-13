# The Master of the Shapes · le jeu où l'on sculpte en 3D

Un jeu multijoueur de devinettes, dans l'esprit des jeux de dessin à deviner entre amis, mais en 3D. À son tour, chaque joueur sculpte le mot secret ; les autres le devinent dans le chat.

**Jouer :** https://seiben007.github.io/shapes/ (l'ancienne adresse `/formidable/` redirige ici ; le jeu s'appelait Formidable)

## Ce que le projet montre
- **3D temps réel (Three.js)** : la forme manipulable du portfolio (coins = arrondir, arêtes = taille, curseurs selon la position à l'écran, pinceau continu d'une face à l'autre), avec :
  1. **7 formes de base** : cube, pavé, plaque, cylindre, prisme, pyramide, diamant.
  2. **Assemblage** : on colle des formes sur d'autres, jusqu'à 10 pièces, et on fait glisser une forme collée directement à la souris.
  3. **Couteau** : on trace un trait à travers une forme et le plus petit morceau tombe (aperçu en rouge pendant le geste). Jusqu'à 16 coupes par forme, pour tailler un diamant, un toit, un biseau…
  4. **Pot de couleur** : un clic colore toute une forme, et la couleur de la forme choisie est toujours visible sous la scène.
- **Prise en main à la souris** : le coin ou l'arête visé s'allume en jaune avant qu'on le prenne. On glisse dans le vide pour tourner l'objet. La molette sur une forme change sa taille, et Maj + molette change son arrondi.
- **Géométrie maison** (`src/engine/geometry.js`) : une forme est une liste de plans. Le polyèdre est l'intersection de leurs demi-espaces, et l'arrondi exact est obtenu en reculant chaque plan du rayon puis en y ajoutant une boule. Une coupe n'est donc qu'un plan de plus. Le cylindre est un prisme à 32 côtés dont l'ombrage est lissé. Chaque plan a sa carte de texture, stable d'une coupe à l'autre, et les faces voisines se « déplient » pour peindre d'un seul trait, même à travers plusieurs côtés étroits.
- **Multijoueur sans serveur** : WebRTC pair-à-pair via [Trystero](https://github.com/dmotz/trystero). La mise en relation passe par des relais publics, sans compte ni clé d'API.
- **Synchronisation par opérations** : chaque geste du sculpteur devient une « op » envoyée aux autres. On peut annuler, et un joueur qui arrive en retard rattrape tout ce qui a été fait.
- **Interface bilingue FR/EN**, sons 8-bit générés à la volée, avatars en pixel art, compatible mobile.

## Déroulé d'une partie
1. Choisir son pseudo et son avatar, puis **créer une room**.
2. Envoyer le **lien d'invitation**.
3. Dans le salon, l'hôte règle la partie :
   - manches ;
   - temps ;
   - nombre de mots proposés ;
   - indices ;
   - joueurs max ;
   - langue ;
   - **mots perso**.

   Pendant ce temps, les autres suivent le **tuto interactif** : 8 étapes, cochées automatiquement.
4. Compte à rebours **3, 2, 1**.
5. À chaque tour, le sculpteur choisit un mot et sculpte. Les autres devinent : plus on trouve vite, plus on gagne de points, et le sculpteur gagne aussi des points à chaque bonne réponse.
6. Podium à la fin de la partie.

Si l'hôte quitte la page, le joueur suivant devient hôte et la room revient au salon.

## Lancer en local
```bash
cd projects/jeux-musique/the-master-of-the-shapes
npm install
npm run dev
```
Ouvre ensuite `http://localhost:5173/shapes/?local`. Avec `?local`, les onglets du même navigateur jouent ensemble sans réseau, ce qui est pratique pour tester seul. Ouvre le lien d'invitation dans un deuxième onglet.

## Hébergement (gratuit)
- Le jeu est construit par la même GitHub Action que le portfolio (`.github/workflows/deploy-site.yml`), puis publié sous `/shapes/` sur GitHub Pages.
- Pas de serveur de jeu : les navigateurs se parlent directement.

**Limite connue :** sur certains réseaux très fermés (certains réseaux d'entreprise ou de téléphonie mobile), deux joueurs peuvent ne pas réussir à se connecter directement. Il faudrait alors un relais TURN, qu'on peut ajouter plus tard avec une offre gratuite.

## Organisation du code
| Fichier | Rôle |
|---|---|
| `src/engine/geometry.js` | Intersection de plans, arrondi exact, coupes, cartes de texture, dépliage entre faces, zones coin / arête / face |
| `src/engine/editor.js` | Éditeur 3D : outils (bouger, couleur, pinceau, couteau, ajouter), surbrillance, journal d'ops (annuler, rattrapage) |
| `src/session.js` | Règles du jeu : l'hôte arbitre (tours, chrono, mots, points, indices) |
| `src/net.js` | Réseau pair-à-pair (Trystero) ou local (BroadcastChannel) |
| `src/main.js` | Écrans : accueil, salon, tuto, partie, podium |
| `src/words.js` | Mots FR / EN et comparaison tolérante (accents, majuscules, faute de frappe) |
| `src/avatar.js`, `src/icons.js`, `src/sound.js` | Avatars pixel, icônes pixel, sons 8-bit |
