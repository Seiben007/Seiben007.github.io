"""Étude exploratoire : le marché immobilier de la métropole lilloise (2022-2025).

Source : Demandes de valeurs foncières (DVF), DGFiP, data.gouv.fr — toutes les ventes immobilières de France.
  bronze : les 4 archives annuelles (≈ 300 Mo compressés, ≈ 15 millions de lignes), converties en Parquet tel quel
  silver : les ventes de la Métropole Européenne de Lille (95 communes), typées et regroupées par mutation
  gold   : uniquement des agrégats (par année, commune, type de bien…), jamais de vente individuelle ni d'adresse

Règles de nettoyage (classiques pour DVF) :
  - une « mutation » = même date, même numéro de disposition, même valeur foncière, même commune ;
  - on garde les ventes d'un seul logement (une maison OU un appartement, plus d'éventuelles dépendances) ;
  - surface habitable entre 9 et 400 m², prix au m² entre 500 et 12 000 € (on écarte les erreurs de saisie et les cas atypiques).

Usage : python pipeline/build.py   (depuis le dossier du projet)
Conditions d'utilisation DVF respectées : aucune donnée individuelle publiée, agrégats d'au moins 10 ventes.
"""
import json
import subprocess
import urllib.request
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1]
BRONZE, SILVER, GOLD = ROOT / 'data' / 'bronze', ROOT / 'data' / 'silver', ROOT / 'gold'
WEB = ROOT / 'web' / 'data'
YEARS = [2022, 2023, 2024, 2025]
DATASET = 'https://www.data.gouv.fr/api/1/datasets/demandes-de-valeurs-foncieres/'
MIN_N = 10   # secret statistique : pas d'agrégat sur moins de 10 ventes


def download():
    BRONZE.mkdir(parents=True, exist_ok=True)
    res = json.load(urllib.request.urlopen(DATASET))['resources']
    for y in YEARS:
        dest = BRONZE / f'{y}.zip'
        if dest.exists():
            continue
        url = next(r['url'] for r in res if r['url'].endswith(f'valeursfoncieres-{y}.txt.zip'))
        print('télécharge', url)
        urllib.request.urlretrieve(url, dest)


def bronze(db):
    """Chaque archive est décompressée à la volée puis écrite en Parquet (texte brut, toutes colonnes)."""
    for y in YEARS:
        out = BRONZE / f'dvf_{y}.parquet'
        if out.exists():
            continue
        txt = BRONZE / f'{y}.txt'
        with open(txt, 'wb') as f:
            subprocess.run(['unzip', '-p', str(BRONZE / f'{y}.zip')], stdout=f, check=True)
        db.execute(f"""COPY (SELECT *, {y} AS annee_fichier FROM read_csv('{txt}', delim='|', header=true, all_varchar=true, quote=''))
                       TO '{out}' (FORMAT parquet, COMPRESSION zstd)""")
        txt.unlink()
        print('bronze', y, db.execute(f"SELECT count(*) FROM '{out}'").fetchone()[0], 'lignes')


