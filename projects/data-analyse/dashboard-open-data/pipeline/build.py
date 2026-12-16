"""Accidents de la route en France (2021-2025) : du fichier brut au tableau de bord.

Un petit « data lake » en trois couches, tout en SQL avec DuckDB :
  bronze  : les 20 fichiers CSV publiés sur data.gouv.fr, téléchargés tels quels (non versionnés)
  silver  : une table propre par thème (accidents, lieux, véhicules, usagers), types corrigés, 5 années réunies
  gold    : un modèle en étoile prêt pour la BI (Power BI, ou le tableau de bord web)
Puis l'export « web » : des fichiers binaires en colonnes, légers, lus directement par le navigateur.

Usage : python pipeline/build.py   (depuis le dossier du projet)
Source : ONISR / Ministère de l'Intérieur, data.gouv.fr, Licence Ouverte 2.0.
"""
import json
import re
import struct
import urllib.request
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1]
BRONZE = ROOT / 'data' / 'bronze'
SILVER = ROOT / 'data' / 'silver'
GOLD = ROOT / 'gold'
WEB = ROOT / 'web' / 'data'
YEARS = range(2021, 2026)
DATASET = 'https://www.data.gouv.fr/api/1/datasets/bases-de-donnees-annuelles-des-accidents-corporels-de-la-circulation-routiere-annees-de-2005-a-2025/'
GEO = 'https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/departements-version-simplifiee.geojson'


# ---------------------------------------------------------------- bronze
def download():
    """Télécharge les fichiers annuels (4 tables x 5 ans) depuis l'API de data.gouv.fr."""
    BRONZE.mkdir(parents=True, exist_ok=True)
    meta = json.load(urllib.request.urlopen(DATASET))
    pattern = re.compile(r'(caract|carcteristiques|lieux|vehicules|usagers)-(\d{4})\.csv$')
    for res in meta['resources']:
        m = pattern.search(res['url'])
        if not m or int(m.group(2)) not in YEARS:
            continue
        table = {'caract': 'caract', 'carcteristiques': 'caract'}.get(m.group(1), m.group(1))
        dest = BRONZE / f'{table}-{m.group(2)}.csv'
        if not dest.exists():
            print('télécharge', dest.name)
            urllib.request.urlretrieve(res['url'], dest)
    geo = BRONZE / 'departements.geojson'
    if not geo.exists():
        urllib.request.urlretrieve(GEO, geo)


# ---------------------------------------------------------------- silver
def silver(db):
    SILVER.mkdir(parents=True, exist_ok=True)

    def read(table):
        # Tout en texte : les fichiers changent de format d'une année à l'autre (identifiant renommé en 2022, espaces, virgules décimales)
        return f"""read_csv('{BRONZE}/{table}-*.csv', delim=';', header=true, all_varchar=true, union_by_name=true, quote='"')"""

    # Le numéro d'accident s'appelle « Accident_Id » en 2022 et « Num_Acc » ailleurs.
    db.execute(f"""
        CREATE OR REPLACE TABLE accidents AS
        SELECT CAST(COALESCE(Num_Acc, Accident_Id) AS BIGINT) AS num_acc,
               CAST(an AS INT) AS annee, CAST(mois AS INT) AS mois, CAST(jour AS INT) AS jour,
               make_date(CAST(an AS INT), CAST(mois AS INT), CAST(jour AS INT)) AS date,
               CAST(split_part(hrmn, ':', 1) AS INT) AS heure,
               CAST(lum AS INT) AS lum, CAST(atm AS INT) AS atm, CAST(agg AS INT) AS agg, CAST(col AS INT) AS col,
               upper(trim(dep)) AS dep, com,
               TRY_CAST(replace(lat, ',', '.') AS DOUBLE) AS lat, TRY_CAST(replace(long, ',', '.') AS DOUBLE) AS lon
        FROM {read('caract')}""")
    # Lieux : une ligne par accident (on garde la première en cas de doublon).
    db.execute(f"""
        CREATE OR REPLACE TABLE lieux AS
        SELECT CAST(Num_Acc AS BIGINT) AS num_acc, TRY_CAST(trim(catr) AS INT) AS catr,
               TRY_CAST(trim(vma) AS INT) AS vma, TRY_CAST(trim(surf) AS INT) AS surf
        FROM {read('lieux')}
        QUALIFY row_number() OVER (PARTITION BY Num_Acc) = 1""")
    db.execute(f"""
        CREATE OR REPLACE TABLE vehicules AS
        SELECT CAST(Num_Acc AS BIGINT) AS num_acc, replace(id_vehicule, ' ', '') AS id_vehicule,
               TRY_CAST(trim(catv) AS INT) AS catv
        FROM {read('vehicules')}""")
    db.execute(f"""
        CREATE OR REPLACE TABLE usagers AS
        SELECT CAST(u.Num_Acc AS BIGINT) AS num_acc, replace(u.id_vehicule, ' ', '') AS id_vehicule,
               TRY_CAST(trim(u.catu) AS INT) AS catu, TRY_CAST(trim(u.grav) AS INT) AS grav,
               TRY_CAST(trim(u.sexe) AS INT) AS sexe, TRY_CAST(trim(u.an_nais) AS INT) AS an_nais
        FROM {read('usagers')} u""")
    for t in ['accidents', 'lieux', 'vehicules', 'usagers']:
        db.execute(f"COPY {t} TO '{SILVER}/{t}.parquet' (FORMAT parquet)")
        print('silver', t, db.execute(f'SELECT count(*) FROM {t}').fetchone()[0], 'lignes')


