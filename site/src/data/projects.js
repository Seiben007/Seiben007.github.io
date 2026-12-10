// Catalogue des projets affichés sur la page « Découvrir mes projets ».
// status: 'idea' (Bientôt) ou 'live' (avec url).
// host : où le projet est hébergé GRATUITEMENT.
export const categories = [
  { id: 'apps', key: 'cat.apps', color: 'var(--orange)' },
  { id: 'ia', key: 'cat.ia', color: 'var(--green)' },
  { id: 'ml', key: 'cat.ml', color: 'var(--fg)' },
  { id: 'data', key: 'cat.data', color: 'var(--orange)' },
];

export const projects = [
  // Applications
  { cat: 'apps', folder: 'apps/budget-pwa', status: 'idea', host: 'GitHub Pages',
    fr: { title: 'Budget de poche', desc: 'Appli installable (PWA) de suivi de dépenses, fonctionne hors-ligne, graphiques animés.' },
    en: { title: 'Pocket budget', desc: 'Installable app (PWA) to track spending, works offline, animated charts.' } },
  { cat: 'apps', folder: 'apps/tableau-kanban', status: 'idea', host: 'GitHub Pages + Supabase (gratuit)',
    fr: { title: 'Kanban collaboratif', desc: 'Tableau de tâches en temps réel avec connexion et glisser-déposer.' },
    en: { title: 'Collaborative Kanban', desc: 'Real-time task board with sign-in and drag and drop.' } },
  // Automatisation & IA
  { cat: 'ia', folder: 'ia-automatisation/veille-auto', status: 'idea', host: 'GitHub Actions',
    fr: { title: 'Veille automatique', desc: 'Chaque matin, un robot lit des flux d’actualité, les résume avec une IA et publie un digest.' },
    en: { title: 'Automated news digest', desc: 'Every morning, a bot reads news feeds, summarizes them with AI and publishes a digest.' } },
  { cat: 'ia', folder: 'ia-automatisation/chatbot-cv', status: 'idea', host: 'Streamlit Community Cloud',
    fr: { title: 'Chatbot « Mon CV »', desc: 'Posez une question sur mon parcours, une IA répond à partir de mon CV.' },
    en: { title: '“My resume” chatbot', desc: 'Ask about my background, an AI answers from my resume.' } },
  // Machine learning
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
];
