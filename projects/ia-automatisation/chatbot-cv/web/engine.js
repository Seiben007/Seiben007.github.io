// Moteur de compréhension des questions : simple, transparent et 100 % local
// (aucune IA en ligne, aucune clé d'API). Il classe chaque question en :
//   answer   → des notes de la base correspondent
//   unknown  → la question parle d'Aymeric mais la base ne sait pas
//   offtopic → la question ne porte pas sur Aymeric
//   hello    → salutation ou politesse
import { facts, aboutMe, offTopic } from './knowledge.js';

export const normalize = (s) => ` ${s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[’'`´\-_/.,;:!?¿¡()[\]{}"«»…]/g, ' ').replace(/\s+/g, ' ').trim()} `;

const tokenHit = (t, key) => (key.length >= 4 ? t.startsWith(key) : t === key);
const phraseHit = (norm, key) => norm.includes(` ${key} `) || (key.length > 6 && norm.includes(` ${key}`));
const hasKey = (norm, tokens, key) => (key.includes(' ') ? phraseHit(norm, key) : tokens.some((t) => tokenHit(t, key)));

// Score d'une note : 2 points par expression trouvée, 1 point par mot de la
// question reconnu (un même mot ne compte qu'une fois, même s'il touche plusieurs clés).
const scoreFact = (f, norm, tokens) => {
  let score = 0;
  const words = f.keys.filter((k) => !k.includes(' '));
  for (const k of f.keys) if (k.includes(' ') && phraseHit(norm, k)) score += 2;
  for (const t of new Set(tokens)) if (words.some((k) => tokenHit(t, k))) score += 1;
  return score;
};

// « faut-il », « y a-t-il », « fait-il beau » : ce « il » ne désigne personne.
const IMPERSONAL = /\b(faut|fait|pleut|agit|semble|reste|y a|vaut|suffit|existe)( t)? il\b/;
const GREETING = /^ (bonjour|bonsoir|salut|coucou|hello|hey|hi|yo|merci|thanks|thank you|ca va|comment ca va|comment vas tu|comment allez vous|how are you|bonne journee|au revoir|bye)( \w+)? $/;

export function understand(question) {
  const norm = normalize(question);
  const tokens = norm.trim().split(' ').filter(Boolean);
  if (!tokens.length) return { type: 'empty' };
  if (GREETING.test(norm)) return { type: 'hello' };

  const scored = facts.map((f) => {
    const score = scoreFact(f, norm, tokens);
    return { f, score: score ? score + (f.weight || 0) * 0.1 : 0 };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);

  const best = scored[0]?.score || 0;
  const off = offTopic.some((k) => hasKey(norm, tokens, k));
  const personal = IMPERSONAL.test(norm)
    ? tokens.some((t) => t !== 'il' && aboutMe.includes(t))
    : tokens.some((t) => aboutMe.includes(t));

  if (off && best < 2) return { type: 'offtopic' };
  if (best > 0) {
    const keep = scored.filter((x) => x.score >= Math.max(1, best * 0.6)).slice(0, 6).map((x) => x.f);
    return { type: 'answer', facts: keep };
  }
  if (personal) return { type: 'unknown' };
  return { type: 'offtopic' };
}
