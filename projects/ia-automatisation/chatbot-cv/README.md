# Aymeric ? — chatbot sur mon CV

> Statut : ✅ en ligne sur https://seiben007.github.io/chatbot/

## Le principe
Une seule question au centre d'une page blanche (ou noire). Chaque réponse s'écrit
à la craie à un endroit libre du tableau, reliée aux notes du même thème : de
question en question, une carte mentale se dessine. Une petite note de musique
accompagne chaque info.

- Question hors sujet → un simple message : je ne réponds qu'aux questions sur Aymeric.
- Question sur moi sans réponse connue → elle rejoint la liste « À lui demander en entretien ».

## Comment ça marche
Tout tourne dans le navigateur, sans serveur, sans IA payante et sans clé d'API :

- `web/knowledge.js` : la base de connaissances (courtes notes FR / EN + mots-clés).
- `web/engine.js` : le moteur qui classe la question (réponse, inconnue, hors sujet, salutation).
- `web/app.js` : le tableau (placement libre, liens, zoom, son, langue, thème).

Pour enrichir le chatbot, il suffit d'ajouter des entrées dans `knowledge.js`.

## Hébergement (0 €)
GitHub Pages : le dossier `web/` est copié tel quel dans `/chatbot/` par le workflow
« Déployer le site ».
