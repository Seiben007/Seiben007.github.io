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
Tout est gratuit, sans serveur à moi et sans clé d'API dans le code :

- `web/ai.js` : les réponses sont rédigées par une IA générative via
  [Pollinations.AI](https://pollinations.ai) (gratuit, sans compte). L'IA ne voit que la
  fiche tirée de `knowledge.js`, répond en JSON (notes, thème, liens entre notes,
  question d'entretien) et a pour consigne de ne jamais rien inventer.
- Limite de l'offre sans compte : environ 1 réponse toutes les 45 s par visiteur.
  Pendant cette pause, ou si le service ne répond pas, le moteur local prend le relais.
- `web/engine.js` : ce moteur local de secours (mots-clés FR / EN).
- `web/knowledge.js` : la fiche (courtes notes FR / EN + mots-clés).
- `web/app.js` : le tableau (placement libre, liens, zoom, son, langue, thème).

Pour enrichir le chatbot, il suffit d'ajouter des entrées dans `knowledge.js`.

## Hébergement (0 €)
GitHub Pages : le dossier `web/` est copié tel quel dans `/chatbot/` par le workflow
« Déployer le site ».
