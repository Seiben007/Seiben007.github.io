# Vigie

> Statut : ✅ en ligne : **https://seiben007.github.io/vigie/**

Le suivi d'un site, en direct : visites, performance vécue par les visiteurs, réseau, disponibilité et en-têtes de sécurité, avec une Terre où chaque visite s'allume en orange. L'appli s'installe depuis le navigateur, comme Budget de poche. Elle montre le portfolio en exemple, et chacun peut y relier son propre site.

## Ce qu'elle montre
- **Terre** : un point par ville, plus gros s'il y a plus de visites, avec un halo pour les visites de moins d'une heure. On la fait tourner au doigt, à la souris ou aux flèches. On zoome jusqu'à x24 (molette, pincement, double-clic, boutons + et −) : les frontières, l'Europe détaillée et le nom des villes apparaissent. Les contours sont découpés à l'horizon, ce qui évite de remplir tout le disque quand un continent passe derrière.
- **Pays et villes** : sous la Terre, chaque pays s'ouvre sur la liste de ses villes. Choisir une ville l'amène au centre de la Terre et zoome dessus ; toucher un point sur la Terre ouvre son pays dans la liste et y met sa ville en avant. Quand le relais ne transmet qu'une position arrondie (la démo du portfolio, sans nom de ville), le lieu est nommé d'après la plus grande ville proche (« vers Lille »), grâce à la liste des villes de Natural Earth (domaine public, `public/places.json`).
- **Indicateurs** : pages vues, visites, temps moyen, pages par visite, avec l'écart par rapport à la période précédente (24 h, 7 jours ou 30 jours).
- **Trafic** : pages vues par heure ou par jour, pages les plus vues, provenance, appareils, langues.
- **Performance** : LCP, TTFB, CLS et chargement complet, mesurés dans le navigateur de chaque visiteur (75e centile et seuils de Google).
- **Monitoring** : le relais appelle le site toutes les 10 minutes. L'appli montre la disponibilité heure par heure, le temps de réponse, le statut HTTP et les en-têtes de sécurité présents (HSTS, CSP…).
- **Le chemin des visites** : un graphe réseau animé, des pays des visiteurs vers le centre Cloudflare le plus proche, puis le site. Les liens s'épaississent avec le trafic, et des points y circulent pour les visites de la dernière heure. Au survol : protocole, TLS, connexion, aller-retour.
- **Réseau** : protocole HTTP, version de TLS, type de connexion, centre Cloudflare le plus proche, aller-retour et débit médians. Pour un site relié, l'appli montre aussi les opérateurs.

## Sécurité : chaque site garde ses données
| Risque | Parade |
|---|---|
| Mélanger les sites | Un Durable Object (une base SQLite) par site : aucune requête ne lit deux sites. |
| Un relais qui lit tout | La paire de clés ECDH P-256 est créée dans le navigateur du propriétaire. Le traceur chiffre la visite avant l'envoi (ECDH éphémère → HKDF-SHA-256 → AES-256-GCM). Le relais chiffre la ville avec la même clé publique. Il ne stocke que des blocs illisibles, jamais l'adresse IP. |
| Lire les données d'un autre | Il faut un jeton de 256 bits. Le relais n'en garde que l'empreinte SHA-256, comparée en temps constant. |
| Polluer les statistiques | Une visite n'est acceptée que si son en-tête `Origin` est l'adresse déclarée du site. La réponse est toujours la même (rien à apprendre). |
| Abus | Plafonds par adresse IP (visites, lectures, 5 sites reliés par heure), taille des messages limitée, 200 sites au plus, 90 jours de conservation. |
| Changer d'appareil | Sauvegarde des clés chiffrée par mot de passe (PBKDF2-SHA-256, 310 000 tours → AES-256-GCM). |
| Vie privée des visiteurs | Sans cookie ni identifiant durable. Rien n'est envoyé avec « Do Not Track » ou Global Privacy Control, ni par un robot. L'appli a une politique CSP stricte. |

La démo (le portfolio) est la seule exception publique. Elle n'envoie que des données anonymes, sans identifiant et avec la ville arrondie à une dizaine de kilomètres.

## Clés et sécurité
Un panneau latéral (bouton « Clés et sécurité ») regroupe le code du traceur, l'empreinte de la clé, la sauvegarde, la restauration, le retrait du site et l'explication de la protection. On peut aussi retirer un site d'un geste, par la croix à côté de son nom, avec une confirmation.

## Relier son site
1. « Relier mon site », puis l'adresse du site : l'appli crée les clés et le jeton.
2. Coller la ligne affichée dans le `<head>` des pages :
   ```html
   <script defer src="https://seiben007.github.io/vigie/t.js" data-site="ID" data-key="CLÉ_PUBLIQUE"></script>
   ```
3. Faire une sauvegarde des clés pour les retrouver sur un autre appareil.

« Supprimer ce site » efface les données du relais et de l'appareil.

## Comment c'est fait
- `public/t.js` : le traceur (quelques Ko, sans dépendance).
- `src/keys.js` : clés, déchiffrement, sauvegarde, coffre IndexedDB.
- `src/globe.js` : la Terre, en projection orthographique sur un canvas. Les contours viennent de Natural Earth, comme le globe du portfolio.
- `src/charts.js` : graphiques en SVG, sans bibliothèque.
- Relais : `projects/ia-automatisation/chatbot-cv/worker/suivi.js`, dans le worker Cloudflare déjà utilisé par le chatbot et Music Contest. Il tourne sur l'offre gratuite : Durable Objects SQLite et déclencheur planifié pour les sondes.

## Lancer en local
```bash
cd projects/ia-automatisation/chatbot-cv/worker && npx wrangler dev --port 8799 --var DEV:1
cd projects/apps/vigie && npm install && VITE_VIGIE_API=http://localhost:8799 npm run dev
```
