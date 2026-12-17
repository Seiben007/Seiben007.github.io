// Tableau de bord des accidents de la route : filtres croisés recalculés à chaque clic
// sur 276 000 accidents et 364 000 victimes, directement dans le navigateur.
import { initChrome, onLang, L, fmt, barsH, lines, heat, showTip, hideTip, el, onResize, pick, pills } from '../data-commun/kit.js';

const DICT = {
  fr: {
    title: 'Accidents de la route en France · Dashboard open data',
    back: 'Mes projets', theme: 'Changer de thème', filters: 'Filtres', loading: 'Chargement des données…',
    kicker: 'Dashboard open data · Sécurité routière',
    h1: '276 000 accidents de la route, <em>filtrables en direct.</em>',
    'tag.star': 'modèle en étoile',
    lead: 'Toutes les victimes des accidents corporels en France entre 2021 et 2025, issues des fichiers publics du ministère de l’Intérieur. Cliquez sur un département, un mode de déplacement ou une tranche d’âge : tout le tableau se recalcule instantanément, dans votre navigateur.',
    'src.a': '<strong>Ministère de l’Intérieur · ONISR</strong>Observatoire national interministériel de la sécurité routière, fichiers BAAC',
    'src.b': '<strong>data.gouv.fr</strong>Plateforme ouverte des données publiques, Licence Ouverte 2.0',
    hint: 'Cliquez sur n’importe quelle barre, case, point ou département pour filtrer tout le tableau. <kbd>Ctrl</kbd> + clic pour en sélectionner plusieurs.',
    remove: 'Retirer le filtre', 'agg.t': 'Lieu', agg: ['Hors agglomération', 'En agglomération'], 'sexe.t': 'Sexe de la victime', sexes: ['Non renseigné', 'Homme', 'Femme'],
    'heat.s2': 'Victimes selon le moment de l’accident. Cliquez sur un jour pour le prendre en entier.', 'month.s2': 'Cliquez sur un mois pour filtrer.',
    'f.year': 'Année', 'f.dep': 'Département', 'f.grav': 'Gravité', reset: 'Tout effacer', all: 'Toutes', france: 'France entière',
    'g.all': 'Toutes les victimes', 'g.0': 'Tués', 'g.1': 'Blessés hospitalisés', 'g.2': 'Blessés légers',
    'k.acc': 'accidents corporels', 'k.0': 'personnes tuées', 'k.1': 'blessés hospitalisés', 'k.2': 'blessés légers', 'k.rate': 'tués pour 100 accidents',
    vs: 'vs', 'map.t': 'Par département', 'map.s': 'Cliquez pour filtrer.', 'm.vic': 'Victimes', 'm.rate': 'Gravité', 'rate.s': 'tués pour 100 accidents',
    'month.t': 'Mois après mois', 'heat.t': 'Jour et heure', 'heat.s': 'Victimes selon le moment de l’accident.',
    'mode.t': 'Mode de déplacement de la victime', 'age.t': 'Âge de la victime', click: 'Cliquez sur une barre pour filtrer.',
    'lum.t': 'Luminosité', 'route.t': 'Type de route', 'atm.t': 'Météo',
    'ins.t': 'Ce que disent les données', 'how.t': 'Comment c’est construit', code: 'Voir le code et le kit Power BI',
    'how.1': '20 fichiers CSV bruts (4 tables × 5 ans) téléchargés via l’API de data.gouv.fr, gardés tels quels.',
    'how.2': 'DuckDB réunit les années, harmonise les colonnes qui changent de nom, corrige les types et écrit du Parquet.',
    'how.3': 'Un modèle en étoile : 2 tables de faits (accidents, victimes) et 8 dimensions, prêt pour Power BI.',
    'how.4': 'Export en colonnes binaires : 2 Mo pour 640 000 lignes, filtrées en quelques millisecondes dans le navigateur.',
    src: 'Source : ONISR, ministère de l’Intérieur, bases annuelles des accidents corporels de la circulation routière, data.gouv.fr (Licence Ouverte 2.0). Fond de carte : IGN Admin Express via france-geojson. Données 2025 publiées en 2026.',
    victims: 'victimes', of: 'sur', active: 'Filtres actifs :', none: 'Aucun filtre : la France entière, 2021-2025.', dom: 'Outre-mer :', few: 'gris : moins de 30 accidents',
    days: ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'], months: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
    modes: ['Piéton', 'Vélo', 'Trottinette, EDP', 'Deux-roues motorisé', 'Voiture', 'Utilitaire', 'Poids lourd', 'Bus, car, tram', 'Autre'],
    lum: ['Jour', 'Aube ou crépuscule', 'Nuit éclairée', 'Nuit sans éclairage'], atm: ['Normale', 'Pluie', 'Temps couvert', 'Neige, brouillard, vent'],
    route: ['Autoroute', 'Nationale', 'Départementale', 'Communale', 'Autre'], ages: ['0-17 ans', '18-24 ans', '25-34 ans', '35-44 ans', '45-54 ans', '55-64 ans', '65-74 ans', '75 ans et +'],
    'i.2rm': (p, t) => `des tués circulaient en <strong>deux-roues motorisé</strong> (${t} personnes sur 5 ans).`,
    'i.rural': (a, b) => `Hors agglomération, un accident fait <strong>${a} tués pour 100</strong>, contre ${b} en ville : moins d’accidents, mais bien plus graves.`,
    'i.night': (p) => `des tués l’ont été <strong>de nuit</strong>, alors que la nuit ne compte que ${p} des accidents : ils y sont plus graves.`,
    'i.old': (p) => `des piétons tués avaient <strong>65 ans ou plus</strong>.`,
    'i.hour': (d, h) => `Le créneau le plus chargé de la semaine : <strong>${d} vers ${h} h</strong>, à la sortie du travail.`,
  },
  en: {
    title: 'Road accidents in France · Open data dashboard',
    back: 'My projects', theme: 'Toggle theme', filters: 'Filters', loading: 'Loading data…',
    'src.a': '<strong>French Ministry of the Interior · ONISR</strong>National road safety observatory, BAAC files',
    'src.b': '<strong>data.gouv.fr</strong>French open government data platform, Open Licence 2.0',
    kicker: 'Open data dashboard · Road safety',
    h1: '276,000 road accidents, <em>filtered live.</em>',
    'tag.star': 'star schema',
    lead: 'Every casualty of injury road accidents in France from 2021 to 2025, from the Ministry of the Interior’s public files. Click a department, a travel mode or an age group: the whole dashboard is recomputed instantly, in your browser.',
    hint: 'Click any bar, cell, point or department to filter the whole dashboard. <kbd>Ctrl</kbd> + click to select several.',
    remove: 'Remove filter', 'agg.t': 'Area', agg: ['Outside built-up areas', 'Built-up area'], 'sexe.t': 'Casualty’s sex', sexes: ['Not specified', 'Male', 'Female'],
    'heat.s2': 'Casualties by time of the accident. Click a day to take all of it.', 'month.s2': 'Click a month to filter.',
    'f.year': 'Year', 'f.dep': 'Department', 'f.grav': 'Severity', reset: 'Clear all', all: 'All', france: 'All of France',
    'g.all': 'All casualties', 'g.0': 'Killed', 'g.1': 'Hospitalised', 'g.2': 'Slightly injured',
    'k.acc': 'injury accidents', 'k.0': 'people killed', 'k.1': 'hospitalised', 'k.2': 'slightly injured', 'k.rate': 'killed per 100 accidents',
    vs: 'vs', 'map.t': 'By department', 'map.s': 'Click to filter.', 'm.vic': 'Casualties', 'm.rate': 'Severity', 'rate.s': 'killed per 100 accidents',
    'month.t': 'Month by month', 'heat.t': 'Day and hour', 'heat.s': 'Casualties by time of the accident.',
    'mode.t': 'Casualty’s travel mode', 'age.t': 'Casualty’s age', click: 'Click a bar to filter.',
    'lum.t': 'Light', 'route.t': 'Road type', 'atm.t': 'Weather',
    'ins.t': 'What the data says', 'how.t': 'How it’s built', code: 'See the code and the Power BI kit',
    'how.1': '20 raw CSV files (4 tables × 5 years) fetched through the data.gouv.fr API, kept as is.',
    'how.2': 'DuckDB merges the years, aligns columns that get renamed, fixes types and writes Parquet.',
    'how.3': 'A star schema: 2 fact tables (accidents, casualties) and 8 dimensions, ready for Power BI.',
    'how.4': 'Exported as binary columns: 2 MB for 640,000 rows, filtered in a few milliseconds in the browser.',
    src: 'Source: ONISR, French Ministry of the Interior, annual injury road accident databases, data.gouv.fr (Open Licence 2.0). Base map: IGN Admin Express via france-geojson. 2025 data published in 2026.',
    victims: 'casualties', of: 'of', active: 'Active filters:', none: 'No filter: all of France, 2021-2025.', dom: 'Overseas:', few: 'grey: fewer than 30 accidents',
    days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    modes: ['Pedestrian', 'Bicycle', 'E-scooter, PLEV', 'Powered two-wheeler', 'Car', 'Van', 'Heavy goods vehicle', 'Bus, coach, tram', 'Other'],
    lum: ['Daylight', 'Dawn or dusk', 'Night, lit', 'Night, unlit'], atm: ['Normal', 'Rain', 'Overcast', 'Snow, fog, wind'],
    route: ['Motorway', 'National road', 'Departmental road', 'Local road', 'Other'], ages: ['0-17', '18-24', '25-34', '35-44', '45-54', '55-64', '65-74', '75+'],
    'i.2rm': (p, t) => `of people killed were on a <strong>powered two-wheeler</strong> (${t} people over 5 years).`,
    'i.rural': (a, b) => `Outside built-up areas, an accident causes <strong>${a} deaths per 100</strong>, against ${b} in towns: fewer accidents, far more severe.`,
    'i.night': (p) => `of deaths happened <strong>at night</strong>, though night accounts for only ${p} of accidents: they are more severe.`,
    'i.old': (p) => `of pedestrians killed were <strong>65 or older</strong>.`,
    'i.hour': (d, h) => `The busiest slot of the week: <strong>${d} around ${h}:00</strong>, as people leave work.`,
  },
};
const t = initChrome(DICT);
const T = (k) => DICT[L()][k];

