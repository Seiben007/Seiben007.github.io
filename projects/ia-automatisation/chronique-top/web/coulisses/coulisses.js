// Les coulisses de l'automate : schéma du workflow n8n, explication de chaque nœud
// et vraies données de la dernière exécution (écrites par scripts/publier.mjs).
import { initChrome, onLang, L, fmt, el, onResize } from '../../data-commun/kit.js';

const REPO = 'https://github.com/Seiben007/Seiben007.github.io';
const DIR = `${REPO}/blob/main/projects/ia-automatisation/chronique-top`;

// Ce que fait chaque nœud, et pourquoi (clé : nom du nœud dans n8n)
const STEPS = {
  fr: {
    'Chaque mercredi, 14 h': ['Le déclencheur', 'GitHub Actions lance l’automate à heure fixe (une expression <code>cron</code>). Dans n8n, c’est un déclencheur manuel : c’est GitHub qui « appuie sur le bouton ».', 'Pas de serveur allumé jour et nuit à attendre l’heure : l’automate n’existe que le temps de son exécution, ce qui le rend gratuit.'],
    'Lundi et mercredi, 14 h': ['Le déclencheur', 'GitHub Actions lance l’automate à heure fixe (une expression <code>cron</code>). Dans n8n, c’est un déclencheur manuel : c’est GitHub qui « appuie sur le bouton ».', 'Pas de serveur allumé jour et nuit à attendre l’heure : l’automate n’existe que le temps de son exécution, ce qui le rend gratuit.'],
    'Top France Deezer': ['Requête HTTP', 'Demande à l’API publique de Deezer les <strong>100 titres</strong> de la playlist « Top France ». Une seule requête, sans clé d’API.', 'Deezer renvoie un tableau de titres avec leur durée, leurs paroles explicites et leur album, mais pas leur date de sortie ni leur genre.'],
    'Une ligne par titre': ['Code JavaScript', 'Transforme la réponse (un tableau de 100 titres) en <strong>100 items n8n</strong>, en gardant seulement les champs utiles : position, titre, artiste, durée, paroles explicites, album.', 'Dans n8n, chaque nœud traite ses items un par un : découper la liste permet au nœud suivant de faire une requête par titre.'],
    'Fiche de chaque album': ['Requête HTTP × 100', 'Pour chaque titre, va chercher la fiche de son album : <strong>date de sortie et genre</strong>. Les requêtes partent par paquets de 10, avec 1,2 s de pause entre deux paquets.', 'Les paquets respectent la limite de l’API (50 requêtes toutes les 5 s). Si une fiche échoue, le titre continue sans genre plutôt que de bloquer toute l’exécution.'],
    'Édition précédente': ['Requête HTTP (une seule fois)', 'Relit la dernière édition publiée, directement dans le dépôt GitHub. Réglé sur « exécuter une seule fois » malgré les 100 items reçus.', 'L’automate a une <strong>mémoire sans base de données</strong> : son propre journal publié. Une réponse 404 signifie simplement « première édition ».'],
    'Comparer et mesurer': ['Code JavaScript', 'Le cœur analytique : associe chaque titre à son album, puis calcule les <strong>entrées, sorties et plus fortes montées</strong> depuis l’édition précédente, la durée moyenne, la part de titres récents et explicites, l’âge médian et les genres.', 'Ces faits, et eux seuls, seront donnés à l’IA : les chiffres de la chronique viennent du calcul, pas du modèle.'],
    'Rédaction de la chronique (IA)': ['Requête HTTP → IA', 'Envoie les faits à <strong>GPT-OSS 120B (modèle ouvert d’OpenAI) via Groq</strong>, avec une consigne : une chronique radio de 120 à 180 mots, sans inventer aucun chiffre, titre ni artiste.', 'Groq offre un accès gratuit et très rapide à un grand modèle ouvert ; la clé est lue dans les secrets du dépôt au moment de l’exécution, jamais écrite dans le workflow.'],
    'Chronique reçue ?': ['Condition (If)', 'Vérifie que l’IA a bien répondu. <strong>Vrai</strong> : on passe à la mise en page. <strong>Faux</strong> : on bascule sur le plan B.', 'Un service externe peut tomber : la chronique doit paraître quand même.'],
    'Plan B : modèle léger': ['Requête HTTP → IA de secours', 'Un second modèle, <strong>GPT-OSS 20B</strong>, plus léger et avec son propre quota gratuit, appelé <strong>seulement si la première a échoué</strong>, avec la même consigne et les mêmes faits.', 'Deux modèles aux quotas séparés, puis un texte de secours : l’automate publie toujours, même si une IA est saturée.'],
    'Mise en page de l’édition': ['Code JavaScript', 'Contrôle la chronique (longueur, mention du numéro un). Si elle ne passe pas, un <strong>texte de secours</strong> est composé à partir des faits. Puis l’édition est ajoutée en tête du journal, avec l’historique.', 'Dernier garde-fou contre une réponse vide ou hors sujet : on ne publie jamais un texte non vérifié.'],
  },
  en: {
    'Chaque mercredi, 14 h': ['The trigger', 'GitHub Actions starts the automation at a fixed time (a <code>cron</code> expression). In n8n it is a manual trigger: GitHub “presses the button”.', 'No server running day and night waiting for the time: the automation only exists while it runs, which makes it free.'],
    'Lundi et mercredi, 14 h': ['The trigger', 'GitHub Actions starts the automation at a fixed time (a <code>cron</code> expression). In n8n it is a manual trigger: GitHub “presses the button”.', 'No server running day and night waiting for the time: the automation only exists while it runs, which makes it free.'],
    'Top France Deezer': ['HTTP request', 'Asks Deezer’s public API for the <strong>100 tracks</strong> of the “Top France” playlist. One request, no API key.', 'Deezer returns tracks with their length, explicit lyrics and album, but not their release date or genre.'],
    'Une ligne par titre': ['JavaScript code', 'Turns the response (an array of 100 tracks) into <strong>100 n8n items</strong>, keeping only the useful fields: position, title, artist, length, explicit lyrics, album.', 'In n8n, each node processes its items one by one: splitting the list lets the next node make one request per track.'],
    'Fiche de chaque album': ['HTTP request × 100', 'For each track, fetches its album page: <strong>release date and genre</strong>. Requests go in batches of 10, with a 1.2 s pause between batches.', 'Batches respect the API limit (50 requests every 5 s). If one page fails, the track carries on without a genre instead of blocking the whole run.'],
    'Édition précédente': ['HTTP request (once)', 'Reads the last published edition, straight from the GitHub repository. Set to “execute once” despite the 100 incoming items.', 'The automation has a <strong>memory without a database</strong>: its own published journal. A 404 simply means “first edition”.'],
    'Comparer et mesurer': ['JavaScript code', 'The analytical core: matches each track with its album, then computes <strong>new entries, exits and biggest climbs</strong> since the previous edition, average length, share of recent and explicit tracks, median age and genres.', 'These facts, and only these, are given to the AI: the numbers in the chronicle come from the computation, not from the model.'],
    'Rédaction de la chronique (IA)': ['HTTP request → AI', 'Sends the facts to <strong>GPT-OSS 120B (OpenAI’s open model) via Groq</strong>, with an instruction: a 120-180 word radio chronicle, inventing no number, title or artist.', 'Groq gives free, very fast access to a large open model; the key is read from the repository secrets at run time, never written in the workflow.'],
    'Chronique reçue ?': ['Condition (If)', 'Checks that the AI did answer. <strong>True</strong>: on to the layout. <strong>False</strong>: switch to plan B.', 'An external service can go down: the chronicle must still be published.'],
    'Plan B : modèle léger': ['HTTP request → fallback AI', 'A second model, <strong>GPT-OSS 20B</strong>, lighter and with its own free quota, called <strong>only if the first one failed</strong>, with the same instruction and facts.', 'Two models with separate quotas, then a fallback text: the automation always publishes, even if one AI is saturated.'],
    'Mise en page de l’édition': ['JavaScript code', 'Checks the chronicle (length, mention of the number one). If it fails, a <strong>fallback text</strong> is built from the facts. Then the edition is added at the top of the journal, with the history.', 'Last safeguard against an empty or off-topic answer: an unchecked text is never published.'],
  },
};

