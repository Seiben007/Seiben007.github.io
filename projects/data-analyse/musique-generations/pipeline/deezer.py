"""Deezer : ce qu'écoutent la France et le monde aujourd'hui (API publique, gratuite, sans clé).

Photographie des playlists officielles « Top France » et « Top Monde » (Deezer Charts, 100 titres chacune) :
pour chaque titre, la fiche détaillée (date de sortie, durée, volume, paroles explicites) et le genre de son album.
Respecte la limite de l'API (50 requêtes / 5 s) avec une petite pause entre les appels.

Usage : python pipeline/deezer.py   (depuis le dossier du projet)
"""
import datetime as dt
import json
import time
import urllib.request
from pathlib import Path

import duckdb
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
GOLD, WEB = ROOT / 'gold', ROOT / 'web' / 'data'
API = 'https://api.deezer.com'
PLAYLISTS = {'france': 1109890291, 'monde': 3155776842}


def get(path):
    time.sleep(0.12)
    with urllib.request.urlopen(API + path, timeout=30) as r:
        d = json.load(r)
    if 'error' in d:
        raise RuntimeError(d['error'])
    return d


def snapshot():
    rows, albums = [], {}
    for name, pid in PLAYLISTS.items():
        pl = get(f'/playlist/{pid}')
        for pos, t in enumerate(pl['tracks']['data'], 1):
            tr = get(f"/track/{t['id']}")
            aid = tr['album']['id']
            if aid not in albums:
                try:   # certains albums n'ont pas de fiche publique
                    al = get(f'/album/{aid}')
                    albums[aid] = [g['name'] for g in al.get('genres', {}).get('data', [])]
                except RuntimeError:
                    albums[aid] = []
            rows.append({
                'top': name, 'position': pos, 'titre': tr['title'], 'artiste': tr['artist']['name'],
                'duree_s': tr['duration'], 'sortie': tr.get('release_date'), 'explicite': bool(tr.get('explicit_lyrics')),
                'gain_db': tr.get('gain'), 'bpm': tr.get('bpm') or None, 'genre': (albums[aid] or ['Autre'])[0],
            })
        print(name, len(pl['tracks']['data']), 'titres')
    return pd.DataFrame(rows)


def build():
    d = snapshot()
    today = dt.date.today()
    d['sortie'] = pd.to_datetime(d.sortie, errors='coerce')
    d['age_jours'] = (pd.Timestamp(today) - d.sortie).dt.days
    out = {'date': today.isoformat(), 'tops': {}}
    for name, g in d.groupby('top'):
        genres = g.genre.value_counts()
        out['tops'][name] = {
            'n': len(g),
            'duree_min': round(float(g.duree_s.mean() / 60), 2),
            'explicite': round(float(g.explicite.mean()), 3),
            'recent': round(float((g.age_jours <= 365).mean()), 3),        # sortis depuis moins d'un an
            'age_median_mois': round(float(g.age_jours.median() / 30.44), 1),
            'gain': round(float(g.gain_db.mean()), 1),
            'genres': [[k, int(v)] for k, v in genres.head(6).items()],
            'top5': g.sort_values('position').head(5)[['titre', 'artiste']].to_dict('records'),
            'annees': {str(int(k)): int(v) for k, v in g.sortie.dt.year.value_counts().sort_index().items() if pd.notna(k)},
        }
    (WEB / 'deezer.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    db = duckdb.connect()
    db.register('t', d.assign(sortie=d.sortie.dt.date))
    db.execute(f"COPY t TO '{GOLD}/fact_deezer_top.parquet' (FORMAT parquet, COMPRESSION zstd)")
    for k, v in out['tops'].items():
        print(k, {x: v[x] for x in ['duree_min', 'explicite', 'recent', 'age_median_mois', 'gain']}, v['genres'][:3])


if __name__ == '__main__':
    build()
