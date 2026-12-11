# Kanban collaboratif

> Statut : ✅ en ligne : **https://seiben007.github.io/kanban/**

Des tableaux Kanban colorés, à plusieurs et en direct. Il n'y a ni compte, ni serveur, ni abonnement.

## Ce qu'il fait
- **Tableaux** : créés à partir d'un modèle (Simple, Projet, Sprint, Perso), avec un emoji et une couleur de thème. Un tableau « Bienvenue » sert de tutoriel à la première visite.
- **Colonnes** : emoji, couleur et nom modifiables directement. On peut fixer une limite de cartes (WIP), marquer une colonne comme « terminé », la déplacer, archiver ses cartes ou la supprimer.
- **Cartes** : chacune a un emoji (deviné à partir du titre, ou tapé au début du titre) et une couleur. On peut y ajouter :
  - des étiquettes ;
  - une priorité ;
  - une échéance (en retard, bientôt) ;
  - une checklist avec progression ;
  - une description ;
  - des membres.
  Une carte peut être dupliquée ou supprimée, avec « Annuler ».
- **Glisser-déposer** : à la souris, ou au doigt par appui long. Des confettis 🎉 saluent chaque carte déposée dans une colonne « terminé ».
- **Recherche et filtres** : Mes cartes, En retard, Prioritaires et étiquettes.
- **Collaboration en direct** : le bouton **Partager** donne un lien. Les personnes connectées en même temps voient les changements instantanément, leurs avatars et la carte que chacun est en train d'ouvrir.
- **Clavier** :
  - `N` crée une nouvelle carte ;
  - `/` lance une recherche ;
  - les flèches naviguent entre les cartes ;
  - `Maj` + les flèches déplacent la carte sélectionnée ;
  - `Entrée` ouvre la carte.
- Mode sombre, FR/EN, export et import en JSON.

## Comment marche la synchro (0 €)
La synchro est **pair-à-pair** (WebRTC via [Trystero](https://github.com/dmotz/trystero)). Les navigateurs se parlent directement ; la mise en relation passe par des relais publics gratuits.

Chaque élément (carte, colonne, étiquette…) porte une horloge, et la version la plus récente gagne. Les suppressions laissent une trace, pour qu'un pair resté hors-ligne ne fasse pas réapparaître une carte supprimée. Chacun garde une copie complète du tableau dans son navigateur (`localStorage`), et les copies se fusionnent dès que deux membres sont en ligne ensemble.

> Limite assumée : sans serveur, il faut qu'au moins un autre membre soit en ligne pour recevoir ses changements.

## Lancer en local
```bash
npm install
npm run dev
```
Ajouter `?local` à l'adresse pour tester la synchro entre deux onglets du même navigateur, sans réseau.

## Stack
- Vite et JavaScript sans framework
- Trystero (WebRTC)
- Polices Bricolage Grotesque et Inter (fontsource)

Hébergement : GitHub Pages, 0 €.
