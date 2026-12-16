# Portfolio

Un portfolio vitrine : la page d'accueil **est** la démonstration (animations, interactions, bilingue FR/EN, mode clair/sombre), avec trois onglets :

- **Me présenter** : le contenu de mon CV
- **Découvrir mes projets** : des projets plus poussés en 3 catégories (applications & jeux ; IA, machine learning & automatisation ; analyse de données), chacun en ligne
- **Me contacter** : un formulaire (avec pièces jointes) qui m'envoie un e-mail, plus mon e-mail et mon téléphone en accès direct

Tout est hébergé **gratuitement**, voir [docs/HEBERGEMENT-GRATUIT.md](docs/HEBERGEMENT-GRATUIT.md).

## Organisation

```
site/                     Le site vitrine (Astro), mis en ligne sur GitHub Pages
  src/config.js           Ton nom, tes liens  ← à remplir
  src/i18n/dict.js        Tous les textes FR / EN
  src/data/projects.js    La liste des projets affichés
  src/pages/              Accueil, À propos, Projets, Contact
  public/                 Images, favicon, cv.pdf
projects/
  apps/                   Applications web
  ia-automatisation/      Robots et IA
  machine-learning/       Modèles de ML
  data-analyse/           Dashboard open data, étude exploratoire, musique et générations (+ commun/)
docs/                     Documentation
.github/workflows/        Mise en ligne automatique
```

## Lancer le site sur ton ordinateur

Il faut [Node.js](https://nodejs.org) (version 22 ou plus).

```bash
cd site
npm install
npm run dev
```

Puis ouvre http://localhost:4321.

## Mettre en ligne (une seule fois)

1. Le dépôt doit être **public** : *Settings → General → Danger Zone → Change visibility*.
2. *Settings → Pages → Source* : choisir **GitHub Actions**.
3. Formulaire de contact : géré gratuitement par [FormSubmit](https://formsubmit.co), sans clé. Au tout premier envoi, FormSubmit envoie un e-mail « Activate Form » à confirmer une seule fois. (L'ancien secret `WEB3FORMS_KEY` n'est plus utilisé et peut être supprimé.)
4. Chaque `git push` sur `main` met le site à jour tout seul (onglet *Actions* pour suivre).

Le site sera à l'adresse **https://seiben007.github.io**.

## Travailler à deux (toi + Claude)

- `main` = le site en ligne. Chaque push sur `main` le met à jour.
- Pour une modification : demande-la à Claude (Claude Code sur le web ou en local). Claude travaille sur une branche, tu vérifies, puis on fusionne.
- Les règles de design et de code sont dans [`CLAUDE.md`](CLAUDE.md) : Claude les lit automatiquement.
- Avant chaque envoi : `cd site && npm run build` doit réussir.

## À personnaliser

- [ ] Ton nom et tes initiales dans `site/src/config.js`
- [ ] Ton parcours dans `site/src/pages/a-propos.astro`
- [ ] Ton CV en PDF : `site/public/cv.pdf`
- [ ] Les textes dans `site/src/i18n/dict.js`
