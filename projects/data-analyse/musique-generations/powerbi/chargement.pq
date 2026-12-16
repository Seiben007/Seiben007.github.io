// Power Query (M) : charge le modèle en étoile depuis GitHub (aucun téléchargement).
// Power BI Desktop : Obtenir des données > Requête vide > Éditeur avancé, collez la fonction, nommez-la fxGold.
(table as text) as table =>
let
    Source = Web.Contents(
        "https://raw.githubusercontent.com/Seiben007/Seiben007.github.io/main/projects/data-analyse/musique-generations/gold/",
        [RelativePath = table & ".parquet"]
    ),
    Donnees = Parquet.Document(Source)
in
    Donnees

// Puis une requête par table : = fxGold("fact_reponses")
// Tables : fact_reponses, fact_ecoute, fact_titres, fact_deezer_top, dim_genre, dim_tranche, dim_frequence