// Filtres croisés : chaque dimension est un Set (vide = pas de filtre).
// Chaque graphique applique tous les filtres sauf le sien, qu'il se contente de surligner (comme Power BI).
const DIMS = ['year', 'ym', 'dowh', 'dep', 'lum', 'atm', 'route', 'agg', 'mode', 'age', 'grav', 'sexe'];
const BIT = Object.fromEntries(DIMS.map((d, i) => [d, 1 << i]));
const F = Object.fromEntries(DIMS.map((d) => [d, new Set()]));
let mapMetric = 'vic';
let meta, A, V, N, start, paths;

async function load() {
  const [m, a, v, c] = await Promise.all([
    fetch('data/meta.json').then((r) => r.json()),
    fetch('data/accidents.bin').then((r) => r.arrayBuffer()),
    fetch('data/victimes.bin').then((r) => r.arrayBuffer()),
    fetch('data/carte.json').then((r) => r.json()),
  ]);
  meta = m; paths = c;
  A = new Uint8Array(a); V = new Uint8Array(v);
  N = A.length / 5;
  start = new Uint32Array(N + 1);   // position de la première victime de chaque accident
  for (let i = 0; i < N; i++) start[i + 1] = start[i] + A[i * 5 + 4];
}

/* ---------- Moteur : un passage sur toutes les lignes ---------- */
// Pour chaque victime, un masque de bits dit quels filtres elle ne respecte pas.
// Masque nul : elle compte partout. Un seul bit : elle compte seulement dans le graphique de ce filtre.
const one = (m) => m !== 0 && (m & (m - 1)) === 0;
function compute() {
  const nd = meta.deps.length, NY = meta.years.length;
  const r = {
    acc: new Float64Array(NY), g: [new Float64Array(NY), new Float64Array(NY), new Float64Array(NY)],
    month: new Float64Array(NY * 12), heat: Array.from({ length: 7 }, () => new Float64Array(24)),
    mode: new Float64Array(9), age: new Float64Array(8), lum: new Float64Array(4), atm: new Float64Array(4), route: new Float64Array(5),
    agg: new Float64Array(2), sexe: new Float64Array(3), grav: new Float64Array(3),
    depV: new Float64Array(nd), depAcc: new Float64Array(nd), depT: new Float64Array(nd),
  };
  const has = (k, v) => F[k].size === 0 || F[k].has(v);
  const KPI_IGN = BIT.year | BIT.grav, RATE_IGN = BIT.dep | BIT.grav;
  for (let i = 0; i < N; i++) {
    const o = i * 5, y = A[o] >> 4, mo = A[o] & 15, dow = A[o + 1] >> 5, h = A[o + 1] & 31, dep = A[o + 2], c = A[o + 3];
    const lum = c & 3, atm = (c >> 2) & 3, agg = (c >> 4) & 1, route = c >> 5;
    let am = 0;
    if (!has('year', y)) am |= BIT.year;
    if (!has('ym', y * 12 + mo)) am |= BIT.ym;
    if (!has('dowh', dow * 24 + h)) am |= BIT.dowh;
    if (!has('dep', dep)) am |= BIT.dep;
    if (!has('lum', lum)) am |= BIT.lum;
    if (!has('atm', atm)) am |= BIT.atm;
    if (!has('route', route)) am |= BIT.route;
    if (!has('agg', agg)) am |= BIT.agg;
    if (am && !one(am) && (am & ~KPI_IGN) && (am & ~RATE_IGN)) continue;   // exclu partout
    let kpiHit = false, rateHit = false, rateT = 0;
    const kg = [0, 0, 0];
    for (let j = start[i]; j < start[i + 1]; j++) {
      const mode = V[j * 2] >> 4, g = V[j * 2] & 15, age = V[j * 2 + 1] >> 4, sexe = V[j * 2 + 1] & 15;
      let m = am;
      if (!has('mode', mode)) m |= BIT.mode;
      if (age < 8 ? !has('age', age) : F.age.size) m |= BIT.age;
      if (!has('grav', g)) m |= BIT.grav;
      if (!has('sexe', sexe)) m |= BIT.sexe;
      if ((m & ~KPI_IGN) === 0) { kg[g]++; kpiHit = true; }
      if ((m & ~RATE_IGN) === 0) { rateHit = true; if (g === 0) rateT++; }
      if (m !== 0 && !one(m)) continue;
      const all = m === 0;
      if (all || m === BIT.ym) r.month[y * 12 + mo]++;
      if (all || m === BIT.dowh) r.heat[dow][h]++;
      if (all || m === BIT.dep) r.depV[dep]++;
      if (all || m === BIT.lum) r.lum[lum]++;
      if (all || m === BIT.atm) r.atm[atm]++;
      if (all || m === BIT.route) r.route[route]++;
      if (all || m === BIT.agg) r.agg[agg]++;
      if (all || m === BIT.mode) r.mode[mode]++;
      if ((all || m === BIT.age) && age < 8) r.age[age]++;
      if (all || m === BIT.grav) r.grav[g]++;
      if (all || m === BIT.sexe) r.sexe[sexe]++;
    }
    if (kpiHit) { r.acc[y]++; for (let g = 0; g < 3; g++) r.g[g][y] += kg[g]; }
    if (rateHit && (F.year.size === 0 || F.year.has(y))) { r.depAcc[dep]++; r.depT[dep] += rateT; }
  }
  return r;
}

