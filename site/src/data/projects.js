// Catalogue des projets affichés sur la page « Découvrir mes projets ».
// status: 'idea' (Bientôt) ou 'live' (avec url).
// host : où le projet est hébergé GRATUITEMENT.
export const categories = [
  { id: 'apps', key: 'cat.apps', color: 'var(--orange)' },
  { id: 'ia', key: 'cat.ia', color: 'var(--green)' },
  { id: 'ml', key: 'cat.ml', color: 'var(--fg)' },
  { id: 'data', key: 'cat.data', color: 'var(--orange)' },
  { id: 'game', key: 'cat.game', color: 'var(--green)' },
];

export const projects = [
  // Applications
  { cat: 'apps', folder: 'apps/budget-pwa', status: 'live', url: '/budget/', host: 'GitHub Pages (PWA)',
    fr: { title: 'Budget de poche', desc: 'Petite appli installable, comme une extension : on note une dépense en 3 secondes et on voit le mois d’un coup d’œil. Hors-ligne, données sur l’appareil.' },
    en: { title: 'Pocket budget', desc: 'A tiny installable app, like an extension: log an expense in 3 seconds and see the month at a glance. Works offline, data stays on the device.' } },
  { cat: 'apps', folder: 'apps/tableau-kanban', status: 'live', url: '/kanban/', host: 'GitHub Pages + P2P',
    fr: { title: 'Kanban collaboratif', desc: 'Tableaux colorés à plusieurs et en direct : emojis, étiquettes, checklists, glisser-déposer, confettis. Sans compte ni serveur.' },
    en: { title: 'Collaborative Kanban', desc: 'Colourful boards, together and live: emojis, labels, checklists, drag and drop, confetti. No account, no server.' } },
  // Automatisation & IA
  { cat: 'ia', folder: 'ia-automatisation/veille-auto', status: 'idea', host: 'GitHub Actions',
    fr: { title: 'Veille automatique', desc: 'Chaque matin, un robot lit des flux d’actualité, les résume avec une IA et publie un digest.' },
    en: { title: 'Automated news digest', desc: 'Every morning, a bot reads news feeds, summarizes them with AI and publishes a digest.' } },
  { cat: 'ia', folder: 'ia-automatisation/chatbot-cv', status: 'idea', host: 'Streamlit Community Cloud',
    fr: { title: 'Chatbot « Mon CV »', desc: 'Posez une question sur mon parcours, une IA répond à partir de mon CV.' },
    en: { title: '“My resume” chatbot', desc: 'Ask about my background, an AI answers from my resume.' } },
  // Machine learning
  { cat: 'ml', folder: 'machine-learning/the-way-of-the-maze', status: 'live', url: '/maze/', host: 'GitHub Pages + GitHub Actions',
    fr: { title: 'The Way of the Maze', desc: 'Jeu inversé : construis une forêt-labyrinthe pour piéger une IA. Réseau de neurones récurrent entraîné de zéro (PyTorch), exécuté dans le navigateur par un moteur maison.' },
    en: { title: 'The Way of the Maze', desc: 'A reverse game: build a forest maze to trap an AI. Recurrent neural network trained from scratch (PyTorch), run in the browser by a home-made engine.' } },
  { cat: 'ml', folder: 'machine-learning/prix-immobilier', status: 'idea', host: 'Streamlit Community Cloud',
    fr: { title: 'Estimateur immobilier', desc: 'Modèle de prédiction de prix entraîné sur les données publiques DVF.' },
    en: { title: 'Property price estimator', desc: 'Price prediction model trained on French public DVF data.' } },
  { cat: 'ml', folder: 'machine-learning/sentiment-avis', status: 'idea', host: 'Streamlit Community Cloud',
    fr: { title: 'Analyse de sentiment', desc: 'Collez un avis client, le modèle dit s’il est positif, négatif ou neutre.' },
    en: { title: 'Sentiment analysis', desc: 'Paste a customer review, the model tells if it is positive, negative or neutral.' } },
  // Data
  { cat: 'data', folder: 'data-analyse/dashboard-open-data', status: 'idea', host: 'Streamlit Community Cloud',
    fr: { title: 'Dashboard open data', desc: 'Tableau de bord interactif sur un jeu de données de data.gouv.fr.' },
    en: { title: 'Open data dashboard', desc: 'Interactive dashboard built on a data.gouv.fr dataset.' } },
  { cat: 'data', folder: 'data-analyse/etude-exploratoire', status: 'idea', host: 'GitHub (notebook)',
    fr: { title: 'Étude exploratoire', desc: 'Analyse complète d’un jeu de données : nettoyage, visualisations, conclusions.' },
    en: { title: 'Exploratory study', desc: 'Full analysis of a dataset: cleaning, visualizations, conclusions.' } },
  // Jeux & musique
  { cat: 'game', folder: 'jeux-musique/the-master-of-the-shapes', status: 'live', url: '/shapes/', host: 'GitHub Pages + WebRTC (pair-à-pair)',
    fr: { title: 'The Master of the Shapes', desc: 'Jeu multijoueur de devinettes : à son tour, on sculpte le mot secret en 3D (formes collées, couteau qui découpe, peinture) et les autres devinent. Rooms par lien, sans serveur.' },
    en: { title: 'The Master of the Shapes', desc: 'Multiplayer guessing game: on your turn, sculpt the secret word in 3D (stacked shapes, a knife that slices, paint) while the others guess. Link-based rooms, no server.' } },
  { cat: 'game', folder: 'jeux-musique/jeu-rythme', status: 'idea', host: 'GitHub Pages',
    fr: { title: 'Jeu de rythme accessible', desc: 'Un petit jeu musical jouable au clavier ou à une seule touche, pensé pour être inclusif.' },
    en: { title: 'Accessible rhythm game', desc: 'A small music game playable with the keyboard or a single button, designed to be inclusive.' } },
  { cat: 'game', folder: 'jeux-musique/automate-musical', status: 'idea', host: 'GitHub Actions',
    fr: { title: 'Automate musical IA', desc: 'Ma chaîne créative n8n en version publique : idées d’accords, prompts et playlists générés par IA.' },
    en: { title: 'AI music automation', desc: 'My n8n creative pipeline, made public: chord ideas, prompts and playlists generated by AI.' } },
];
