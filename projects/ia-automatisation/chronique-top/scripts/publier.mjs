// Après l'exécution de n8n : lit le résultat brut (n8n execute --rawOutput) et écrit
//   web/data/journal.json   : le journal (sortie du dernier nœud)
//   web/data/coulisses.json : la trace lisible de l'exécution, nœud par nœud, pour la page « coulisses »
// Usage : node scripts/publier.mjs run.json
import { readFileSync, writeFileSync } from 'node:fs';

const raw = readFileSync(process.argv[2], 'utf8');
// n8n écrit d'abord quelques lignes de journal, puis le JSON de l'exécution (première ligne qui commence par « { »)
// et, si un nœud a échoué, un message après lui : on ne garde que le bloc JSON (jusqu'à la dernière ligne « } »).
const start = raw.search(/^\{/m);
const end = raw.lastIndexOf('\n}');
const run = JSON.parse(raw.slice(start, end > start ? end + 2 : undefined));
const wf = JSON.parse(readFileSync(new URL('../workflow.json', import.meta.url), 'utf8'));
const runData = run.data.resultData.runData;
const out = (name, branch = 0) => runData[name]?.[0]?.data?.main?.[branch] || [];

// Le dernier nœud ajoute les liens d'écoute ; s'il manquait, l'édition de « Mise en page » suffit.
const final = out('Ajouter les liens')[0]?.json || out('Mise en page de l’édition')[0]?.json;
if (run.status !== 'success' || !final?.editions?.length) {
  const err = run.data.resultData.error;
  console.error('Exécution incomplète :', run.status, '| nœud :', run.data.resultData.lastNodeExecuted, '|', `${err?.message || ''} ${err?.description || ''}`.replace(/(?:gh[sopu]_|gsk_|AIza)[A-Za-z0-9_-]{20,}/g, '***').replace(/([?&]key=)[^&\s"]+/g, '$1***').slice(0, 400));
  process.exit(1);
}

// Échantillon lisible d'une sortie : chaînes coupées, tableaux réduits, pas de trace d'erreur ni de jeton
const clean = (v, depth = 0) => {
  if (typeof v === 'string') return v.replace(/(?:gh[sopu]_|gsk_)[A-Za-z0-9]{20,}/g, '***').replace(/accounts\/[0-9a-f]{32}/g, 'accounts/***').replace(/AIza[0-9A-Za-z_-]{20,}/g, '***').replace(/([?&]key=)[^&\s"]+/g, '$1***').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(0, 180);
  if (Array.isArray(v)) return depth > 2 ? `[${v.length} éléments]` : v.slice(0, 3).map((x) => clean(x, depth + 1)).concat(v.length > 3 ? [`… ${v.length - 3} de plus`] : []);
  if (v && typeof v === 'object') {
    if (depth > 3) return '{…}';
    return Object.fromEntries(Object.entries(v).filter(([k]) => !['stack', 'cause', 'config', 'request', 'headers', 'access_token'].includes(k)).slice(0, 14).map(([k, x]) => [k, clean(x, depth + 1)]));
  }
  return v;
};
// Quelques sorties sont résumées à la main pour rester parlantes
const summary = {
  'Top France Deezer': (items) => ({ titres_recus: items[0]?.json?.data?.length, premier: clean(items[0]?.json?.data?.[0]) }),
  'Fiche de chaque album': (items) => items.slice(0, 3).map((i) => ({ album: i.json.title, sortie: i.json.release_date, genre: i.json.genres?.data?.[0]?.name, artiste: i.json.artist?.name })),
  'Édition précédente': (items) => (items[0]?.json?.editions ? { editions_deja_publiees: items[0].json.editions.length, derniere: items[0].json.editions[0]?.date } : { premiere_edition: true, reponse: clean(items[0]?.json?.error?.message || '') }),
  'Comparer et mesurer': (items) => ({ mesures: items[0]?.json?.mesures, faits: clean(items[0]?.json?.faits) }),
  'Rédaction de la chronique (IA)': (items) => (items[0]?.json?.choices ? { modele: items[0].json.model, extrait: clean(items[0].json.choices[0].message.content).slice(0, 160) + '…' } : { echec: clean(String(items[0]?.json?.error?.message || items[0]?.json?.error || JSON.stringify(items[0]?.json || {}) || 'pas de réponse')).slice(0, 200) }),
  'Plan B : modèle léger': (items) => (items[0]?.json?.choices ? { modele: items[0].json.model, extrait: clean(items[0].json.choices[0].message.content).slice(0, 160) + '…' } : { echec: clean(String(items[0]?.json?.error?.message || items[0]?.json?.error || JSON.stringify(items[0]?.json || {}) || 'pas de réponse')).slice(0, 200) }),
  'Apple Music (recherche iTunes)': (items) => ({ recherches: items.length, avec_resultats: items.filter((i) => i.json?.resultCount > 0).length, exemple: items[0]?.json?.results?.[0] ? { titre: items[0].json.results[0].trackName, artiste: items[0].json.results[0].artistName } : clean(items[0]?.json) }),
  'YouTube (recherche)': (items) => ({ recherches: items.length, trouves: items.filter((i) => i.json?.items?.[0]?.id?.videoId).length, ...(items[0]?.json?.error ? { echec: clean(String(items[0].json.error.message || items[0].json.error)).slice(0, 160) } : {}) }),
  'Jeton Spotify': (items) => (items[0]?.json?.access_token ? { jeton: 'reçu (masqué)', valable_s: items[0].json.expires_in } : { echec: clean(String(items[0]?.json?.error?.message || items[0]?.json?.error || 'pas de jeton')).slice(0, 160) }),
  'Spotify (recherche par ISRC)': (items) => ({ recherches: items.length, trouves: items.filter((i) => i.json?.tracks?.items?.length).length }),
  'Ajouter les liens': (items) => { const top = items[0]?.json?.editions?.[0]?.top?.slice(0, 10) || []; return { apple_music: top.filter((t) => t.liens?.apple).length + ' / 10', spotify: top.filter((t) => t.liens?.spotify).length + ' / 10', youtube: top.filter((t) => t.liens?.youtube).length + ' / 10', exemple: top[0]?.liens || 'aucun lien' }; },
  'Chronique reçue ?': () => { const b = runData['Chronique reçue ?']?.[0]?.data?.main || []; return { branche: (b[0] || []).length ? 'vrai : la chronique de l’IA est utilisée' : 'faux : on passe au plan B' }; },
  'Mise en page de l’édition': (items) => { const e = items[0]?.json?.editions?.[0]; return { auteur: e?.auteur, longueur_chronique: e?.chronique?.length, editions_au_journal: items[0]?.json?.editions?.length }; },
};

const nodes = wf.nodes.map((n) => {
  const r = runData[n.name]?.[0];
  const branches = r?.data?.main || [];
  const items = branches.flatMap((b) => b || []);
  return {
    name: n.name, type: n.type.replace('n8n-nodes-base.', ''), position: n.position,
    executed: !!r, ms: r?.executionTime ?? null,
    items_in: r?.source?.[0] ? out(r.source[0].previousNode, r.source[0].previousNodeOutput || 0).length : 0,
    items_out: branches.map((b) => (b || []).length),
    sample: r ? (summary[n.name] ? summary[n.name](items) : clean(items.slice(0, 3).map((i) => i.json))) : null,
    code: n.parameters.jsCode || null,
    url: typeof n.parameters.url === 'string' ? n.parameters.url : null,
  };
});
const coulisses = {
  date: run.startedAt, fin: run.stoppedAt, statut: run.status,
  duree_ms: new Date(run.stoppedAt) - new Date(run.startedAt),
  run_url: process.env.RUN_URL || null,
  nodes,
  connections: wf.connections,
};
const web = new URL('../web/data/', import.meta.url);
writeFileSync(new URL('journal.json', web), JSON.stringify(final));
writeFileSync(new URL('coulisses.json', web), JSON.stringify(coulisses));
const e = final.editions[0];
console.log(`Édition du ${e.date} : n° 1 « ${e.faits.numero_un.titre} », chronique ${e.auteur}, ${final.editions.length} édition(s) au journal.`);
for (const n of nodes) if (/^(Rédaction|Chronique reçue|Plan B|YouTube|Apple|Jeton|Spotify|Ajouter)/.test(n.name)) console.log(`  ${n.name} : ${n.executed ? JSON.stringify(n.sample) : 'non exécuté'}`);