/* ---------- Affichage ---------- */
const yearsOn = () => (F.year.size ? [...F.year].sort() : meta.years.map((_, i) => i));
const sumY = (arr) => yearsOn().reduce((s, y) => s + arr[y], 0);

function renderKpis(r) {
  const yr = F.year.size === 1 ? [...F.year][0] : null;
  const prev = yr !== null && yr > 0 ? yr - 1 : null;
  const tiles = [['k.acc', r.acc], ['k.0', r.g[0]], ['k.1', r.g[1]], ['k.2', r.g[2]]];
  let html = tiles.map(([k, arr]) => {
    let d = '';
    if (prev !== null && arr[prev] > 0) {
      const ch = (arr[yr] - arr[prev]) / arr[prev];
      d = `<span class="d ${ch > 0 ? 'up' : 'down'}">${ch > 0 ? '▲' : '▼'} ${fmt(Math.abs(ch) * 100, 1)} % ${T('vs')} ${meta.years[prev]}</span>`;
    }
    return `<div class="card kpi"><span class="v">${fmt(sumY(arr))}</span><span class="l">${T(k)}</span>${d}</div>`;
  }).join('');
  const rate = sumY(r.acc) ? (sumY(r.g[0]) / sumY(r.acc)) * 100 : 0;
  html += `<div class="card kpi"><span class="v">${fmt(rate, 1)}</span><span class="l">${T('k.rate')}</span></div>`;
  document.getElementById('kpis').innerHTML = html;
}