def silver(db):
    SILVER.mkdir(parents=True, exist_ok=True)
    mel = json.load(open(ROOT / 'ref' / 'mel_communes.json'))
    db.execute('CREATE OR REPLACE TABLE mel (code VARCHAR, nom VARCHAR, population INT)')
    db.executemany('INSERT INTO mel VALUES (?, ?, ?)', [(c['code'], c['nom'], c['population']) for c in mel['communes']])
    # Toutes les lignes de vente de France, typées (sert au contexte national)
    db.execute(f"""
        CREATE OR REPLACE VIEW lignes AS
        SELECT strptime("Date mutation", '%d/%m/%Y')::DATE AS date,
               "No disposition" AS dispo,
               TRY_CAST(replace("Valeur fonciere", ',', '.') AS DOUBLE) AS valeur,
               "Code departement" AS dep,
               "Code departement" || lpad("Code commune", 3, '0') AS insee,
               "Type local" AS type_local,
               TRY_CAST("Surface reelle bati" AS INT) AS surface,
               TRY_CAST("Nombre pieces principales" AS INT) AS pieces,
               TRY_CAST("Surface terrain" AS INT) AS terrain
        FROM '{BRONZE}/dvf_*.parquet'
        WHERE "Nature mutation" = 'Vente'""")
    # Une ligne par mutation : on regroupe les lignes (parcelles, locaux, dépendances) d'une même vente
    db.execute("""
        CREATE OR REPLACE TABLE mutations AS
        SELECT date, dispo, valeur, dep, insee,
               count(*) FILTER (WHERE type_local IN ('Maison', 'Appartement')) AS n_logements,
               any_value(type_local) FILTER (WHERE type_local IN ('Maison', 'Appartement')) AS type_bien,
               sum(surface) FILTER (WHERE type_local IN ('Maison', 'Appartement')) AS surface,
               max(pieces) FILTER (WHERE type_local IN ('Maison', 'Appartement')) AS pieces,
               count(*) FILTER (WHERE type_local = 'Local industriel. commercial ou assimilé') AS n_commerces,
               sum(terrain) AS terrain
        FROM (SELECT DISTINCT * FROM lignes)
        GROUP BY ALL""")
    db.execute(f"""
        CREATE OR REPLACE TABLE ventes AS
        SELECT m.date, year(m.date) AS annee, month(m.date) AS mois, m.insee, m.dep, m.type_bien, m.surface, m.pieces,
               m.terrain, m.valeur, m.valeur / m.surface AS prix_m2, mel.code IS NOT NULL AS mel
        FROM mutations m LEFT JOIN mel ON mel.code = m.insee
        WHERE m.n_logements = 1 AND m.n_commerces = 0 AND m.valeur > 0
          AND m.surface BETWEEN 9 AND 400 AND m.valeur / m.surface BETWEEN 500 AND 12000
          AND year(m.date) IN ({','.join(map(str, YEARS))})""")
    db.execute(f"COPY (SELECT * FROM ventes WHERE mel) TO '{SILVER}/ventes_mel.parquet' (FORMAT parquet)")
    stats = db.execute("""SELECT count(*) FILTER (WHERE mel), count(*) FROM ventes""").fetchone()
    print('silver', stats[0], 'ventes de logements dans la MEL,', stats[1], 'en France')


