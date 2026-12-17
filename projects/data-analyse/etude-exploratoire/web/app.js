// Étude exploratoire DVF : récit en 6 chapitres, graphiques et simulateur de budget.
import { initChrome, onLang, L, fmt, barsH, lines, columns, onResize } from '../data-commun/kit.js';
import { explorer } from './bi.js';

const DICT = {
  fr: {
    title: 'Acheter dans la métropole lilloise · Étude exploratoire', back: 'Mes projets', theme: 'Changer de thème',
    'src.a': '<strong>Métropole Européenne de Lille</strong>Le périmètre étudié : ses 95 communes, de Lille à Roubaix, Tourcoing et Villeneuve-d’Ascq',
    'src.b': '<strong>DGFiP · data.gouv.fr</strong>Demandes de valeurs foncières (DVF), toutes les ventes publiées par l’administration fiscale',
    kicker: 'Étude exploratoire · Immobilier',
    h1: 'Acheter dans la métropole lilloise : <em>ce que disent 57 000 ventes.</em>',
    'tag.rows': '15,8 M de lignes',
    lead: 'Toutes les ventes immobilières de France sur quatre ans, réduites aux 95 communes de la métropole de Lille, nettoyées puis explorées. Combien coûte un m², où, pour quel bien, et comment le marché a-t-il encaissé la hausse des taux ?',
    'c1.t': 'Du data lake à la vente analysable',
    'c1.p': 'Une vente s’étale sur plusieurs lignes (une par parcelle, local ou dépendance) avec la même valeur répétée : les additionner fausserait tout. Voici l’entonnoir de nettoyage, de la France entière jusqu’aux ventes d’un seul logement à un prix plausible.',
    funnel: ['Lignes brutes, France entière', 'Lignes de la métropole lilloise', 'Lignes de type « vente »', 'Ventes distinctes (mutations)', 'Ventes d’un seul logement', 'Après filtres de cohérence'],
    'c2.t': 'La hausse des taux a frappé les volumes, pas les prix',
    c2p: (a, b, c) => `Entre 2022 et 2024, les ventes d’appartements chutent de <strong>${a}</strong> et celles de maisons de <strong>${b}</strong> dans la métropole, quand le prix médian au m² ne recule que d’<strong>environ ${c}</strong>. Le marché s’ajuste par le nombre de transactions ; 2025 marque une reprise.`,
    'c2.a': 'Nombre de ventes, base 100 en 2022', 'c2.as': 'Métropole lilloise et France entière', 'c2.b': 'Prix médian au m² dans la métropole', 'c2.bs': 'En euros, ventes d’un seul logement',
    appart: 'Appartements', maison: 'Maisons', france: 'France entière (tous logements)', a1: 'Appartement', m1: 'Maison',
    'c3.t': 'De Roubaix à Marcq-en-Barœul, presque du simple au triple',
    'c3.p': 'Prix médian au m² par commune sur 2022-2025 (au moins 10 ventes). Survolez une barre pour le détail ; Lille est en bleu.',
    byPrice: 'Par prix', byName: 'Par nom', byVol: 'Par nombre de ventes',
    tipC: (c) => `<b>${c.nom}</b><br>${fmt(c.med)} €/m² médian<br>${fmt(c.n)} ventes · ${fmt(c.surf_med)} m² médians<br>prix médian ${fmt(c.prix_med)} €${c.med_debut ? `<br>2022 → 2025 : ${c.med_fin > c.med_debut ? '+' : ''}${fmt(((c.med_fin - c.med_debut) / c.med_debut) * 100, 1)} %` : ''}`,
    'c4.t': 'Combien de m² pour votre budget ?', 'c4.l': 'Budget',
    'c4.p': 'Le budget divisé par le prix médian au m² de chaque commune : une première idée de ce que l’on peut acheter, hors frais de notaire.',
    m2: (v) => `${fmt(v)} m²`,
    'c5.t': 'Plus c’est petit, plus c’est cher au m²',
    'c5.p': 'Jusqu’à 4 pièces, le prix au m² recule quand le logement grandit (seuls les très grands appartements, rares, repartent à la hausse) : comparer des communes sans regarder la taille des logements vendus induit en erreur.',
    'c5.a': 'Prix médian au m² selon le nombre de pièces', 'c5.as': 'Métropole lilloise, 2022-2025', 'c5.b': 'Répartition des prix au m²', pieces: (p) => (p >= 7 ? '7 p. et +' : `${p} p.`),
    'c6.t': 'Le marché vit au rythme des saisons',
    'c6.p': 'Ventes moyennes par mois dans la métropole : un pic en juin-juillet, juste avant les déménagements d’été, un second en septembre, et des creux en novembre et en début d’année.',
    months: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], perYear: 'ventes par an en moyenne',
    'cc.t': 'À retenir',
    'cc.l': '<li><strong>Le volume a encaissé le choc des taux, pas le prix</strong> : près d’un tiers de ventes en moins entre 2022 et 2024, des prix médians en recul d’environ 5 %.</li><li><strong>Deux marchés</strong> : des appartements petits et chers au m² dans Lille, des maisons plus grandes et moins chères au m² dans la couronne.</li><li><strong>La géographie pèse plus que tout</strong> : presque un facteur 3 entre les communes extrêmes.</li><li><strong>Gare aux comparaisons naïves</strong> : le prix au m² dépend de la taille du logement.</li>',
    'h.1': '4 archives DVF (300 Mo compressés) converties en Parquet sans modification : 15,8 millions de lignes.',
    'h.2': 'Typage, dédoublonnage, regroupement des lignes par vente, filtres de cohérence, zoom sur les 95 communes.',
    'h.3': 'Uniquement des agrégats d’au moins 10 ventes : aucune vente individuelle ni adresse n’est publiée.',
    'h.4': 'L’analyse complète, pas à pas, avec ses graphiques et ses limites, lisible directement sur GitHub.',
    'bi.k': 'Tableau de bord', 'bi.t': 'Explorez le marché vous-même',
    'bi.p': 'Avant le récit, les données brutes en mode BI. Chaque graphique filtre tous les autres : cliquez sur une commune, une année, un nombre de pièces ou un type de bien, et tout se recalcule.',
    'bi.hint': 'Clic : filtrer sur cet élément · <kbd>Ctrl</kbd> + clic : en ajouter plusieurs · la croix d’une pastille retire le filtre.',
    'bi.fType': 'Type', 'bi.fYear': 'Année', 'bi.all': 'Tous', reset: 'Tout effacer', 'bi.none': 'Aucun filtre : toute la métropole, 2022-2025.', 'bi.remove': 'Retirer le filtre',
    'bi.kN': 'ventes', 'bi.kM2': 'prix médian au m² (€)', 'bi.kPrix': 'prix médian d’un bien', 'bi.kSurf': 'surface médiane',
    'bi.com': 'Communes', 'bi.comS1': (n) => `${n} communes · prix médian au m², en euros. Lille en bleu.`, 'bi.comS2': (n) => `${n} communes · nombre de ventes. Lille en bleu.`,
    'bi.byPrice': 'Par prix', 'bi.byVol': 'Par volume', 'bi.years': 'Ventes par année', 'bi.types': 'Type de bien', 'bi.typesS': 'Prix médian au m²',
    'bi.piecesT': 'Nombre de pièces', 'bi.piecesS': 'Prix médian au m²', 'bi.pc': 'p.', 'bi.pAll': 'Toutes',
    'bi.hist': 'Répartition des prix au m²', 'bi.histS': 'Ventes de la sélection, par tranches de 250 €', 'bi.mois': 'Ventes par mois', 'bi.moisS': 'Cumul de la sélection',
    'bi.note': 'Construit sur un cube d’agrégats d’au moins 10 ventes par cellule (commune × type × année × pièces) ; les médianes sont lues dans des histogrammes. Les cellules trop petites sont regroupées dans « Autres communes ».',
    nb: 'Lire le notebook', code: 'Voir le code',
    src: 'Sources : DGFiP, Demandes de valeurs foncières (DVF), data.gouv.fr ; liste des communes : INSEE, Code officiel géographique. Ventes de 2022 à 2025, hors Alsace-Moselle et Mayotte (non couverts par DVF).',
    eur: '€/m²', ventes: 'ventes', frLines: (n) => `Point de départ : <strong>${n} lignes brutes</strong> pour toute la France, puis le zoom sur la métropole.`,
  },
  en: {
    title: 'Buying in the Lille metropolitan area · Exploratory study', back: 'My projects', theme: 'Toggle theme',
    'bi.k': 'Dashboard', 'bi.t': 'Explore the market yourself',
    'bi.p': 'Before the story, the raw data in BI mode. Every chart filters all the others: click a town, a year, a number of rooms or a property type, and everything is recomputed.',
    'bi.hint': 'Click: filter on this item · <kbd>Ctrl</kbd> + click: add several · the cross on a pill removes the filter.',
    'bi.fType': 'Type', 'bi.fYear': 'Year', 'bi.all': 'All', reset: 'Clear all', 'bi.none': 'No filter: the whole metropolitan area, 2022-2025.', 'bi.remove': 'Remove filter',
    'bi.kN': 'sales', 'bi.kM2': 'median price per m² (€)', 'bi.kPrix': 'median property price', 'bi.kSurf': 'median floor area',
    'bi.com': 'Towns', 'bi.comS1': (n) => `${n} towns · median price per m², in euros. Lille in blue.`, 'bi.comS2': (n) => `${n} towns · number of sales. Lille in blue.`,
    'bi.byPrice': 'By price', 'bi.byVol': 'By volume', 'bi.years': 'Sales per year', 'bi.types': 'Property type', 'bi.typesS': 'Median price per m²',
    'bi.piecesT': 'Number of rooms', 'bi.piecesS': 'Median price per m²', 'bi.pc': 'rm', 'bi.pAll': 'All',
    'bi.hist': 'Price per m² distribution', 'bi.histS': 'Sales in the selection, in €250 bands', 'bi.mois': 'Sales per month', 'bi.moisS': 'Selection total',
    'bi.note': 'Built on a cube of aggregates of at least 10 sales per cell (town × type × year × rooms); medians are read from histograms. Cells that are too small are pooled into “Other towns”.',
    'src.a': '<strong>Lille European Metropolis (MEL)</strong>The area studied: its 95 towns, from Lille to Roubaix, Tourcoing and Villeneuve-d’Ascq',
    'src.b': '<strong>DGFiP · data.gouv.fr</strong>DVF land value requests: every property sale published by the French tax administration',
    kicker: 'Exploratory study · Real estate',
    h1: 'Buying around Lille: <em>what 57,000 sales tell us.</em>',
    'tag.rows': '15.8 M rows',
    lead: 'Every property sale in France over four years, narrowed down to the 95 municipalities of the Lille metropolitan area, cleaned and explored. What does a square metre cost, where, for which kind of home, and how did the market absorb rising interest rates?',
    'c1.t': 'From data lake to usable sale',
    'c1.p': 'One sale spans several rows (one per plot, unit or outbuilding) repeating the same price: summing them would distort everything. Here is the cleaning funnel, from all of France down to single-home sales at a plausible price.',
    funnel: ['Raw rows, all of France', 'Rows in the Lille area', 'Rows of type “sale”', 'Distinct sales (transactions)', 'Single-home sales', 'After consistency filters'],
    'c2.t': 'Rising rates hit volumes, not prices',
    c2p: (a, b, c) => `Between 2022 and 2024, flat sales fell by <strong>${a}</strong> and house sales by <strong>${b}</strong> in the Lille area, while the median price per m² only slipped by <strong>about ${c}</strong>. The market adjusted through the number of deals; 2025 shows a recovery.`,
    'c2.a': 'Number of sales, index 100 in 2022', 'c2.as': 'Lille area and all of France', 'c2.b': 'Median price per m² in the Lille area', 'c2.bs': 'In euros, single-home sales',
    appart: 'Flats', maison: 'Houses', france: 'All of France (all homes)', a1: 'Flat', m1: 'House',
    'c3.t': 'From Roubaix to Marcq-en-Barœul, nearly three times the price',
    'c3.p': 'Median price per m² by municipality over 2022-2025 (at least 10 sales). Hover a bar for details; Lille is in blue.',
    byPrice: 'By price', byName: 'By name', byVol: 'By number of sales',
    tipC: (c) => `<b>${c.nom}</b><br>€${fmt(c.med)}/m² median<br>${fmt(c.n)} sales · ${fmt(c.surf_med)} m² median<br>median price €${fmt(c.prix_med)}${c.med_debut ? `<br>2022 → 2025: ${c.med_fin > c.med_debut ? '+' : ''}${fmt(((c.med_fin - c.med_debut) / c.med_debut) * 100, 1)}%` : ''}`,
    'c4.t': 'How many m² for your budget?', 'c4.l': 'Budget',
    'c4.p': 'Your budget divided by each municipality’s median price per m²: a first idea of what you can buy, before notary fees.',
    m2: (v) => `${fmt(v)} m²`,
    'c5.t': 'The smaller, the pricier per m²',
    'c5.p': 'Up to 4 rooms, the price per m² drops as homes get bigger (only very large flats, which are rare, climb back up): comparing towns without looking at the size of homes sold is misleading.',
    'c5.a': 'Median price per m² by number of rooms', 'c5.as': 'Lille area, 2022-2025', 'c5.b': 'Distribution of prices per m²', pieces: (p) => (p >= 7 ? '7+ rooms' : `${p} r.`),
    'c6.t': 'The market follows the seasons',
    'c6.p': 'Average sales per month in the Lille area: a peak in June-July, just before summer moves, another in September, and dips in November and early in the year.',
    months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], perYear: 'sales per year on average',
    'cc.t': 'Key takeaways',
    'cc.l': '<li><strong>Volumes took the rate shock, not prices</strong>: nearly a third fewer sales between 2022 and 2024, median prices down only about 5%.</li><li><strong>Two markets</strong>: small, pricey-per-m² flats in Lille; larger, cheaper-per-m² houses in the suburbs.</li><li><strong>Location matters most</strong>: nearly a factor of 3 between the extreme municipalities.</li><li><strong>Beware of naive comparisons</strong>: price per m² depends on home size.</li>',
    'h.1': '4 DVF archives (300 MB compressed) converted to Parquet untouched: 15.8 million rows.',
    'h.2': 'Typing, de-duplication, grouping rows into sales, consistency filters, zoom on the 95 municipalities.',
    'h.3': 'Only aggregates of at least 10 sales: no individual sale or address is published.',
    'h.4': 'The full analysis, step by step, with its charts and limits, readable directly on GitHub.',
    nb: 'Read the notebook', code: 'See the code',
    src: 'Sources: DGFiP, DVF property transaction records, data.gouv.fr; municipalities: INSEE, Official Geographic Code. Sales from 2022 to 2025, excluding Alsace-Moselle and Mayotte (not covered by DVF).',
    eur: '€/m²', ventes: 'sales', frLines: (n) => `Starting point: <strong>${n} raw rows</strong> for all of France, then the zoom on the Lille area.`,
  },
};
initChrome(DICT);
const T = (k) => DICT[L()][k];
const D = await fetch('data/etude.json').then((r) => r.json());
const YEARS = D.meta.annees;
const S = { c3type: 'Appartement', c3sort: 'price', c4type: 'Appartement', c5type: 'Appartement' };