function renderMap(r) {
  const host = document.getElementById('map');
  host.innerHTML = '';
  const svg = el('svg', { viewBox: '0 0 1050 1000', role: 'img', 'aria-label': T('map.t') }, host);
  const val = (i) => (mapMetric === 'rate' ? (r.depAcc[i] >= 30 ? (r.depT[i] / r.depAcc[i]) * 100 : null) : r.depV[i]);
  const metro = meta.deps.map((d, i) => [d[0], i]).filter(([c]) => paths[c]);
  const vals = metro.map(([, i]) => val(i)).filter((v) => v != null);
  const max = Math.max(1e-9, ...vals);
  const color = (v) => (v == null ? 'var(--line)' : `color-mix(in oklab, var(--d1) ${Math.round(Math.sqrt(v / max) * 100)}%, var(--seq0))`);
  const fmtV = (v) => (v == null ? '–' : mapMetric === 'rate' ? `${fmt(v, 1)} ${T('rate.s')}` : `${fmt(v)} ${T('victims')}`);
  const dim = (i) => F.dep.size && !F.dep.has(i);
  const act = (i, e) => setF('dep', pick(F.dep, i, e));
  for (const [code, i] of metro) {
    const p = el('path', { d: paths[code], class: F.dep.has(i) ? 'sel' : null, style: `fill:${color(val(i))};opacity:${dim(i) ? 0.35 : 1}`, tabindex: 0, role: 'button', 'aria-label': `${meta.deps[i][1]} (${code})`, 'aria-pressed': F.dep.has(i) }, svg);
    p.addEventListener('pointermove', (e) => showTip(`<b>${meta.deps[i][1]} (${code})</b><br>${fmtV(val(i))}`, e));
    p.addEventListener('pointerleave', hideTip);
    p.addEventListener('click', (e) => { hideTip(); act(i, e); });
    p.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(i, e); } });
  }
  svg.querySelectorAll('path.sel').forEach((p) => svg.appendChild(p));   // contour sélectionné au premier plan
  const lg = document.getElementById('map-legend');
  lg.innerHTML = `<span>${mapMetric === 'rate' ? fmt(Math.min(...vals), 1) : '0'}</span><i></i><span>${mapMetric === 'rate' ? fmt(max, 1) : fmt(max)}</span><span>${mapMetric === 'rate' ? T('rate.s') + ' · ' + T('few') : T('victims')}</span>`;
  const dom = document.getElementById('dom');
  dom.innerHTML = `<span class="sub" style="margin:0;align-self:center">${T('dom')}</span>`;
  meta.deps.forEach(([code, name], i) => {
    if (paths[code] || val(i) == null || (mapMetric === 'vic' && !val(i) && !F.dep.has(i))) return;
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = name; b.className = F.dep.has(i) ? 'sel' : '';
    b.style.background = color(val(i)); b.style.opacity = dim(i) ? 0.45 : 1; b.setAttribute('aria-pressed', F.dep.has(i));
    b.addEventListener('pointermove', (e) => showTip(`<b>${name}</b><br>${fmtV(val(i))}`, e));
    b.addEventListener('pointerleave', hideTip);
    b.addEventListener('click', (e) => act(i, e));
    dom.appendChild(b);
  });
}