def gold(db):
    """Uniquement des agrégats. Médianes (plus robustes que les moyennes face aux prix extrêmes)."""
    GOLD.mkdir(parents=True, exist_ok=True)
    WEB.mkdir(parents=True, exist_ok=True)
    q = lambda sql: [dict(zip([d[0] for d in db.description], row)) for row in db.execute(sql).fetchall()]
    out = {}
    # Le lac de données : ce qui a été traité
    out['lac'] = q(f"""SELECT annee_fichier AS annee, count(*) AS lignes FROM '{BRONZE}/dvf_*.parquet' GROUP BY 1 ORDER BY 1""")
    out['lac_ventes'] = q("SELECT annee, count(*) AS ventes FROM ventes GROUP BY 1 ORDER BY 1")
    # L'entonnoir de nettoyage, de la ligne brute à la vente analysable (MEL)
    codes = "', '".join(r[0] for r in db.execute('SELECT code FROM mel').fetchall())
    raw = f"""(SELECT * FROM '{BRONZE}/dvf_*.parquet' WHERE "Code departement" || lpad("Code commune", 3, '0') IN ('{codes}'))"""
    out['entonnoir'] = {
        'france_lignes': db.execute(f"SELECT count(*) FROM '{BRONZE}/dvf_*.parquet'").fetchone()[0],
        'mel_lignes': db.execute(f'SELECT count(*) FROM {raw}').fetchone()[0],
        'mel_vente': db.execute(f"""SELECT count(*) FROM {raw} WHERE "Nature mutation" = 'Vente'""").fetchone()[0],
        'mel_mutations': db.execute('SELECT count(*) FROM mutations WHERE insee IN (SELECT code FROM mel)').fetchone()[0],
        'mel_un_logement': db.execute('SELECT count(*) FROM mutations WHERE n_logements = 1 AND n_commerces = 0 AND insee IN (SELECT code FROM mel)').fetchone()[0],
        'mel_final': db.execute('SELECT count(*) FROM ventes WHERE mel').fetchone()[0],
    }
    # 1. Prix et volumes par année : MEL vs France
    out['annees'] = q(f"""
        SELECT annee, type_bien, CASE WHEN mel THEN 'MEL' ELSE 'France' END AS zone, count(*) AS n,
               round(median(prix_m2)) AS med, round(quantile_cont(prix_m2, 0.25)) AS q1, round(quantile_cont(prix_m2, 0.75)) AS q3,
               round(median(valeur)) AS prix_med, round(median(surface)) AS surf_med
        FROM ventes GROUP BY ALL ORDER BY annee, type_bien, zone""")
    # 2. Saisonnalité (MEL), par mois et par année
    out['mois'] = q("SELECT annee, mois, count(*) AS n FROM ventes WHERE mel GROUP BY ALL ORDER BY annee, mois")
    # 3. Les communes (au moins MIN_N ventes par type sur la période)
    out['communes'] = q(f"""
        SELECT v.insee, mel.nom, mel.population, v.type_bien, count(*) AS n, round(median(prix_m2)) AS med,
               round(median(surface)) AS surf_med, round(median(valeur)) AS prix_med,
               round(median(prix_m2) FILTER (WHERE annee = {YEARS[0]})) AS med_debut,
               round(median(prix_m2) FILTER (WHERE annee = {YEARS[-1]})) AS med_fin,
               count(*) FILTER (WHERE annee = {YEARS[0]}) AS n_debut, count(*) FILTER (WHERE annee = {YEARS[-1]}) AS n_fin
        FROM ventes v JOIN mel ON mel.code = v.insee
        GROUP BY ALL HAVING count(*) >= {MIN_N} ORDER BY med DESC""")
    for c in out['communes']:   # pas d'évolution calculée sur trop peu de ventes
        if c['n_debut'] < MIN_N or c['n_fin'] < MIN_N:
            c['med_debut'] = c['med_fin'] = None
    # 4. Distributions (MEL) : prix au m² par tranches de 250 €, surfaces par tranches de 10 m², pièces
    out['hist_prix'] = q("SELECT type_bien, floor(prix_m2 / 250) * 250 AS bin, count(*) AS n FROM ventes WHERE mel GROUP BY ALL ORDER BY type_bien, bin")
    out['hist_surface'] = q("SELECT type_bien, least(floor(surface / 10) * 10, 250) AS bin, count(*) AS n FROM ventes WHERE mel GROUP BY ALL ORDER BY type_bien, bin")
    out['pieces'] = q("SELECT type_bien, least(pieces, 7) AS pieces, count(*) AS n, round(median(prix_m2)) AS med FROM ventes WHERE mel AND pieces > 0 GROUP BY ALL HAVING count(*) >= 10 ORDER BY type_bien, pieces")
    # 5. Lille face au reste de la métropole
    out['lille'] = q("""
        SELECT annee, type_bien, CASE WHEN insee = '59350' THEN 'Lille' ELSE 'Reste de la MEL' END AS zone,
               count(*) AS n, round(median(prix_m2)) AS med
        FROM ventes WHERE mel GROUP BY ALL ORDER BY annee, type_bien, zone""")
    # 6. Taille des logements : surface médiane vendue par commune et budget « type »
    out['meta'] = {'annees': YEARS, 'min_n': MIN_N, 'ventes_mel': db.execute('SELECT count(*) FROM ventes WHERE mel').fetchone()[0],
                   'source': 'DGFiP, Demandes de valeurs foncières (DVF), data.gouv.fr ; communes : INSEE (COG)'}
    (WEB / 'etude.json').write_text(json.dumps(out, ensure_ascii=False, default=float, separators=(',', ':')))
    import pandas as pd
    for k in ['annees', 'communes', 'mois', 'lille', 'pieces']:
        pd.DataFrame(out[k]).to_csv(GOLD / f'{k}.csv', index=False)
    print('gold', len(out['communes']), 'lignes commune x type ;', out['meta']['ventes_mel'], 'ventes MEL analysées')


