// Catalogue des projets affichés sur la page « Découvrir mes projets ».
// status: 'idea' (Bientôt) ou 'live' (avec url).
// host : où le projet est hébergé GRATUITEMENT.
// img : visuel d'identité du projet (pas une capture), dans site/public/projets/, avec sa version anglaise <nom>-en.webp ; illus : illustration dessinée quand il n'y a pas encore de page.
// tech : technologies (noms propres, non traduits) ; skills : compétences mises en avant, en FR et EN.
export const categories = [
  { id: 'apps', key: 'cat.apps', color: 'var(--orange)' },
  { id: 'ia', key: 'cat.ia', color: 'var(--green)' },
  { id: 'data', key: 'cat.data', color: 'var(--ink)' },
];

export const projects = [
  // Applications & jeux
  { cat: 'apps', folder: 'apps/budget-pwa', img: '/projets/budget.webp',
    tech: ['JavaScript', 'Vite', 'PWA', 'Service Worker', 'localStorage'], skills: { fr: ['UX mobile', 'Hors-ligne', 'Données sur l’appareil'], en: ['Mobile UX', 'Offline-first', 'On-device data'] },
    status: 'live', url: '/budget/', host: 'GitHub Pages (PWA)',
    fr: { title: 'Budget de poche', desc: 'Petite appli installable, comme une extension : on note une dépense en 3 secondes et on voit le mois d’un coup d’œil. Hors-ligne, données sur l’appareil.' },
    en: { title: 'Pocket budget', desc: 'A tiny installable app, like an extension: log an expense in 3 seconds and see the month at a glance. Works offline, data stays on the device.' } },
  { cat: 'apps', folder: 'apps/tableau-kanban', img: '/projets/kanban.webp',
    tech: ['JavaScript', 'Vite', 'WebRTC', 'Trystero'], skills: { fr: ['Temps réel', 'Synchronisation pair-à-pair', 'Glisser-déposer'], en: ['Real time', 'Peer-to-peer sync', 'Drag and drop'] },
    status: 'live', url: '/kanban/', host: 'GitHub Pages + P2P',
    fr: { title: 'Kanban collaboratif', desc: 'Tableaux colorés à plusieurs et en direct : emojis, étiquettes, checklists, glisser-déposer, confettis. Sans compte ni serveur.' },
    en: { title: 'Collaborative Kanban', desc: 'Colourful boards, together and live: emojis, labels, checklists, drag and drop, confetti. No account, no server.' } },
  // IA, machine learning & automatisation
  { cat: 'ia', folder: 'ia-automatisation/chatbot-cv', img: '/projets/chatbot.webp',
    tech: ['JavaScript', 'LLM', 'Cloudflare Workers', 'SVG'], skills: { fr: ['IA générative', 'Prompt design', 'UX conversationnelle'], en: ['Generative AI', 'Prompt design', 'Conversational UX'] },
    status: 'live', url: '/chatbot/', host: 'GitHub Pages (100 % navigateur)',
    fr: { title: 'Aymeric ?', desc: 'Chatbot sur mon CV, ultra minimaliste : chaque réponse s’écrit à la craie sur le tableau et, question après question, dessine une carte mentale. Les questions sans réponse deviennent des questions d’entretien.' },
    en: { title: 'Aymeric?', desc: 'An ultra-minimal chatbot about my resume: each answer is chalked onto the board and, question after question, draws a mind map. Unanswered questions become interview questions.' } },
  { cat: 'ia', folder: 'machine-learning/the-way-of-the-maze', img: '/projets/maze.webp',
    tech: ['PyTorch', 'Python', 'RNN', 'GitHub Actions'], skills: { fr: ['Deep learning', 'Entraînement de modèle', 'Inférence navigateur'], en: ['Deep learning', 'Model training', 'In-browser inference'] },
    status: 'live', url: '/maze/', host: 'GitHub Pages + GitHub Actions',
    fr: { title: 'The Way of the Maze', desc: 'Jeu inversé : construis une forêt-labyrinthe pour piéger une IA. Réseau de neurones récurrent entraîné de zéro (PyTorch), exécuté dans le navigateur par un moteur maison.' },
    en: { title: 'The Way of the Maze', desc: 'A reverse game: build a forest maze to trap an AI. Recurrent neural network trained from scratch (PyTorch), run in the browser by a home-made engine.' } },
  // Analyse de données
  { cat: 'data', folder: 'data-analyse/dashboard-open-data', img: '/projets/dashboard.webp',
    tech: ['DuckDB', 'SQL', 'Parquet', 'Power BI', 'DAX'], skills: { fr: ['Data lake', 'Modèle en étoile', 'Filtres croisés', 'KPI'], en: ['Data lake', 'Star schema', 'Cross-filtering', 'KPIs'] },
    status: 'live', url: '/dashboard/', host: 'GitHub Pages | data.gouv.fr',
    fr: { title: 'Dashboard open data', desc: '276 000 accidents de la route (2021-2025) dans un tableau de bord à filtres croisés : carte, indicateurs, jour et heure, profil des victimes. Data lake DuckDB, modèle en étoile et kit Power BI.' },
    en: { title: 'Open data dashboard', desc: '276,000 road accidents (2021-2025) in a cross-filtered dashboard: map, KPIs, day and hour, casualty profile. DuckDB data lake, star schema and Power BI kit.' } },
  { cat: 'data', folder: 'data-analyse/etude-exploratoire', img: '/projets/etude.webp',
    tech: ['Python', 'pandas', 'DuckDB', 'Jupyter'], skills: { fr: ['Nettoyage de données', 'Cube OLAP', 'Filtres croisés', 'Data storytelling'], en: ['Data cleaning', 'OLAP cube', 'Cross-filtering', 'Data storytelling'] },
    status: 'live', url: '/etude/', host: 'GitHub Pages + notebook',
    fr: { title: 'Étude exploratoire', desc: 'Acheter dans la métropole lilloise : 15,8 millions de lignes DVF nettoyées pour analyser 57 000 ventes. Prix par commune, choc des taux, simulateur de budget et notebook Jupyter.' },
    en: { title: 'Exploratory study', desc: 'Buying around Lille: 15.8 million DVF rows cleaned to analyse 57,000 sales. Prices by town, the rate shock, a budget simulator and a Jupyter notebook.' } },
  { cat: 'data', folder: 'data-analyse/musique-generations', img: '/projets/musique.webp',
    tech: ['Python', 'pandas', 'DuckDB', 'Deezer API', 'Power BI'], skills: { fr: ['Statistiques', 'Croisement de sources', 'Filtres croisés'], en: ['Statistics', 'Joining sources', 'Cross-filtering'] },
    status: 'live', url: '/musique/', host: 'GitHub Pages',
    fr: { title: 'Musique et générations', desc: 'Les styles écoutés par tranche d’âge (sondage de 735 personnes), le son des décennies (28 000 titres Spotify) et le Top Deezer du moment. Corrélations, modèle en étoile et kit Power BI.' },
    en: { title: 'Music and generations', desc: 'Styles listened to by age group (survey of 735 people), the sound of each decade (28,000 Spotify tracks) and today’s Deezer charts. Correlations, star schema and Power BI kit.' } },
  { cat: 'apps', folder: 'jeux-musique/the-master-of-the-shapes', img: '/projets/shapes.webp',
    tech: ['Three.js', 'WebGL', 'WebRTC', 'Vite'], skills: { fr: ['3D temps réel', 'Multijoueur', 'Game design'], en: ['Real-time 3D', 'Multiplayer', 'Game design'] },
    status: 'live', url: '/shapes/', host: 'GitHub Pages + WebRTC (P2P)',
    fr: { title: 'The Master of the Shapes', desc: 'Jeu multijoueur de devinettes : à son tour, on sculpte le mot secret en 3D (formes collées, couteau qui découpe, peinture) et les autres devinent. Rooms par lien, sans serveur.' },
    en: { title: 'The Master of the Shapes', desc: 'Multiplayer guessing game: on your turn, sculpt the secret word in 3D (stacked shapes, a knife that slices, paint) while the others guess. Link-based rooms, no server.' } },
  { cat: 'apps', folder: 'jeux-musique/music-contest', img: '/projets/music-contest.webp',
    tech: ['Web Audio', 'WebRTC', 'Canvas', 'Vite'], skills: { fr: ['Traitement du signal', 'Multijoueur', 'Game design'], en: ['Signal processing', 'Multiplayer', 'Game design'] },
    status: 'live', url: '/music-contest/', host: 'GitHub Pages + WebRTC (P2P)',
    fr: { title: 'Music Contest', desc: 'Le téléphone arabe de la musique : chacun recrée un morceau YouTube en le dessinant sur une timeline, le dessin passe au suivant qui ne fait que l’écouter… et l’écran révèle ce que la musique est devenue. Tonalité analysée dans le navigateur.' },
    en: { title: 'Music Contest', desc: 'Telephone, the musical edition: everyone recreates a YouTube song by drawing it on a timeline, the drawing goes to the next player who only hears it… and the screen reveals what the song became. Key detected in the browser.' } },
  { cat: 'ia', folder: 'ia-automatisation/chronique-top', img: '/projets/chronique.webp',
    tech: ['n8n', 'GitHub Actions', 'API Deezer', 'Groq | GPT-OSS', 'JavaScript'], skills: { fr: ['Automatisation', 'Orchestration de workflows', 'IA générative'], en: ['Automation', 'Workflow orchestration', 'Generative AI'] },
    status: 'live', url: '/chronique/', host: 'GitHub Actions + n8n',
    fr: { title: 'La chronique du Top', desc: 'Un automate n8n lancé chaque lundi et mercredi à 14 h : il lit le Top France Deezer, mesure ce qui a bougé et fait écrire une chronique par une IA. Chaque nœud est expliqué dans les coulisses.' },
    en: { title: 'The Top chronicle', desc: 'An n8n workflow run every Monday and Wednesday at 2 pm: it reads the Deezer France chart, measures what moved and has an AI write a chronicle. Every node is explained behind the scenes.' } },
];
