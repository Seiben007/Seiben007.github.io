# Kit Power BI : accidents de la route en France

Le même modèle que le tableau de bord web, prêt à ouvrir dans **Power BI Desktop** (gratuit).

## Le modèle en étoile

```
                 dim_date ──┐
          dim_departement ──┤
     dim_lumiere, dim_meteo ─┤
                 dim_route ──┴── fact_accidents (1 ligne par accident) ──1:N── fact_victimes (1 ligne par victime)
                                                                                  ├── dim_mode
                                                                                  ├── dim_age
                                                                                  └── dim_gravite
```

| Relation | Cardinalité |
|---|---|
| `fact_accidents[date]` → `dim_date[date]` | N:1 |
| `fact_accidents[dep]` → `dim_departement[dep]` | N:1 |
| `fact_accidents[lum]` / `[atm]` / `[route]` → `dim_lumiere[id]` / `dim_meteo[id]` / `dim_route[id]` | N:1 |
| `fact_victimes[num_acc]` → `fact_accidents[num_acc]` | N:1 (filtre dans les deux sens) |
| `fact_victimes[mode]` / `[age]` / `[grav]` → `dim_mode[id]` / `dim_age[id]` / `dim_gravite[id]` | N:1 |

## En 4 étapes

1. **Charger** : `chargement.pq` contient une fonction Power Query qui lit les fichiers Parquet de `../gold/` directement depuis GitHub. Rien à télécharger.
2. **Relier** : créer les relations du tableau ci-dessus (vue Modèle), puis marquer `dim_date` comme table de dates.
3. **Mesurer** : copier les mesures de `mesures.dax` (accidents, tués, gravité, évolution N-1, rang, moyenne glissante…).
4. **Visualiser** : une page « Vue d'ensemble » (cartes KPI, carte des départements, courbe mensuelle) et une page « Profil des victimes » (mode, âge, luminosité), avec des segments Année et Département.

Les fichiers `gold/*.parquet` sont reconstruits par `python pipeline/build.py`.
