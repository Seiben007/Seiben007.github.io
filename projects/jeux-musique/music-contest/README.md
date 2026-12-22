# Music Contest

Le téléphone arabe de la musique, à jouer de 3 à une vingtaine sur un seul écran (PC ou télé) et un téléphone par joueur.

En ligne : https://seiben007.github.io/music-contest/

## Déroulé d'une partie

1. **Salon.** L'écran affiche un QR code, l'adresse du jeu et un code à 4 lettres. Chacun rejoint depuis son téléphone et crée son DJ en pixel art (peau, coiffure, lunettes, casque…). L'hôte règle les options.
2. **Choix des musiques.** Chacun colle, en secret, le lien d'une vidéo YouTube (musique, remix, création de youtubeur…). Le jeu trouve sa tonalité et son tempo (voir plus bas). Le joueur peut les corriger.
3. **Écoute, puis premier dessin.** Personne ne travaille sur sa propre musique. Chacun écoute d'abord la musique d'un autre joueur sur un écran dédié (2 minutes par défaut, réglable), puis la recrée en dessinant (3 minutes par défaut, réglable) sur une timeline : le temps va de gauche à droite, la hauteur de bas en haut, et chaque couleur est un instrument (basse, nappe, mélodie, cordes frottées, arpège, batterie). Toutes les hauteurs tombent dans la gamme de la musique : impossible de jouer faux.
4. **Relais.** Le dessin passe au joueur suivant, qui ne le voit pas : il l'écoute seulement (45 s par défaut), joué par les instruments du jeu, puis le recrée à son tour. Et ainsi de suite, sans jamais retomber sur le propriétaire de la musique. Chacun peut passer au dessin plus tôt avec « Je suis prêt ».
5. **Révélation.** Écouteurs enlevés, l'écran rejoue chaque musique : l'extrait d'origine, puis chaque version, avec son dessin et son auteur. Défilement automatique ou à la main (flèches du clavier, boutons, ou télécommande depuis les téléphones). Pendant ce temps, chaque téléphone devient un clavier de 8 notes dans la gamme de la musique affichée, pour improviser, et on peut envoyer des émojis qui s'envolent sur l'écran.

Le chrono n'est affiché que sur l'écran commun, pour laisser toute la place au dessin sur les téléphones (paysage conseillé, portrait possible). Le bouton « Paysage » passe en plein écran paysage ; sur iPhone, où le verrouillage n'existe pas, il tourne l'écran de dessin d'un quart de tour.

## Bots

Dans le salon, « Ajouter un bot » ajoute un joueur simulé par l'écran (aucun téléphone).
Pratique pour tester seul, ou pour compléter une partie à 1 ou 2 joueurs (il en faut 3).

- **Choix** : un morceau connu, avec sa tonalité et son tempo déjà renseignés. Pour tester, le PC peut imposer la musique de chaque bot (lien YouTube et titre) dans les options du salon.
- **Dessin** : au premier tour, il écoute l'extrait de 30 s de la musique et en relève la basse (à la croche), la mélodie et la batterie, en ne cherchant que les notes de la gamme (voir `src/transcribe.js`). Sans extrait, il compose des motifs dans la gamme.
  Aux relais, il imite le dessin reçu en se trompant un peu (décalages, oublis, ajouts, instrument changé),
  comme au téléphone arabe.

## Options

Temps de dessin, nombre de relais par musique, temps pour choisir sa musique, longueur du morceau (2, 4 ou 8 mesures), tempo (automatique ou fixe), gamme (analysée, au choix du joueur ou pentatonique), nombre d'écoutes du relais précédent, durée de l'extrait d'origine, révélation automatique ou manuelle, télécommande, émojis, clavier d'impro, noms affichés, nombre de joueurs maximum, langue, instruments disponibles.

## Comment ça marche

- **Sans serveur.** Le PC et les téléphones se parlent en pair-à-pair (WebRTC, via [Trystero](https://github.com/dmotz/trystero) et des relais Nostr publics). Le PC arbitre la partie et garde son état : un rechargement de la page reprend la partie en cours.
- **Analyse de la tonalité.** Le lecteur YouTube ne laisse pas un site lire le son qu'il joue. Le jeu cherche donc le même titre sur Deezer, qui fournit un extrait public de 30 s, via un petit relais gratuit (le worker Cloudflare du chatbot, route `/extrait`). Il l'analyse ensuite dans le navigateur, sur le principe d'outils comme Tunebat :
  - **tonalité** : un chromagramme (énergie de chaque note, obtenue par FFT), comparé aux 24 profils de tonalité de Krumhansl-Kessler ;
  - **tempo** : l'autocorrélation des attaques.

  Si le titre n'existe pas sur Deezer, le joueur peut faire écouter la musique au micro pendant 12 s, ou choisir la gamme à l'oreille.
- **Instruments.** Tous sont synthétisés avec Web Audio (oscillateurs, filtres, réverbe générée), sans aucun fichier son.
- **Hébergement.** Gratuit, sur GitHub Pages, avec le reste du portfolio.

## Développer

```bash
npm install
npm run dev
```

Pour tester seul, ajouter `&local` à l'adresse (par exemple `?host=ABCD&local` dans un onglet, et `?r=ABCD&local` dans d'autres onglets) : les onglets du même navigateur jouent ensemble, sans réseau.
