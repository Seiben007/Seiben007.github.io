// srcset d'une image : la version complète et, si elle existe, sa version mobile (« -sm »),
// générée par scripts/images-mobiles.mjs. Le navigateur choisit la plus adaptée à l'écran.
import variants from './image-variants.json';

export function srcset(src, prefix = '/') {
  const key = src.replace(/^\/+/, '');
  const v = variants[key];
  return v ? `${prefix}${key}?v=${v.v} ${v.w}w, ${prefix}${v.sm}?v=${v.smv} ${v.smw}w` : undefined;
}

// Adresse d'une image avec son empreinte (?v=) : une image remplacée s'affiche tout de suite, sans vieux cache.
export function img(src, prefix = '/') {
  const key = src.replace(/^\/+/, '');
  const v = variants[key];
  return `${prefix}${key}${v ? `?v=${v.v}` : ''}`;
}
