"""Musique et générations : deux jeux de données croisés.

1. Sondage « Music & Mental Health » (736 répondants, 2022, Kaggle, domaine public CC0) :
   âge, genre préféré, fréquence d'écoute de 16 genres, heures par jour, service de streaming, bien-être déclaré.
2. Catalogue Spotify (TidyTuesday 2020-01-21, 28 000 titres uniques) :
   année de sortie, genre de la playlist et caractéristiques audio (énergie, positivité, dansabilité…).

  bronze : les deux CSV tels quels (non versionnés)
  silver : réponses nettoyées (âge valide, tranches, fréquences ordinales) ; titres dédoublonnés avec décennie
  gold   : modèle en étoile en Parquet (Power BI) + agrégats JSON pour la page web

Usage : python pipeline/build.py   (depuis le dossier du projet)
"""
import json
import urllib.request
from pathlib import Path

import duckdb
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
BRONZE, GOLD, WEB = ROOT / 'data' / 'bronze', ROOT / 'gold', ROOT / 'web' / 'data'
SOURCES = {
    'mxmh.csv': 'https://raw.githubusercontent.com/shreyas-saksena/mxmh_ml/main/data/mxmh_survey_results.csv',
    'spotify.csv': 'https://raw.githubusercontent.com/rfordatascience/tidytuesday/master/data/2020/2020-01-21/spotify_songs.csv',
}
GENRES = ['Classical', 'Country', 'EDM', 'Folk', 'Gospel', 'Hip hop', 'Jazz', 'K pop', 'Latin', 'Lofi', 'Metal', 'Pop', 'R&B', 'Rap', 'Rock', 'Video game music']
GENRES_FR = ['Classique', 'Country', 'Électro (EDM)', 'Folk', 'Gospel', 'Hip-hop', 'Jazz', 'K-pop', 'Latino', 'Lo-fi', 'Métal', 'Pop', 'R&B', 'Rap', 'Rock', 'Musique de jeux vidéo']
GENRES_EN = ['Classical', 'Country', 'EDM', 'Folk', 'Gospel', 'Hip hop', 'Jazz', 'K-pop', 'Latin', 'Lo-fi', 'Metal', 'Pop', 'R&B', 'Rap', 'Rock', 'Video game music']
BANDS = [(10, 17, '10-17'), (18, 24, '18-24'), (25, 34, '25-34'), (35, 49, '35-49'), (50, 99, '50+')]
FREQ = {'Never': 0, 'Rarely': 1, 'Sometimes': 2, 'Very frequently': 3}
FEATURES = ['danceability', 'energy', 'valence', 'acousticness', 'speechiness', 'instrumentalness']


def download():
    BRONZE.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        if not (BRONZE / name).exists():
            print('télécharge', name)
            urllib.request.urlretrieve(url, BRONZE / name)


def band_of(age):
    for i, (a, b, _) in enumerate(BANDS):
        if a <= age <= b:
            return i
    return None


def survey():
    raw = pd.read_csv(BRONZE / 'mxmh.csv')
    d = raw.dropna(subset=['Age', 'Fav genre']).copy()
    d = d[(d.Age >= 10) & (d.Age <= 99)]
    d['id'] = range(1, len(d) + 1)
    d['age'] = d.Age.astype(int)
    d['tranche'] = d.age.map(band_of)
    d['genre_prefere'] = d['Fav genre'].map(GENRES.index)
    for g in GENRES:
        d[g] = d[f'Frequency [{g}]'].map(FREQ)
    d['hours'] = d['Hours per day'].clip(upper=16)
    d['exploratory'] = d['Exploratory'] == 'Yes'
    d['instrumentiste'] = d['Instrumentalist'] == 'Yes'
    d['n_genres'] = (d[GENRES] >= 2).sum(axis=1)           # genres écoutés au moins « parfois »
    d['service'] = d['Primary streaming service'].fillna('Other streaming service')
    print('sondage :', len(raw), 'réponses,', len(d), 'gardées')
    return d


