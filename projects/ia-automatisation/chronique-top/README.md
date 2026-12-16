# La chronique du Top

Un automate **n8n** (édition Community, gratuite) lancé **chaque lundi et mercredi à 14 h (heure de Paris)** par GitHub Actions.

1. Il lit la playlist « Top France » de l'API publique de Deezer, puis la fiche de chaque album (date de sortie, genre).
2. Il relit l'édition précédente publiée dans ce dépôt et calcule ce qui a bougé : entrées, sorties, montées, durée moyenne, part de titres récents et explicites, genres.
3. Il confie ces faits, et seulement eux, à une IA : GPT-OSS 120B via Groq (offre gratuite), avec le modèle plus léger GPT-OSS 20B en plan B. Si les deux échouent, un texte de secours est composé à partir des mêmes faits.
4. Il relie chaque titre du top 10 à YouTube (API YouTube Data, clé gratuite dans le secret `YOUTUBE_API_KEY`), à Apple Music (API de recherche iTunes, sans clé) et à Spotify (recherche par ISRC, avec une application Spotify gratuite dont les identifiants sont dans les secrets `SPOTIFY_CLIENT_ID` et `SPOTIFY_CLIENT_SECRET`).
5. Le résultat est commité dans `web/data/` et le site est redéployé.

- Journal : https://seiben007.github.io/chronique/
- Coulisses (chaque nœud expliqué, données de la dernière exécution) : https://seiben007.github.io/chronique/coulisses/

## Écouter le Top

À la première visite, la page demande comment écouter. Le son est toujours diffusé par la plateforme choisie, et joué dans le lecteur en bas de la page : le site n'héberge aucune musique.
- **Spotify** : connexion au compte (OAuth « PKCE », sans secret dans la page, le site ne voit jamais le mot de passe). Le Web Playback SDK fait de la page un appareil Spotify : titres complets. Compte Premium obligatoire ; tant que l'application Spotify est en mode développement, seuls les comptes ajoutés dans son tableau de bord (5 au maximum) peuvent l'utiliser. En cas de refus, retour automatique aux extraits.
- **YouTube Music** : titres complets sans compte, dans le lecteur YouTube intégré (qui doit rester visible). Proposé quand l'automate a trouvé les vidéos.
- **Deezer, Apple Music** : leur lecteur officiel intégré, complet si l'on y est connecté dans le navigateur, sinon leur extrait.
- **« Je ne souhaite pas me connecter »** : l'extrait de 30 s fourni par l'API Deezer.

Le choix est gardé dans le navigateur et se change avec le bouton « Écouter avec » de la barre.

### Activer Spotify (gratuit)

1. Sur developer.spotify.com/dashboard, créer une application (Web API + Web Playback SDK), adresse de retour `https://seiben007.github.io/chronique/`.
2. Dans *User Management*, ajouter les comptes autorisés (5 au maximum en mode développement).
3. Ranger l'identifiant et le secret dans les secrets du dépôt `SPOTIFY_CLIENT_ID` et `SPOTIFY_CLIENT_SECRET`. Le déploiement écrit l'identifiant (public) dans `web/config.js` ; le secret ne sert qu'à l'automate.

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