function chips(id, opts, key) {
  const host = document.getElementById(id);
  host.innerHTML = '';
  opts.forEach(([v, l]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = l; b.setAttribute('aria-pressed', S[key] === v);
    b.addEventListener('click', () => { S[key] = v; render(); });
    host.appendChild(b);
  });
}
const typeOpts = () => [['Appartement', T('appart')], ['Maison', T('maison')]];
const get = (arr, f) => arr.find((r) => Object.entries(f).every(([k, v]) => r[k] === v));
const pctTxt = (x) => (L() === 'fr' ? `${fmt(Math.abs(x) * 100, 0)} %` : `${fmt(Math.abs(x) * 100, 0)}%`);

function render() {
  // 01 Entonnoir
  const e = D.entonnoir;
  const fv = [e.mel_lignes, e.mel_vente, e.mel_mutations, e.mel_un_logement, e.mel_final];
  document.getElementById('funnel-fr').innerHTML = T('frLines')(fmt(e.france_lignes));
  barsH(document.getElementById('funnel'), fv.map((v, i) => ({ label: T('funnel')[i + 1], value: v })),
    { labelW: 230, format: (v) => fmt(v), row: 32 });

  // 02 Volumes et prix
  const melN = (t, y) => get(D.annees, { annee: y, type_bien: t, zone: 'MEL' }).n;
  const frN = (y) => D.annees.filter((r) => r.annee === y && r.zone === 'France').reduce((s, r) => s + r.n, 0);
  const idx = (f) => YEARS.map((y) => (f(y) / f(YEARS[0])) * 100);
  const volS = [
    { name: T('appart'), color: 'var(--d1)', values: idx((y) => melN('Appartement', y)) },
    { name: T('maison'), color: 'var(--d2)', values: idx((y) => melN('Maison', y)) },
    { name: T('france'), color: 'var(--d3)', values: idx(frN) },
  ];
  lines(document.getElementById('vol'), YEARS.map(String), volS, { height: 230, yMin: 50, format: (v) => fmt(v, 0) });
  document.getElementById('vol-l').innerHTML = volS.map((s) => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join('');
  const prixS = ['Appartement', 'Maison'].map((t, k) => ({ name: T(k ? 'maison' : 'appart'), color: k ? 'var(--d2)' : 'var(--d1)', values: YEARS.map((y) => get(D.annees, { annee: y, type_bien: t, zone: 'MEL' }).med) }));
  lines(document.getElementById('prix'), YEARS.map(String), prixS, { height: 230, yMin: 2000, format: (v) => `${fmt(v)} €` });
  document.getElementById('prix-l').innerHTML = prixS.map((s) => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join('');
  const drop = (t) => 1 - melN(t, 2024) / melN(t, 2022);
  const pdrop = (1 - (get(D.annees, { annee: 2024, type_bien: 'Appartement', zone: 'MEL' }).med / get(D.annees, { annee: 2022, type_bien: 'Appartement', zone: 'MEL' }).med
    + get(D.annees, { annee: 2024, type_bien: 'Maison', zone: 'MEL' }).med / get(D.annees, { annee: 2022, type_bien: 'Maison', zone: 'MEL' }).med) / 2);
  document.getElementById('c2p').innerHTML = T('c2p')(pctTxt(drop('Appartement')), pctTxt(drop('Maison')), pctTxt(pdrop));

  // 03 Communes
  chips('c3-type', typeOpts(), 'c3type');
  chips('c3-sort', [['price', T('byPrice')], ['vol', T('byVol')], ['name', T('byName')]], 'c3sort');
  let cs = D.communes.filter((c) => c.type_bien === S.c3type);
  cs = cs.sort(S.c3sort === 'price' ? (a, b) => b.med - a.med : S.c3sort === 'vol' ? (a, b) => b.n - a.n : (a, b) => a.nom.localeCompare(b.nom, 'fr'));
  barsH(document.getElementById('communes'), cs.map((c) => ({ label: c.nom, value: S.c3sort === 'vol' ? c.n : c.med, color: c.insee === '59350' ? 'var(--d2)' : 'var(--d1)', tip: T('tipC')(c) })),
    { labelW: 190, row: 24, format: S.c3sort === 'vol' ? (v) => `${fmt(v)} ${T('ventes')}` : (v) => `${fmt(v)} ${T('eur')}` });

  // 04 Budget
  chips('c4-type', typeOpts(), 'c4type');
  const budget = +document.getElementById('budget').value;
  document.getElementById('budget-v').textContent = `${fmt(budget)} €`;
  const bc = D.communes.filter((c) => c.type_bien === S.c4type && c.n >= 30).map((c) => ({ ...c, m2: budget / c.med })).sort((a, b) => b.m2 - a.m2);
  const pick = [...bc.slice(0, 6), ...bc.filter((c) => c.insee === '59350'), ...bc.slice(-6)].filter((c, i, a) => a.indexOf(c) === i);
  barsH(document.getElementById('m2'), pick.map((c) => ({ label: c.nom, value: Math.round(c.m2), color: c.insee === '59350' ? 'var(--d2)' : 'var(--d3)', tip: `<b>${c.nom}</b><br>${T('m2')(Math.round(c.m2))} · ${fmt(c.med)} ${T('eur')}` })),
    { labelW: 190, format: T('m2'), row: 28 });

  // 05 Pièces et distribution
  const pieces = [1, 2, 3, 4, 5, 6, 7];
  const pS = ['Appartement', 'Maison'].map((t, k) => ({ name: T(k ? 'maison' : 'appart'), color: k ? 'var(--d2)' : 'var(--d1)', values: pieces.map((p) => get(D.pieces, { type_bien: t, pieces: p })?.med ?? null) }));
  lines(document.getElementById('pieces'), pieces.map(T('pieces')), pS, { height: 230, yMin: 1500, format: (v) => `${fmt(v)} €` });
  document.getElementById('pieces-l').innerHTML = pS.map((s) => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join('');
  chips('c5-type', typeOpts(), 'c5type');
  const h = D.hist_prix.filter((r) => r.type_bien === S.c5type && r.bin < 8000);
  columns(document.getElementById('hist'), h.map((r) => ({ label: r.bin % 1000 === 0 ? `${r.bin / 1000}k` : '', value: r.n, color: S.c5type === 'Maison' ? 'var(--d2)' : 'var(--d1)', tip: `<b>${fmt(r.bin)} – ${fmt(r.bin + 250)} ${T('eur')}</b><br>${fmt(r.n)} ${T('ventes')}` })), { height: 200, every: 1 });

  // 06 Saisons
  const months = T('months').map((m, i) => ({ label: m, value: D.mois.filter((r) => r.mois === i + 1).reduce((s, r) => s + r.n, 0) / YEARS.length }));
  columns(document.getElementById('saison'), months.map((d) => ({ ...d, value: Math.round(d.value), tip: `<b>${d.label}</b><br>${fmt(d.value)} ${T('perYear')}` })), { height: 220, showValues: true });
}
document.getElementById('budget').addEventListener('input', render);
render();
onLang(render);
onResize(render);
explorer(T);
