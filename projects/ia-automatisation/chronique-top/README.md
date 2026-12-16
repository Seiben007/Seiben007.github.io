# La chronique du Top

Un automate **n8n** (édition Community, gratuite) lancé **chaque lundi et mercredi à 14 h (heure de Paris)** par GitHub Actions.

1. Il lit la playlist « Top France » de l'API publique de Deezer, puis la fiche de chaque album (date de sortie, genre).
2. Il relit l'édition précédente publiée dans ce dépôt et calcule ce qui a bougé : entrées, sorties, montées, durée moyenne, part de titres récents et explicites, genres.
3. Il confie ces faits, et seulement eux, à une IA : Llama 3.3 via Groq (offre gratuite), avec Cloudflare Workers AI (offre gratuite) en plan B. Si les deux échouent, un texte de secours est composé à partir des mêmes faits.
4. Le résultat est commité dans `web/data/` et le site est redéployé.

- Journal : https://seiben007.github.io/chronique/
- Coulisses (chaque nœud expliqué, données de la dernière exécution) : https://seiben007.github.io/chronique/coulisses/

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

Aucune clé d'API dans le code : Deezer est public ; les clés de Groq et Cloudflare (`GROQ_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`) sont dans les secrets du dépôt, les mêmes que pour le relais du chatbot.