# ---------------------------------------------------------------- gold (modèle en étoile)
MODES = ['Piéton', 'Vélo', 'Trottinette, EDP', 'Deux-roues motorisé', 'Voiture', 'Utilitaire', 'Poids lourd', 'Bus, car, tram', 'Autre']
AGES = ['0-17', '18-24', '25-34', '35-44', '45-54', '55-64', '65-74', '75+']
GRAV = ['Tué', 'Blessé hospitalisé', 'Blessé léger']
LUM = ['Jour', 'Aube ou crépuscule', 'Nuit éclairée', 'Nuit sans éclairage']
ATM = ['Normale', 'Pluie', 'Temps couvert', 'Neige, brouillard, vent']
ROUTE = ['Autoroute', 'Nationale', 'Départementale', 'Communale', 'Autre']
DOM = {'971': 'Guadeloupe', '972': 'Martinique', '973': 'Guyane', '974': 'La Réunion', '976': 'Mayotte',
       '975': 'Saint-Pierre-et-Miquelon', '977': 'Saint-Barthélemy', '978': 'Saint-Martin', '986': 'Wallis-et-Futuna', '987': 'Polynésie française', '988': 'Nouvelle-Calédonie'}


def gold(db):
    GOLD.mkdir(parents=True, exist_ok=True)
    # Les codes officiels regroupés en catégories lisibles (indices = position dans les listes ci-dessus)
    db.execute("""
        CREATE OR REPLACE MACRO mode_of(catu, catv) AS CASE
            WHEN catu = 3 THEN 0
            WHEN catv IN (1, 80) THEN 1
            WHEN catv IN (50, 60) THEN 2
            WHEN catv IN (2, 30, 31, 32, 33, 34, 41, 42, 43) THEN 3
            WHEN catv = 7 THEN 4
            WHEN catv = 10 THEN 5
            WHEN catv IN (13, 14, 15, 16, 17) THEN 6
            WHEN catv IN (37, 38, 39, 40) THEN 7
            ELSE 8 END;
        CREATE OR REPLACE MACRO age_band(age) AS CASE
            WHEN age IS NULL OR age < 0 OR age > 110 THEN NULL
            WHEN age < 18 THEN 0 WHEN age < 25 THEN 1 WHEN age < 35 THEN 2 WHEN age < 45 THEN 3
            WHEN age < 55 THEN 4 WHEN age < 65 THEN 5 WHEN age < 75 THEN 6 ELSE 7 END;
    """)
    # Fait « accident » : une ligne par accident corporel
    db.execute("""
        CREATE OR REPLACE TABLE fact_accidents AS
        SELECT a.num_acc, a.date, a.heure, a.dep,
               CASE a.lum WHEN 1 THEN 0 WHEN 2 THEN 1 WHEN 5 THEN 2 WHEN 3 THEN 3 WHEN 4 THEN 3 END AS lum,
               CASE WHEN a.atm IN (2, 3) THEN 1 WHEN a.atm = 8 THEN 2 WHEN a.atm IN (4, 5, 6, 7) THEN 3 ELSE 0 END AS atm,
               a.agg = 2 AS en_agglo,
               CASE l.catr WHEN 1 THEN 0 WHEN 2 THEN 1 WHEN 3 THEN 2 WHEN 4 THEN 3 ELSE 4 END AS route,
               l.vma
        FROM accidents a LEFT JOIN lieux l USING (num_acc)
        WHERE a.heure BETWEEN 0 AND 23""")
    # Fait « victime » : une ligne par personne tuée ou blessée (les indemnes sont écartés)
    db.execute("""
        CREATE OR REPLACE TABLE fact_victimes AS
        SELECT u.num_acc,
               mode_of(u.catu, v.catv) AS mode,
               CASE u.grav WHEN 2 THEN 0 WHEN 3 THEN 1 WHEN 4 THEN 2 END AS grav,
               age_band(year(f.date) - u.an_nais) AS age,
               CASE u.sexe WHEN 1 THEN 'H' WHEN 2 THEN 'F' END AS sexe,
               u.catu
        FROM usagers u
        JOIN fact_accidents f USING (num_acc)
        LEFT JOIN vehicules v ON v.num_acc = u.num_acc AND v.id_vehicule = u.id_vehicule
        WHERE u.grav IN (2, 3, 4)""")
    # Dimensions
    geo = json.load(open(BRONZE / 'departements.geojson'))
    names = {f['properties']['code']: f['properties']['nom'] for f in geo['features']} | DOM
    deps = [r[0] for r in db.execute('SELECT DISTINCT dep FROM fact_accidents ORDER BY dep').fetchall()]
    db.execute('CREATE OR REPLACE TABLE dim_departement (dep VARCHAR, nom VARCHAR, outre_mer BOOLEAN)')
    db.executemany('INSERT INTO dim_departement VALUES (?, ?, ?)', [(d, names.get(d, d), len(d) == 3) for d in deps])
    db.execute("""
        CREATE OR REPLACE TABLE dim_date AS
        SELECT d::DATE AS date, year(d) AS annee, month(d) AS mois, strftime(d, '%Y-%m') AS annee_mois,
               isodow(d) AS jour_semaine, isodow(d) >= 6 AS week_end
        FROM range(DATE '2021-01-01', DATE '2026-01-01', INTERVAL 1 DAY) t(d)""")
    for name, values in [('dim_mode', MODES), ('dim_age', AGES), ('dim_gravite', GRAV), ('dim_lumiere', LUM), ('dim_meteo', ATM), ('dim_route', ROUTE)]:
        db.execute(f'CREATE OR REPLACE TABLE {name} (id INT, libelle VARCHAR)')
        db.executemany(f'INSERT INTO {name} VALUES (?, ?)', list(enumerate(values)))
    for t in ['fact_accidents', 'fact_victimes', 'dim_departement', 'dim_date', 'dim_mode', 'dim_age', 'dim_gravite', 'dim_lumiere', 'dim_meteo', 'dim_route']:
        db.execute(f"COPY {t} TO '{GOLD}/{t}.parquet' (FORMAT parquet, COMPRESSION zstd)")
    print('gold', db.execute('SELECT count(*) FROM fact_accidents').fetchone()[0], 'accidents,',
          db.execute('SELECT count(*) FROM fact_victimes').fetchone()[0], 'victimes')
    return deps, names


