"""Génère puis exécute le notebook de l'étude (etude.ipynb), pour qu'il s'affiche avec ses résultats sur GitHub.
Usage : python pipeline/notebook.py   (après pipeline/build.py)"""
from pathlib import Path

import nbformat as nbf
from nbconvert.preprocessors import ExecutePreprocessor

ROOT = Path(__file__).resolve().parents[1]
md, code = nbf.v4.new_markdown_cell, nbf.v4.new_code_cell

cells = [
    md("""# Acheter dans la métropole lilloise : étude exploratoire des ventes 2022-2025

**Question** : que disent 4 ans de ventes immobilières réelles sur le marché de la Métropole Européenne de Lille (MEL) ?
Combien coûte un m², où, pour quel type de bien, et comment le marché a-t-il réagi à la hausse des taux d'intérêt ?

**Données** : *Demandes de valeurs foncières* (DVF, DGFiP, data.gouv.fr) — toutes les ventes immobilières de France
(hors Alsace-Moselle et Mayotte, non couverts par DVF). Le pipeline `pipeline/build.py` a construit un petit lac de données :

| Couche | Contenu |
|---|---|
| bronze | les 4 archives annuelles converties en Parquet, sans aucune modification (~15,8 millions de lignes) |
| silver | les ventes de logements, regroupées par mutation, typées et filtrées |
| gold | uniquement des agrégats (≥ 10 ventes), publiés sur le site |

> Aucune vente individuelle ni adresse n'est publiée (conditions d'utilisation de DVF)."""),
    code("""import duckdb, pandas as pd, matplotlib.pyplot as plt, json
plt.rcParams.update({'figure.figsize': (10, 4), 'axes.spines.top': False, 'axes.spines.right': False,
                     'axes.grid': True, 'grid.color': '#e2e2dd', 'font.size': 11})
ORANGE, BLEU, VERT = '#ff7a1a', '#2f7fd0', '#1f9d55'
db = duckdb.connect('../data/etude.duckdb', read_only=True)
B = "'../data/bronze/dvf_*.parquet'"
mel = pd.DataFrame(json.load(open('../ref/mel_communes.json'))['communes'])
print(len(mel), 'communes dans la MEL,', f"{mel.population.sum():,}".replace(',', ' '), 'habitants')"""),
    md("## 1. Le lac de données : ce qui a été ingéré"),
    code("""db.sql(f'''SELECT annee_fichier AS annee, count(*) AS lignes, count(DISTINCT "Code commune" || "Code departement") AS communes,
           count(*) FILTER (WHERE "Nature mutation" = 'Vente') AS lignes_vente
           FROM {B} GROUP BY 1 ORDER BY 1''').df()"""),
    md("""## 2. Qualité des données : de la ligne brute à la vente analysable

Une vente (« mutation ») s'étale sur plusieurs lignes : une par parcelle, par local, par dépendance, avec **la même valeur foncière répétée**.
Additionner les lignes compterait donc certaines ventes plusieurs fois. On suit l'entonnoir de nettoyage pour la MEL :"""),
    code("""codes = "', '".join(mel.code)
etapes = db.sql(f'''
WITH l AS (SELECT * FROM {B} WHERE "Code departement" || lpad("Code commune", 3, '0') IN ('{codes}'))
SELECT 'Lignes brutes MEL' AS etape, count(*) AS n FROM l
UNION ALL SELECT 'Lignes de type « Vente »', count(*) FROM l WHERE "Nature mutation" = 'Vente'
UNION ALL SELECT 'Lignes en double exact', count(*) - count(DISTINCT l) FROM l
''').df()
m = db.sql("SELECT count(*) AS n, count(*) FILTER (WHERE n_logements = 1 AND n_commerces = 0) AS un_logement FROM mutations WHERE insee IN (SELECT code FROM mel)").df()
v = db.sql("SELECT count(*) AS n FROM ventes WHERE mel").df()
etapes = pd.concat([etapes, pd.DataFrame({'etape': ['Mutations (ventes) distinctes', 'Ventes d’un seul logement', 'Après filtres de surface et de prix'],
                                           'n': [m.n[0], m.un_logement[0], v.n[0]]})])
etapes"""),
    code("""# Valeurs manquantes et aberrantes dans les ventes d'un logement (MEL)
db.sql('''SELECT type_bien, count(*) AS ventes,
          count(*) FILTER (WHERE surface IS NULL OR surface = 0) AS sans_surface,
          count(*) FILTER (WHERE valeur / NULLIF(surface, 0) < 500) AS prix_m2_trop_bas,
          count(*) FILTER (WHERE valeur / NULLIF(surface, 0) > 12000) AS prix_m2_trop_haut
          FROM mutations WHERE n_logements = 1 AND n_commerces = 0 AND insee IN (SELECT code FROM mel) GROUP BY 1''').df()"""),
    md("""Les ventes à moins de 500 €/m² sont souvent des cessions familiales, des ventes avec travaux lourds ou des erreurs de saisie ;
au-delà de 12 000 €/m², des ventes groupées mal découpées. On les écarte : c'est **moins de 1 % des ventes**, sans effet notable sur les médianes."""),
    md("## 3. Distributions : à quoi ressemble une vente typique ?"),
    code("""v = db.sql("SELECT * FROM ventes WHERE mel").df()
fig, ax = plt.subplots(1, 2, figsize=(12, 4))
for t, c in [('Appartement', ORANGE), ('Maison', BLEU)]:
    s = v[v.type_bien == t]
    ax[0].hist(s.prix_m2, bins=range(500, 8000, 200), alpha=.75, color=c, label=t)
    ax[1].hist(s.surface.clip(upper=250), bins=range(0, 260, 10), alpha=.75, color=c, label=t)
ax[0].set_title('Prix au m² (€)'); ax[1].set_title('Surface habitable (m²)')
ax[0].legend(); plt.tight_layout(); plt.show()
v.groupby('type_bien')[['prix_m2', 'surface', 'valeur', 'pieces']].describe(percentiles=[.25, .5, .75]).T.round(0)"""),
    md("""Deux marchés très différents : les **appartements** sont petits (55 m² en médiane) et chers au m², les **maisons** font 88 m² en médiane
et coûtent moins cher au m². La distribution des prix au m² est asymétrique (longue traîne à droite) : on raisonne en **médiane**."""),
    md("## 4. Le prix au m² baisse quand la surface augmente"),
    code("""bins = pd.cut(v.surface, [0, 25, 40, 60, 80, 100, 130, 170, 400])
p = v.groupby(['type_bien', bins], observed=True).prix_m2.median().unstack(0)
p.plot(marker='o', color=[ORANGE, BLEU], title='Prix médian au m² selon la surface (MEL, 2022-2025)')
plt.ylabel('€ / m²'); plt.xlabel('Surface (m²)'); plt.show()
print('Corrélation de Spearman surface / prix au m² :', v[['surface', 'prix_m2']].corr('spearman').iloc[0, 1].round(2))"""),
    md("Jusqu'à 80-100 m², un petit logement se paie plus cher au m² qu'un grand (au-delà, les grands logements, plus rares, remontent un peu) : comparer des prix au m² sans regarder la surface fausse les comparaisons entre communes."),
    md("## 5. La hausse des taux : moins de ventes, des prix qui résistent"),
    code("""a = pd.DataFrame(db.sql("SELECT annee, type_bien, mel, count(*) n, median(prix_m2) med FROM ventes GROUP BY ALL").df())
fig, ax = plt.subplots(1, 2, figsize=(12, 4))
for (t, z), g in a.groupby(['type_bien', 'mel']):
    g = g.sort_values('annee')
    base = g.n.iloc[0]
    ax[0].plot(g.annee, g.n / base * 100, marker='o', ls='-' if z else '--', color=ORANGE if t == 'Appartement' else BLEU, label=f"{t} · {'MEL' if z else 'France'}")
    ax[1].plot(g.annee, g.med, marker='o', ls='-' if z else '--', color=ORANGE if t == 'Appartement' else BLEU)
ax[0].set_title('Nombre de ventes (base 100 en 2022)'); ax[1].set_title('Prix médian au m² (€)')
ax[0].legend(fontsize=9); [x.set_xticks([2022, 2023, 2024, 2025]) for x in ax]; plt.tight_layout(); plt.show()
a.pivot_table(index='annee', columns=['type_bien', 'mel'], values=['n', 'med']).round(0)"""),
    md("""Entre 2022 et 2024, les ventes de logements chutent de **près d'un tiers** dans la MEL (−32 % pour les appartements, −29 % pour les maisons), alors que le prix médian au m² ne recule que d'**environ 5 %** :
le marché s'ajuste par les **volumes** bien plus que par les prix. 2025 marque une reprise des ventes."""),
    md("## 6. Lille et sa métropole : des écarts de presque 1 à 3"),
    code("""c = db.sql('''SELECT mel.nom, type_bien, count(*) n, median(prix_m2) med FROM ventes v JOIN mel ON mel.code = v.insee
               GROUP BY ALL HAVING count(*) >= 50 ORDER BY med''').df()
fig, ax = plt.subplots(1, 2, figsize=(13, 6))
for i, t in enumerate(['Appartement', 'Maison']):
    s = c[c.type_bien == t].sort_values('med')
    s = pd.concat([s.head(8), s.tail(8)])
    ax[i].barh(s.nom, s.med, color=[ORANGE if n == 'Lille' else (BLEU if i else ORANGE) for n in s.nom], alpha=.85)
    ax[i].set_title(f'{t}s : prix médian au m² (≥ 50 ventes)')
plt.tight_layout(); plt.show()"""),
    md("## 7. Saisonnalité : un pic en juin-juillet, un creux en novembre"),
    code("""s = db.sql("SELECT mois, count(*) / count(DISTINCT annee) AS ventes_par_an FROM ventes WHERE mel GROUP BY 1 ORDER BY 1").df()
s.plot.bar(x='mois', y='ventes_par_an', color=ORANGE, legend=False, title='Ventes moyennes par mois (MEL)'); plt.show()"""),
    md("""## Conclusions

1. **Le volume a encaissé le choc des taux, pas le prix** : près d'un tiers de ventes en moins entre 2022 et 2024, des prix médians en recul d'environ 5 % seulement.
2. **Deux marchés** : appartements petits et chers au m² (Lille), maisons plus grandes et moins chères au m² (couronne).
3. **La géographie compte plus que tout** : le prix médian au m² d'une maison varie presque du simple au triple entre Roubaix et Marcq-en-Barœul.
4. **Attention aux comparaisons naïves** : le prix au m² dépend fortement de la surface ; une commune de petits logements paraît plus chère.

*Limites* : DVF ne décrit pas l'état du bien ni sa performance énergétique ; les prix incluent parfois des dépendances (garage, cave)."""),
]
nb = nbf.v4.new_notebook(cells=cells, metadata={'kernelspec': {'name': 'python3', 'display_name': 'Python 3', 'language': 'python'}})
ExecutePreprocessor(timeout=600, kernel_name='python3').preprocess(nb, {'metadata': {'path': str(ROOT / 'pipeline')}})
nbf.write(nb, ROOT / 'etude.ipynb')
print('notebook écrit :', ROOT / 'etude.ipynb')