const share = (arr) => { const s = arr.reduce((a, b) => a + b, 0) || 1; return (v) => `${fmt(v)} · ${fmt((v / s) * 100, 1)} %`; };
const order = (arr) => Array.from(arr, (v, i) => i).sort((a, b) => arr[b] - arr[a]);
function bars(id, dim, labels, arr, opts = {}) {
  const idx = opts.sort ? order(arr).filter((i) => arr[i] > 0 || F[dim].has(i)) : labels.map((_, i) => i);
  barsH(document.getElementById(id), idx.map((i) => ({ key: i, label: labels[i], value: arr[i], color: opts.color })),
    { active: F[dim], onClick: (d, e) => setF(dim, pick(F[dim], d.key, e)), format: share(arr), labelW: opts.labelW ?? 132, row: opts.row, aria: T(`${dim}.t`) });
}

function render() {
  const r = compute();
  renderKpis(r);
  renderMap(r);
  const gravName = F.grav.size === 0 ? T('g.all') : [...F.grav].sort().map((g) => T(`g.${g}`)).join(', ');
  const ys = yearsOn();
  const labels = [], vals = [], keys = [];
  ys.forEach((y) => T('months').forEach((m, k) => { labels.push(ys.length > 1 ? (k === 0 ? String(meta.years[y]) : `${m} ${meta.years[y]}`) : m); vals.push(r.month[y * 12 + k]); keys.push(y * 12 + k); }));
  document.getElementById('month-s').textContent = `${gravName}, ${ys.map((y) => meta.years[y]).join(', ').replace('2021, 2022, 2023, 2024, 2025', '2021-2025')} · ${T('month.s2')}`;
  lines(document.getElementById('months'), labels, [{ name: gravName, color: 'var(--d1)', values: vals }],
    { height: 220, aria: T('month.t'), keys, active: F.ym, onClick: (k, e) => setF('ym', pick(F.ym, k, e)) });
  heat(document.getElementById('heat'), T('days').map((_, d) => Array.from(r.heat[d])), {
    rows: T('days'), cols: Array.from({ length: 24 }, (_, h) => `${h}h`), cell: 22, aria: T('heat.t'), active: F.dowh,
    tip: (d, h, v) => `<b>${T('days')[d]} · ${h} h</b><br>${fmt(v)} ${T('victims')}`,
    onClick: (k, e) => setF('dowh', pick(F.dowh, k, e)),
    onRow: (d, e) => {
      const day = Array.from({ length: 24 }, (_, h) => d * 24 + h);
      const full = day.every((k) => F.dowh.has(k));
      const multi = e && (e.ctrlKey || e.metaKey || e.shiftKey);
      const s = new Set(multi ? F.dowh : []);
      day.forEach((k) => (full ? s.delete(k) : s.add(k)));
      setF('dowh', s);
    },
  });
  bars('modes', 'mode', T('modes'), r.mode, { sort: true, labelW: 150 });
  bars('ages', 'age', T('ages'), r.age, { labelW: 96 });
  bars('lum', 'lum', T('lum'), r.lum, { color: 'var(--d2)', row: 26 });
  bars('route', 'route', T('route'), r.route, { color: 'var(--d2)', row: 26 });
  bars('atm', 'atm', T('atm'), r.atm, { color: 'var(--d2)', row: 26 });
  bars('agg', 'agg', T('agg'), r.agg, { color: 'var(--d2)', row: 26 });
  bars('sexe', 'sexe', T('sexes'), r.sexe, { color: 'var(--d2)', row: 26, labelW: 110 });
  renderFilters();
}

