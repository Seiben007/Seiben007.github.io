# Consignes du projet

Portfolio personnel. Le site vitrine est dans `site/` (Astro, sans framework JS), les projets avancés dans `projects/`.

## Règles de design (direction « C · Énergie »)
- Esprit Apple : minimaliste, compréhensible en 5 secondes, beaucoup d'espace.
- Couleurs : orange `--orange`, vert `--green`, noir/blanc. Toujours passer par les variables de `site/src/styles/global.css`, jamais de couleur en dur (sauf texte sur aplat orange/vert : `#111` / `#04200f`).
- Typo : Space Grotesk pour les titres (classe `.g`), Inter pour le texte.
- Clair par défaut, mode sombre via la classe `dark` sur `<html>`.
- Chaque animation doit respecter `prefers-reduced-motion` et rester fluide (animer `transform` et `opacity` uniquement).

## Règles de code
- Tout texte visible est bilingue : clé dans `site/src/i18n/dict.js` (FR et EN), puis `<span data-i18n="cle">{t('cle')}</span>` dans la page.
- Les interactions vont dans `site/src/scripts/main.js`, une fonction par effet, appelée depuis `initAll()`.
- Les projets affichés sont dans `site/src/data/projects.js`.
- Accessibilité : vrais `<button>` / `<a>`, `aria-label` sur les boutons-icônes, contraste suffisant.
- Après l'ajout d'une grande image dans `site/public/projets/` ou `site/public/veilles/`, lancer `cd site && npm run images` (version mobile + srcset).
- Vérifier `cd site && npm run build` avant chaque commit.

## Coût
Tout doit rester gratuit : voir `docs/HEBERGEMENT-GRATUIT.md`. Ne jamais ajouter de service payant ni de clé d'API dans le code.
