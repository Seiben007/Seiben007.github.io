// Génère workflow.json (le workflow n8n) à partir de ce fichier lisible : le code de chaque nœud
// est écrit ici en clair, puis sérialisé au format d'import de n8n.
// Usage : node build-workflow.mjs
import { writeFileSync } from 'node:fs';

const PLAYLIST = '1109890291';   // « Top France » de Deezer
const JOURNAL = 'https://raw.githubusercontent.com/Seiben007/Seiben007.github.io/main/projects/ia-automatisation/chronique-top/web/data/journal.json';

const code = {
  // 3. Une ligne par titre
  lignes: `// La réponse de Deezer contient 100 titres dans un tableau : on en fait 100 items n8n.
const titres = $input.first().json.data || [];
return titres.map((t, i) => ({ json: {
  position: i + 1,
  id: t.id,
  titre: t.title_short || t.title,
  artiste: t.artist?.name?.trim(),
  duree_s: t.duration,
  explicite: !!t.explicit_lyrics,
  popularite: t.rank,
  album_id: t.album?.id,
  isrc: t.isrc || null,
  pochette: t.album?.cover_medium,
} }));`,
  // 6. Comparer et mesurer
  comparer: `// Croise chaque titre avec la fiche de son album, puis compare au classement de l'édition précédente.
const titres = $('Une ligne par titre').all().map((i) => i.json);
const albums = $('Fiche de chaque album').all().map((i) => i.json);
const prec = $('Édition précédente').first().json;
const jourParis = (d) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
const eds = prec && Array.isArray(prec.editions) ? prec.editions : [];
// Relancé le même jour, l'automate remplace l'édition du jour : on se compare donc à celle d'avant.
const avant = (eds[0] && jourParis(eds[0].date) === jourParis(new Date()) ? eds[1] : eds[0]) || null;
const jour = new Date();
const ageMois = (d) => (d ? (jour - new Date(d)) / (30.44 * 864e5) : null);

const top = titres.map((t, i) => {
  const a = albums[i] || {};
  return { ...t, sortie: a.release_date || null, genre: a.genres?.data?.[0]?.name || 'Non renseigné' };
});

// Mouvements par rapport à l'édition précédente (même identifiant Deezer)
const posAvant = new Map((avant?.top || []).map((t) => [t.id, t.position]));
for (const t of top) {
  const p = posAvant.get(t.id);
  t.evolution = !avant ? null : p == null ? 'nouveau' : p - t.position;   // > 0 : le titre monte
}
const idsNow = new Set(top.map((t) => t.id));
const sorties = (avant?.top || []).filter((t) => !idsNow.has(t.id)).slice(0, 10).map((t) => ({ titre: t.titre, artiste: t.artiste, position: t.position }));
const entrees = top.filter((t) => t.evolution === 'nouveau');
const montees = top.filter((t) => typeof t.evolution === 'number' && t.evolution > 0).sort((a, b) => b.evolution - a.evolution).slice(0, 5);

// Mesures de l'édition
const n = top.length;
const ages = top.map((t) => ageMois(t.sortie)).filter((x) => x != null).sort((a, b) => a - b);
const genres = {};
top.forEach((t) => { genres[t.genre] = (genres[t.genre] || 0) + 1; });
const mesures = {
  titres: n,
  duree_moyenne_min: +(top.reduce((s, t) => s + t.duree_s, 0) / n / 60).toFixed(2),
  part_explicite: +(top.filter((t) => t.explicite).length / n).toFixed(2),
  part_moins_un_an: +(ages.filter((a) => a <= 12).length / ages.length).toFixed(2),
  age_median_mois: +ages[Math.floor(ages.length / 2)].toFixed(1),
  genres: Object.entries(genres).sort((a, b) => b[1] - a[1]),
  nouveaux: avant ? entrees.length : null,
  sortis: avant ? (avant.top || []).filter((t) => !idsNow.has(t.id)).length : null,
};

return [{ json: {
  date: jour.toISOString(),
  precedente: avant ? avant.date : null,
  mesures,
  faits: {
    numero_un: { titre: top[0].titre, artiste: top[0].artiste, evolution: top[0].evolution },
    entrees: entrees.slice(0, 5).map((t) => ({ titre: t.titre, artiste: t.artiste, position: t.position })),
    montees: montees.map((t) => ({ titre: t.titre, artiste: t.artiste, position: t.position, gain: t.evolution })),
    sorties,
  },
  top,
} }];`,
  // 8. Mise en page de l'édition
  publier: `// Assemble l'édition : la chronique de l'IA si elle est exploitable, sinon une chronique écrite à partir des faits.
const e = $('Comparer et mesurer').first().json;
const ia = $input.first().json;
// Les deux nœuds IA répondent au format OpenAI (choices) ; la taille du modèle dit lequel a écrit.
let texte = ia?.choices?.[0]?.message?.content?.trim() || '';
let auteur = String(ia?.model || '').endsWith('-20b') ? 'groq-secours' : 'groq';
const plat = texte.replace(/[*#_>]/g, '').replace(/\\s+\\n/g, '\\n').trim();
if (plat.length < 200 || plat.length > 2500 || !plat.includes(e.faits.numero_un.artiste.split(' ')[0])) {
  auteur = 'modele';
  const f = e.faits, m = e.mesures;
  const p = (x) => Math.round(x * 100) + ' %';
  texte = [
    \`En tête cette fois : « \${f.numero_un.titre} » de \${f.numero_un.artiste}.\`,
    !e.precedente ? 'Première édition du journal : les prochaines diront qui entre, qui sort et qui grimpe.'
      : f.entrees.length ? \`Côté nouveautés, \${f.entrees.map((t) => \`« \${t.titre} » (\${t.artiste}, n° \${t.position})\`).join(', ')} font leur entrée.\` : 'Aucune nouvelle entrée depuis la dernière édition.',
    f.montees.length ? \`La plus belle remontée : « \${f.montees[0].titre} » de \${f.montees[0].artiste}, qui gagne \${f.montees[0].gain} places.\` : '',
    \`Le Top reste jeune : \${p(m.part_moins_un_an)} des titres sont sortis il y a moins d'un an, pour une durée moyenne de \${String(m.duree_moyenne_min).replace('.', ',')} minutes. Le genre dominant : \${m.genres[0][0]} (\${m.genres[0][1]} titres).\`,
  ].filter(Boolean).join('\\n\\n');
} else texte = plat;

const edition = { ...e, chronique: texte, auteur };
const prec = $('Édition précédente').first().json;
const jourParis = (d) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
// Une seule édition par jour : une relance remplace celle du jour au lieu de s'y ajouter.
const anciennes = (Array.isArray(prec?.editions) ? prec.editions : []).filter((x) => jourParis(x.date) !== jourParis(e.date));
// On garde le classement complet pour les 2 dernières éditions (utile aux comparaisons), les mesures pour toutes.
const historique = [edition, ...anciennes].slice(0, 120).map((x, i) => (i < 2 ? x : { ...x, top: x.top?.slice(0, 10) }));
return [{ json: { mis_a_jour: e.date, editions: historique } }];`,
  relier: `// Les 10 premiers titres de l'édition, un item par titre : n8n fera une requête par item.
return $input.first().json.editions[0].top.slice(0, 10).map((t) => ({ json: { position: t.position, id: t.id, titre: t.titre, artiste: t.artiste, isrc: t.isrc } }));`,
  liens: `// Range dans chaque titre du top 10 ses liens Apple Music, Spotify et YouTube, pour le lecteur de la page.
// Apple : on garde le premier résultat iTunes dont le titre et l'artiste correspondent. Spotify : recherche exacte par ISRC.
// YouTube : la première vidéo musicale intégrable trouvée pour « titre artiste ».
const journal = $('Mise en page de l’édition').first().json;
const top = journal.editions[0].top;
const titres = $('Les 10 titres à relier').all().map((i) => i.json);
const apple = $('Apple Music (recherche iTunes)').all().map((i) => i.json);
const spotify = $input.all().map((i) => i.json);
const youtube = $('YouTube (recherche)').all().map((i) => i.json);
const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')
  .replace(/\\(.*?\\)|\\[.*?\\]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
titres.forEach((t, k) => {
  const titre = top.find((x) => x.id === t.id);
  if (!titre) return;
  const nom = norm(t.titre).slice(0, 14), artiste = norm(t.artiste).split(' ')[0];
  const a = (apple[k]?.results || []).find((r) => norm(r.trackName).startsWith(nom) && norm(r.artistName).includes(artiste));
  const s = spotify[k]?.tracks?.items?.[0];
  const y = youtube[k]?.items?.[0]?.id?.videoId;
  titre.liens = { apple: a?.trackViewUrl || null, spotify: s?.id || null, youtube: y || null };
});
return [{ json: journal }];`,
};

