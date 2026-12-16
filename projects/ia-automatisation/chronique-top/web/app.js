// Le journal du Top : affiche la dernière édition écrite par l'automate n8n, ses mesures et les archives.
import { initChrome, onLang, L, fmt, barsH, lines, onResize } from '../data-commun/kit.js';

const DICT = {
  fr: {
    title: 'La chronique du Top · Automate n8n', back: 'Mes projets', theme: 'Changer de thème',
    kicker: 'Automatisation · n8n · Deezer', h1: 'La chronique <em>du Top.</em>',
    lead: 'Chaque lundi et mercredi à 14 h, un automate n8n lit le Top France Deezer, le compare à l’édition précédente, mesure ce qui a bougé et confie l’écriture de la chronique à une IA. Personne n’appuie sur un bouton.',
    'cta.c': 'Dans les coulisses de l’automate →', 'cta.g': 'Le workflow sur GitHub',
    src: 'Classement : playlist « Top France » de Deezer, via son API publique. Chronique écrite par une IA à partir des seuls faits calculés par l’automate ; à défaut, un texte de secours est composé à partir des mêmes faits.',
    edition: (d) => `Édition du ${d}`, n1: 'Numéro un', by: 'Chronique écrite par', lang: '',
    auteurs: { 'github-models': 'GitHub Models (GPT-4.1 mini)', pollinations: 'Pollinations (IA, plan B)', modele: 'le texte de secours, sans IA' },
    k: ['durée moyenne d’un titre', 'sortis il y a moins d’un an', 'paroles explicites', 'âge médian d’un titre', 'nouveaux titres depuis la dernière édition'],
    min: 'min', months: (m) => (m < 24 ? `${fmt(m, 0)} mois` : `${fmt(m / 12, 0)} ans`),
    top: 'Le top 10', topS: 'Évolution depuis l’édition précédente', genres: 'Les genres du Top', genresS: 'Nombre de titres sur 100, genre de l’album selon Deezer',
    nouveau: 'nouveau', stable: '=', first: 'première édition',
    trends: 'Les tendances, édition après édition', trendsS: 'Part du Top, en %', tRecent: 'Sortis il y a moins d’un an', tExpl: 'Paroles explicites', tRap: 'Rap / hip-hop',
    archive: 'Les éditions précédentes', titres: 'titres',
    empty: 'Première édition imminente', emptyP: 'L’automate publie sa première chronique ce mercredi à 14 h, puis chaque lundi et mercredi. En attendant, découvrez comment il fonctionne dans les coulisses.',
    G: { 'Rap/Hip Hop': 'Rap / hip-hop', Pop: 'Pop', 'African Music': 'Musique africaine', Alternative: 'Alternatif', Electro: 'Électro', 'Non renseigné': 'Non renseigné', Rock: 'Rock', 'R&B': 'R&B', Country: 'Country', Dance: 'Dance', Reggae: 'Reggae', 'Latin Music': 'Musique latine', Jazz: 'Jazz', 'Films/Games': 'Films et jeux', Classical: 'Classique', 'Chanson française': 'Chanson française' },
  },
  en: {
    title: 'The Top chronicle · n8n automation', back: 'My projects', theme: 'Toggle theme',
    kicker: 'Automation · n8n · Deezer', h1: 'The chronicle <em>of the Top.</em>',
    lead: 'Every Monday and Wednesday at 2 pm, an n8n automation reads the Deezer Top France chart, compares it with the previous edition, measures what moved and has an AI write the chronicle. Nobody presses a button.',
    'cta.c': 'Behind the scenes of the automation →', 'cta.g': 'The workflow on GitHub',
    src: 'Chart: Deezer’s “Top France” playlist, via its public API. Chronicle written by an AI from the facts computed by the automation only; failing that, a fallback text is built from the same facts.',
    edition: (d) => `Edition of ${d}`, n1: 'Number one', by: 'Chronicle written by', lang: 'The chronicle is written in French.',
    auteurs: { 'github-models': 'GitHub Models (GPT-4.1 mini)', pollinations: 'Pollinations (AI, plan B)', modele: 'the fallback text, no AI' },
    k: ['average track length', 'released less than a year ago', 'explicit lyrics', 'median track age', 'new tracks since the last edition'],
    min: 'min', months: (m) => (m < 24 ? `${fmt(m, 0)} months` : `${fmt(m / 12, 0)} years`),
    top: 'The top 10', topS: 'Change since the previous edition', genres: 'Genres in the chart', genresS: 'Number of tracks out of 100, album genre according to Deezer',
    nouveau: 'new', stable: '=', first: 'first edition',
    trends: 'Trends, edition after edition', trendsS: 'Share of the chart, in %', tRecent: 'Released less than a year ago', tExpl: 'Explicit lyrics', tRap: 'Rap / hip-hop',
    archive: 'Previous editions', titres: 'tracks',
    empty: 'First edition coming soon', emptyP: 'The automation publishes its first chronicle this Wednesday at 2 pm, then every Monday and Wednesday. Meanwhile, see how it works behind the scenes.',
    G: { 'Rap/Hip Hop': 'Rap / hip-hop', 'African Music': 'African music', 'Latin Music': 'Latin music', 'Non renseigné': 'Not specified', 'Films/Games': 'Films and games' },
  },
};
initChrome(DICT);
const T = (k) => DICT[L()][k];
const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const P = (x) => (L() === 'fr' ? `${fmt(x * 100, 0)} %` : `${fmt(x * 100, 0)}%`);
const day = (iso, opts = {}) => new Date(iso).toLocaleDateString(L() === 'fr' ? 'fr-FR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris', ...opts });
const gName = (g) => T('G')[g] || g;
let J = null;
try { const r = await fetch('data/journal.json', { cache: 'no-cache' }); if (r.ok) J = await r.json(); } catch { /* pas encore d'édition */ }

