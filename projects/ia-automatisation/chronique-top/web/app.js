// Le journal du Top : affiche la dernière édition écrite par l'automate n8n, ses mesures et les archives.
import { initChrome, onLang, L, fmt, barsH, lines, onResize } from '../data-commun/kit.js';
import { createPlayer } from './player.js';

const DICT = {
  fr: {
    title: 'La chronique du Top · Automate n8n', back: 'Mes projets', theme: 'Changer de thème',
    kicker: 'Automatisation · n8n · Deezer', h1: 'La chronique <em>du Top.</em>',
    lead: 'Le Top France Deezer, lu et raconté par un automate n8n, chaque lundi et mercredi à 14 h.',
    'cta.c': 'Dans les coulisses', 'cta.g': 'Le workflow sur GitHub',
    src: 'Classement : playlist « Top France » de Deezer, via son API publique. Chronique écrite par une IA à partir des seuls faits calculés par l’automate ; à défaut, un texte de secours est composé à partir des mêmes faits.',
    edition: (d) => `Édition du ${d}`, n1: 'Numéro un', by: 'Chronique écrite par', lang: '',
    auteurs: { groq: 'GPT-OSS 120B via Groq', 'groq-secours': 'GPT-OSS 20B via Groq (plan B)', modele: 'le texte de secours, sans IA' },
    k: ['durée moyenne d’un titre', 'sortis il y a moins d’un an', 'paroles explicites', 'âge médian d’un titre', 'nouveaux titres depuis la dernière édition'], nums: 'En chiffres', numsS: 'Les 100 titres du Top, mesurés par l’automate',
    min: 'min', months: (m) => (m < 24 ? `${fmt(m, 0)} mois` : `${fmt(m / 12, 0)} ans`),
    top: 'Le top 10', topS: 'Évolution depuis l’édition précédente', genres: 'Les genres du Top', genresS: 'Nombre de titres sur 100, genre de l’album selon Deezer',
    nouveau: 'nouveau', stable: '=', first: 'première édition',
    trends: 'Les tendances, édition après édition', trendsS: 'Part du Top, en %', wait: 'La courbe se dessinera dès la deuxième édition, lundi prochain.', tRecent: 'Sortis il y a moins d’un an', tExpl: 'Paroles explicites', tRap: 'Rap / hip-hop',
    'pl.region': 'Lecteur', 'pl.play': 'Lecture', 'pl.pause': 'Pause', 'pl.prev': 'Titre précédent', 'pl.next': 'Titre suivant', 'pl.close': 'Fermer le lecteur',
    'pl.with': 'Écouter avec', 'pl.embed': 'Lecteur de la plateforme',
    'ch.h': 'Comment voulez-vous écouter ?', 'ch.p': 'Connectez une application pour entendre les titres en entier, directement dans le lecteur du site. Le son est diffusé par la plateforme choisie.',
    'ch.spotify': 'Titres complets · compte Premium', 'ch.connecte': 'Connecté · titres complets', 'ch.youtube': 'Titres complets · sans compte', 'ch.deezer': 'Lecteur Deezer · complet si vous y êtes connecté', 'ch.apple': 'Lecteur Apple · complet si vous êtes abonné',
    'ch.bientot': 'Bientôt disponible', 'ch.non': 'Je ne souhaite pas me connecter · extraits de 30 s', 'ch.deco': 'Se déconnecter de Spotify', 'ch.deconnecte': 'Spotify est déconnecté. Retour aux extraits.',
    'ch.pret': (p) => `C’est prêt : touchez un titre pour l’écouter avec ${p}.`, 'ch.spOk': 'Spotify est connecté : touchez un titre pour l’écouter en entier.', 'ch.spRefus': 'La connexion Spotify n’a pas abouti. Les extraits restent disponibles.',
    'sp.introuvable': 'Ce titre est introuvable sur Spotify.',
    'sp.err': { premium: 'Spotify demande un compte Premium pour jouer les titres sur un site. Retour aux extraits.', autorise: 'Ce compte Spotify n’est pas encore autorisé sur ce site (application en test). Retour aux extraits.', auth: 'Votre session Spotify a expiré : reconnectez-vous. Retour aux extraits.', navigateur: 'Ce navigateur ne permet pas la lecture Spotify. Retour aux extraits.', autre: 'Spotify n’a pas pu lancer la lecture. Retour aux extraits.' },
    'pl.src': { extrait: 'Extraits (30 s)', spotify: 'Spotify', deezer: 'Deezer', apple: 'Apple Music', youtube: 'YouTube Music' },
    'pl.noPreview': 'Pas d’extrait disponible pour ce titre.', 'pl.tap': 'Touchez lecture pour lancer l’extrait.', 'pl.notFound': (p) => `Ce titre n’a pas encore de lien direct vers ${p}.`, 'pl.search': (p) => `Le chercher sur ${p}`,
    listen: (t) => `Écouter « ${t} »`, ecoute: 'Cliquez sur un titre pour l’écouter. Extraits de 30 s par défaut ; avec Spotify, Deezer, Apple Music ou YouTube Music (menu du lecteur), le morceau entier si vous êtes connecté à ce service dans ce navigateur.',
    archive: 'Les éditions précédentes', titres: 'titres',
    empty: 'Première édition imminente', emptyP: 'L’automate publie sa première chronique ce mercredi à 14 h, puis chaque lundi et mercredi. En attendant, découvrez comment il fonctionne dans les coulisses.',
    G: { 'Rap/Hip Hop': 'Rap / hip-hop', Pop: 'Pop', 'African Music': 'Musique africaine', Alternative: 'Alternatif', Electro: 'Électro', 'Non renseigné': 'Non renseigné', Rock: 'Rock', 'R&B': 'R&B', Country: 'Country', Dance: 'Dance', Reggae: 'Reggae', 'Latin Music': 'Musique latine', Jazz: 'Jazz', 'Films/Games': 'Films et jeux', Classical: 'Classique', 'Chanson française': 'Chanson française' },
  },
  en: {
    title: 'The Top chronicle · n8n automation', back: 'My projects', theme: 'Toggle theme',
    kicker: 'Automation · n8n · Deezer', h1: 'The chronicle <em>of the Top.</em>',
    lead: 'Deezer’s Top France chart, read and told by an n8n automation every Monday and Wednesday at 2 pm.',
    'cta.c': 'Behind the scenes', 'cta.g': 'The workflow on GitHub',
    src: 'Chart: Deezer’s “Top France” playlist, via its public API. Chronicle written by an AI from the facts computed by the automation only; failing that, a fallback text is built from the same facts.',
    edition: (d) => `Edition of ${d}`, n1: 'Number one', by: 'Chronicle written by', lang: 'The chronicle is written in French.',
    auteurs: { groq: 'GPT-OSS 120B via Groq', 'groq-secours': 'GPT-OSS 20B via Groq (plan B)', modele: 'the fallback text, no AI' },
    k: ['average track length', 'released less than a year ago', 'explicit lyrics', 'median track age', 'new tracks since the last edition'], nums: 'In figures', numsS: 'The 100 tracks of the chart, measured by the automation',
    min: 'min', months: (m) => (m < 24 ? `${fmt(m, 0)} months` : `${fmt(m / 12, 0)} years`),
    top: 'The top 10', topS: 'Change since the previous edition', genres: 'Genres in the chart', genresS: 'Number of tracks out of 100, album genre according to Deezer',
    nouveau: 'new', stable: '=', first: 'first edition',
    trends: 'Trends, edition after edition', trendsS: 'Share of the chart, in %', wait: 'The curve will appear from the second edition, next Monday.', tRecent: 'Released less than a year ago', tExpl: 'Explicit lyrics', tRap: 'Rap / hip-hop',
    'pl.region': 'Player', 'pl.play': 'Play', 'pl.pause': 'Pause', 'pl.prev': 'Previous track', 'pl.next': 'Next track', 'pl.close': 'Close the player',
    'pl.with': 'Listen with', 'pl.embed': 'Platform player',
    'ch.h': 'How would you like to listen?', 'ch.p': 'Connect an app to hear full tracks right in the site’s player. The sound is streamed by the platform you choose.',
    'ch.spotify': 'Full tracks · Premium account', 'ch.connecte': 'Connected · full tracks', 'ch.youtube': 'Full tracks · no account', 'ch.deezer': 'Deezer player · full if signed in', 'ch.apple': 'Apple player · full if subscribed',
    'ch.bientot': 'Coming soon', 'ch.non': 'I don’t want to sign in · 30 s previews', 'ch.deco': 'Disconnect Spotify', 'ch.deconnecte': 'Spotify is disconnected. Back to previews.',
    'ch.pret': (p) => `All set: tap a track to listen with ${p}.`, 'ch.spOk': 'Spotify is connected: tap a track to hear it in full.', 'ch.spRefus': 'The Spotify sign-in didn’t go through. Previews are still available.',
    'sp.introuvable': 'This track can’t be found on Spotify.',
    'sp.err': { premium: 'Spotify requires a Premium account to play tracks on a website. Back to previews.', autorise: 'This Spotify account isn’t authorized on this site yet (app in test mode). Back to previews.', auth: 'Your Spotify session expired: please sign in again. Back to previews.', navigateur: 'This browser can’t play Spotify. Back to previews.', autre: 'Spotify couldn’t start playback. Back to previews.' },
    'pl.src': { extrait: 'Previews (30 s)', spotify: 'Spotify', deezer: 'Deezer', apple: 'Apple Music', youtube: 'YouTube Music' },
    'pl.noPreview': 'No preview available for this track.', 'pl.tap': 'Tap play to start the preview.', 'pl.notFound': (p) => `This track has no direct ${p} link yet.`, 'pl.search': (p) => `Search it on ${p}`,
    listen: (t) => `Play “${t}”`, ecoute: 'Click a track to play it. 30-second previews by default; with Spotify, Deezer, Apple Music or YouTube Music (player menu), the full song if you are signed in to that service in this browser.',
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
  const eq = '<span class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
  if (!J?.editions?.length) {
    host.innerHTML = `<div class="empty"><h2>${eq}${T('empty')}</h2><p>${T('emptyP')}</p></div>`;
    return;
  }
  const e = J.editions[0], m = e.mesures, n1 = e.top?.[0];
  // Deezer sert aussi la pochette en 500 × 500 : plus nette pour le grand format du numéro un.
  const big = (u) => String(u || '').replace('/250x250-', '/500x500-');
  const cover = (u, cls = '') => (u ? `<img src="${esc(u)}" alt="" loading="lazy" ${cls} />` : '<span class="ph"></span>');
  const nums = [
    [`${fmt(m.duree_moyenne_min, 2)} ${T('min')}`, 0], [P(m.part_moins_un_an), 1], [P(m.part_explicite), 2],
    m.nouveaux == null ? [T('months')(m.age_median_mois), 3] : [fmt(m.nouveaux), 4],
  ];
  host.innerHTML = `
    <article class="ed">
      <p class="ed-date">${eq}${esc(T('edition')(day(e.date)))}</p>
      <div class="n1"><button type="button" class="n1-play" data-play="0" aria-label="${esc(T('listen')(e.faits.numero_un.titre))}">${cover(big(n1?.pochette))}<span class="pb" aria-hidden="true"></span></button>
        <div><p class="n1-l">${T('n1')}</p><h2 class="n1-t">${esc(e.faits.numero_un.titre)}</h2><p class="n1-a">${esc(e.faits.numero_un.artiste)}</p></div>
      </div>
      <div class="chron">${e.chronique.split(/\n+/).map((p) => `<p>${esc(p)}</p>`).join('')}
        <p class="by"><i></i>${T('by')} <b>${esc(T('auteurs')[e.auteur] || e.auteur)}</b>${T('lang') ? ` · ${T('lang')}` : ''}</p>
      </div>
    </article>
    <section class="blk"><h2>${T('top')}</h2><p class="sub">${e.precedente ? T('topS') : T('first')}</p>
      <ol class="top10">${e.top.slice(0, 10).map((t, k) => `<li><button type="button" class="tr" data-play="${k}" aria-label="${esc(T('listen')(t.titre))}"><span class="p">${t.position}</span><span class="cv">${cover(t.pochette, 'width="40" height="40"')}<span class="pb" aria-hidden="true"></span></span><span class="t"><b>${esc(t.titre)}</b><span>${esc(t.artiste)}</span></span>${evo(t)}</button></li>`).join('')}</ol>
      <p class="hint-l">${T('ecoute')}</p>
    </section>
    <section class="blk"><h2>${T('nums')}</h2><p class="sub">${T('numsS')}</p>
      <div class="nums">${nums.map(([v, i]) => `<div><b>${v}</b><span>${T('k')[i]}</span></div>`).join('')}</div>
    </section>
    <section class="blk duo">
      <div><h3>${T('genres')}</h3><p class="sub">${T('genresS')}</p><div id="genres"></div></div>
      <div><h3>${T('trends')}</h3><p class="sub">${T('trendsS')}</p><div id="trends"></div><div class="legend" id="trends-l"></div></div>
    </section>
    ${J.editions.length > 1 ? `<section class="blk"><h2>${T('archive')}</h2><div class="archive">${J.editions.slice(1).map((x) => `<details><summary>${esc(day(x.date))}<span>n° 1 : « ${esc(x.faits.numero_un.titre)} » · ${esc(x.faits.numero_un.artiste)}</span></summary>${x.chronique.split(/\n+/).map((p) => `<p>${esc(p)}</p>`).join('')}</details>`).join('')}</div></section>` : ''}`;
  player.setTracks(e.top.slice(0, 10));
  host.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', () => player.toggleOrPlay(Number(b.dataset.play))));
  mark();
  barsH(document.getElementById('genres'), m.genres.map(([g, n]) => ({ label: gName(g), value: n, tip: `<b>${esc(gName(g))}</b><br>${n} ${T('titres')}` })), { labelW: 150 });
  if (J.editions.length < 2) { document.getElementById('trends').innerHTML = `<p class="wait">${T('wait')}</p>`; return; }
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
// Le titre en cours d'écoute est signalé dans la liste
let enCours = [-1, false];
function mark(k = enCours[0], p = enCours[1]) {
  enCours = [k, p];
  document.querySelectorAll('[data-play]').forEach((b) => {
    const on = Number(b.dataset.play) === k;
    b.classList.toggle('on', on);
    b.classList.toggle('ing', on && p);
  });
}
const player = createPlayer({ T, onChange: (k, p) => mark(k, p) });
render();
onLang(() => { render(); player.refresh(); });
onResize(render);
