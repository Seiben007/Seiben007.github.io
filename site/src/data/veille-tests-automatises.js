// Veille : automatiser les tests de non-régression d'une application web.
// Rédigée à partir de mon projet de fin d'études, sans aucune information sur le client ni sur l'entreprise :
// pas de nom, pas de chiffre interne, pas de capture. Seule la démarche et la technique sont décrites.
const IMG = 'veilles/tests-automatises/';

export default {
  slug: 'tests-automatises',
  date: '2025-09-19',
  color: 'var(--orange)',
  context: { fr: 'Veille et retour d’expérience | Projet de fin d’études | Qualité logicielle', en: 'Tech watch and lessons learned | Final-year project | Software quality' },
  title: { fr: 'Tests automatisés : quand un robot remplace la recette à la main', en: 'Automated tests: when a robot replaces manual testing' },
  summary: {
    fr: 'Ce que j’ai appris en automatisant les tests de non-régression d’une application web pendant mon alternance : pourquoi c’est utile, comment choisir l’outil (Puppeteer, Playwright, Selenium, Cypress…), l’architecture que j’ai construite, son passage dans le cloud et les pièges à éviter.',
    en: 'What I learned automating the regression tests of a web application during my work-study: why it matters, how to choose the tool (Puppeteer, Playwright, Selenium, Cypress…), the architecture I built, moving it to the cloud and the traps to avoid.',
  },
  cover: { src: IMG + 'cover.webp', w: 1652, h: 668, alt: { fr: 'Illustration : un script de test, un navigateur sans interface piloté par le script et le journal des résultats', en: 'Illustration: a test script, a headless browser driven by the script and the results log' } },
  // Photo libre de la liste des veilles (l'article garde son illustration en en-tête)
  card: { src: IMG + 'card-marionnettes.webp', w: 840, h: 630, credit: { by: 'Randal Cooper (montage)', lic: 'CC BY-SA 2.0', url: 'https://www.flickr.com/photos/36818084@N00/3395081119/' } },
  tags: ['Puppeteer', 'Node.js', 'Tests', 'Docker', 'GCP'],
  body: [
    { t: 'h2', fr: 'Introduction', en: 'Introduction' },
    { t: 'fig', pos: 'right', src: IMG + 'card-bug.webp', alt: { fr: 'Un insecte posé sur du code imprimé : un « bug » au sens propre', en: 'An insect sitting on printed code: a “bug” in the literal sense' }, credit: { by: 'Guilherme Tavares', lic: 'CC BY 2.0', url: 'https://www.flickr.com/photos/76103695@N00/1703252007/' } },
    { t: 'p', fr: 'Chaque fois qu’une nouvelle version d’une application est livrée, il faut vérifier que **ce qui marchait avant marche toujours**. C’est le rôle des **tests de non-régression** (TNR). Dans beaucoup d’équipes, ils sont encore faits à la main : quelqu’un ouvre l’application, parcourt les pages une à une, remplit des formulaires, crée une commande de test et note ce qui ne va pas. C’est rigoureux, mais long, répétitif, et un oubli est vite arrivé.', en: 'Every time a new version of an application ships, you have to check that **what worked before still works**. That is the job of **regression tests**. In many teams they are still done by hand: someone opens the app, goes through the pages one by one, fills in forms, creates a test order and writes down what is wrong. It is thorough, but slow, repetitive, and it is easy to miss something.' },
    { t: 'p', fr: 'Pendant ma dernière année d’alternance, mon **projet de fin d’études** consistait justement à automatiser l’ensemble de ces tests pour une application web métier, un back-office utilisé tous les jours par des équipes opérationnelles. Je ne détaille ici ni le client ni les chiffres internes, qui sont confidentiels. Cette veille reprend la démarche, les choix techniques et ce que j’en retiens.', en: 'During the final year of my work-study, my **final-year project** was precisely to automate all of these tests for a business web application, a back office used every day by operations teams. I do not give details about the client or internal figures, which are confidential. This watch covers the approach, the technical choices and what I take away from it.' },
    { t: 'quote', fr: 'Comment remplacer des heures de tests manuels par un robot fiable, que toute une équipe peut lancer et comprendre ?', en: 'How do you replace hours of manual testing with a reliable robot that a whole team can run and understand?' },

    { t: 'h2', fr: 'Pourquoi automatiser ?', en: 'Why automate?' },
    { t: 'p', fr: 'On classe souvent les tests avec la **pyramide des tests**, popularisée par Mike Cohn puis Martin Fowler. En bas, les tests unitaires : rapides, nombreux, ils vérifient une fonction isolée. Au milieu, les tests d’intégration et d’API. En haut, les tests de bout en bout, qui pilotent la vraie interface comme le ferait un utilisateur. Ce sont les plus lents et les plus fragiles, mais aussi les seuls à voir l’application telle qu’elle est vraiment utilisée.', en: 'Tests are often organised with the **test pyramid**, popularised by Mike Cohn and then Martin Fowler. At the bottom, unit tests: fast and many, they check one isolated function. In the middle, integration and API tests. At the top, end-to-end tests, which drive the real interface the way a user would. They are the slowest and most fragile, but also the only ones that see the app the way it is really used.' },
    { t: 'svg', name: 'pyramid', alt: { fr: 'La pyramide des tests : unitaires en bas, intégration au milieu, interface en haut', en: 'The test pyramid: unit tests at the bottom, integration in the middle, UI at the top' } },
    { t: 'p', fr: 'Mon projet se situait en haut de la pyramide. Les tests de non-régression d’un back-office sont par nature des parcours d’interface : se connecter, naviguer dans chaque menu, créer une commande, vérifier qu’elle apparaît au bon endroit. Les automatiser apporte trois choses :', en: 'My project sat at the top of the pyramid. Regression tests for a back office are, by nature, interface journeys: log in, go through every menu, create an order, check it shows up in the right place. Automating them brings three things:' },
    { t: 'ul', items: [
      { fr: '**Du temps** : une campagne qui prenait des heures à la main se lance en une commande et se termine en quelques minutes.', en: '**Time**: a campaign that took hours by hand starts with one command and finishes in minutes.' },
      { fr: '**De la fiabilité** : le robot fait exactement les mêmes étapes à chaque fois, sans fatigue ni oubli.', en: '**Reliability**: the robot runs exactly the same steps every time, without fatigue or forgetting anything.' },
      { fr: '**Des preuves** : chaque étape laisse une trace (statut, message d’erreur, capture d’écran), ce qui facilite les échanges avec les développeurs et le client.', en: '**Evidence**: every step leaves a trace (status, error message, screenshot), which makes discussions with developers and the client easier.' },
    ] },
    { t: 'svg', name: 'manualauto', alt: { fr: 'Avant, des tests manuels page par page ; après, une commande qui lance tous les scénarios et produit un rapport', en: 'Before, manual tests page by page; after, one command that runs every scenario and produces a report' } },

    { t: 'h2', fr: 'Choisir l’outil', en: 'Choosing the tool' },
    { t: 'p', fr: 'Avant d’écrire une ligne de code, j’ai comparé six outils avec une **matrice de décision** pondérée sur neuf critères : contrôle de l’interface, lecture des logs, vérification des données, mesure des temps de réponse, facilité de prise en main, intégration CI/CD, nombre de navigateurs, coût et qualité de la documentation. Voici l’essentiel de ce que j’en retiens.', en: 'Before writing a line of code, I compared six tools with a weighted **decision matrix** on nine criteria: UI control, log checking, data checks, response time measurement, ease of use, CI/CD integration, browser coverage, cost and quality of documentation. Here is the gist of what I took from it.' },
    { t: 'cases', items: [
      { title: { fr: 'Puppeteer (Google)', en: 'Puppeteer (Google)' }, rows: [
        { k: { fr: 'Principe', en: 'How it works' }, fr: 'Bibliothèque Node.js qui pilote Chrome ou Chromium via le protocole DevTools, et Firefox via WebDriver BiDi.', en: 'Node.js library that drives Chrome or Chromium through the DevTools protocol, and Firefox through WebDriver BiDi.' },
        { k: { fr: 'Points forts', en: 'Strengths' }, fr: 'Très proche du navigateur : interception réseau, captures, mode headless léger. Gratuit, open source, bien documenté.', en: 'Very close to the browser: network interception, screenshots, lightweight headless mode. Free, open source, well documented.' },
        { k: { fr: 'Limites', en: 'Limits' }, fr: 'C’est une bibliothèque, pas un framework de test : rapports, relances et organisation sont à construire soi-même.', en: 'It is a library, not a test framework: reports, retries and structure have to be built yourself.' },
      ] },
      { title: { fr: 'Playwright (Microsoft)', en: 'Playwright (Microsoft)' }, rows: [
        { k: { fr: 'Principe', en: 'How it works' }, fr: 'Créé en 2020 par une partie de l’équipe d’origine de Puppeteer. Chromium, Firefox et WebKit, en JavaScript, Python, Java ou .NET.', en: 'Created in 2020 by part of Puppeteer’s original team. Chromium, Firefox and WebKit, in JavaScript, Python, Java or .NET.' },
        { k: { fr: 'Points forts', en: 'Strengths' }, fr: 'Attente automatique des éléments, exécuteur de tests intégré, rapports HTML, traces pas à pas.', en: 'Automatic waiting for elements, built-in test runner, HTML reports, step-by-step traces.' },
        { k: { fr: 'Limites', en: 'Limits' }, fr: 'Plus de choses à apprendre au départ, et des navigateurs patchés à télécharger.', en: 'More to learn at first, and patched browsers to download.' },
      ] },
      { title: { fr: 'Selenium', en: 'Selenium' }, rows: [
        { k: { fr: 'Principe', en: 'How it works' }, fr: 'L’historique, né en 2004, à l’origine du standard W3C WebDriver. Tous les navigateurs, presque tous les langages.', en: 'The veteran, born in 2004, behind the W3C WebDriver standard. Every browser, nearly every language.' },
        { k: { fr: 'Points forts', en: 'Strengths' }, fr: 'Très répandu en entreprise, grilles d’exécution en parallèle, énorme communauté.', en: 'Very common in companies, parallel execution grids, huge community.' },
        { k: { fr: 'Limites', en: 'Limits' }, fr: 'Plus verbeux et plus sujet aux tests instables si l’on gère mal les attentes.', en: 'More verbose and more prone to flaky tests if waits are handled badly.' },
      ] },
      { title: { fr: 'Cypress, TestCafe, Katalon', en: 'Cypress, TestCafe, Katalon' }, rows: [
        { k: { fr: 'Principe', en: 'How it works' }, fr: 'Cypress tourne dans le navigateur, TestCafe passe par un proxy, Katalon est une suite plus « clé en main ».', en: 'Cypress runs inside the browser, TestCafe goes through a proxy, Katalon is a more “all-in-one” suite.' },
        { k: { fr: 'Points forts', en: 'Strengths' }, fr: 'Très agréables pour démarrer, avec une interface visuelle pour suivre les tests.', en: 'Very pleasant to start with, with a visual interface to follow the tests.' },
        { k: { fr: 'Limites', en: 'Limits' }, fr: 'Moins à l’aise avec les iframes, les onglets multiples ou certaines authentifications ; licences payantes pour certaines fonctions.', en: 'Less comfortable with iframes, multiple tabs or some authentication flows; paid licences for some features.' },
      ] },
    ] },
    { t: 'fig', pos: 'right', src: IMG + 'card-marionnettes.webp', alt: { fr: 'Puppeteer veut dire « marionnettiste » : le script tire les fils du navigateur comme on anime une marionnette (montage d’après une photo de marionnettes à fils)', en: 'Puppeteer means “marionettist”: the script pulls the browser’s strings the way you work a puppet (montage based on a photo of string puppets)' }, credit: { by: 'Randal Cooper', lic: 'CC BY-SA 2.0', url: 'https://www.flickr.com/photos/36818084@N00/3395081119/' } },
    { t: 'p', fr: 'Puppeteer est arrivé en tête, de peu. Le critère décisif : l’application testée tournait sur un navigateur basé sur Chromium, et j’avais besoin d’un contrôle très fin (iframes dynamiques, interception des requêtes, captures d’écran). Avec le recul, Playwright aurait aussi été un très bon choix : c’est d’ailleurs l’outil que je regarderais en premier pour un nouveau projet multi-navigateurs.', en: 'Puppeteer came out on top, narrowly. The deciding factor: the app under test ran on a Chromium-based browser, and I needed very fine control (dynamic iframes, request interception, screenshots). Looking back, Playwright would also have been a very good choice: it is the tool I would look at first for a new multi-browser project.' },

    { t: 'h2', fr: 'Ce que j’ai construit', en: 'What I built' },
    { t: 'p', fr: 'J’ai d’abord développé la solution **en local**, sur mon poste, pour itérer vite sur la logique métier avant de m’occuper de l’infrastructure. L’architecture repose sur quelques idées simples :', en: 'I first built the solution **locally**, on my own machine, to iterate quickly on the business logic before dealing with infrastructure. The architecture relies on a few simple ideas:' },
    { t: 'ul', items: [
      { fr: '**Une arborescence miroir** : chaque dossier du projet correspond à un menu de l’application. Quand un écran change, on sait tout de suite quel script modifier.', en: '**A mirrored tree**: each folder in the project matches a menu in the app. When a screen changes, you know straight away which script to edit.' },
      { fr: '**Des utilitaires partagés** : connexion, appels d’API pour créer des données de test, gestion du navigateur, logs, résultats. Une correction faite à un endroit profite à tous les scénarios.', en: '**Shared utilities**: login, API calls to create test data, browser handling, logs, results. A fix made in one place benefits every scenario.' },
      { fr: '**Des attentes explicites** : waitForSelector et waitForNavigation avant chaque action, et une phase de « stabilisation » du DOM avant les captures. C’est ce qui sépare un test fiable d’un test qui échoue une fois sur cinq.', en: '**Explicit waits**: waitForSelector and waitForNavigation before every action, and a DOM “settling” step before screenshots. That is what separates a reliable test from one that fails one time in five.' },
      { fr: '**L’interception réseau** (page.on(\'request\')) pour voir les appels d’API cachés derrière l’interface : erreurs invisibles à l’écran, requêtes en double, contenu des échanges avec le serveur.', en: '**Network interception** (page.on(\'request\')) to see the API calls hidden behind the interface: errors invisible on screen, duplicate requests, payloads exchanged with the server.' },
      { fr: '**Des résultats lisibles** : un rapport JSON par exécution (scénario, statut, erreur, durée, nom de la capture), une capture comme preuve pour chaque étape, et des logs en couleur avec chalk (vert pour un succès, jaune pour une alerte, rouge pour une erreur).', en: '**Readable results**: a JSON report per run (scenario, status, error, duration, screenshot name), one screenshot as proof for each step, and colour logs with chalk (green for success, yellow for a warning, red for an error).' },
    ] },
    { t: 'svg', name: 'testarch', alt: { fr: 'L’architecture : les scénarios Node.js pilotent Puppeteer, qui pilote Chromium sans interface face à l’application ; le tout produit un rapport, des captures et des logs', en: 'The architecture: Node.js scenarios drive Puppeteer, which drives headless Chromium against the app; everything produces a report, screenshots and logs' } },
    { t: 'fig', pos: 'right', src: IMG + 'datacenter.webp', alt: { fr: 'Des baies de serveurs dans un centre de données', en: 'Server racks in a data centre' }, credit: { by: 'Tristan Schmurr', lic: 'CC BY 2.0', url: 'https://www.flickr.com/photos/58411470@N00/8475764430/' } },
    { t: 'p', fr: 'Une fois la solution stable en local, l’étape suivante était le **cloud**. Le projet est conditionné dans une image **Docker** (Node.js, Puppeteer et Chromium figés par le package-lock.json), puis déployé sur **Google Cloud Run**, un service sans serveur à gérer. Un push sur la branche principale du dépôt Git suffit à reconstruire et redéployer. Les identifiants et adresses internes ne sont jamais écrits dans le code : ils sont stockés dans **Secret Manager** et injectés au moment de l’exécution. L’objectif : que n’importe quel membre de l’équipe puisse lancer les tests sans rien installer sur son poste.', en: 'Once the solution was stable locally, the next step was the **cloud**. The project is packaged in a **Docker** image (Node.js, Puppeteer and Chromium pinned by package-lock.json), then deployed on **Google Cloud Run**, a serverless service with no machine to manage. A push to the Git repository’s main branch is enough to rebuild and redeploy. Credentials and internal addresses are never written in the code: they live in **Secret Manager** and are injected at run time. The goal: anyone on the team can run the tests without installing anything on their machine.' },

    { t: 'h2', fr: 'La gestion de projet', en: 'Project management' },
    { t: 'p', fr: 'Ce projet m’a autant appris en gestion de projet qu’en technique. J’ai posé un **objectif SMART**, un découpage du travail (WBS), un budget prévisionnel, une analyse des risques (AMDEC et diagramme d’Ishikawa) et des indicateurs de suivi : taux de couverture des scénarios, temps d’exécution, stabilité des scripts.', en: 'This project taught me as much about project management as about technique. I set a **SMART goal**, a work breakdown (WBS), a forecast budget, a risk analysis (FMEA and Ishikawa diagram) and tracking indicators: scenario coverage, run time, script stability.' },
    { t: 'p', fr: 'La réalité a vite rattrapé le planning initial. J’ai travaillé seul pendant plusieurs mois au lieu d’être deux, et l’apprentissage avancé de Puppeteer (iframes dynamiques, authentification forte) a pris plus de temps que prévu. Le diagramme de Gantt, trop rigide, a été remplacé par une **feuille de route agile** en sprints de deux semaines, avec un tableau de criticité pour prioriser les tâches. J’ai ensuite révisé l’objectif SMART pour l’aligner sur la fin de mon contrat. Résultat : un retard, mais une solution plus solide et une documentation complète.', en: 'Reality soon caught up with the initial plan. I worked alone for several months instead of two people, and learning the advanced parts of Puppeteer (dynamic iframes, strong authentication) took longer than expected. The Gantt chart, too rigid, was replaced by an **agile roadmap** with two-week sprints and a criticality board to prioritise tasks. I then revised the SMART goal to match the end of my contract. The result: a delay, but a sturdier solution and complete documentation.' },
    { t: 'p', fr: 'Enfin, un outil n’a de valeur que s’il est repris. J’ai rédigé une documentation pas à pas (installation, lancement, bonnes pratiques), animé une présentation aux futurs utilisateurs, puis préparé le passage de relais à l’équipe de maintenance.', en: 'Finally, a tool is only worth something if others pick it up. I wrote step-by-step documentation (setup, running, good practices), gave a presentation to future users, then prepared the handover to the maintenance team.' },
    { t: 'quote', fr: 'Un test automatisé ne remplace pas le testeur : il lui rend le temps de réfléchir à ce qui mérite vraiment d’être testé.', en: 'An automated test does not replace the tester: it gives them back time to think about what really deserves testing.' },

    { t: 'h2', fr: 'Pièges et points de vigilance', en: 'Traps and points to watch' },
    { t: 'ethics', items: [
      { title: { fr: 'Tests instables', en: 'Flaky tests' },
        issue: { fr: 'Un test qui échoue « parfois » détruit la confiance : l’équipe finit par ignorer les alertes.', en: 'A test that fails “sometimes” destroys trust: the team ends up ignoring alerts.' },
        answer: { fr: 'Attendre des états précis plutôt que des délais fixes, isoler chaque scénario et joindre une preuve à chaque échec.', en: 'Wait for precise states rather than fixed delays, isolate each scenario and attach proof to every failure.' } },
      { title: { fr: 'Sélecteurs fragiles', en: 'Fragile selectors' },
        issue: { fr: 'Le moindre changement d’interface peut casser des dizaines de tests.', en: 'The smallest UI change can break dozens of tests.' },
        answer: { fr: 'Centraliser les sélecteurs, demander des attributs dédiés aux tests aux développeurs, et garder une arborescence claire.', en: 'Centralise selectors, ask developers for test-specific attributes, and keep a clear structure.' } },
      { title: { fr: 'Secrets et données', en: 'Secrets and data' },
        issue: { fr: 'Un script de test manipule des identifiants et parfois des données réelles.', en: 'A test script handles credentials and sometimes real data.' },
        answer: { fr: 'Aucun secret dans le code ni dans l’image Docker, un gestionnaire de secrets, et des données de test créées puis nettoyées par le robot.', en: 'No secrets in the code or the Docker image, a secrets manager, and test data created then cleaned up by the robot.' } },
      { title: { fr: 'Tout automatiser ?', en: 'Automate everything?' },
        issue: { fr: 'Viser 100 % de tests d’interface coûte cher à maintenir.', en: 'Aiming for 100% UI tests is costly to maintain.' },
        answer: { fr: 'Automatiser d’abord les parcours critiques et répétitifs, garder le test exploratoire humain pour le reste.', en: 'Automate critical, repetitive journeys first, and keep human exploratory testing for the rest.' } },
    ] },

    { t: 'h2', fr: 'Et demain ?', en: 'What next?' },
    { t: 'p', fr: 'Plusieurs évolutions me semblent prometteuses. D’abord, rendre la solution **générique** : sortir les sélecteurs dans des fichiers de configuration pour tester d’autres applications avec le même socle. Ensuite, **brancher les résultats sur un tableau de bord** en temps réel (Grafana, Elastic) plutôt que de lire des fichiers JSON. Enfin, l’**IA** : des outils commencent à proposer des tests « auto-réparants », qui retrouvent un bouton même quand son sélecteur a changé, ou des tests décrits en langage naturel. J’y vois un vrai gain, à condition de garder la main sur ce qui est vérifié.', en: 'Several developments look promising to me. First, making the solution **generic**: moving selectors into configuration files to test other apps with the same base. Then, **feeding results into a real-time dashboard** (Grafana, Elastic) rather than reading JSON files. Finally, **AI**: tools are starting to offer “self-healing” tests, which find a button even when its selector has changed, or tests written in plain language. I see real value there, as long as you stay in control of what is being checked.' },
    { t: 'h2', fr: 'Conclusion', en: 'Conclusion' },
    { t: 'p', fr: 'Automatiser des tests de non-régression, ce n’est pas seulement écrire des scripts : c’est choisir le bon outil, concevoir une architecture maintenable, sécuriser les accès, déployer dans le cloud, piloter un projet qui dérape et transmettre le tout à une équipe. C’est probablement le projet qui m’a le plus fait progresser, en technique comme en organisation.', en: 'Automating regression tests is not just writing scripts: it means choosing the right tool, designing a maintainable architecture, securing access, deploying to the cloud, steering a project that slips and handing it all over to a team. It is probably the project that made me grow the most, technically and organisationally.' },

    { t: 'sources', groups: [
      { title: { fr: 'Outils', en: 'Tools' }, links: [
        'https://pptr.dev',
        'https://pptr.dev/guides/headless-modes',
        'https://playwright.dev',
        'https://www.selenium.dev',
        'https://www.w3.org/TR/webdriver2/',
      ] },
      { title: { fr: 'Méthode', en: 'Method' }, links: [
        'https://martinfowler.com/bliki/TestPyramid.html',
        'https://martinfowler.com/articles/practical-test-pyramid.html',
      ] },
      { title: { fr: 'Cloud', en: 'Cloud' }, links: [
        'https://cloud.google.com/run/docs/deploying-source-code',
        'https://cloud.google.com/run/docs/configuring/services/secrets',
      ] },
    ] },
  ],
};
