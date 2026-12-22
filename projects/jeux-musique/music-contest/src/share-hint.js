// Petit dessin de la fenêtre de partage de Chrome : montre, sans un mot technique, le seul bouton à cliquer.
import { h } from './ui.js';
import { t } from './i18n.js';

export function shareHint() {
  return h('div.share-hint', { 'aria-hidden': 'true' },
    h('div.sh-win',
      h('div.sh-bar', h('i'), h('i'), h('i')),
      h('p.sh-q', t('shQuestion')),
      h('p.sh-box', h('span.sh-check', '✓'), t('shAudio')),
      h('div.sh-btns', h('span.sh-cancel', t('shCancel')), h('span.sh-ok', t('shShare'), h('span.sh-arrow', '👆')))));
}
