// Génère web/site-facts.js à partir des données du portfolio (projets, veilles, CV),
// pour que le chatbot connaisse tout ce qui est publié sur le site sans recopie à la main.
// Lancé à chaque déploiement (workflow « Déployer le site ») et à la main :
//   node projects/ia-automatisation/chatbot-cv/scripts/site-facts.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../../../site/src/data/', import.meta.url);
const { projects, categories } = await import(new URL('projects.js', root));
const { veilles } = await import(new URL('veilles.js', root));
const { skills, education, personal, extras } = await import(new URL('cv.js', root));

const fr = (x) => (typeof x === 'string' ? x : x.fr);
const date = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const firstSentence = (t) => t.split(/(?<=[.!?])\s/)[0];
const CAT = { apps: 'Applications et jeux', ia: 'IA, machine learning et automatisation', data: 'Analyse de données' };
const THEME = { apps: 'competences', ia: 'ia', data: 'competences' };

const facts = [];
// p : priorité (1 = toujours envoyée, 3 = retirée en premier si l'IA de secours limite la taille du message)
const add = (id, theme, text, p = 2) => facts.push({ id, theme, p, fr: text.replace(/\s+/g, ' ').trim() });

// Projets
add('site-projets', 'competences', `Projets publiés sur son portfolio (${projects.length}) : ${projects.map((p) => p.fr.title).join(', ')}`, 1);
for (const p of projects) {
  add(`projet-${p.folder.split('/').pop()}`, THEME[p.cat], `Projet « ${p.fr.title} » (${CAT[p.cat]}) : ${p.fr.desc} Technos : ${p.tech.join(', ')}. Compétences : ${p.skills.fr.join(', ')}.`);
}

// Veilles technologiques (de la plus récente à la plus ancienne)
const vs = [...veilles].sort((a, b) => b.date.localeCompare(a.date));
add('veille-derniere', 'parcours', `Sa veille technologique la plus récente : « ${vs[0].title.fr} », publiée le ${date(vs[0].date)}. Toutes ses veilles sont lisibles sur seiben007.github.io/veilles/`, 1);
for (const v of vs) {
  add(`veille-${v.slug}`, 'parcours', `Veille « ${v.title.fr} » (${date(v.date)}) : ${firstSentence(v.summary.fr)}`, 3);
}

// CV
for (const s of skills) add(`skills-${fr(s.title).toLowerCase().replace(/[^a-z]+/g, '-')}`, 'competences', `Compétences ${fr(s.title)} : ${s.items.map(fr).join(', ')}`);
for (const p of personal) add(`perso-${facts.length}`, 'competences', `${fr(p.title)} : ${fr(p.text)}`, 3);
add('formation', 'parcours', `Formation : ${education.map((e) => `${fr(e.what)} (${e.when}, ${fr(e.where)})`).join(' ; ')}`, 3);
add('interets', 'profil', `Centres d’intérêt : ${extras.interests.fr}`, 3);

const out = `// FICHIER GÉNÉRÉ par scripts/site-facts.mjs à partir des données du portfolio : ne pas modifier à la main.
// Pour ajouter une info qui n'est pas sur le site, utilisez knowledge.js.
export const siteFacts = ${JSON.stringify(facts, null, 1)};
`;
writeFileSync(fileURLToPath(new URL('../web/site-facts.js', import.meta.url)), out);
console.log(`${facts.length} infos du site écrites dans web/site-facts.js`);
