# Music Contest

Le téléphone arabe de la musique, à jouer de 3 à une vingtaine sur un seul écran (PC ou télé) et un téléphone par joueur.

En ligne : https://seiben007.github.io/music-contest/

## Déroulé d'une partie

1. **Salon.** L'écran affiche un QR code, l'adresse du jeu et un code à 4 lettres. Chacun rejoint depuis son téléphone et crée son DJ en pixel art (peau, coiffure, lunettes, casque…). L'hôte règle les options.
2. **Choix des musiques.** Chacun colle, en secret, le lien d'une vidéo YouTube (musique, remix, création de youtubeur…). Le PC trouve tout seul sa tonalité et son tempo (voir plus bas) : le joueur n'a rien à régler et rien ne lui est affiché.
3. **Écoute, puis premier dessin.** Personne ne travaille sur sa propre musique. Chacun écoute d'abord la musique d'un autre joueur sur un écran dédié (2 minutes par défaut, réglable), puis la recrée en dessinant (3 minutes par défaut, réglable) sur une timeline : le temps va de gauche à droite, la hauteur de bas en haut, et chaque couleur est un instrument : seulement 5, pour ne pas se perdre (mélodie, voix chantée, accords, basse, batterie). Toutes les hauteurs tombent dans la gamme de la musique : impossible de jouer faux.
4. **Relais.** Le dessin passe au joueur suivant, qui ne le voit pas : il l'écoute seulement (45 s par défaut), joué par les instruments du jeu, puis le recrée à son tour. Et ainsi de suite, sans jamais retomber sur le propriétaire de la musique. Chacun peut passer au dessin plus tôt avec « Je suis prêt ».
5. **Révélation.** Écouteurs enlevés, l'écran rejoue chaque musique : l'extrait d'origine, puis chaque version, avec son dessin et son auteur. Défilement automatique ou à la main (flèches du clavier ou boutons du PC). Pendant ce temps, chaque téléphone devient un clavier de 16 touches dans la gamme de la musique affichée (8 à la mélodie, les 8 mêmes à la basse en dessous), pour improviser, et on peut envoyer des émojis qui s'envolent sur l'écran.

Le PC fait aussi le son de la partie (jamais les téléphones, où l'on écoute la musique au casque) : un tic-tac bien présent à chaque seconde des phases chronométrées, plus fort les 10 dernières secondes puis les 3 dernières, et un carillon à chaque nouvelle étape. L'écoute des vidéos pour l'analyse s'arrête au décompte : tant qu'un onglet est partagé, Chrome coupe tout son son, y compris ces bips.

Pendant le choix des musiques, pas de chrono à l'écran : un message invite à prendre le temps d'écouter et d'analyser sa musique. Dès que tout le monde a choisi, l'écran affiche « Mettez vos écouteurs, ça va commencer » avec un décompte 3, 2, 1 (un son par chiffre), puis la partie démarre. À chaque étape, quand le dernier joueur valide (ou que le temps est écoulé), le PC l'affiche quelques secondes (« Tout le monde a validé ! On passe à l'étape suivante… ») avant d'enchaîner.

**La grille se remplit toute seule.** Pendant qu'on dessine, chaque trait devient des blocs de notes dans la grille, comme dans un fichier MIDI : une case par note jouée (l'accord entier pour les accords, un petit carré par coup pour la batterie). Le trait reste par-dessus, pour guider ; les blocs montrent exactement ce que le jeu va jouer, et s'allument au passage de la tête de lecture.

**Pourcentage de ressemblance et classement.** Chaque version est comparée à la musique d'origine (`src/score.js`) : la ligne principale (hauteurs et rythme), la basse, les accords et la densité de la batterie. Les hauteurs sont comparées en degrés de la gamme sans tenir compte de l'octave, avec un pas de tolérance dans le temps. Une note au hasard dans la gamme ne rapporte presque rien. Calibrage sur 6 vrais morceaux : copie parfaite 100 %, bot moyen environ 75 %, bot très nul environ 12 %, dessin au hasard 13 à 22 %, et après trois relais d'un bot moyen 35 à 45 %. À la révélation, le pourcentage de chaque version défile jusqu'à sa valeur ; à la fin, les musiques sont classées de la plus ressemblante (moyenne de ses versions) à la moins ressemblante.

