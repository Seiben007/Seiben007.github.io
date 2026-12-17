# Aymeric ? — chatbot sur mon CV

> Statut : ✅ en ligne sur https://seiben007.github.io/chatbot/

## Le principe
Une seule question au centre d'une page blanche (ou noire). Chaque réponse, rédigée
par une IA qui suit la conversation, s'écrit à la craie autour du centre, entourée de
quelques mots-clés : de question en question, une carte mentale se dessine. Les
réponses précédentes rapetissent un peu et s'écartent vers les bords pour laisser la place
aux nouvelles ; la molette (ou les flèches en bas à gauche) remonte le fil et ramène une
ancienne réponse au premier plan, le pincement zoome librement. Une petite note de musique
accompagne chaque info.

- Question hors sujet → un simple message : je ne réponds qu'aux questions sur Aymeric.
- Question sur moi sans réponse connue → elle rejoint la liste « À lui demander en entretien ».

## Comment ça marche
Tout est gratuit et aucune clé n'apparaît dans le code :

- `web/prompt.js` : les consignes et la fiche (tirée de `web/knowledge.js`) envoyées à l'IA,
  qui reçoit les derniers échanges et répond en JSON (phrase de réponse, mots-clés, thème, question d'entretien) et a pour
  consigne de ne jamais rien inventer.
- `worker/worker.js` : le relais IA personnel, sur Cloudflare Workers (gratuit). Il ajoute
  lui-même les consignes (impossible de s'en servir comme IA « à tout faire »), n'accepte
  que les requêtes venant du site, limite à 15 questions par minute et par visiteur, puis
  essaie Groq (si une clé est fournie) et enfin l'IA intégrée de Cloudflare.
- `web/ai.js` : la page appelle le relais ; s'il ne répond pas, elle passe par
  [Pollinations.AI](https://pollinations.ai) (sans compte, ~1 réponse / 45 s par visiteur).
- `web/app.js` : le tableau (placement libre, liens, zoom, son, thème, invitation FR / EN).

Le chatbot connaît tout ce qui est publié sur le portfolio : `scripts/site-facts.mjs` génère
`web/site-facts.js` à partir des données du site (projets, veilles, compétences, formation) à chaque
déploiement. Pour ajouter une info qui n'est pas sur le site, il suffit d'ajouter une ligne dans
`web/knowledge.js`. L'IA de secours (Pollinations) limite le message à 16 000 caractères : les infos
de priorité 3, puis 2, sont alors retirées en premier (champ `p`).

## Brancher le relais IA (une seule fois, 10 minutes, 0 €)
1. **Cloudflare** (sans carte bancaire) : créer un compte sur dash.cloudflare.com, ouvrir
   *Workers & Pages* une première fois (cela crée l'adresse `xxx.workers.dev`).
   - *Account ID* : affiché à droite de la page *Workers & Pages* (ou dans l'URL du tableau de bord).
   - *API Token* : *My Profile → API Tokens → Create Token → modèle « Edit Cloudflare Workers »*.
2. **Groq** (facultatif mais conseillé : plus rapide et quota en plus) : console.groq.com →
   *API Keys → Create API Key*.
3. Dans GitHub : *Settings → Secrets and variables → Actions → New repository secret* :
   `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` et, si créé, `GROQ_API_KEY`.
4. Relancer le workflow « Déployer le site » (*Actions → Déployer le site → Run workflow*) :
   il publie le relais et y branche le chatbot automatiquement.

## Hébergement (0 €)
GitHub Pages : le dossier `web/` est copié tel quel dans `/chatbot/` par le workflow
« Déployer le site ».
