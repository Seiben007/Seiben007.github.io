// Musique et générations : sondage (âge × genres) et catalogue Spotify (son des décennies).
import { initChrome, onLang, L, fmt, barsH, barsDiv, lines, columns, heat, onResize } from '../data-commun/kit.js';

const NOW = 2026;
const DICT = {
  fr: {
    title: 'Ce que l’âge fait à nos oreilles · Musique et générations', back: 'Mes projets', theme: 'Changer de thème',
    kicker: 'Analyse de données · Musique', h1: 'Ce que l’âge fait <em>à nos oreilles.</em>',
    lead: 'Deux jeux de données croisés : un sondage de 735 personnes sur leurs habitudes d’écoute, et 28 000 titres Spotify décrits par leurs caractéristiques audio. Quels styles écoute-t-on à chaque âge, et à quoi ressemblait la musique de vos 20 ans ?',
    'you.l': 'Votre année de naissance',
    youBand: (a, b, n) => `Vous avez ${a} ans · tranche ${b}`, youBandT: (n) => `Les genres préférés des <span>${n} répondants</span> de votre âge :`,
    youDec: (d) => `Vos 15-25 ans · les années ${d}`, youDecT: (n) => `Le son de votre jeunesse, d’après <span>${fmt(n)} titres</span> :`,
    tooYoung: 'Moins de 10 ans : pas de répondant à votre âge dans le sondage.',
    'c1.t': 'Qui écoute quoi, à quel âge', 'c1.p': 'Part des répondants de chaque tranche d’âge qui écoutent un genre au moins « parfois ». Plus la case est foncée, plus le genre est partagé dans la tranche.',
    heatN: (s) => `Effectifs : ${s}. Les tranches de plus de 35 ans comptent peu de répondants : à lire comme des tendances.`,
    'c2.t': 'Les genres qui vieillissent, ceux qui rajeunissent',
    'c2.p': 'Corrélation de rang de Spearman entre l’âge et la fréquence d’écoute de chaque genre. À droite, on l’écoute davantage en vieillissant ; à gauche, c’est l’affaire des plus jeunes.',
    older: 'écouté par les plus âgés →', younger: '← écouté par les plus jeunes',
    'c3.t': 'Avec l’âge, on écoute moins et on explore moins',
    c3p: (h1, h2, e1, e2) => `Les 10-24 ans écoutent <strong>${h1} h par jour</strong> en médiane, les plus de 25 ans <strong>${h2} h</strong>. Et si ${e1} des 10-17 ans cherchent activement de nouveaux artistes, ils ne sont plus que ${e2} chez les plus de 50 ans. Le nombre de genres écoutés, lui, reste stable autour de 6 : on n’écoute pas moins varié, on découvre moins.`,
    'c3.a': 'Explore de nouveaux artistes', 'c3.as': 'Part des répondants, par tranche d’âge', 'c3.b': 'Service d’écoute principal', 'c3.bs': 'Part des répondants, par tranche d’âge',
    spotify: 'Spotify', youtube: 'YouTube Music', none: 'Pas de streaming',
    'c4.t': 'Le son des décennies : plus fort, plus court, moins joyeux',
    'c4.p': 'Moyenne des caractéristiques audio calculées par Spotify (de 0 à 1) pour les titres de chaque décennie de sortie. La « positivité » (valence) chute dans les années 2010, la durée aussi, et le volume sonore n’a cessé de monter : c’est la « guerre du volume ».',
    'c4.a': 'Énergie, dansabilité, positivité', 'c4.as': 'Moyenne par décennie (0 à 1)', 'c4.b': 'Durée moyenne d’un titre', 'c4.bs': 'En minutes', 'c4.c': 'Volume sonore moyen', 'c4.cs': 'En décibels (plus près de 0 = plus fort)',
    feat: { energy: 'Énergie', danceability: 'Dansabilité', valence: 'Positivité', acousticness: 'Acoustique', speechiness: 'Parlé', instrumentalness: 'Instrumental' },
    'c5.t': 'La musique fait du bien… à presque tout le monde',
    c5p: (p, r) => `<strong>${p}</strong> des répondants disent que la musique améliore leur état, et presque personne qu’elle l’aggrave. Les amateurs de hip-hop sont les plus convaincus ; ceux de musique de jeux vidéo, souvent écoutée en fond, le moins. Le temps d’écoute n’est quasiment pas lié à l’anxiété déclarée (corrélation de ${r}).`,
    'c5.a': '« La musique améliore mon état »', 'c5.as': 'Part des répondants, selon leur genre préféré (au moins 20 répondants)',
    'cc.t': 'Limites et méthode',
    'cc.p': 'Le sondage a été diffusé en ligne en 2022 : les 18-24 ans y sont surreprésentés et les plus de 35 ans peu nombreux, d’où des effectifs affichés pour chaque tranche. Les réponses sont déclaratives et les liens observés sont des corrélations, pas des causes. Le catalogue Spotify vient de playlists de 2020 : il reflète ce qu’on écoute encore aujourd’hui de chaque décennie, pas toute sa production.',
    'h.1': 'Deux CSV publics : le sondage « Music &amp; Mental Health » (Kaggle, CC0) et le catalogue Spotify de TidyTuesday.',
    'h.2': 'Âges contrôlés, tranches, fréquences converties en échelle ordinale, titres dédoublonnés (un titre vit dans plusieurs playlists).',
    'h.3': 'Modèle en étoile : réponses, écoutes par genre (format long), titres, et leurs dimensions, en Parquet pour Power BI.',
    'h.4': 'Corrélations de Spearman, V de Cramér entre âge et genre préféré, agrégats restitués ici en direct.',
    code: 'Voir le code et le kit Power BI',
    src: 'Sources : « Music &amp; Mental Health Survey Results » (Catherine Rasgaitis, Kaggle, 2022, domaine public CC0) ; « Spotify Songs » (TidyTuesday, 21/01/2020, données de l’API Spotify via spotifyr).',
    resp: 'répondants', decade: (d) => `années ${d}`, min: 'min', vsAll: 'moyenne toutes décennies',
  },
  en: {
    title: 'What age does to our ears · Music and generations', back: 'My projects', theme: 'Toggle theme',
    kicker: 'Data analysis · Music', h1: 'What age does <em>to our ears.</em>',
    lead: 'Two datasets side by side: a survey of 735 people about their listening habits, and 28,000 Spotify tracks described by their audio features. Which styles do we listen to at each age, and what did the music of your twenties sound like?',
    'you.l': 'Your year of birth',
    youBand: (a, b, n) => `You are ${a} · age group ${b}`, youBandT: (n) => `Favourite genres of the <span>${n} respondents</span> your age:`,
    youDec: (d) => `Ages 15-25 · the ${d}s`, youDecT: (n) => `The sound of your youth, from <span>${fmt(n)} tracks</span>:`,
    tooYoung: 'Under 10: no respondent your age in the survey.',
    'c1.t': 'Who listens to what, at what age', 'c1.p': 'Share of respondents in each age group who listen to a genre at least “sometimes”. The darker the cell, the more widely the genre is shared in that group.',
    heatN: (s) => `Sample sizes: ${s}. Groups over 35 have few respondents: read them as trends.`,
    'c2.t': 'Genres that age, genres that stay young',
    'c2.p': 'Spearman rank correlation between age and how often each genre is played. On the right, people listen more as they get older; on the left, it belongs to the young.',
    older: 'played by older people →', younger: '← played by younger people',
    'c3.t': 'With age, we listen less and explore less',
    c3p: (h1, h2, e1, e2) => `People aged 10-24 listen <strong>${h1} hours a day</strong> (median), those over 25 <strong>${h2} hours</strong>. And while ${e1} of 10-17 year-olds actively look for new artists, only ${e2} of those over 50 do. The number of genres played stays stable at about 6: we don’t listen less widely, we discover less.`,
    'c3.a': 'Explores new artists', 'c3.as': 'Share of respondents, by age group', 'c3.b': 'Main listening service', 'c3.bs': 'Share of respondents, by age group',
    spotify: 'Spotify', youtube: 'YouTube Music', none: 'No streaming',
    'c4.t': 'The sound of the decades: louder, shorter, less cheerful',
    'c4.p': 'Average audio features computed by Spotify (0 to 1) for tracks of each release decade. “Positiveness” (valence) drops in the 2010s, so does length, and loudness never stopped rising: the “loudness war”.',
    'c4.a': 'Energy, danceability, positiveness', 'c4.as': 'Average per decade (0 to 1)', 'c4.b': 'Average track length', 'c4.bs': 'In minutes', 'c4.c': 'Average loudness', 'c4.cs': 'In decibels (closer to 0 = louder)',
    feat: { energy: 'Energy', danceability: 'Danceability', valence: 'Positiveness', acousticness: 'Acoustic', speechiness: 'Spoken', instrumentalness: 'Instrumental' },
    'c5.t': 'Music helps… almost everyone',
    c5p: (p, r) => `<strong>${p}</strong> of respondents say music improves how they feel, and almost no one says it makes things worse. Hip-hop fans are the most convinced; video game music fans, often listening in the background, the least. Listening time is barely linked to reported anxiety (correlation of ${r}).`,
    'c5.a': '“Music improves how I feel”', 'c5.as': 'Share of respondents, by favourite genre (at least 20 respondents)',
    'cc.t': 'Limits and method',
    'cc.p': 'The survey was shared online in 2022: 18-24 year-olds are over-represented and few are over 35, hence the sample size shown for each group. Answers are self-reported and the links observed are correlations, not causes. The Spotify catalogue comes from 2020 playlists: it reflects what we still listen to from each decade today, not its whole output.',
    'h.1': 'Two public CSVs: the “Music &amp; Mental Health” survey (Kaggle, CC0) and the TidyTuesday Spotify catalogue.',
    'h.2': 'Ages checked, age groups, frequencies turned into an ordinal scale, tracks de-duplicated (a track lives in several playlists).',
    'h.3': 'Star schema: answers, listening per genre (long format), tracks and their dimensions, in Parquet for Power BI.',
    'h.4': 'Spearman correlations, Cramér’s V between age and favourite genre, aggregates rendered here live.',
    code: 'See the code and the Power BI kit',
    src: 'Sources: “Music &amp; Mental Health Survey Results” (Catherine Rasgaitis, Kaggle, 2022, public domain CC0); “Spotify Songs” (TidyTuesday, 21/01/2020, Spotify API data via spotifyr).',
    resp: 'respondents', decade: (d) => `${d}s`, min: 'min', vsAll: 'average, all decades',
  },
};
initChrome(DICT);
const T = (k) => DICT[L()][k];
const D = await fetch('data/musique.json').then((r) => r.json());
const G = () => D.genres[L()];
const P = (x, d = 0) => (L() === 'fr' ? `${fmt(x * 100, d)} %` : `${fmt(x * 100, d)}%`);
const bandOf = (age) => [[10, 17], [18, 24], [25, 34], [35, 49], [50, 99]].findIndex(([a, b]) => age >= a && age <= b);

