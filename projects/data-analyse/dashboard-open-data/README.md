# Dashboard open data : accidents de la route en France

> Statut : ✅ en ligne sur [seiben007.github.io/dashboard/](https://seiben007.github.io/dashboard/)

## Le projet
Un tableau de bord interactif, façon Power BI, sur **276 000 accidents corporels** et **364 000 victimes** (France, 2021-2025).
Tout se filtre en croisé : année, département (carte cliquable), gravité, mode de déplacement, tranche d'âge.
Les enseignements affichés sont recalculés à partir des données, pas écrits à la main.

## Ce que ça démontre
- **Ingestion** : récupération automatique des 20 fichiers via l'API de data.gouv.fr.
- **Data lake en couches** : *bronze* (brut), *silver* (nettoyé, Parquet), *gold* (modèle en étoile).
- **Nettoyage réel** : colonnes renommées d'une année à l'autre (`Num_Acc` / `Accident_Id`), virgules décimales, codes `-1`, doublons.
- **SQL analytique** avec DuckDB (fenêtres, macros, jointures).
- **BI** : modèle en étoile, mesures DAX, kit Power BI (`powerbi/`).
- **Visualisation web** sans bibliothèque : export binaire en colonnes (2 Mo pour 640 000 lignes), filtres en quelques millisecondes.

## Structure
```
pipeline/build.py   bronze → silver → gold → web, en une commande
gold/               modèle en étoile (Parquet), lisible par Power BI
powerbi/            chargement Power Query, mesures DAX, schéma du modèle
web/                le tableau de bord (HTML, CSS, JS) + données binaires
data/               bronze et silver (non versionnés, re-téléchargeables)
```

## Lancer
```bash
pip install duckdb
python pipeline/build.py
```

## Source
ONISR, ministère de l'Intérieur : *Bases de données annuelles des accidents corporels de la circulation routière*, data.gouv.fr, Licence Ouverte 2.0.
Fond de carte : IGN Admin Express, via [france-geojson](https://github.com/gregoiredavid/france-geojson).

## Hébergement (0 €)
GitHub Pages (fichiers statiques).

## Filtres croisés
Tous les graphiques sont des filtres, comme dans Power BI : département, mois, jour et heure, mode, âge, sexe, luminosité, météo, route, agglomération. Un masque de bits par victime dit quels filtres elle ne respecte pas : chaque graphique applique tous les filtres sauf le sien, qu'il surligne. Ctrl + clic pour une sélection multiple ; un seul passage sur les 640 000 lignes, recalculé en quelques dizaines de millisecondes.