**Bonus Refrain.** Pendant le dessin, un bouton 🎤 ajoute tout seul au dessin la ligne chantée de la musique d'origine, avec l'instrument Voix : le PC la relève dans le morceau et place les notes, pour aider à reconnaître la musique. Une fois par partie et par joueur par défaut (de 0 à illimité dans les options de l'hôte). Si aucune voix n'est trouvée, le bonus n'est pas décompté. À la révélation, les versions faites avec le Refrain portent un 🎤, et l'écran de fin dit qui l'a utilisé, à quel tour et sur quelle musique. Les bots les moins forts s'en servent parfois.

Le chrono n'est affiché que sur l'écran commun, pour laisser toute la place au dessin sur les téléphones (paysage conseillé, portrait possible). Le bouton « Paysage » passe en plein écran paysage ; sur iPhone, où le verrouillage n'existe pas, il tourne l'écran de dessin d'un quart de tour.

## Bots

Dans le salon, « Ajouter un bot » ajoute un joueur simulé par l'écran (aucun téléphone).
Pratique pour tester seul, ou pour compléter une partie à 1 ou 2 joueurs (il en faut 3).

- **Choix** : un morceau connu, avec sa tonalité et son tempo déjà renseignés. Pour tester, le PC peut imposer la musique de chaque bot (lien YouTube et titre) dans les options du salon.
- **Dessin** : au premier tour, il reprend le relevé des 24 s de la vidéo écoutées par le PC, fait comme une oreille humaine (voir `src/transcribe.js`) :
  1. il cale la grille sur les attaques, en affinant le tempo à ±1,5 % pour que les mesures se superposent sans dériver ;
  2. il trouve la longueur du motif qui revient (1, 2 ou 4 mesures) et superpose toutes ses répétitions : ce qui est joué à chaque fois ressort, le reste s'efface ;
  3. sur un spectre « blanchi » (chaque pic comparé à son voisinage, pour passer sous la batterie et la voix), il suit une ligne de basse et une ligne de mélodie (algorithme de Viterbi : garder une note ne coûte rien, sauter loin coûte plus), parmi les seules notes de la gamme ;
  4. il en déduit les accords (un par demi-mesure) pour la nappe ;
  5. il applique des règles de musicien : la mélodie suit la vraie phrase du passage (souvent la voix, ce qu'on reconnaît), mêlée à la moyenne des répétitions qui retire le bruit ; sur un temps fort, elle tombe sur une note de l'accord ; la basse attaque chaque demi-mesure sur une note de l'accord ;
  6. pour la batterie, il règle seulement la densité, comme un joueur : très fournie si le charleston joue aux doubles croches, plus calme sinon, avec une relance sur le dernier temps.

  Mesuré sur 18 extraits de 6 vrais morceaux, avec un spectre de référence calculé à part : la mélodie du bot tombe sur une des 3 notes les plus fortes du moment dans 82 % des cas (70 % avant les règles de musicien ; Someone Like You passe de 57 % à 92 %).
  Vérifié aussi sur ces 6 vrais morceaux (Billie Jean, Get Lucky, Shape of You, Blinding Lights, Someone Like You, Alors on danse) : les lignes de basse et les accords retrouvés suivent la grille du morceau (par exemple Get Lucky : Bm, D, F#m, E). Sans extrait, il compose des motifs dans la gamme.
- **Niveau** : dans le salon, on touche l'étiquette d'un bot pour changer son niveau, de « Très nul » à « Très fort ». Le niveau ne change pas sa façon d'écouter, seulement la précision de sa main : notes oubliées, fausses notes, notes à côté du temps, instrument changé, ajouts. Mesuré sur 300 dessins par niveau (part des notes recopiées à l'identique) : premier tour 11 %, 29 %, 61 %, 85 % et 99 % ; relais 20 %, 26 %, 38 %, 77 % et 99 %.
  Aux relais, il imite le dessin reçu en se trompant un peu (décalages, oublis, ajouts, instrument changé),
  comme au téléphone arabe.

## Dessiner

Inspiré de l'ergonomie de [playmusictheory.net](https://playmusictheory.net/), sans changer le but (recréer une musique) :
- **« Écouter mon dessin » tourne en boucle** : on continue à dessiner pendant la lecture, et chaque trait ajouté ou gommé s'entend au tour suivant de la tête de lecture.
- **Les notes s'allument** quand la tête de lecture passe dessus.
- **Encre faite main** : un trait plein bordé de petits points translucides.
- **Un trait vertical ou un zigzag fait un accord** de 3 notes au plus (le milieu de chaque paquet de lignes touchées), jamais un amas de notes.
- **La batterie se dessine à la hauteur, pas au coup par coup.** Son rythme vient de la musique choisie (le PC relève où frappent la grosse caisse, la caisse claire et le charleston dans le morceau). Le trait règle la densité : tout en bas, un coup tous les 2 temps ; puis la caisse claire sur 2 et 4 ; puis le charleston en croches et les coups propres au morceau ; tout en haut, charleston en doubles croches et petit roulement toutes les deux mesures. Une jauge « + / − » s'affiche au bord quand la batterie est choisie. Le style de rythme se choisit pendant le dessin (pop, rock, électro, trap, hip-hop, funk, ballade), avec les mêmes sons de batterie : grosse caisse à chaque temps pour l'électro, caisse claire sur le 3e temps et charleston qui roule pour la trap, swing pour le hip-hop, etc. Le jeu propose au départ le style qu'il devine d'après le morceau, et le joueur suivant reçoit le style choisi. Il s'affiche à côté de chaque version à la révélation.
- **La gomme coupe les traits** au lieu de les effacer en entier, et son cercle montre où elle passe.
- **Un tableau vide montre le geste** : une ligne se dessine toute seule, avec une phrase (plus haut, plus aigu ; de gauche à droite, le temps), et elle disparaît au premier trait.
- **Sur iPhone**, une piste muette jouée en boucle fait passer le son par la sortie média, pour que le bouton silencieux ne coupe pas le jeu.

## Options

Temps de dessin, nombre de relais par musique, temps pour choisir sa musique, longueur du morceau (2, 4 ou 8 mesures), tempo (automatique ou fixe), gamme (analysée ou pentatonique), nombre d'écoutes du relais précédent, durée de l'extrait d'origine, révélation automatique ou manuelle, émojis, clavier d'impro, noms affichés, nombre de joueurs maximum, langue, instruments disponibles.

## Comment ça marche

- **Salon gratuit.** Le PC et les téléphones se parlent par un salon WebSocket sur le worker Cloudflare (Durable Object, offre gratuite), avec du pair-à-pair ([Trystero](https://github.com/dmotz/trystero)) en secours. Le PC arbitre la partie et garde son état : un rechargement de la page reprend la partie en cours.
- **Analyse des musiques, invisible pour les joueurs, uniquement à partir des liens YouTube.** Le lecteur YouTube intégré ne laisse pas un site lire le son qu'il joue, et YouTube n'autorise pas à télécharger ses vidéos : la seule façon honnête d'entendre la vidéo est que le PC partage le son de son propre onglet (Chrome, Edge). La fenêtre de partage de Chrome s'ouvre dès le clic sur « Créer une partie », pendant qu'un petit dessin montre le seul bouton à cliquer (« Partager »). Il n'y a pas de bouton « Pas maintenant » : tant que le son n'est pas partagé (refus, partage arrêté), une fenêtre qu'on ne peut pas fermer le redemande en un clic, et la partie ne peut pas démarrer sans. Le PC lit ensuite chaque vidéo choisie dans un lecteur caché, coupé pour la salle (`suppressLocalAudioPlayback`), et en écoute 24 s à partir du minutage du joueur, ou du tiers du morceau, là où l'on tombe en général sur le premier refrain. Les joueurs écoutent ensuite exactement ce passage. Le son reste en mémoire, rien n'est enregistré ni envoyé, et le partage s'arrête au décompte (`src/capture.js`). Aucun autre service n'est utilisé.

  **La partie ne démarre que quand chaque musique est prête** : l'écran affiche « Musiques analysées : 2 sur 4 », chaque téléphone dit où en est la sienne, et une vidéo que le PC n'a pas pu écouter (muette, bloquée, trop courte) est signalée au joueur pour qu'il en choisisse une autre. De chaque musique, le PC tire la tonalité, le tempo, le rythme de batterie, le relevé complet du morceau (mélodie, accords, basse, batterie) pour le pourcentage de ressemblance et les bots, et la ligne chantée pour le bonus Refrain.

  L'analyse se fait dans le navigateur, sur le principe d'outils comme Tunebat :
  - **tonalité** : un chromagramme (énergie de chaque note, obtenue par FFT), comparé aux profils de tonalité de Temperley ;
  - **tempo** : l'autocorrélation des attaques.

  **Écoute par IA (pistes séparées).** Juste après, le PC passe les 13,6 premières secondes du passage à deux modèles d'IA libres, qui tournent dans son navigateur (rien n'est envoyé, rien n'est payant) :
  - **Demucs** (htdemucs de Meta, licence MIT, version ONNX de [demucs-web](https://github.com/timcsy/demucs-web)) sépare la voix, la basse, la batterie et le reste ;
  - **Basic Pitch** (Spotify, Apache-2.0) relève les notes de la voix seule et de la basse seule.

  Le relevé du morceau se fait alors piste par piste : la mélodie à reconnaître suit la vraie voix (ou, sans chant dans le passage, les instruments), la basse suit la basse seule, la batterie la batterie seule, et le bonus Refrain fait entendre la ligne réellement chantée. Sur « Someone Like You », la ligne relevée passe des arpèges du piano au chant d'Adele. Le modèle Demucs (180 Mo) se télécharge depuis Hugging Face pendant le salon, une seule fois (il reste dans le cache du navigateur). Le calcul se fait sur la carte graphique quand le navigateur y a accès (WebGPU), sinon sur le processeur ; l'écran montre où en est l'IA. Si elle ne peut pas tourner (réseau coupé, navigateur trop ancien) ou si elle prend plus de 2 min 30 pour une musique, le jeu garde l'analyse classique ci-dessus pour ne pas bloquer la partie (`src/ai.js`).

  Vérification sur des passages jamais vus séparément : les notes de la gamme sont justes sur 60 morceaux de synthèse sur 60. Sur des fenêtres de 10 s de vrais morceaux, elles le sont dans 10 cas sur 15. Le majeur et son relatif mineur (mêmes notes) restent souvent confondus. Le tempo est juste, ou au double ou à la moitié, dans 14 cas sur 18 sur des passages de 24 s.
- **Calibrage du pourcentage.** À la fin d'une partie, le bouton « Exporter la partie » enregistre sur le PC les relevés des musiques et tous les dessins (fichier JSON, sans le son). Les avis des joueurs sur des versions précises (« celle-ci ressemble beaucoup, celle-là pas du tout ») sont notés dans `calibration/` et servent à régler `src/score.js`.
- **Instruments.** Tous sont synthétisés avec Web Audio (oscillateurs, filtres, réverbe générée), sans aucun fichier son.
- **Hébergement.** Gratuit, sur GitHub Pages, avec le reste du portfolio.

## Développer

```bash
npm install
npm run dev
```

Pour tester seul, ajouter `&local` à l'adresse (par exemple `?host=ABCD&local` dans un onglet, et `?r=ABCD&local` dans d'autres onglets) : les onglets du même navigateur jouent ensemble, sans réseau.