function setF(k, v) { F[k] = v; render(); }

function chipRow(id, dim, items) {
  const host = document.getElementById(id);
  host.innerHTML = '';
  items.forEach(([v, l]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = l;
    b.setAttribute('aria-pressed', v === null ? F[dim].size === 0 : F[dim].has(v));
    b.addEventListener('click', (e) => setF(dim, v === null ? new Set() : pick(F[dim], v, e)));
    host.appendChild(b);
  });
}

function renderFilters() {
  chipRow('f-year', 'year', [[null, T('all')], ...meta.years.map((y, i) => [i, String(y)])]);
  chipRow('f-grav', 'grav', [[null, T('g.all')], [0, T('g.0')], [1, T('g.1')], [2, T('g.2')]]);
  const sel = document.getElementById('f-dep');
  const one1 = F.dep.size === 1 ? [...F.dep][0] : null;
  sel.innerHTML = `<option value="">${F.dep.size > 1 ? `${F.dep.size} ${T('f.dep').toLowerCase()}s` : T('france')}</option>` + meta.deps.map(([c, n], i) => `<option value="${i}" ${one1 === i ? 'selected' : ''}>${c} · ${n}</option>`).join('');
  const mm = document.getElementById('map-metric');
  mm.innerHTML = '';
  [['vic', T('m.vic')], ['rate', T('m.rate')]].forEach(([v, l]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = l; b.setAttribute('aria-pressed', mapMetric === v);
    b.addEventListener('click', () => { mapMetric = v; render(); });
    mm.appendChild(b);
  });
  // Pastilles : une par filtre actif, avec sa croix
  const name = {
    year: (v) => meta.years[v], ym: (v) => `${T('months')[v % 12]} ${meta.years[Math.floor(v / 12)]}`,
    dowh: null, dep: (v) => meta.deps[v][1], lum: (v) => T('lum')[v], atm: (v) => T('atm')[v], route: (v) => T('route')[v],
    agg: (v) => T('agg')[v], mode: (v) => T('modes')[v], age: (v) => T('ages')[v], grav: (v) => T(`g.${v}`), sexe: (v) => T('sexes')[v],
  };
  const items = [];
  for (const d of DIMS) {
    if (!F[d].size) continue;
    let label;
    if (d === 'dowh') {
      const byDay = new Map();
      [...F.dowh].sort((a, b) => a - b).forEach((k) => { const dd = Math.floor(k / 24); byDay.set(dd, [...(byDay.get(dd) || []), k % 24]); });
      label = [...byDay].map(([dd, hs]) => `${T('days')[dd]} ${hs.length === 24 ? '' : hs.map((h) => h + 'h').join(' ')}`.trim()).join(', ');
    } else label = [...F[d]].sort((a, b) => a - b).map(name[d]).join(', ');
    if (label.length > 60) label = label.slice(0, 57) + '…';
    items.push({ label, clear: () => setF(d, new Set()) });
  }
  pills(document.getElementById('active'), items, { none: T('none'), remove: T('remove') });
}
document.getElementById('f-dep').addEventListener('change', (e) => setF('dep', e.target.value === '' ? new Set() : new Set([+e.target.value])));
document.getElementById('reset').addEventListener('click', () => { DIMS.forEach((k) => { F[k] = new Set(); }); render(); });

