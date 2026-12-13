// Petites aides pour les pages de veille.
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// **gras** -> <strong>, le reste est échappé.
export const md = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
export const fmtDate = (iso, lang) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString(lang === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const anchor = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const readingMinutes = (v) => {
  let words = 0;
  const add = (x) => { if (x?.fr) words += x.fr.split(/\s+/).length; };
  for (const b of v.body) { add(b); (b.items || []).forEach(add); (b.items || []).forEach((i) => { add(i.issue); add(i.answer); (i.rows || []).forEach(add); }); }
  return Math.max(1, Math.round(words / 220));
};