function renderYou() {
  const birth = +document.getElementById('birth').value;
  document.getElementById('birth-v').textContent = birth;
  const age = NOW - birth, bi = bandOf(age);
  if (bi < 0) {
    document.getElementById('you-band').textContent = T('tooYoung'); document.getElementById('you-band-t').textContent = ''; document.getElementById('you-fav').innerHTML = '';
  } else {
    const b = D.by_band[bi];
    document.getElementById('you-band').textContent = T('youBand')(age, b.band);
    document.getElementById('you-band-t').innerHTML = T('youBandT')(b.n);
    const top = b.fav.map((n, k) => ({ k, n })).sort((x, y) => y.n - x.n).slice(0, 5);
    barsH(document.getElementById('you-fav'), top.map(({ k, n }) => ({ label: G()[k], value: n / b.n })), { format: (v) => P(v), labelW: 150, max: 0.5 });
  }
  const dec = Math.max(1960, Math.min(2010, Math.floor((birth + 18) / 10) * 10));
  const dd = D.decades.find((x) => x.decade === dec);
  document.getElementById('you-dec').textContent = T('youDec')(dec);
  document.getElementById('you-dec-t').innerHTML = T('youDecT')(dd.n);
  const avg = (f) => D.decades.reduce((s, x) => s + x[f], 0) / D.decades.length;
  barsH(document.getElementById('you-feat'), ['energy', 'danceability', 'valence', 'acousticness'].map((f) => ({
    label: T('feat')[f], value: dd[f], color: 'var(--d2)', tip: `<b>${T('feat')[f]}</b><br>${fmt(dd[f], 2)} · ${T('vsAll')} ${fmt(avg(f), 2)}`,
  })), { format: (v) => fmt(v, 2), labelW: 120, max: 1, row: 26 });
  document.getElementById('you-top').innerHTML = dd.top.map((t) => `<li>♪ <b>${t.title.replace(/ - \d{4} (Remaster|Mix).*$/i, '')}</b><i>${t.artist}, ${t.year}</i></li>`).join('');
}