function evo(t) {
  if (t.evolution == null) return '';
  if (t.evolution === 'nouveau') return `<span class="ev new">${T('nouveau')}</span>`;
  if (t.evolution > 0) return `<span class="ev up">▲ ${t.evolution}</span>`;
  if (t.evolution < 0) return `<span class="ev down">▼ ${-t.evolution}</span>`;
  return `<span class="ev">${T('stable')}</span>`;
}

function render() {
  const host = document.getElementById('journal');
  if (!J?.editions?.length) {
    host.innerHTML = `<div class="card empty"><h2>${T('empty')}</h2><p>${T('emptyP')}</p></div>`;
    return;
  }
  const e = J.editions[0], m = e.mesures;
  const kpis = [
    `${fmt(m.duree_moyenne_min, 2)} ${T('min')}`, P(m.part_moins_un_an), P(m.part_explicite), T('months')(m.age_median_mois),
    m.nouveaux == null ? '–' : fmt(m.nouveaux),
  ];
  host.innerHTML = `
    <div class="ed">
      <article class="card ed-main">
        <p class="ed-date">${esc(T('edition')(day(e.date)))}</p>
        <p class="ed-n1"><small>${T('n1')}</small>« ${esc(e.faits.numero_un.titre)} » · ${esc(e.faits.numero_un.artiste)}</p>
        <div class="ed-txt">${e.chronique.split(/\n+/).map((p) => `<p>${esc(p)}</p>`).join('')}</div>
        <p class="by"><i></i>${T('by')} <b>${esc(T('auteurs')[e.auteur] || e.auteur)}</b>${T('lang') ? ` · ${T('lang')}` : ''}</p>
      </article>
      <div class="card"><h3>${T('top')}</h3><p class="sub">${e.precedente ? T('topS') : T('first')}</p>
        <ol class="top10">${e.top.slice(0, 10).map((t) => `<li><span class="p">${t.position}</span>${t.pochette ? `<img src="${esc(t.pochette)}" alt="" loading="lazy" width="44" height="44" />` : '<span></span>'}<span class="t"><b>${esc(t.titre)}</b><span>${esc(t.artiste)}</span></span>${evo(t)}</li>`).join('')}</ol>
      </div>
    </div>
    <div class="kpis small">${kpis.map((v, i) => `<div class="card kpi"><span class="v">${v}</span><span class="l">${T('k')[i]}</span></div>`).join('')}</div>
    <div class="two">
      <div class="card"><h3>${T('genres')}</h3><p class="sub">${T('genresS')}</p><div id="genres"></div></div>
      <div class="card"><h3>${T('trends')}</h3><p class="sub">${T('trendsS')}</p><div id="trends"></div><div class="legend" id="trends-l"></div></div>
    </div>
    ${J.editions.length > 1 ? `<section class="sec"><h2>${T('archive')}</h2><div class="archive">${J.editions.slice(1).map((x) => `<details><summary>${esc(day(x.date))}<span>n° 1 : « ${esc(x.faits.numero_un.titre)} » · ${esc(x.faits.numero_un.artiste)}</span></summary>${x.chronique.split(/\n+/).map((p) => `<p>${esc(p)}</p>`).join('')}</details>`).join('')}</div></section>` : ''}`;
  barsH(document.getElementById('genres'), m.genres.map(([g, n]) => ({ label: gName(g), value: n, tip: `<b>${esc(gName(g))}</b><br>${n} ${T('titres')}` })), { labelW: 150 });
  const eds = [...J.editions].reverse();
  const rap = (x) => ((x.mesures.genres.find(([g]) => g === 'Rap/Hip Hop') || [0, 0])[1] / x.mesures.titres) * 100;
  const series = [
    { name: T('tRecent'), color: 'var(--d1)', values: eds.map((x) => x.mesures.part_moins_un_an * 100) },
    { name: T('tRap'), color: 'var(--d2)', values: eds.map(rap) },
    { name: T('tExpl'), color: 'var(--d3)', values: eds.map((x) => x.mesures.part_explicite * 100) },
  ];
  lines(document.getElementById('trends'), eds.map((x) => new Date(x.date).toLocaleDateString(L() === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' })), series, { height: 200, yMin: 0, format: (v) => `${fmt(v, 0)} %` });
  document.getElementById('trends-l').innerHTML = series.map((s) => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join('');
}
render();
onLang(render);
onResize(render);
