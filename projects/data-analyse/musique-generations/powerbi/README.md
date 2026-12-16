# Kit Power BI : musique et générations

## Le modèle
```
dim_tranche ──┐
              ├── fact_reponses (1 ligne par répondant) ──1:N── fact_ecoute (répondant × genre, format long) ── dim_frequence
dim_genre ────┘  (genre_prefere)                                       └── dim_genre (genre)

fact_titres (1 ligne par titre Spotify : décennie, genre de playlist, caractéristiques audio)
fact_deezer_top (1 ligne par titre des Top Deezer France et Monde : position, durée, sortie, explicite, genre)
```

| Relation | Cardinalité |
|---|---|
| `fact_reponses[tranche]` → `dim_tranche[id]` | N:1 |
| `fact_reponses[genre_prefere]` → `dim_genre[id]` (relation inactive, à activer avec `USERELATIONSHIP`) | N:1 |
| `fact_ecoute[id]` → `fact_reponses[id]` | N:1 (filtre dans les deux sens) |
| `fact_ecoute[genre]` → `dim_genre[id]` | N:1 |
| `fact_ecoute[frequence]` → `dim_frequence[id]` | N:1 |

## En 4 étapes
1. Charger les tables avec `chargement.pq` (lecture directe des Parquet sur GitHub).
2. Créer les relations ci-dessus.
3. Copier les mesures de `mesures.dax`.
4. Pages suggérées : *Âge et genres* (matrice tranche × genre avec `Écoute régulière %` en mise en forme conditionnelle), *Habitudes* (heures, explorateurs, service), *Le son des décennies* (courbes sur `fact_titres`).
