// Musique de départ : lien YouTube collé par le joueur et titre de la vidéo.
// (Le son est écouté par le PC, sur la vidéo elle-même : voir capture.js.)

// relais gratuit du portfolio (worker Cloudflare) : il ne sert plus qu'au salon des téléphones
export const RELAY = 'https://aymeric-chatbot.aymeric-petit7.workers.dev';

// Identifiant de vidéo et seconde de départ, quelle que soit la forme du lien
export function parseYouTube(text) {
  let s = String(text || '').trim();
  // Un partage depuis l'appli YouTube peut coller du texte autour du lien (« Regarde ça : https://youtu.be/… »)
  const inside = s.match(/(?:https?:\/\/)?(?:[\w-]+\.)*(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\/\S+/i);
  if (inside) s = inside[0];
  if (/^[\w-]{11}$/.test(s)) return { id: s, start: 0 };
  let u;
  try { u = new URL(s.startsWith('http') ? s : `https://${s}`); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.slice(1, 12);
  else if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
    id = u.searchParams.get('v') || (u.pathname.match(/\/(?:shorts|embed|live|v)\/([\w-]{11})/) || [])[1] || null;
  }
  if (!id || !/^[\w-]{11}$/.test(id)) return null;
  const t = u.searchParams.get('t') || u.searchParams.get('start') || '';
  const m = String(t).match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  const start = m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
  return { id, start };
}

export const embedUrl = (id, start = 0, extra = '') =>
  `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0&modestbranding=1&start=${start | 0}${extra}`;
export const thumbUrl = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

// Titre de la vidéo (service oEmbed public, sans clé)
export async function videoTitle(id) {
  const url = `https://www.youtube.com/watch?v=${id}`;
  for (const api of [`https://noembed.com/embed?url=${encodeURIComponent(url)}`, `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`]) {
    try {
      const r = await fetch(api);
      if (!r.ok) continue;
      const j = await r.json();
      if (j?.title) return { title: j.title, author: j.author_name || '' };
    } catch { /* service suivant */ }
  }
  return null;
}

// Titre utilisable pour retrouver le morceau : « Artiste - Titre ». On ajoute le nom de la chaîne
// quand le titre de la vidéo ne le contient pas (« TOP 1 » publié par la chaîne « Squeezie »).
export async function songTitle(id) {
  const info = await videoTitle(id).catch(() => null);
  if (!info) return '';
  const author = info.author.replace(/\s*-\s*topic$/i, '').replace(/vevo$/i, '').replace(/\s*(official|officiel)$/i, '').trim();
  return author && !info.title.toLowerCase().includes(author.toLowerCase()) ? `${author} - ${info.title}` : info.title;
}

// Nettoie un titre de vidéo pour la recherche : (Official Video), [Clip], « Lyrics »…
export function cleanTitle(t) {
  return String(t || '')
    .replace(/[([{【][^)\]}】]*(official|officiel|clip|video|vidéo|audio|lyrics?|paroles|visuali[sz]er|hd|4k|remaster|live|mv)[^)\]}】]*[)\]}】]/gi, ' ')
    .replace(/\b(official (music )?video|clip officiel|lyrics?|audio)\b/gi, ' ')
    .replace(/\s*[|•].*$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

