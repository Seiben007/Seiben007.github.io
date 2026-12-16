# Étude exploratoire : acheter dans la métropole lilloise

> Statut : ✅ en ligne sur [seiben007.github.io/etude/](https://seiben007.github.io/etude/) · notebook : [`etude.ipynb`](./etude.ipynb)

## Le projet
Une analyse complète des **ventes immobilières de la Métropole Européenne de Lille** (95 communes, 2022-2025)
à partir des *Demandes de valeurs foncières* (DVF) : toutes les ventes de France, publiées par la DGFiP.

Questions traitées :
1. Comment le marché a-t-il réagi à la hausse des taux ? (volumes contre prix)
2. Combien coûte un m², commune par commune, pour un appartement ou une maison ?
3. Que peut-on acheter avec un budget donné ?
4. Le prix au m² dépend-il de la taille du logement ? Y a-t-il une saison des ventes ?

## Ce que ça démontre
- **Volume** : 15,8 millions de lignes brutes (4 archives, 300 Mo compressés) traitées en moins d'une minute avec DuckDB.
- **Data lake** : bronze (Parquet brut) → silver (ventes nettoyées) → gold (agrégats publiables).
- **Nettoyage métier** : une vente s'étale sur plusieurs lignes avec la valeur répétée ; regroupement par mutation, doublons exacts, ventes multi-logements, valeurs aberrantes.
- **Analyse exploratoire** : distributions, médianes et quartiles, corrélation de Spearman, indices base 100, saisonnalité.
- **Restitution** : un notebook Jupyter exécuté et un récit web interactif (classement des communes, simulateur de budget).
- **Éthique des données** : seuls des agrégats d'au moins 10 ventes sont publiés, jamais d'adresse ni de vente individuelle.

## Structure
```
pipeline/build.py      bronze → silver → gold (+ données du site)
pipeline/notebook.py   génère et exécute etude.ipynb
etude.ipynb            l'analyse pas à pas, avec ses graphiques
ref/                   les 95 communes de la MEL (INSEE, Code officiel géographique)
gold/                  agrégats en CSV (ouvrables dans Excel ou Power BI)
web/                   la page de restitution
```

## Lancer
```bash
pip install duckdb pandas matplotlib nbformat nbconvert ipykernel
python pipeline/build.py
python pipeline/notebook.py
```

## Sources
- DGFiP, *Demandes de valeurs foncières*, data.gouv.fr (licence ouverte, conditions générales d'utilisation DVF respectées).
- INSEE, *Code officiel géographique*, via `@etalab/decoupage-administratif` (composition de la MEL, populations).

## Hébergement (0 €)
GitHub Pages ; le notebook s'affiche directement sur GitHub.

## Explorateur interactif
En tête de page, un tableau de bord à filtres croisés (commune, type, année, pièces) : `pipeline/build.py` exporte `web/data/cube.json`, un cube d'agrégats d'au moins 10 ventes par cellule avec des histogrammes ; le navigateur additionne les cellules sélectionnées et lit les médianes dans les histogrammes. Les cellules de moins de 10 ventes sont regroupées dans « Autres communes ».
