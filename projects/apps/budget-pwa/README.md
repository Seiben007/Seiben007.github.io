# Budget de poche

> Statut : ✅ en ligne : **https://seiben007.github.io/budget/**

Une petite appli de budget, pensée comme une « extension » : une fenêtre compacte, le minimum d'options, utilisable en 3 secondes.

## Ce qu'elle fait
- Ajouter une dépense ou un revenu : montant, catégorie, note facultative, date. Le bouton **Ajouter** et la touche `N` ouvrent le formulaire.
- Voir le mois en un coup d'œil : reste à dépenser (si un budget est défini), dépenses, revenus et répartition par catégorie.
- Naviguer de mois en mois avec les flèches à l'écran ou celles du clavier.
- Annuler une suppression grâce au toast « Annuler ».
- Réglages : budget mensuel, devise, langue FR/EN, export CSV, tout effacer.
- Thème clair ou sombre automatique, selon le système.

## Installation
La page est une PWA :
- **Ordinateur** : bouton « Installer » dans l'appli, ou icône d'installation dans la barre d'adresse. Elle s'ouvre alors dans une petite fenêtre dédiée, comme une extension.
- **Téléphone** : « Ajouter à l'écran d'accueil ».

Elle fonctionne ensuite hors-ligne.

## Confidentialité
Aucune donnée ne quitte l'appareil : tout est stocké dans le navigateur (`localStorage`). Il n'y a ni compte ni serveur.

## Lancer en local
```bash
npm install
npm run dev
```

## Stack
- Vite et JavaScript sans framework
- Service worker + manifest
- Polices Inter (fontsource)

Hébergement : GitHub Pages, 0 €.
