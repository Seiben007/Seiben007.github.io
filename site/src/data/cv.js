// Contenu du CV affiché sur la page « Me présenter » (FR / EN).
// Synthèse des CV : développeur full stack & IA, data, chef de projet, game design & musique.

export const facets = [
  { fr: 'Développement full stack', en: 'Full-stack development' },
  { fr: 'IA & machine learning', en: 'AI & machine learning' },
  { fr: 'Data & BI', en: 'Data & BI' },
  { fr: 'Gestion de projet', en: 'Project management' },
  { fr: 'Game design & musique', en: 'Game design & music' },
];

export const profile = {
  fr: 'Ingénieur informatique diplômé du CESI, je conçois des applications web et mobiles complètes, de l’interface jusqu’à la mise en production. Ce qui me distingue : une vraie base en IA (machine learning, deep learning, intégration de LLM), une pratique de la data sur GCP, et l’habitude de piloter un projet seul, du recueil du besoin à la livraison. Musicien depuis l’enfance, je compose presque tous les jours et j’aime relier technique, musique et jeu vidéo.',
  en: 'A software engineer from CESI, I build complete web and mobile applications, from the interface all the way to production. What sets me apart: solid AI foundations (machine learning, deep learning, LLM integration), hands-on data work on GCP, and experience running a project on my own, from gathering requirements to delivery. A musician since childhood, I compose almost every day and love bringing tech, music and games together.',
};

export const experiences = [
  {
    when: '2026', company: 'Gexia', place: { fr: 'Toulouse', en: 'Toulouse, France' },
    role: { fr: 'Ingénieur Développeur Full Stack — mission de 2 mois', en: 'Full-Stack Software Engineer — 2-month assignment' },
    points: [
      { fr: 'Pilotage du projet en autonomie, du recueil du besoin à la livraison : conception, développement et suivi.', en: 'Ran the project on my own, from requirements to delivery: design, development and follow-up.' },
      { fr: 'Application Android (Kotlin) pour le chantier ferroviaire, connectée en Bluetooth à un chariot de mesure, avec calculs embarqués.', en: 'Android app (Kotlin) for railway worksites, connected over Bluetooth to a measuring trolley, with on-device calculations.' },
      { fr: 'Interface pensée pour le terrain : lisible et fiable en conditions de chantier.', en: 'Field-first interface: readable and reliable in worksite conditions.' },
    ],
    tags: ['Kotlin', 'Android', 'Bluetooth'],
  },
  {
    when: '2022 – 2025', company: 'Worldline', place: { fr: 'Seclin', en: 'Seclin, France' },
    role: { fr: 'Ingénieur Études et Développement — alternance (3 ans)', en: 'Software Engineer — work-study (3 years)' },
    points: [
      { fr: 'Maintenance et évolutions d’une application web Java de préparation de commandes drive, utilisée par des centaines de magasins en France.', en: 'Maintained and evolved a Java web app for click-and-collect order picking, used by hundreds of stores across France.' },
      { fr: 'Requêtes SQL, pipelines de données et tableaux de bord sur GCP pour suivre l’activité et l’état de l’application.', en: 'SQL queries, data pipelines and dashboards on GCP to track activity and application health.' },
      { fr: 'Monitoring (Grafana, Kibana, GCP) et automatisation des tests pour détecter les incidents plus tôt.', en: 'Monitoring (Grafana, Kibana, GCP) and test automation to catch incidents earlier.' },
    ],
    tags: ['Java', 'SQL', 'GCP', 'Grafana', 'Kibana'],
  },
  {
    when: '2024', company: 'Worldline', place: { fr: 'Constance, Allemagne', en: 'Konstanz, Germany' },
    role: { fr: 'Stage Réseau & Infrastructure — 4 mois', en: 'Network & Infrastructure Intern — 4 months' },
    points: [
      { fr: 'Optimisation du déploiement de tunnels IPinIP d’une remote platform pour réduire l’indisponibilité client.', en: 'Optimised the deployment of IPinIP tunnels on a remote platform to reduce customer downtime.' },
    ],
    tags: [{ fr: 'Réseau', en: 'Networking' }, 'Infra'],
  },
  {
    when: '2024', company: 'Aperam', place: { fr: 'Isbergues', en: 'Isbergues, France' },
    role: { fr: 'Stage Intelligence Artificielle — 1 mois', en: 'Artificial Intelligence Intern — 1 month' },
    points: [
      { fr: 'Modèle de vision par ordinateur (CNN, Python) détectant la ferrite sur des coupes de métaux pour le laboratoire de recherche.', en: 'Computer vision model (CNN, Python) detecting ferrite in metal cross-sections for the research lab.' },
    ],
    tags: ['Python', 'CNN', 'Vision'],
  },
  {
    when: '2022', company: 'ETF (groupe Vinci)', place: { fr: 'Arras', en: 'Arras, France' },
    role: { fr: 'Stage Développeur — 3 mois', en: 'Developer Intern — 3 months' },
    points: [
      { fr: 'Deux applications : consignes de chantier et saisie de fiches d’incident.', en: 'Two apps: worksite instructions and incident report entry.' },
    ],
    tags: ['Web'],
  },
  {
    when: '2021', company: 'Lycée Gaspard Monge', place: { fr: 'Chambéry', en: 'Chambéry, France' },
    role: { fr: 'Stage Service Informatique — 3 mois', en: 'IT Department Intern — 3 months' },
    points: [
      { fr: 'Mise à jour d’un parc de 970 postes par déploiement d’images Windows (MDT).', en: 'Upgraded a fleet of 970 computers by deploying Windows images (MDT).' },
    ],
    tags: ['Windows', 'MDT'],
  },
];

