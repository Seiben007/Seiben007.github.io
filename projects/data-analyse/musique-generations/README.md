# Musique et générations : ce que l'âge fait à nos oreilles

> Statut : ✅ en ligne sur [seiben007.github.io/musique/](https://seiben007.github.io/musique/)

## Le projet
Deux jeux de données publics croisés pour répondre à une question simple : **quels styles de musique écoute-t-on selon son âge, et à quoi ressemblait la musique de chaque génération ?**

- **Sondage « Music & Mental Health »** (735 répondants, 2022) : âge, genre préféré, fréquence d'écoute de 16 genres, heures par jour, service de streaming, bien-être déclaré.
- **Catalogue Spotify** (TidyTuesday, 28 000 titres uniques de 1960 à 2019) : caractéristiques audio (énergie, dansabilité, positivité, volume, durée).
- **Classements Deezer** (API publique, sans clé) : les 100 titres du Top France et du Top Monde, avec date de sortie, durée, paroles explicites et genre de l'album. Une photographie datée, relancée à la demande.

La page propose un « miroir » : entrez votre année de naissance, elle affiche les genres préférés de votre tranche d'âge et le son de vos 15-25 ans.

## Ce que ça démontre
- Croisement de sources hétérogènes (sondage déclaratif + catalogue technique).
- Nettoyage : âges contrôlés, échelles de Likert converties en ordinal, titres dédoublonnés (un titre apparaît dans plusieurs playlists).
- Statistiques adaptées aux données : corrélation de rang de Spearman (variables ordinales), V de Cramér (âge × genre préféré), effectifs affichés.
- Modèle en étoile en Parquet et kit Power BI (`powerbi/`).
- Honnêteté sur les limites : biais d'échantillon, corrélation ≠ causalité.

## Lancer
```bash
pip install duckdb pandas numpy
python pipeline/build.py
python pipeline/deezer.py   # photographie des Top Deezer du jour
```

## Sources
- *Music & Mental Health Survey Results*, Catherine Rasgaitis, Kaggle, 2022 (domaine public, CC0).
- *Spotify Songs*, TidyTuesday 2020-01-21 (données de l'API Spotify collectées avec `spotifyr`).
- Classements *Top France* et *Top Monde* de Deezer, via l'API publique `api.deezer.com` (consultation ponctuelle, sans clé).

## Explorateur interactif
Un tableau de bord à filtres croisés : les 735 réponses du sondage (anonymes, domaine public) sont exportées une ligne par répondant dans `web/data/explore.json`, avec un cube décennie × genre de playlist pour le catalogue Spotify. Chaque graphique filtre tous les autres, Ctrl + clic pour une sélection multiple.