def catalogue():
    s = pd.read_csv(BRONZE / 'spotify.csv')
    s = s.drop_duplicates('track_id').copy()                  # un même titre apparaît dans plusieurs playlists
    s['annee'] = pd.to_numeric(s.track_album_release_date.str[:4], errors='coerce')
    s = s[(s.annee >= 1960) & (s.annee <= 2019)]
    s['decennie'] = (s.annee // 10 * 10).astype(int)
    s['duree_min'] = s.duration_ms / 60000
    print('catalogue :', len(s), 'titres uniques (1960-2019)')
    return s


def spearman(x, y):
    return float(pd.Series(x).rank().corr(pd.Series(y).rank()))


def cramers_v(table):
    t = np.asarray(table, dtype=float)
    exp = t.sum(1, keepdims=True) * t.sum(0, keepdims=True) / t.sum()
    chi2 = ((t - exp) ** 2 / np.where(exp == 0, 1, exp)).sum()
    return float(np.sqrt(chi2 / t.sum() / (min(t.shape) - 1))), float(chi2)


def build():
    d, s = survey(), catalogue()
    GOLD.mkdir(parents=True, exist_ok=True)
    WEB.mkdir(parents=True, exist_ok=True)
    out = {'genres': {'fr': GENRES_FR, 'en': GENRES_EN}, 'bands': [b[2] for b in BANDS], 'features': FEATURES}

    # --- Sondage, par tranche d'âge
    out['n'] = len(d)
    rows = []
    for i, (_, _, lab) in enumerate(BANDS):
        g = d[d.tranche == i]
        rows.append({
            'band': lab, 'n': len(g),
            'hours': round(float(g.hours.median()), 1),
            'exploratory': round(float(g.exploratory.mean()), 3),
            'n_genres': round(float(g.n_genres.mean()), 1),
            'fav': [int((g.genre_prefere == k).sum()) for k in range(len(GENRES))],
            # part des répondants qui écoutent chaque genre au moins « parfois »
            'listen': [round(float((g[x] >= 2).mean()), 3) for x in GENRES],
            'often': [round(float((g[x] == 3).mean()), 3) for x in GENRES],
            'service': g.service.value_counts().to_dict(),
            'effects': g['Music effects'].value_counts().to_dict(),
        })
    out['by_band'] = rows
    # Quels genres « vieillissent » ? Corrélation de Spearman âge / fréquence d'écoute
    out['age_corr'] = [round(spearman(d.age, d[g]), 3) for g in GENRES]
    v, chi2 = cramers_v([[int(((d.tranche == i) & (d.genre_prefere == k)).sum()) for k in range(len(GENRES))] for i in range(len(BANDS))])
    out['cramers_v'] = round(v, 3)
    out['age_hours'] = round(spearman(d.age, d.hours), 3)
    out['age_ngenres'] = round(spearman(d.age, d.n_genres), 3)
    # Bien-être déclaré (0-10) selon le genre préféré (au moins 20 répondants)
    wb = []
    for k, gname in enumerate(GENRES):
        g = d[d.genre_prefere == k]
        if len(g) >= 20:
            wb.append({'genre': k, 'n': len(g), 'anxiety': round(float(g.Anxiety.mean()), 2), 'depression': round(float(g.Depression.mean()), 2),
                       'improve': round(float((g['Music effects'] == 'Improve').mean()), 3)})
    out['wellbeing'] = wb
    out['wellbeing_all'] = {'anxiety': round(float(d.Anxiety.mean()), 2), 'depression': round(float(d.Depression.mean()), 2),
                            'improve': round(float((d['Music effects'] == 'Improve').mean()), 3)}
    out['hours_corr_anx'] = round(spearman(d.hours, d.Anxiety), 3)

    # --- Catalogue Spotify, par décennie de sortie
    dec = []
    for y, g in s.groupby('decennie'):
        top = g.sort_values('track_popularity', ascending=False).head(3)
        dec.append({
            'decade': int(y), 'n': len(g),
            **{f: round(float(g[f].mean()), 3) for f in FEATURES},
            'tempo': round(float(g.tempo.mean()), 1), 'duration': round(float(g.duree_min.mean()), 2), 'loudness': round(float(g.loudness.mean()), 1),
            'genre_mix': g.playlist_genre.value_counts(normalize=True).round(3).to_dict(),
            'top': [{'title': r.track_name, 'artist': r.track_artist, 'year': int(r.annee)} for r in top.itertuples()],
        })
    out['decades'] = dec
    out['spotify_n'] = len(s)
    (WEB / 'musique.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))

    # --- Explorateur interactif : une ligne compacte par répondant (sondage anonyme, domaine public CC0)
    #     et un cube décennie × genre de playlist pour le catalogue. Les filtres croisés tournent dans le navigateur.
    SERVICES = ['Spotify', 'YouTube Music', 'Apple Music', 'Pandora', 'Other streaming service', 'I do not use a streaming service.']
    EFFECTS = ['Improve', 'No effect', 'Worsen']
    PL = sorted(s.playlist_genre.unique())
    freq = d[GENRES].fillna(0).astype(int).astype(str).agg(''.join, axis=1)
    reps_web = [[int(t), int(fg), float(h), int(ex), SERVICES.index(sv) if sv in SERVICES else 4, EFFECTS.index(ef) if ef in EFFECTS else 3, fq]
                for t, fg, h, ex, sv, ef, fq in zip(d.tranche, d.genre_prefere, d.hours, d.exploratory, d.service, d['Music effects'], freq)]
    cube = []
    for (dc, pg), g in s.groupby(['decennie', 'playlist_genre']):
        cube.append([int(dc), PL.index(pg), len(g), *[round(float(g[f].sum()), 2) for f in FEATURES], round(float(g.duree_min.sum()), 1), round(float(g.tempo.sum()), 0)])
    (WEB / 'explore.json').write_text(json.dumps({'reps': reps_web, 'services': SERVICES, 'effects': EFFECTS, 'playlists': PL, 'cube': cube}, separators=(',', ':')))
    print('explorateur :', len(reps_web), 'répondants,', len(cube), 'cellules du catalogue')

    # --- Modèle en étoile pour Power BI
    db = duckdb.connect()
    reps = d[['id', 'age', 'tranche', 'genre_prefere', 'hours', 'exploratory', 'instrumentiste', 'n_genres', 'service', 'Anxiety', 'Depression', 'Insomnia', 'OCD', 'Music effects']].rename(
        columns={'Anxiety': 'anxiete', 'Depression': 'depression', 'Insomnia': 'insomnie', 'OCD': 'toc', 'Music effects': 'effet_musique'})
    ecoute = d.melt(id_vars=['id'], value_vars=GENRES, var_name='genre', value_name='frequence')
    ecoute['genre'] = ecoute.genre.map(GENRES.index)
    titres = s[['track_id', 'track_name', 'track_artist', 'track_popularity', 'annee', 'decennie', 'playlist_genre', 'tempo', 'duree_min', 'loudness'] + FEATURES]
    tables = {
        'fact_reponses': reps, 'fact_ecoute': ecoute, 'fact_titres': titres,
        'dim_genre': pd.DataFrame({'id': range(len(GENRES)), 'genre_fr': GENRES_FR, 'genre_en': GENRES_EN}),
        'dim_tranche': pd.DataFrame({'id': range(len(BANDS)), 'tranche': [b[2] for b in BANDS]}),
        'dim_frequence': pd.DataFrame({'id': [0, 1, 2, 3], 'frequence': ['Jamais', 'Rarement', 'Parfois', 'Très souvent']}),
    }
    for name, df in tables.items():
        db.register('t', df)
        db.execute(f"COPY t TO '{GOLD}/{name}.parquet' (FORMAT parquet, COMPRESSION zstd)")
        db.unregister('t')
    print('gold :', {k: len(v) for k, v in tables.items()})
    print("V de Cramér (tranche d'âge × genre préféré) :", out['cramers_v'])


if __name__ == '__main__':
    download()
    build()