# ---------------------------------------------------------------- export web
def web(db, deps, names):
    """Deux fichiers binaires « en colonnes », triés par accident.
    accidents.bin : 5 octets par accident (année+mois, jour de la semaine+heure, département, conditions, nb de victimes)
    victimes.bin  : 2 octets par victime (mode+gravité, tranche d'âge+sexe), dans l'ordre des accidents."""
    WEB.mkdir(parents=True, exist_ok=True)
    dep_idx = {d: i for i, d in enumerate(deps)}
    acc = db.execute("""
        SELECT f.num_acc, year(f.date) - 2021, month(f.date) - 1, isodow(f.date) - 1, f.heure, f.dep,
               COALESCE(f.lum, 0), f.atm, f.en_agglo::INT, f.route, count(v.num_acc)
        FROM fact_accidents f LEFT JOIN fact_victimes v USING (num_acc)
        GROUP BY ALL ORDER BY f.num_acc""").fetchall()
    vic = db.execute("""
        SELECT mode, grav, COALESCE(age, 15), CASE sexe WHEN 'H' THEN 1 WHEN 'F' THEN 2 ELSE 0 END
        FROM fact_victimes ORDER BY num_acc""").fetchall()
    a = bytearray()
    for _, y, m, dow, h, dep, lum, atm, agg, route, n in acc:
        a += struct.pack('BBBBB', y << 4 | m, dow << 5 | h, dep_idx[dep], lum | atm << 2 | agg << 4 | route << 5, min(n, 255))
    v = bytearray()
    for mode, grav, age, sexe in vic:
        v += struct.pack('BB', mode << 4 | grav, age << 4 | sexe)
    (WEB / 'accidents.bin').write_bytes(a)
    (WEB / 'victimes.bin').write_bytes(v)
    meta = {
        'source': 'ONISR, Ministère de l’Intérieur — data.gouv.fr (Licence Ouverte 2.0)',
        'years': list(YEARS), 'deps': [[d, names.get(d, d)] for d in deps],
        'modes': MODES, 'ages': AGES, 'grav': GRAV, 'lum': LUM, 'atm': ATM, 'route': ROUTE,
        'accidents': len(acc), 'victimes': len(vic),
    }
    (WEB / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False))
    # Carte : départements de métropole projetés en SVG (coordonnées arrondies, ~150 Ko)
    geo = json.load(open(BRONZE / 'departements.geojson'))
    import math
    k = math.cos(math.radians(46.5))
    def pt(lon, lat):
        return f'{(lon + 5.5) * k * 100:.1f},{(51.2 - lat) * 100:.1f}'
    paths = {}
    for f in geo['features']:
        g = f['geometry']
        polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        d = ''
        for poly in polys:
            for ring in poly:
                step = 2 if len(ring) > 60 else 1
                pts = ring[::step]
                d += 'M' + 'L'.join(pt(*p) for p in pts) + 'Z'
        paths[f['properties']['code']] = d
    (WEB / 'carte.json').write_text(json.dumps(paths, separators=(',', ':')))
    print('web', len(a) // 1024, 'Ko +', len(v) // 1024, 'Ko')


if __name__ == '__main__':
    download()
    db = duckdb.connect()
    silver(db)
    deps, names = gold(db)
    web(db, deps, names)