export const personal = [
  {
    title: { fr: 'Automates IA — n8n & Make', en: 'AI automations — n8n & Make' },
    text: { fr: 'Workflows de gestion (e-mails générés et envoyés automatiquement, journalisation dans Excel) et chaîne créative musicale : prompts LLM, génération audio, création de playlists et idées musicales.', en: 'Admin workflows (automatically generated and sent emails, logging to Excel) and a creative music pipeline: LLM prompts, audio generation, playlist creation and musical ideas.' },
  },
  {
    title: { fr: 'Applications web full stack', en: 'Full-stack web apps' },
    text: { fr: 'TypeScript, Next.js / Nuxt, Node.js, Python, PostgreSQL (Supabase, Prisma), Docker, CI/CD, Vercel ; développement assisté par IA.', en: 'TypeScript, Next.js / Nuxt, Node.js, Python, PostgreSQL (Supabase, Prisma), Docker, CI/CD, Vercel; AI-assisted development.' },
  },
  {
    title: { fr: 'Composition & production musicale', en: 'Music composition & production' },
    text: { fr: 'Guitare et MAO sous Ableton presque tous les jours. La musique de ce site est composée en code, directement dans le navigateur.', en: 'Guitar and Ableton production almost every day. The music on this site is composed in code, right in the browser.' },
  },
];

export const education = [
  { when: '2022 – 2025', what: { fr: 'Diplôme d’ingénieur, spécialité informatique', en: 'Engineering degree, computer science' }, where: 'CESI École d’Ingénieurs, Arras' },
  { when: '2019 – 2022', what: { fr: 'Classe préparatoire intégrée, spécialité informatique', en: 'Integrated preparatory programme, computer science' }, where: 'CESI École d’Ingénieurs, Arras' },
  { when: '2019', what: { fr: 'Baccalauréat S, spécialité ISN (informatique et sciences du numérique)', en: 'Science baccalaureate, computer science specialty (ISN)' }, where: { fr: 'Lycée', en: 'High school' } },
  { when: '2010 – 2018', what: { fr: 'Théorie musicale et guitare (8 ans de solfège)', en: 'Music theory and guitar (8 years)' }, where: { fr: 'École de musique municipale de Brebières', en: 'Brebières municipal music school' } },
];

export const skills = [
  { title: { fr: 'Front-end', en: 'Front-end' }, items: ['React', 'Next.js', 'Vue.js', 'Nuxt', 'Astro', 'TypeScript', 'JavaScript', 'HTML / CSS', 'Three.js / WebGL', 'Vite', 'PWA', 'WebRTC'] },
  { title: { fr: 'Back-end', en: 'Back-end' }, items: ['Node.js', 'Express', 'NestJS', 'FastAPI', 'Django', 'Java', 'PHP', 'API REST', 'Cloudflare Workers'] },
  { title: { fr: 'Data & BI', en: 'Data & BI' }, items: ['SQL', 'BigQuery', 'Looker / LookML', 'dbt', 'Airflow', 'PostgreSQL', 'MongoDB', 'ETL / ELT', 'Python / pandas', 'DuckDB', 'Power BI / DAX', { fr: 'Modèle en étoile', en: 'Star schema' }, { fr: 'Statistiques', en: 'Statistics' }, 'Data visualisation'] },
  { title: { fr: 'IA & machine learning', en: 'AI & machine learning' }, items: ['Machine Learning', 'Deep Learning', 'CNN', 'TensorFlow', 'PyTorch', 'LLM', 'Prompt engineering', { fr: 'API d’IA (Groq, Workers AI)', en: 'AI APIs (Groq, Workers AI)' }] },
  { title: { fr: 'Automatisation', en: 'Automation' }, items: ['n8n', 'Make', 'GitHub Actions', 'Puppeteer', { fr: 'Tests automatisés', en: 'Automated testing' }, { fr: 'Agents IA', en: 'AI agents' }, 'Claude'] },
  { title: { fr: 'DevOps & cloud', en: 'DevOps & cloud' }, items: ['Docker', 'Kubernetes', 'CI/CD', 'Git', 'GitLab', 'GCP', 'Cloud Run', 'Terraform', 'Vercel', 'GitHub Pages', 'Cloudflare', 'Grafana', 'Kibana'] },
  { title: { fr: 'Mobile', en: 'Mobile' }, items: ['Kotlin', 'Android Studio', 'Bluetooth'] },
  { title: { fr: 'Game design & musique', en: 'Game design & music' }, items: ['Unity', 'Core loop', 'UX', 'Ableton', { fr: 'Guitare', en: 'Guitar' }, { fr: 'Théorie musicale', en: 'Music theory' }] },
  { title: { fr: 'Gestion de projet', en: 'Project management' }, items: [{ fr: 'Cadrage', en: 'Scoping' }, { fr: 'Planification', en: 'Planning' }, { fr: 'Gestion des risques', en: 'Risk management' }, { fr: 'Suivi', en: 'Delivery tracking' }, 'Documentation', 'Agile / Scrum', 'Jira', 'Confluence'] },
];

export const extras = {
  mobility: { fr: 'Permis B, véhiculé', en: 'Driving licence, own car' },
  languages: { fr: 'Français : langue maternelle | Anglais : B2 (TOEIC 805/990)', en: 'French: native | English: B2 (TOEIC 805/990)' },
  qualities: { fr: 'Autonome | Curieux | Collaboratif | Créatif | Auto-apprentissage', en: 'Autonomous | Curious | Collaborative | Creative | Self-taught' },
  interests: { fr: 'Musique (guitare, composition) | Jeux vidéo | BD / Comics | Cinéma / Séries | Course à pied', en: 'Music (guitar, composition) | Video games | Comics | Film / TV | Running' },
};
