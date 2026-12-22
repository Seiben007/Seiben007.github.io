# Calibrage du pourcentage de ressemblance

Repères donnés par des joueurs, à respecter quand on règle `src/score.js`.

| Partie | Musique d'origine | Version | Avis des joueurs | Cible |
|---|---|---|---|---|
| 22/12/2026 | Billie Eilish – bad guy | version de SBN | très proche de la vraie musique | plus de 60 % |
| 22/12/2026 | Billie Eilish – bad guy | version de Modem (bot) | pas du tout ressemblante | environ 15 % |

Les données exactes des dessins (export de la partie) sont à déposer dans ce dossier quand elles sont disponibles,
pour rejouer le calcul après l'arrivée de Demucs (séparation des pistes) et de Basic Pitch (relevé des notes).

| 22/12/2026 | Bigflo & Oli – Dommage | version de Modem (bot) | on ne reconnaît rien à l'oreille | bien moins que les 77 % affichés |

## Ce qu'on en a tiré

- Dans les trois cas, le problème venait surtout du **relevé de la musique d'origine** : sans séparation des pistes,
  le jeu suivait la ligne la plus forte (souvent un instrument) au lieu de la voix, et confondait la basse avec
  le reste. Un bot qui recopie ce relevé obtenait donc un bon score sans ressembler au morceau (Dommage), et une
  vraie bonne version pouvait être notée bas (bad guy par SBN).
- Depuis, Demucs sépare la voix, la basse, la batterie et le reste, et Basic Pitch relève les notes de la voix et
  de la basse : le relevé suit le vrai chant et la vraie basse.
- Le calcul du pourcentage a aussi changé (`src/score.js`) :
  - ce que donne un dessin au hasard dans la gamme ne compte plus (on ne garde que ce qui dépasse le hasard) ;
  - chaque partie pèse selon ce qui fait reconnaître un morceau : mélodie 1, basse 0,9, accords 0,4, batterie 0,2 ;
  - une partie de l'original non dessinée coûte modérément : une basse et une batterie justes, seules, valent
    environ 79 % (c'est le cas de « bad guy », qui se reconnaît à sa basse) ; dessinées comme un bon joueur, 55 à 60 %.
  - Mesures sur six vrais morceaux : dessin au hasard 6 à 13 %, basse au hasard sur la bonne batterie 15 à 25 %.
- Pour aller plus loin : exporter une partie (bouton « Exporter la partie » à la fin) et déposer le fichier ici.
