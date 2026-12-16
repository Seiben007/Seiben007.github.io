// Tableau de bord des accidents de la route : filtres croisés recalculés à chaque clic
// sur 276 000 accidents et 364 000 victimes, directement dans le navigateur.
import { initChrome, onLang, L, fmt, barsH, lines, heat, showTip, hideTip, el, onResize } from '../data-commun/kit.js';

const DICT = {
  fr: {
    title: 'Accidents de la route en France · Dashboard open data',
    back: 'Mes projets', theme: 'Changer de thème', filters: 'Filtres', loading: 'Chargement des données…',
    kicker: 'Dashboard open data · Sécurité routière',
    h1: '276 000 accidents de la route, <em>filtrables en direct.</em>',
    lead: 'Toutes les victimes des accidents corporels en France entre 2021 et 2025, issues des fichiers publics du ministère de l’Intérieur. Cliquez sur un département, un mode de déplacement ou une tranche d’âge : tout le tableau se recalcule instantanément, dans votre navigateur.',
    'src.a': '<strong>Ministère de l’Intérieur · ONISR</strong>Observatoire national interministériel de la sécurité routière, fichiers BAAC',
    'src.b': '<strong>data.gouv.fr</strong>Plateforme ouverte des données publiques, Licence Ouverte 2.0',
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
    lead: 'Every casualty of injury road accidents in France from 2021 to 2025, from the Ministry of the Interior’s public files. Click a département, a travel mode or an age group: the whole dashboard is recomputed instantly, in your browser.',
    'f.year': 'Year', 'f.dep': 'Département', 'f.grav': 'Severity', reset: 'Clear all', all: 'All', france: 'All of France',
    'g.all': 'All casualties', 'g.0': 'Killed', 'g.1': 'Hospitalised', 'g.2': 'Slightly injured',
    'k.acc': 'injury accidents', 'k.0': 'people killed', 'k.1': 'hospitalised', 'k.2': 'slightly injured', 'k.rate': 'killed per 100 accidents',
    vs: 'vs', 'map.t': 'By département', 'map.s': 'Click to filter.', 'm.vic': 'Casualties', 'm.rate': 'Severity', 'rate.s': 'killed per 100 accidents',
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

// Filtres : null = pas de filtre
const F = { year: null, dep: null, mode: null, age: null, grav: null };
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
function compute() {
  const nd = meta.deps.length, NY = meta.years.length;
  const r = {
    acc: new Float64Array(NY), g: [new Float64Array(NY), new Float64Array(NY), new Float64Array(NY)], tuesAcc: new Float64Array(NY),
    month: new Float64Array(NY * 12), heat: Array.from({ length: 7 }, () => new Float64Array(24)),
    mode: new Float64Array(9), age: new Float64Array(8), lum: new Float64Array(4), atm: new Float64Array(4), route: new Float64Array(5),
    depV: new Float64Array(nd), depAcc: new Float64Array(nd), depT: new Float64Array(nd),
  };
  for (let i = 0; i < N; i++) {
    const o = i * 5, y = A[o] >> 4, mo = A[o] & 15, dow = A[o + 1] >> 5, h = A[o + 1] & 31, dep = A[o + 2], c = A[o + 3];
    const lum = c & 3, atm = (c >> 2) & 3, route = c >> 5;
    const yOk = F.year === null || F.year === y, dOk = F.dep === null || F.dep === dep;
    if (!dOk && !yOk) continue;
    let accHit = false, accDep = false, accT = false;
    for (let j = start[i]; j < start[i + 1]; j++) {
      const mode = V[j * 2] >> 4, g = V[j * 2] & 15, age = V[j * 2 + 1] >> 4;
      const mOk = F.mode === null || F.mode === mode, aOk = F.age === null || F.age === age, gOk = F.grav === null || F.grav === g;
      // Indicateurs : par année (pour la comparaison), sans le filtre de gravité
      if (dOk && mOk && aOk) { r.g[g][y]++; accHit = true; if (g === 0) accT = true; }
      if (!gOk) continue;
      if (yOk && dOk && aOk) r.mode[mode]++;                 // le graphique source d'un filtre l'ignore (il le surligne)
      if (yOk && dOk && mOk && age < 8) r.age[age]++;
      if (yOk && mOk && aOk) { r.depV[dep]++; accDep = true; }
      if (dOk && mOk && aOk) r.month[y * 12 + mo]++;
      if (yOk && dOk && mOk && aOk) { r.heat[dow][h]++; r.lum[lum]++; r.atm[atm]++; r.route[route]++; }
    }
    if (accHit) { r.acc[y]++; if (accT) r.tuesAcc[y]++; }
    if (accDep && yOk) r.depAcc[dep]++;
  }
  // Gravité par département : tués pour 100 accidents (avec les filtres de mode et d'âge, sans celui de gravité)
  if (mapMetric === 'rate') {
    r.depAcc.fill(0); r.depT.fill(0);
    for (let i = 0; i < N; i++) {
      const o = i * 5, y = A[o] >> 4, dep = A[o + 2];
      if (F.year !== null && F.year !== y) continue;
      let hit = false, tues = 0;
      for (let j = start[i]; j < start[i + 1]; j++) {
        const mode = V[j * 2] >> 4, g = V[j * 2] & 15, age = V[j * 2 + 1] >> 4;
        if ((F.mode === null || F.mode === mode) && (F.age === null || F.age === age)) { hit = true; if (g === 0) tues++; }
      }
      if (hit) { r.depAcc[dep]++; r.depT[dep] += tues; }
    }
  }
  return r;
}

/* ---------- Affichage ---------- */
const sumY = (arr) => (F.year === null ? arr.reduce((s, v) => s + v, 0) : arr[F.year]);

function renderKpis(r) {
  const prev = F.year !== null && F.year > 0 ? F.year - 1 : null;
  const tiles = [
    ['k.acc', r.acc], ['k.0', r.g[0]], ['k.1', r.g[1]], ['k.2', r.g[2]],
  ];
  let html = tiles.map(([k, arr]) => {
    const v = sumY(arr);
    let d = '';
    if (prev !== null && arr[prev] > 0) {
      const ch = (arr[F.year] - arr[prev]) / arr[prev];
      d = `<span class="d ${ch > 0 ? 'up' : 'down'}">${ch > 0 ? '▲' : '▼'} ${fmt(Math.abs(ch) * 100, 1)} % ${T('vs')} ${meta.years[prev]}</span>`;
    }
    return `<div class="card kpi"><span class="v">${fmt(v)}</span><span class="l">${T(k)}</span>${d}</div>`;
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
  for (const [code, i] of metro) {
    const p = el('path', { d: paths[code], class: F.dep === i ? 'sel' : null, style: `fill:${color(val(i))}` }, svg);
    p.addEventListener('pointermove', (e) => showTip(`<b>${meta.deps[i][1]} (${code})</b><br>${fmtV(val(i))}`, e));
    p.addEventListener('pointerleave', hideTip);
    p.addEventListener('click', () => setF('dep', F.dep === i ? null : i));
  }
  const lg = document.getElementById('map-legend');
  lg.innerHTML = `<span>${mapMetric === 'rate' ? fmt(Math.min(...vals), 1) : '0'}</span><i></i><span>${mapMetric === 'rate' ? fmt(max, 1) : fmt(max)}</span><span>${mapMetric === 'rate' ? T('rate.s') + ' · ' + T('few') : T('victims')}</span>`;
  // Outre-mer : de petites pastilles
  const dom = document.getElementById('dom');
  dom.innerHTML = `<span class="sub" style="margin:0;align-self:center">${T('dom')}</span>`;
  meta.deps.forEach(([code, name], i) => {
    if (paths[code] || val(i) == null || (mapMetric === 'vic' && !val(i))) return;
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = name; b.className = F.dep === i ? 'sel' : '';
    b.style.background = color(val(i)); b.setAttribute('aria-pressed', F.dep === i);
    b.addEventListener('pointermove', (e) => showTip(`<b>${name}</b><br>${fmtV(val(i))}`, e));
    b.addEventListener('pointerleave', hideTip);
    b.addEventListener('click', () => setF('dep', F.dep === i ? null : i));
    dom.appendChild(b);
  });
}

function render() {
  const r = compute();
  renderKpis(r);
  renderMap(r);
  const gravName = F.grav === null ? T('g.all') : T(`g.${F.grav}`);
  // Mois : une courbe continue sur la période (ou l'année choisie)
  const ys = F.year === null ? meta.years.map((_, i) => i) : [F.year];
  const labels = [], vals = [];
  ys.forEach((y) => T('months').forEach((m, k) => { labels.push(F.year === null ? (k === 0 ? String(meta.years[y]) : `${m} ${meta.years[y]}`) : m); vals.push(r.month[y * 12 + k]); }));
  document.getElementById('month-s').textContent = `${gravName}, ${F.year === null ? '2021-2025' : meta.years[F.year]}`;
  lines(document.getElementById('months'), labels, [{ name: gravName, color: 'var(--d1)', values: vals }], { height: 220, aria: T('month.t') });
  heat(document.getElementById('heat'), T('days').map((_, d) => Array.from(r.heat[d])), {
    rows: T('days'), cols: Array.from({ length: 24 }, (_, h) => `${h}h`), cell: 22, aria: T('heat.t'),
    tip: (d, h, v) => `<b>${T('days')[d]} · ${h} h</b><br>${fmt(v)} ${T('victims')}`,
  });
  const share = (arr) => { const s = arr.reduce((a, b) => a + b, 0) || 1; return (v) => `${fmt(v)} · ${fmt((v / s) * 100, 1)} %`; };
  const order = (arr) => Array.from(arr, (v, i) => i).sort((a, b) => arr[b] - arr[a]);
  barsH(document.getElementById('modes'), order(r.mode).filter((i) => r.mode[i] > 0).map((i) => ({ key: i, label: T('modes')[i], value: r.mode[i] })),
    { active: F.mode, onClick: (d) => setF('mode', F.mode === d.key ? null : d.key), format: share(r.mode), labelW: 150, aria: T('mode.t') });
  barsH(document.getElementById('ages'), T('ages').map((l, i) => ({ key: i, label: l, value: r.age[i] })),
    { active: F.age, onClick: (d) => setF('age', F.age === d.key ? null : d.key), format: share(r.age), labelW: 96, aria: T('age.t') });
  barsH(document.getElementById('lum'), T('lum').map((l, i) => ({ label: l, value: r.lum[i], color: 'var(--d2)' })), { format: share(r.lum), labelW: 132, row: 26 });
  barsH(document.getElementById('route'), T('route').map((l, i) => ({ label: l, value: r.route[i], color: 'var(--d2)' })), { format: share(r.route), labelW: 132, row: 26 });
  barsH(document.getElementById('atm'), T('atm').map((l, i) => ({ label: l, value: r.atm[i], color: 'var(--d2)' })), { format: share(r.atm), labelW: 132, row: 26 });
  renderFilters();
}

function setF(k, v) { F[k] = v; render(); }

function renderFilters() {
  const yb = document.getElementById('f-year');
  yb.innerHTML = '';
  [[null, T('all')], ...meta.years.map((y, i) => [i, String(y)])].forEach(([v, l]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = l; b.setAttribute('aria-pressed', F.year === v);
    b.addEventListener('click', () => setF('year', v));
    yb.appendChild(b);
  });
  const gb = document.getElementById('f-grav');
  gb.innerHTML = '';
  [[null, T('g.all')], [0, T('g.0')], [1, T('g.1')], [2, T('g.2')]].forEach(([v, l]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = l; b.setAttribute('aria-pressed', F.grav === v);
    b.addEventListener('click', () => setF('grav', v));
    gb.appendChild(b);
  });
  const sel = document.getElementById('f-dep');
  sel.innerHTML = `<option value="">${T('france')}</option>` + meta.deps.map(([c, n], i) => `<option value="${i}" ${F.dep === i ? 'selected' : ''}>${c} · ${n}</option>`).join('');
  const mm = document.getElementById('map-metric');
  mm.innerHTML = '';
  [['vic', T('m.vic')], ['rate', T('m.rate')]].forEach(([v, l]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = l; b.setAttribute('aria-pressed', mapMetric === v);
    b.addEventListener('click', () => { mapMetric = v; render(); });
    mm.appendChild(b);
  });
  const parts = [];
  if (F.dep !== null) parts.push(meta.deps[F.dep][1]);
  if (F.mode !== null) parts.push(T('modes')[F.mode]);
  if (F.age !== null) parts.push(T('ages')[F.age]);
  document.getElementById('active').textContent = parts.length ? `${T('active')} ${parts.join(' · ')}` : T('none');
}
document.getElementById('f-dep').addEventListener('change', (e) => setF('dep', e.target.value === '' ? null : +e.target.value));
document.getElementById('reset').addEventListener('click', () => { Object.keys(F).forEach((k) => { F[k] = null; }); render(); });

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