/* ---------- Enseignements : calculés sur l'ensemble des données ---------- */
function renderInsights() {
  let tues = 0, tues2rm = 0, tuesNuit = 0, pietT = 0, pietOld = 0, accNuit = 0;
  const accAgg = [0, 0], tAgg = [0, 0];
  const slot = Array.from({ length: 7 }, () => new Float64Array(24));
  for (let i = 0; i < N; i++) {
    const o = i * 5, c = A[o + 3], lum = c & 3, agg = (c >> 4) & 1, dow = A[o + 1] >> 5, h = A[o + 1] & 31;
    accAgg[agg]++; if (lum >= 2) accNuit++;
    for (let j = start[i]; j < start[i + 1]; j++) {
      const mode = V[j * 2] >> 4, g = V[j * 2] & 15, age = V[j * 2 + 1] >> 4;
      slot[dow][h]++;
      if (g === 0) {
        tues++; tAgg[agg]++;
        if (mode === 3) tues2rm++;
        if (lum >= 2) tuesNuit++;
        if (mode === 0) { pietT++; if (age >= 6 && age < 8) pietOld++; }
      }
    }
  }
  let best = [0, 0, 0];
  slot.forEach((row, d) => row.forEach((v, h) => { if (v > best[2]) best = [d, h, v]; }));
  const P = (a, b) => `${fmt((a / b) * 100, 0)} %`;
  const items = [
    [P(tues2rm, tues), DICT[L()]['i.2rm'](0, fmt(tues2rm))],
    [fmt((tAgg[0] / accAgg[0]) * 100, 1), DICT[L()]['i.rural'](fmt((tAgg[0] / accAgg[0]) * 100, 1), fmt((tAgg[1] / accAgg[1]) * 100, 1))],
    [P(tuesNuit, tues), DICT[L()]['i.night'](P(accNuit, N))],
    [P(pietOld, pietT), DICT[L()]['i.old']()],
    [`${T('days')[best[0]]} ${best[1]} h`, DICT[L()]['i.hour'](T('days')[best[0]].toLowerCase(), best[1])],
  ];
  document.getElementById('insights').innerHTML = items.map(([big, txt]) => `<div class="card"><p class="big">${big}</p><p>${txt}</p></div>`).join('');
}

await load();
document.getElementById('loading').hidden = true;
render();
renderInsights();
onLang(() => { render(); renderInsights(); });
onResize(render);
