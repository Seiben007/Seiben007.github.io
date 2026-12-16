# La chronique du Top

Un automate **n8n** (édition Community, gratuite) lancé **chaque lundi et mercredi à 14 h (heure de Paris)** par GitHub Actions.

1. Il lit la playlist « Top France » de l'API publique de Deezer, puis la fiche de chaque album (date de sortie, genre).
2. Il relit l'édition précédente publiée dans ce dépôt et calcule ce qui a bougé : entrées, sorties, montées, durée moyenne, part de titres récents et explicites, genres.
3. Il confie ces faits, et seulement eux, à une IA : GPT-OSS 120B via Groq (offre gratuite), avec le modèle plus léger GPT-OSS 20B en plan B. Si les deux échouent, un texte de secours est composé à partir des mêmes faits.
4. Il relie chaque titre du top 10 à Apple Music (API de recherche iTunes, sans clé) et à Spotify (recherche par ISRC, avec une application Spotify gratuite dont les identifiants sont dans les secrets `SPOTIFY_CLIENT_ID` et `SPOTIFY_CLIENT_SECRET`).
5. Le résultat est commité dans `web/data/` et le site est redéployé.

- Journal : https://seiben007.github.io/chronique/
- Coulisses (chaque nœud expliqué, données de la dernière exécution) : https://seiben007.github.io/chronique/coulisses/

## Écouter le Top

Sur la page, chaque titre du top 10 se lance d'un clic, dans un lecteur en bas de l'écran :
- par défaut, l'extrait de 30 s fourni par l'API Deezer (adresse redemandée à chaque écoute, en JSONP, car elle expire) ;
- au choix, le lecteur officiel de Spotify, Deezer, Apple Music ou YouTube Music : le morceau entier si l'on est connecté à ce service dans le navigateur. Aucun identifiant ne passe par le site, et les scripts des plateformes ne sont chargés que si on les choisit.

## Fichiers

| Fichier | Rôle |
|---|---|
| `workflow.json` | le workflow n8n, à importer tel quel (Menu → Import from file) |
| `build-workflow.mjs` | le même workflow écrit en clair, nœud par nœud ; `node build-workflow.mjs` régénère `workflow.json` |
| `scripts/publier.mjs` | lit le détail de l'exécution n8n et écrit `web/data/journal.json` et `web/data/coulisses.json` |
| `web/` | les deux pages (journal et coulisses) |
| `../../../.github/workflows/chronique-top.yml` | le lancement planifié |

## Lancer à la main

Onglet **Actions** → « Chronique du Top (n8n) » → *Run workflow*. Laisser « publier » décoché pour un essai à blanc.

Aucune clé d'API dans le code : Deezer est public ; la clé de Groq (`GROQ_API_KEY`) est dans les secrets du dépôt, la même que pour le relais du chatbot.