function render() {
  renderYou();
  // 01 Heatmap : genres × tranches
  const order = G().map((_, k) => k).sort((a, b) => D.by_band[1].listen[b] - D.by_band[1].listen[a]);
  heat(document.getElementById('heat'), order.map((k) => D.by_band.map((b) => b.listen[k])), {
    rows: order.map((k) => G()[k]), cols: D.bands, labelW: 170, cell: 26, aria: T('c1.t'),
    tip: (r, c, v) => `<b>${G()[order[r]]} · ${D.bands[c]}</b><br>${P(v)} (${D.by_band[c].n} ${T('resp')})`,
  });
  document.getElementById('heat-n').textContent = T('heatN')(D.by_band.map((b) => `${b.band} : ${b.n}`).join(', '));
  // 02 Corrélations âge / genre
  const corr = D.age_corr.map((v, k) => ({ label: G()[k], value: v })).sort((a, b) => b.value - a.value);
  barsDiv(document.getElementById('corr'), corr, { format: (v) => (v > 0 ? '+' : '') + fmt(v, 2), labelW: 170, left: T('younger'), right: T('older') });
  // 03 Habitudes
  const y = D.by_band;
  const young = [y[0], y[1]], old = [y[2], y[3], y[4]];
  const med = (arr) => fmt(arr.reduce((s, b) => s + b.hours * b.n, 0) / arr.reduce((s, b) => s + b.n, 0), 1);
  document.getElementById('c3p').innerHTML = T('c3p')(med(young), med(old), P(y[0].exploratory), P(y[4].exploratory));
  barsH(document.getElementById('explo'), y.map((b) => ({ label: b.band, value: b.exploratory, tip: `<b>${b.band}</b><br>${P(b.exploratory)} · ${b.n} ${T('resp')}` })), { format: (v) => P(v), labelW: 60, max: 1 });
  const share = (b, key) => (b.service[key] || 0) / b.n;
  const sv = [
    { name: T('spotify'), color: 'var(--d3)', values: y.map((b) => share(b, 'Spotify') * 100) },
    { name: T('youtube'), color: 'var(--d1)', values: y.map((b) => share(b, 'YouTube Music') * 100) },
    { name: T('none'), color: 'var(--d2)', values: y.map((b) => share(b, 'I do not use a streaming service.') * 100) },
  ];
  lines(document.getElementById('service'), D.bands, sv, { height: 220, yMin: 0, format: (v) => P(v / 100) });
  document.getElementById('service-l').innerHTML = sv.map((s) => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join('');
  // 04 Décennies
  const decs = D.decades.map((x) => T('decade')(x.decade));
  const fs = [['energy', 'var(--d1)'], ['danceability', 'var(--d3)'], ['valence', 'var(--d2)']].map(([f, c]) => ({ name: T('feat')[f], color: c, values: D.decades.map((x) => x[f]) }));
  lines(document.getElementById('feat'), decs, fs, { height: 240, yMin: 0.4, format: (v) => fmt(v, 2) });
  document.getElementById('feat-l').innerHTML = fs.map((s) => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join('');
  columns(document.getElementById('dur'), D.decades.map((x) => ({ label: T('decade')(x.decade), value: x.duration, tip: `<b>${T('decade')(x.decade)}</b><br>${fmt(x.duration, 2)} ${T('min')} · ${fmt(x.n)} titres` })), { height: 150, showValues: true, format: (v) => fmt(v, 1), every: 1 });
  lines(document.getElementById('loud'), decs, [{ name: 'dB', color: 'var(--d2)', values: D.decades.map((x) => x.loudness) }], { height: 140, format: (v) => `${fmt(v, 1)} dB` });
  // 05 Bien-être
  const wb = [...D.wellbeing].sort((a, b) => b.improve - a.improve);
  barsH(document.getElementById('wb'), wb.map((w) => ({ label: G()[w.genre], value: w.improve, color: 'var(--d3)', tip: `<b>${G()[w.genre]}</b><br>${P(w.improve)} · ${w.n} ${T('resp')}` })), { format: (v) => P(v), labelW: 170, max: 1 });
  document.getElementById('c5p').innerHTML = T('c5p')(P(D.wellbeing_all.improve), fmt(D.hours_corr_anx, 2));
}
document.getElementById('birth').addEventListener('input', renderYou);
render();
onLang(render);
onResize(render);