def cube(db):
    """Cube pour l'explorateur interactif (filtres croisés dans le navigateur).

    Une cellule = commune × type de bien × année × nombre de pièces, avec des histogrammes
    (prix au m², prix, surface) et les ventes par mois : le navigateur additionne les cellules
    retenues par les filtres et en tire des médianes. Secret statistique : toute cellule de moins
    de MIN_N ventes est versée dans « Autres communes » ; si ce regroupement reste sous MIN_N,
    on fusionne aussi le nombre de pièces. Aucune vente individuelle n'est publiée.
    """
    src = f"'{SILVER}/ventes_mel.parquet'"
    mel = json.load(open(ROOT / 'ref' / 'mel_communes.json'))['communes']
    nom = {c['code']: c['nom'] for c in mel}
    PIECES = ['1', '2', '3', '4', '5+']
    B = {'prix': 250, 'valeur': 25000, 'surface': 10}
    db.execute(f"""
        CREATE OR REPLACE TEMP TABLE c0 AS
        SELECT insee, type_bien, annee, mois, least(greatest(coalesce(pieces, 1), 1), 5) AS p,
               floor(prix_m2 / {B['prix']})::INT AS bp, least(floor(valeur / {B['valeur']}), 59)::INT AS bv,
               least(floor(surface / {B['surface']}), 39)::INT AS bs
        FROM {src}""")
    # 1. cellules trop petites → « Autres communes »
    db.execute(f"""
        CREATE OR REPLACE TEMP TABLE c1 AS
        SELECT c0.* REPLACE (CASE WHEN n >= {MIN_N} THEN insee ELSE '_' END AS insee)
        FROM c0 JOIN (SELECT insee, type_bien, annee, p, count(*) AS n FROM c0 GROUP BY ALL) k USING (insee, type_bien, annee, p)""")
    # 2. regroupement encore trop petit → on fusionne aussi les pièces (p = 0 : « toutes »)
    db.execute(f"""
        CREATE OR REPLACE TEMP TABLE c2 AS
        SELECT c1.* REPLACE (CASE WHEN n >= {MIN_N} THEN p ELSE 0 END AS p)
        FROM c1 JOIN (SELECT insee, type_bien, annee, p, count(*) AS n FROM c1 GROUP BY ALL) k USING (insee, type_bien, annee, p)""")
    small = db.execute(f"SELECT count(*) FROM (SELECT insee, type_bien, annee, p, count(*) n FROM c2 GROUP BY ALL) WHERE n < {MIN_N}").fetchone()[0]
    assert small == 0, f'{small} cellules sous le secret statistique'
    codes = sorted({r[0] for r in db.execute("SELECT DISTINCT insee FROM c2 WHERE insee <> '_'").fetchall()}, key=lambda c: nom[c])
    ci = {c: i for i, c in enumerate(codes)}; ci['_'] = len(codes)
    types = ['Appartement', 'Maison']
    def hist(col):
        return {tuple(r[:4]): r[4] for r in db.execute(f"""
            SELECT insee, type_bien, annee, p, list(v ORDER BY v) FROM (
              SELECT insee, type_bien, annee, p, [{col}, count(*)] AS v FROM c2 GROUP BY insee, type_bien, annee, p, {col})
            GROUP BY ALL""").fetchall()}
    hp, hv, hs, hm = hist('bp'), hist('bv'), hist('bs'), hist('mois')
    cells = []
    for (insee, t, y, p, n) in db.execute('SELECT insee, type_bien, annee, p, count(*) FROM c2 GROUP BY ALL ORDER BY ALL').fetchall():
        k = (insee, t, y, p)
        flat = lambda h: [x for pair in h for x in pair]
        mois = [0] * 12
        for m, c in hm[k]: mois[m - 1] = c
        cells.append([ci[insee], types.index(t), YEARS.index(y), p, n, mois, flat(hp[k]), flat(hv[k]), flat(hs[k])])
    out = {'communes': [[c, nom[c]] for c in codes] + [['_', 'Autres communes (petits effectifs)']],
           'types': types, 'annees': YEARS, 'pieces': PIECES, 'bins': B, 'min_n': MIN_N, 'cells': cells}
    (WEB / 'cube.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    pooled = sum(c[4] for c in cells if c[0] == len(codes))
    print('cube', len(cells), 'cellules ;', pooled, 'ventes regroupées dans « Autres communes »')


if __name__ == '__main__':
    download()
    db = duckdb.connect(str(ROOT / 'data' / 'etude.duckdb'))
    bronze(db)
    silver(db)
    gold(db)
    cube(db)
