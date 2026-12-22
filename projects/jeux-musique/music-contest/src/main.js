import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import '@fontsource/monoton/latin-400.css';
import '@fontsource/bungee/latin-400.css';
import './style.css';
import { t, getLang, setLang } from './i18n.js';
import { h, newCode, logo } from './ui.js';
import { startHost } from './host.js';
import { startPlayer } from './player.js';
import { canCapture, askCapture } from './capture.js';
import { shareHint } from './share-hint.js';

const root = document.getElementById('app');
const q = new URLSearchParams(location.search);
const local = q.has('local') ? '&local' : '';
setLang(getLang());

const hostCode = (q.get('host') || '').toUpperCase();
const joinCode = (q.get('r') || '').toUpperCase();
const valid = (c) => /^[A-Z]{4}$/.test(c);

if (valid(hostCode)) host(hostCode, false);
else if (valid(joinCode)) { document.body.classList.add('is-phone'); startPlayer(root, joinCode); }
else landing();

// Créer une partie : la fenêtre de partage du son de Chrome s'ouvre tout de suite, dans le même clic
// (Chrome ne l'ouvre qu'en réponse à un clic), puis le salon s'affiche sans recharger la page.
function host(code, asked) { document.body.classList.add('is-host'); startHost(root, code, { asked }); }
async function createGame() {
  const code = newCode();
  let asked = false;
  if (canCapture()) {
    asked = true;
    // pendant que la fenêtre de Chrome est ouverte, un dessin montre le bouton à cliquer
    const tip = h('div.cap-modal', h('div.cap-card', h('h2', t('capTitle')), h('p', t('capTip')), shareHint()));
    document.body.append(tip);
    await askCapture().then(() => { asked = false; }, () => {});
    tip.remove();
  }
  history.pushState(null, '', `?host=${code}${local}`);
  host(code, asked);
}

function landing() {
  const code = h('input.field.code-in', { maxlength: 4, placeholder: 'ABCD', autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false', 'aria-label': t('code'), enterkeyhint: 'go' });
  const go = () => { const c = code.value.trim().toUpperCase(); if (valid(c)) location.search = `?r=${c}${local}`; else code.focus(); };
  code.addEventListener('input', () => { code.value = code.value.toUpperCase().replace(/[^A-Z]/g, ''); });
  code.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  root.replaceChildren(h('main.landing',
    h('nav.land-top', h('a.muted', { href: '../' }, t('portfolio')), h('button.btn.small.ghost', { onclick: () => { setLang(getLang() === 'fr' ? 'en' : 'fr'); landing(); } }, getLang() === 'fr' ? 'EN' : 'FR')),
    h('div.hero', h('h1.sr-only', 'Music Contest'), logo('xl'), h('p.lead', t('tagline'))),
    h('div.cards',
      h('section.card', h('h2', t('join')), h('div.join-row', code, h('button.btn.primary', { onclick: go }, t('joinBtn')))),
      h('section.card', h('h2', t('host')), h('p.muted', t('hostHint')), h('button.btn', { onclick: createGame }, t('host'))),
    ),
    h('ol.howto', t('howTo').map((x) => h('li', x))),
  ));
}