const DICT = {
  fr: {
    title: 'Dans les coulisses de l’automate | La chronique du Top', theme: 'Changer de thème',
    brand: 'La chronique <em>du Top</em>', 'tag.code': 'Code JavaScript', 'tag.cond': 'Condition et plan B',
    kicker: 'Dans les coulisses', h1: 'Un automate n8n, <em>étape par étape.</em>',
    lead: 'La chronique du Top est écrite par un workflow <strong>n8n</strong> de 10 nœuds, lancé chaque mercredi à 14 h par GitHub Actions. Voici chaque opération de la chaîne, ce qu’elle fait, pourquoi elle est là, et les vraies données de sa dernière exécution.',
    replay: '▶ Rejouer l’exécution', 'flow.t': 'Le workflow', 'flow.s': 'Le schéma tel qu’il apparaît dans n8n. Faites glisser pour vous y promener, zoomez avec + et −, touchez un nœud pour lire ce qu’il fait et ce qu’il a produit lors de la dernière exécution.', 'zin': 'Zoomer', 'zout': 'Dézoomer', 'zfit': 'Voir tout le schéma',
    'steps.t': 'Chaque opération, expliquée', 'steps.s': 'Pour chaque nœud : son rôle, pourquoi il est là, et les vraies données qui l’ont traversé.',
    'gh.t': 'Autour de n8n : GitHub Actions', 'gh.s': 'n8n n’a pas de serveur allumé en permanence : GitHub Actions l’installe, le lance, puis publie le résultat. Gratuit pour un dépôt public.',
    'why.t': 'Les choix techniques', 'files.t': 'Les fichiers', 'files.s': 'Tout est versionné dans le dépôt : le workflow s’importe tel quel dans n8n (Menu → Import from file).',
    foot: 'n8n Community Edition (licence Sustainable Use, gratuite en auto-hébergement), API publique de Deezer, Groq (modèles GPT-OSS) pour l’écriture.',
    last: 'Dernière exécution', dur: 'durée totale', nodes: 'nœuds exécutés', status: 'statut', ok: 'réussie', log: 'Journal GitHub Actions', none: 'Pas encore d’exécution publiée : la première a lieu ce mercredi à 14 h.',
    why: 'Pourquoi', out: 'Ce qui est sorti du nœud (dernière exécution)', code: 'Voir le code JavaScript du nœud', notRun: 'Non exécuté lors de la dernière exécution (branche non prise).',
    items: (i, o) => `${i} item${i > 1 ? 's' : ''} en entrée → ${o} en sortie`, ms: (m) => (m >= 1000 ? `${fmt(m / 1000, 1)} s` : `${m} ms`),
    yes: 'vrai', no: 'faux',
    gh: [
      '<strong>Le bon créneau.</strong> GitHub planifie en heure UTC : deux créneaux sont déclarés (12 h et 13 h UTC) et la première étape ne garde que celui qui tombe à 14 h à Paris, été comme hiver.',
      '<strong>Installer n8n.</strong> <code>npm ci</code> : l’édition Community, gratuite et open source, avec des versions figées par un <code>package-lock.json</code> pour que l’installation soit identique à chaque lancement.',
      '<strong>Importer le workflow.</strong> <code>n8n import:workflow --input=workflow.json</code> : le fichier versionné dans le dépôt.',
      '<strong>L’exécuter.</strong> <code>n8n execute --id chroniqueTop01 --rawOutput</code> : n8n déroule les 10 nœuds et renvoie le détail complet de l’exécution.',
      '<strong>Publier.</strong> Un petit script lit ce détail, écrit le journal et la trace de cette page, puis l’action commite l’édition et redéploie le site.',
    ],
    whyCards: [
      ['0 €', 'n8n Community en auto-hébergement est gratuit ; GitHub Actions, l’API Deezer et l’offre gratuite de Groq le sont aussi. L’essai de n8n Cloud, lui, s’arrête après 14 jours.'],
      ['Aucune clé dans le code', 'Deezer n’en demande pas ; la clé de Groq est rangée dans les secrets chiffrés du dépôt et n’apparaît jamais dans le workflow, ni dans la trace publiée.'],
      ['Des faits, pas d’hallucinations', 'Les chiffres sont calculés en JavaScript ; l’IA ne fait que rédiger. Un contrôle final remplace toute chronique suspecte par un texte de secours.'],
      ['Versionné', 'Le workflow est un fichier JSON généré depuis un script lisible : chaque modification passe par Git, avec son historique.'],
    ],
    files: [['workflow.json', 'Le workflow n8n (à importer)'], ['build-workflow.mjs', 'Le workflow en clair, nœud par nœud'], ['scripts/publier.mjs', 'Le script de publication'], ['gh', 'L’action GitHub planifiée']],
  },
  en: {
    title: 'Behind the scenes of the automation | The Top chronicle', theme: 'Toggle theme',
    brand: 'The <em>Top</em> chronicle', 'tag.code': 'JavaScript code', 'tag.cond': 'Condition and plan B',
    kicker: 'Behind the scenes', h1: 'An n8n automation, <em>step by step.</em>',
    lead: 'The Top chronicle is written by a 10-node <strong>n8n</strong> workflow, started every Wednesday at 2 pm by GitHub Actions. Here is every operation in the chain, what it does, why it is there, and the real data from its last run.',
    replay: '▶ Replay the run', 'flow.t': 'The workflow', 'flow.s': 'The diagram as it appears in n8n. Drag to move around, zoom with + and −, tap a node to read what it does and what it produced during the last run.', 'zin': 'Zoom in', 'zout': 'Zoom out', 'zfit': 'Show the whole diagram',
    'steps.t': 'Every operation, explained', 'steps.s': 'For each node: its role, why it is there, and the real data that went through it.',
    'gh.t': 'Around n8n: GitHub Actions', 'gh.s': 'n8n has no server running all the time: GitHub Actions installs it, runs it, then publishes the result. Free for a public repository.',
    'why.t': 'Technical choices', 'files.t': 'The files', 'files.s': 'Everything is versioned in the repository: the workflow can be imported as is into n8n (Menu → Import from file).',
    foot: 'n8n Community Edition (Sustainable Use licence, free when self-hosted), Deezer public API, Groq (GPT-OSS models) for writing.',
    last: 'Last run', dur: 'total time', nodes: 'nodes executed', status: 'status', ok: 'success', log: 'GitHub Actions log', none: 'No published run yet: the first one happens this Wednesday at 2 pm.',
    why: 'Why', out: 'What came out of the node (last run)', code: 'See the node’s JavaScript code', notRun: 'Not executed during the last run (branch not taken).',
    items: (i, o) => `${i} item${i > 1 ? 's' : ''} in → ${o} out`, ms: (m) => (m >= 1000 ? `${fmt(m / 1000, 1)} s` : `${m} ms`),
    yes: 'true', no: 'false',
    gh: [
      '<strong>The right slot.</strong> GitHub schedules in UTC: two slots are declared (12:00 and 13:00 UTC) and the first step only keeps the one that falls at 2 pm in Paris, summer and winter.',
      '<strong>Install n8n.</strong> <code>npm ci</code>: the free, open source Community edition, with versions pinned by a <code>package-lock.json</code> so the install is identical on every run.',
      '<strong>Import the workflow.</strong> <code>n8n import:workflow --input=workflow.json</code>: the file versioned in the repository.',
      '<strong>Run it.</strong> <code>n8n execute --id chroniqueTop01 --rawOutput</code>: n8n goes through the 10 nodes and returns the full run details.',
      '<strong>Publish.</strong> A small script reads those details, writes the journal and this page’s trace, then the action commits the edition and redeploys the site.',
    ],
    whyCards: [
      ['€0', 'Self-hosted n8n Community is free; so are GitHub Actions, the Deezer API and Groq’s free tier. The n8n Cloud trial, on the other hand, stops after 14 days.'],
      ['No key in the code', 'Deezer needs none; the Groq key lives in the repository’s encrypted secrets and never appears in the workflow or in the published trace.'],
      ['Facts, not hallucinations', 'Numbers are computed in JavaScript; the AI only writes. A final check replaces any suspicious chronicle with a fallback text.'],
      ['Versioned', 'The workflow is a JSON file generated from a readable script: every change goes through Git, with its history.'],
    ],
    files: [['workflow.json', 'The n8n workflow (to import)'], ['build-workflow.mjs', 'The workflow in plain code, node by node'], ['scripts/publier.mjs', 'The publishing script'], ['gh', 'The scheduled GitHub action']],
  },
};
initChrome(DICT);
const T = (k) => DICT[L()][k];
const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const get = (u) => fetch(u, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const [WF, RUN] = await Promise.all([get('../data/workflow.json'), get('../data/coulisses.json')]);
const byName = new Map((RUN?.nodes || []).map((n) => [n.name, n]));
// Noms des nœuds : en français dans n8n (ce sont leurs identifiants), traduits pour l'affichage en anglais
const NOMS_EN = {
  'Chaque mercredi, 14 h': 'Every Wednesday, 2 pm', 'Lundi et mercredi, 14 h': 'Every Wednesday, 2 pm', 'Top France Deezer': 'Deezer Top France', 'Une ligne par titre': 'One row per track',
  'Fiche de chaque album': 'Each album’s details', 'Édition précédente': 'Previous edition', 'Comparer et mesurer': 'Compare and measure',
  'Rédaction de la chronique (IA)': 'Writing the chronicle (AI)', 'Chronique reçue ?': 'Chronicle received?', 'Plan B : modèle léger': 'Plan B: lighter model',
  'Mise en page de l’édition': 'Edition layout',
};
const nom = (n) => (L() === 'en' && NOMS_EN[n]) || n;
const TYPE = { manualTrigger: '⏱', httpRequest: 'API', code: 'JS', if: '?' };
// Ordre de lecture : celui de l'exécution (le chemin principal, puis la branche de secours)
const order = WF.nodes.map((n) => n.name);
let selected = null;

function renderRun() {
  const h = document.getElementById('run-info');
  if (!RUN) { h.innerHTML = `<p class="sub" style="margin:0">${T('none')}</p>`; return; }
  const d = new Date(RUN.date).toLocaleString(L() === 'fr' ? 'fr-FR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
  const ran = RUN.nodes.filter((n) => n.executed).length;
  h.innerHTML = `<div class="run-stats">
    <div><span>${T('last')}</span><b>${esc(d)}</b></div>
    <div><span>${T('dur')}</span><b>${T('ms')(RUN.duree_ms)}</b></div>
    <div><span>${T('nodes')}</span><b>${ran} / ${RUN.nodes.length}</b></div>
    <div><span>${T('status')}</span><b>${RUN.statut === 'success' ? T('ok') : esc(RUN.statut)}</b></div>
    ${RUN.run_url ? `<div><span>&nbsp;</span><a href="${esc(RUN.run_url)}">${T('log')} ↗</a></div>` : ''}
  </div>`;
}

// Schéma : positions et liens repris tels quels du workflow n8n
const W = 150, H = 92;
// Zoom : le schéma est dessiné à sa vraie taille (× zoom) et défile horizontalement dans son cadre.
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 1.8];
let zoom = innerWidth < 720 ? 1 : 1.25;
let vbW0 = 0, vbH0 = 0;
const scroller = () => document.querySelector('.flow-scroll');
function applyZoom(keep) {
  const svg = document.querySelector('#flow svg'), sc = scroller();
  if (!svg) return;
  const mid = keep ? (sc.scrollLeft + sc.clientWidth / 2) / sc.scrollWidth : 0;
  svg.style.width = `${Math.round(vbW0 * zoom)}px`;
  svg.style.height = `${Math.round(vbH0 * zoom)}px`;
  if (keep) sc.scrollLeft = mid * sc.scrollWidth - sc.clientWidth / 2;
  document.getElementById('z-out').disabled = zoom <= ZOOMS[0];
  document.getElementById('z-in').disabled = zoom >= ZOOMS.at(-1);
}
function setZoom(dir) {
  if (dir === 0) zoom = Math.max(ZOOMS[0], Math.min(1, scroller().clientWidth / vbW0)); // tout voir
  else zoom = dir > 0 ? (ZOOMS.find((z) => z > zoom + 0.01) ?? zoom) : ([...ZOOMS].reverse().find((z) => z < zoom - 0.01) ?? zoom);
  applyZoom(dir !== 0);
}
// Centre un nœud dans le cadre (pendant la relecture, le cadre suit l'étape en cours)
function follow(name) {
  const sc = scroller(), g = document.querySelector(`.fn[data-name="${CSS.escape(name)}"]`);
  if (!sc || !g) return;
  const a = g.getBoundingClientRect(), b = sc.getBoundingClientRect();
  const left = sc.scrollLeft + (a.left + a.width / 2) - (b.left + b.width / 2);
  sc.scrollTo({ left, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
// Glisser à la souris pour se promener (au doigt, le défilement natif suffit)
function initPan() {
  const sc = scroller();
  let x0 = 0, l0 = 0, down = false, moved = false;
  sc.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || e.button) return; down = true; moved = false; x0 = e.clientX; l0 = sc.scrollLeft; });
  addEventListener('pointermove', (e) => {
    if (!down) return;
    if (Math.abs(e.clientX - x0) > 4) { moved = true; sc.classList.add('grab'); }
    if (moved) sc.scrollLeft = l0 - (e.clientX - x0);
  });
  addEventListener('pointerup', () => { down = false; sc.classList.remove('grab'); });
  sc.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  document.getElementById('z-in').addEventListener('click', () => setZoom(1));
  document.getElementById('z-out').addEventListener('click', () => setZoom(-1));
  document.getElementById('z-fit').addEventListener('click', () => setZoom(0));
}
function renderFlow() {
  const host = document.getElementById('flow');
  host.innerHTML = '';
  const xs = WF.nodes.map((n) => n.position[0]), ys = WF.nodes.map((n) => n.position[1]);
  const minX = Math.min(...xs), minY = Math.min(...ys), pad = 40;
  const sx = 1.0, vbW = (Math.max(...xs) - minX) * sx + W + pad * 2, vbH = Math.max(...ys) - minY + H + pad * 2 + 20;
  const svg = el('svg', { viewBox: `0 0 ${vbW} ${vbH}`, role: 'group', 'aria-label': T('flow.t') }, host);
  vbW0 = vbW; vbH0 = vbH;
  const P = Object.fromEntries(WF.nodes.map((n) => [n.name, { x: (n.position[0] - minX) * sx + pad, y: n.position[1] - minY + pad }]));
  const taken = (from, branch) => !RUN || ((byName.get(from)?.items_out || [])[branch] || 0) > 0;
  for (const [from, c] of Object.entries(WF.connections)) {
    c.main.forEach((targets, branch) => targets.forEach((t) => {
      const a = P[from], b = P[t.node];
      const x1 = a.x + W, y1 = a.y + H / 2 + (c.main.length > 1 ? (branch ? 14 : -14) : 0), x2 = b.x, y2 = b.y + H / 2;
      el('path', { d: `M${x1},${y1} C${x1 + 40},${y1} ${x2 - 40},${y2} ${x2},${y2}`, class: taken(from, branch) ? 'wire' : 'wire off', id: `w-${order.indexOf(from)}-${order.indexOf(t.node)}` }, svg);
      if (c.main.length > 1) el('text', { x: x1 + 6, y: y1 + (branch ? 16 : -6), class: 'wl' }, svg).textContent = branch ? T('no') : T('yes');
    }));
  }
  WF.nodes.forEach((n, i) => {
    const p = P[n.name], r = byName.get(n.name), t = n.type.replace('n8n-nodes-base.', '');
    const g = el('g', { class: `fn${RUN && !r?.executed ? ' skip' : ''}${selected === n.name ? ' sel' : ''}`, transform: `translate(${p.x},${p.y})`, tabindex: 0, role: 'button', 'aria-label': `${i + 1}. ${nom(n.name)}`, 'data-name': n.name }, svg);
    el('rect', { class: 'box', width: W, height: H, rx: 16 }, g);
    el('rect', { class: 'ico', x: W / 2 - 17, y: 10, width: 34, height: 26, rx: 8 }, g);
    el('text', { class: 'ico-t', x: W / 2, y: 28 }, g).textContent = TYPE[t] || '•';
    const words = nom(n.name).split(' '); let l1 = '', l2 = '';
    words.forEach((w) => { if ((l1 + ' ' + w).trim().length <= 19 && !l2) l1 = (l1 + ' ' + w).trim(); else l2 = (l2 + ' ' + w).trim(); });
    el('text', { class: 'nm', x: W / 2, y: 54 }, g).textContent = l1;
    if (l2) el('text', { class: 'nm', x: W / 2, y: 70 }, g).textContent = l2.length > 21 ? l2.slice(0, 20) + '…' : l2;
    if (r?.executed) el('text', { class: 'st', x: W / 2, y: H + 16 }, g).textContent = `${T('ms')(r.ms)} | ${r.items_out.reduce((s, v) => s + v, 0)} item${r.items_out.reduce((s, v) => s + v, 0) > 1 ? 's' : ''}`;
    const go = () => { select(n.name, true); };
    g.addEventListener('click', go);
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  });
  applyZoom(false);
  document.querySelectorAll('[data-z]').forEach((b) => b.setAttribute('aria-label', T(b.dataset.z)));
}

function select(name, scroll) {
  selected = name;
  document.querySelectorAll('.fn').forEach((g) => g.classList.toggle('sel', g.dataset.name === name));
  document.querySelectorAll('.step').forEach((s) => s.classList.toggle('sel', s.dataset.name === name));
  if (scroll) document.querySelector(`.step[data-name="${CSS.escape(name)}"]`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
}

function renderSteps() {
  const S = STEPS[L()];
  document.getElementById('steps').innerHTML = WF.nodes.map((n, i) => {
    const [ty, what, why] = S[n.name] || ['', '', ''];
    const r = byName.get(n.name);
    const meta = r?.executed ? `<div class="meta"><span>${T('ms')(r.ms)}</span><span>${T('items')(r.items_in, r.items_out.join(' / '))}</span></div>` : RUN ? `<p><em>${T('notRun')}</em></p>` : '';
    const sample = r?.executed && r.sample ? `<details><summary>${T('out')}</summary><pre>${esc(JSON.stringify(r.sample, null, 2))}</pre></details>` : '';
    const code = n.parameters?.jsCode ? `<details><summary>${T('code')}</summary><pre>${esc(n.parameters.jsCode)}</pre></details>` : '';
    return `<li class="step${RUN && !r?.executed ? ' skip' : ''}" data-name="${esc(n.name)}"><span class="n">${i + 1}</span><div class="body">
      <h3>${esc(nom(n.name))}</h3><p class="ty">${ty}</p><p>${what}</p><p><strong>${T('why')}${L() === 'fr' ? ' :' : ':'}</strong> ${why}</p>${meta}${sample}${code}</div></li>`;
  }).join('');
}

function renderRest() {
  document.getElementById('gh').innerHTML = T('gh').map((x) => `<li>${x}</li>`).join('');
  document.getElementById('why').innerHTML = T('whyCards').map(([a, b]) => `<div class="card"><p class="n">${a}</p><p>${b}</p></div>`).join('');
  document.getElementById('files').innerHTML = T('files').map(([f, l], i) => `<a class="btn${i ? '' : ' solid'}" href="${f === 'gh' ? `${REPO}/blob/main/.github/workflows/chronique-top.yml` : `${DIR}/${f}`}">${esc(l)}</a>`).join(' ');
}

// Rejouer : les nœuds s'allument dans l'ordre d'exécution, chacun le temps (compressé) qu'il a pris
let playing = false;
async function replay() {
  if (playing) return; playing = true;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const seq = WF.nodes.filter((n) => !RUN || byName.get(n.name)?.executed);
  // on amène le schéma à l'écran, puis le cadre suit chaque étape
  const card = document.querySelector('.flow-card'), rc = card.getBoundingClientRect();
  if (rc.top < 0 || rc.bottom > innerHeight) card.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  for (const n of seq) {
    const g = document.querySelector(`.fn[data-name="${CSS.escape(n.name)}"]`);
    g?.classList.add('lit'); select(n.name, false); follow(n.name);
    const ms = byName.get(n.name)?.ms ?? 300;
    await new Promise((r) => setTimeout(r, reduce ? 250 : 350 + Math.min(1400, Math.sqrt(ms) * 14)));
    g?.classList.remove('lit');
  }
  playing = false;
}
document.getElementById('replay').addEventListener('click', replay);

function render() { renderRun(); renderFlow(); renderSteps(); renderRest(); if (selected) select(selected, false); }
render();
initPan();
onLang(render);
onResize(renderFlow);
