// Power Query (M) : charge le modèle en étoile directement depuis GitHub, sans rien télécharger.
// Dans Power BI Desktop : Accueil > Obtenir des données > Requête vide > Éditeur avancé,
// collez une requête par table (ici les 10 tables, à dupliquer en changeant le nom du fichier).

// Fonction réutilisable : fxGold("fact_victimes")
(table as text) as table =>
let
    Source = Web.Contents(
        "https://raw.githubusercontent.com/Seiben007/Seiben007.github.io/main/projects/data-analyse/dashboard-open-data/gold/",
        [RelativePath = table & ".parquet"]
    ),
    Donnees = Parquet.Document(Source)
in
    Donnees

// Exemple d'appel, dans une nouvelle requête nommée « fact_victimes » :
// = fxGold("fact_victimes")
// Tables : fact_accidents, fact_victimes, dim_date, dim_departement, dim_mode, dim_age,
//          dim_gravite, dim_lumiere, dim_meteo, dim_route
