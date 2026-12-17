// srcset d'une image : la version complète et, si elle existe, sa version mobile (« -sm »),
// générée par scripts/images-mobiles.mjs. Le navigateur choisit la plus adaptée à l'écran.
import variants from './image-variants.json';

export function srcset(src, prefix = '/') {
  const key = src.replace(/^\/+/, '');
  const v = variants[key];
  return v ? `${prefix}${key} ${v.w}w, ${prefix}${v.sm} ${v.smw}w` : undefined;
}