const messages = `[
    { role: 'system', content: "Tu es chroniqueur musical à la radio. Écris en français une chronique de 120 à 180 mots sur le Top France Deezer, à partir UNIQUEMENT des faits fournis (n'invente aucun chiffre, aucun titre, aucun artiste). Ton vivant, accessible, une pointe d'humour. Les genres sont comptés en nombre de titres sur les 100 du Top, pas en écoutes. Pas de titre, pas de liste, pas de markdown : 2 ou 3 paragraphes." },
    { role: 'user', content: JSON.stringify({ date: $('Comparer et mesurer').first().json.date, premiere_edition: !$('Comparer et mesurer').first().json.precedente, faits: $('Comparer et mesurer').first().json.faits, mesures: $('Comparer et mesurer').first().json.mesures }) }
  ]`;
const body = (model) => `={{ JSON.stringify({ model: '${model}', temperature: 0.8, messages: ${messages} }) }}`;

const node = (id, name, type, typeVersion, position, parameters, extra = {}) => ({ id, name, type, typeVersion, position, parameters, ...extra });
const nodes = [
  node('n1', 'Lundi et mercredi, 14 h', 'n8n-nodes-base.manualTrigger', 1, [0, 0], {}),
  node('n2', 'Top France Deezer', 'n8n-nodes-base.httpRequest', 4.2, [220, 0], { url: `https://api.deezer.com/playlist/${PLAYLIST}/tracks?limit=100`, options: { timeout: 20000 } }),
  node('n3', 'Une ligne par titre', 'n8n-nodes-base.code', 2, [440, 0], { mode: 'runOnceForAllItems', jsCode: code.lignes }),
  node('n4', 'Fiche de chaque album', 'n8n-nodes-base.httpRequest', 4.2, [660, 0], {
    url: '=https://api.deezer.com/album/{{ $json.album_id }}',
    options: { batching: { batch: { batchSize: 10, batchInterval: 1200 } }, timeout: 20000 },
  }, { onError: 'continueRegularOutput' }),
  node('n5', 'Édition précédente', 'n8n-nodes-base.httpRequest', 4.2, [880, 0], { url: JOURNAL, options: { timeout: 20000 } }, { executeOnce: true, alwaysOutputData: true, onError: 'continueRegularOutput' }),
  node('n6', 'Comparer et mesurer', 'n8n-nodes-base.code', 2, [1100, 0], { mode: 'runOnceForAllItems', jsCode: code.comparer }),
  // Groq : offre gratuite, clé rangée dans les secrets du dépôt (jamais écrite dans le code)
  node('n7', 'Rédaction de la chronique (IA)', 'n8n-nodes-base.httpRequest', 4.2, [1320, 0], {
    method: 'POST', url: 'https://api.groq.com/openai/v1/chat/completions',
    sendHeaders: true, headerParameters: { parameters: [{ name: 'Authorization', value: '=Bearer {{ $env.GROQ_API_KEY }}' }] },
    sendBody: true, specifyBody: 'json', jsonBody: body('openai/gpt-oss-120b'), options: { timeout: 60000 },
  }, { onError: 'continueRegularOutput', retryOnFail: true, maxTries: 2, waitBetweenTries: 5000 }),
  node('n9', 'Chronique reçue ?', 'n8n-nodes-base.if', 2.2, [1540, 0], {
    conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 2 }, combinator: 'and',
      conditions: [{ id: 'c1', leftValue: '={{ !!$json.choices?.[0]?.message?.content }}', rightValue: true, operator: { type: 'boolean', operation: 'true', singleValue: true } }] },
    looseTypeValidation: true, options: {},
  }),
  // Plan B : un modèle plus léger chez Groq, qui a son propre quota gratuit
  node('n10', 'Plan B : modèle léger', 'n8n-nodes-base.httpRequest', 4.2, [1760, 160], {
    method: 'POST', url: 'https://api.groq.com/openai/v1/chat/completions',
    sendHeaders: true, headerParameters: { parameters: [{ name: 'Authorization', value: '=Bearer {{ $env.GROQ_API_KEY }}' }] },
    sendBody: true, specifyBody: 'json', jsonBody: body('openai/gpt-oss-20b'), options: { timeout: 60000 },
  }, { onError: 'continueRegularOutput', retryOnFail: true, maxTries: 2, waitBetweenTries: 5000 }),
  node('n8', 'Mise en page de l’édition', 'n8n-nodes-base.code', 2, [1980, 0], { mode: 'runOnceForAllItems', jsCode: code.publier }),
  node('n11', 'Les 10 titres à relier', 'n8n-nodes-base.code', 2, [2200, 0], { mode: 'runOnceForAllItems', jsCode: code.relier }),
  // YouTube Data API : clé gratuite (Google Cloud) rangée dans les secrets. 100 unités par recherche, 10 000 offertes par jour.
  node('n16', 'YouTube (recherche)', 'n8n-nodes-base.httpRequest', 4.2, [2420, 0], {
    url: "=https://www.googleapis.com/youtube/v3/search?part=id&type=video&videoEmbeddable=true&videoCategoryId=10&regionCode=FR&maxResults=1&q={{ encodeURIComponent($('Les 10 titres à relier').all()[$itemIndex].json.titre + ' ' + $('Les 10 titres à relier').all()[$itemIndex].json.artiste) }}&key={{ $env.YOUTUBE_API_KEY }}",
    options: { batching: { batch: { batchSize: 1, batchInterval: 200 } }, timeout: 20000 },
  }, { onError: 'continueRegularOutput' }),
  // iTunes Search : gratuit et sans clé (une vingtaine de requêtes par minute, d'où une toutes les 3 s)
  node('n12', 'Apple Music (recherche iTunes)', 'n8n-nodes-base.httpRequest', 4.2, [2640, 0], {
    url: "=https://itunes.apple.com/search?entity=song&country=FR&limit=5&term={{ encodeURIComponent($('Les 10 titres à relier').all()[$itemIndex].json.titre + ' ' + $('Les 10 titres à relier').all()[$itemIndex].json.artiste) }}",
    options: { batching: { batch: { batchSize: 1, batchInterval: 3000 } }, timeout: 20000, response: { response: { responseFormat: 'json' } } },
  }, { onError: 'continueRegularOutput' }),
  // Spotify : application gratuite, identifiants rangés dans les secrets du dépôt. Sans eux, ces deux nœuds échouent sans rien bloquer.
  node('n14', 'Jeton Spotify', 'n8n-nodes-base.httpRequest', 4.2, [2860, 0], {
    method: 'POST', url: 'https://accounts.spotify.com/api/token', sendBody: true, contentType: 'form-urlencoded',
    bodyParameters: { parameters: [{ name: 'grant_type', value: 'client_credentials' }, { name: 'client_id', value: '={{ $env.SPOTIFY_CLIENT_ID }}' }, { name: 'client_secret', value: '={{ $env.SPOTIFY_CLIENT_SECRET }}' }] },
    options: { timeout: 20000 },
  }, { onError: 'continueRegularOutput' }),
  node('n15', 'Spotify (recherche par ISRC)', 'n8n-nodes-base.httpRequest', 4.2, [3080, 0], {
    url: "=https://api.spotify.com/v1/search?type=track&limit=1&market=FR&q=isrc:{{ $('Les 10 titres à relier').item.json.isrc }}",
    sendHeaders: true, headerParameters: { parameters: [{ name: 'Authorization', value: '=Bearer {{ $json.access_token }}' }] },
    options: { batching: { batch: { batchSize: 1, batchInterval: 300 } }, timeout: 20000 },
  }, { onError: 'continueRegularOutput' }),
  node('n13', 'Ajouter les liens', 'n8n-nodes-base.code', 2, [3300, 0], { mode: 'runOnceForAllItems', jsCode: code.liens }),
];
const link = (to, index = 0) => ({ node: to, type: 'main', index });
const chain = ['Lundi et mercredi, 14 h', 'Top France Deezer', 'Une ligne par titre', 'Fiche de chaque album', 'Édition précédente', 'Comparer et mesurer', 'Rédaction de la chronique (IA)', 'Chronique reçue ?'];
const connections = Object.fromEntries(chain.slice(0, -1).map((name, i) => [name, { main: [[link(chain[i + 1])]] }]));
connections['Chronique reçue ?'] = { main: [[link('Mise en page de l’édition')], [link('Plan B : modèle léger')]] };
connections['Plan B : modèle léger'] = { main: [[link('Mise en page de l’édition')]] };
connections['Mise en page de l’édition'] = { main: [[link('Les 10 titres à relier')]] };
connections['Les 10 titres à relier'] = { main: [[link('YouTube (recherche)')]] };
connections['YouTube (recherche)'] = { main: [[link('Apple Music (recherche iTunes)')]] };
connections['Apple Music (recherche iTunes)'] = { main: [[link('Jeton Spotify')]] };
connections['Jeton Spotify'] = { main: [[link('Spotify (recherche par ISRC)')]] };
connections['Spotify (recherche par ISRC)'] = { main: [[link('Ajouter les liens')]] };
const wf = { id: 'chroniqueTop01', name: 'La chronique du Top', active: false, nodes, connections, settings: { executionOrder: 'v1' }, pinData: {} };
writeFileSync(new URL('./workflow.json', import.meta.url), JSON.stringify(wf, null, 2) + '\n');
// Copie servie avec la page « coulisses » (schéma et code de chaque nœud)
writeFileSync(new URL('./web/data/workflow.json', import.meta.url), JSON.stringify(wf));
console.log('workflow.json :', nodes.length, 'nœuds');
