# Formidable · le jeu où l'on sculpte en 3D

Un jeu multijoueur de devinettes, dans l'esprit des jeux de dessin à deviner entre amis, mais en 3D. À son tour, chaque joueur sculpte le mot secret ; les autres le devinent dans le chat.

**Jouer :** https://seiben007.github.io/formidable/

## Ce que le projet montre
- **3D temps réel (Three.js)** : la forme manipulable du portfolio, reprise à l'identique (coins = arrondir, arêtes = taille, faces = tourner, curseurs selon la position à l'écran, pinceau continu d'une face à l'autre), avec trois ajouts :
  1. **6 formes de base** : cube, pavé, plaque, prisme, pyramide, diamant. Pas de sphère ni de cylindre, puisque l'arrondi les donne déjà.
  2. **Assemblage** : on colle des formes sur d'autres formes, jusqu'à 10 pièces, pour construire des objets complexes.
  3. **Pinceau relief** : il ajoute ou creuse de la matière, avec une limite pour que l'objet reste lisible.
- **Géométrie maison** (`src/engine/geometry.js`) : n'importe quel polyèdre convexe aux arêtes arrondies. Chaque face a sa carte de texture, et les faces voisines se « déplient » pour peindre d'un seul trait.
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

   Pendant ce temps, les autres suivent le **tuto interactif** : 7 étapes, cochées automatiquement.
4. Compte à rebours **3, 2, 1**.
5. À chaque tour, le sculpteur choisit un mot et sculpte. Les autres devinent : plus on trouve vite, plus on gagne de points, et le sculpteur gagne aussi des points à chaque bonne réponse.
6. Podium à la fin de la partie.

Si l'hôte quitte la page, le joueur suivant devient hôte et la room revient au salon.

## Lancer en local
```bash
cd projects/jeux-musique/formidable
npm install
npm run dev
```
Ouvre ensuite `http://localhost:5173/formidable/?local`. Avec `?local`, les onglets du même navigateur jouent ensemble sans réseau, ce qui est pratique pour tester seul. Ouvre le lien d'invitation dans un deuxième onglet.

## Hébergement (gratuit)
- Le jeu est construit par la même GitHub Action que le portfolio (`.github/workflows/deploy-site.yml`), puis publié sous `/formidable/` sur GitHub Pages.
- Pas de serveur de jeu : les navigateurs se parlent directement.

**Limite connue :** sur certains réseaux très fermés (certains réseaux d'entreprise ou de téléphonie mobile), deux joueurs peuvent ne pas réussir à se connecter directement. Il faudrait alors un relais TURN, qu'on peut ajouter plus tard avec une offre gratuite.

## Organisation du code
| Fichier | Rôle |
|---|---|
| `src/engine/geometry.js` | Formes arrondies, cartes de texture, dépliage entre faces, zones coin / arête / face |
| `src/engine/editor.js` | Éditeur 3D : outils, peinture, relief, assemblage, curseurs, journal d'ops (annuler, rattrapage) |
| `src/session.js` | Règles du jeu : l'hôte arbitre (tours, chrono, mots, points, indices) |
| `src/net.js` | Réseau pair-à-pair (Trystero) ou local (BroadcastChannel) |
| `src/main.js` | Écrans : accueil, salon, tuto, partie, podium |
| `src/words.js` | Mots FR / EN et comparaison tolérante (accents, majuscules, faute de frappe) |
| `src/avatar.js`, `src/icons.js`, `src/sound.js` | Avatars pixel, icônes pixel, sons 8-bit |
