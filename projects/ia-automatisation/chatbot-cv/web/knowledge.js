// Fiche d'Aymeric, lue par l'IA du chatbot (ai.js). Une ligne = une info vérifiée.
// Pour enrichir le chatbot : ajoutez une entrée { id, theme, fr }. L'IA la reformule
// et la traduit elle-même selon la langue de la question.

export const themes = {
  profil: 0, // blanc / noir
  parcours: 1, // jaune
  experience: 2, // bleu
  competences: 3, // vert
  ia: 4, // rose
  musique: 5, // orange
};

// Âge calculé au moment de la question (jamais au chargement : sur Cloudflare
// Workers, l'horloge est figurée à 1970 tant qu'aucune requête n'est en cours).
const BIRTH = new Date(2001, 8, 7);
export const ageOn = (now = new Date()) => now.getFullYear() - BIRTH.getFullYear() - (now < new Date(now.getFullYear(), BIRTH.getMonth(), BIRTH.getDate()) ? 1 : 0);

export const facts = [
  { id: 'qui', theme: 'profil', fr: 'Aymeric Petit, ingénieur informatique : full stack, IA et data' },
  { id: 'situation', theme: 'profil', fr: 'En recherche d’emploi, disponible immédiatement (sa mission chez Gexia est terminée)' },
  { id: 'age', theme: 'profil', fr: '{AGE} ans, né le 7 septembre 2001' },
  { id: 'lieu', theme: 'profil', fr: 'Basé à Lille (Hauts-de-France)' },
  { id: 'permis', theme: 'profil', fr: 'Permis B et véhiculé' },
  { id: 'linkedin', theme: 'profil', fr: 'LinkedIn : linkedin.com/in/aymeric-petit-4b24101b9' },
  { id: 'atout', theme: 'profil', fr: 'Sa force : relier IA, data et dev, et mener un projet seul de A à Z' },
  { id: 'qualites', theme: 'profil', fr: 'Autonome, curieux, collaboratif, créatif, autodidacte' },
  { id: 'langues', theme: 'profil', fr: 'Français natif · Anglais B2 (TOEIC 805/990)' },
  { id: 'contact', theme: 'profil', fr: 'aymeric.petit7@gmail.com · 06 52 88 15 32' },
  { id: 'loisirs', theme: 'profil', fr: 'Musique, jeux vidéo, BD, cinéma, séries et course à pied' },
  { id: 'diplome', theme: 'parcours', fr: 'Ingénieur diplômé du CESI (Arras), spécialité informatique, 2025' },
  { id: 'bac', theme: 'parcours', fr: 'Bac S, spécialité ISN (informatique et sciences du numérique)' },
  { id: 'prepa', theme: 'parcours', fr: 'Prépa intégrée au CESI de 2019 à 2022' },
  { id: 'alternance', theme: 'parcours', fr: '3 ans d’alternance pendant le cycle ingénieur' },
  { id: 'solfege', theme: 'parcours', fr: '8 ans de solfège et de guitare à l’école de musique de Brebières' },
  { id: 'gexia', theme: 'experience', fr: '2026 · Mission de 2 mois chez Gexia (Toulouse), aujourd’hui terminée : appli Android (Kotlin) reliée en Bluetooth à un chariot de mesure ferroviaire' },
  { id: 'gexia-solo', theme: 'experience', fr: 'Chez Gexia, il a piloté le projet seul, du besoin à la livraison' },
  { id: 'worldline', theme: 'experience', fr: '2022–2025 · Worldline (Seclin) : appli web Java de commandes drive, utilisée par des centaines de magasins' },
  { id: 'worldline-data', theme: 'experience', fr: 'Chez Worldline : requêtes SQL, pipelines et tableaux de bord sur GCP' },
  { id: 'worldline-monitoring', theme: 'experience', fr: 'Monitoring Grafana / Kibana et tests automatisés pour repérer les incidents plus tôt' },
  { id: 'constance', theme: 'experience', fr: '2024 · 4 mois en Allemagne (Constance) : réseau et tunnels IPinIP' },
  { id: 'aperam', theme: 'experience', fr: '2024 · Stage IA chez Aperam : un CNN qui détecte la ferrite sur des coupes de métal' },
  { id: 'etf', theme: 'experience', fr: '2022 · ETF (groupe Vinci) : deux applis de chantier' },
  { id: 'lycee', theme: 'experience', fr: '2021 · 970 ordinateurs mis à jour au lycée Gaspard Monge (Chambéry)' },
  { id: 'nb-xp', theme: 'experience', fr: 'Environ 4 ans d’expérience pro, alternance comprise' },
  { id: 'front', theme: 'competences', fr: 'Front : React, Next.js, Vue, Nuxt, Astro, TypeScript, Three.js / WebGL, PWA, WebRTC' },
  { id: 'back', theme: 'competences', fr: 'Back : Node.js, NestJS, FastAPI, Django, Java, PHP' },
  { id: 'data', theme: 'competences', fr: 'Data : SQL, BigQuery, Looker, dbt, Airflow, Python / pandas, DuckDB, Power BI / DAX, modèle en étoile, statistiques' },
  { id: 'devops', theme: 'competences', fr: 'DevOps : Docker, Kubernetes, CI/CD, GitHub Actions, GCP, Vercel, Cloudflare Workers' },
  { id: 'mobile', theme: 'competences', fr: 'Mobile : Kotlin, Android, Bluetooth' },
  { id: 'gestion', theme: 'competences', fr: 'Gestion de projet : cadrage, planning, risques, suivi, documentation' },
  { id: 'game', theme: 'competences', fr: 'Game design : Unity, core loop, UX' },
  { id: 'ia', theme: 'ia', fr: 'IA : machine learning, deep learning, CNN, PyTorch, TensorFlow' },
  { id: 'llm', theme: 'ia', fr: 'LLM et prompt engineering, intégrés dans de vraies applis' },
  { id: 'n8n', theme: 'ia', fr: 'Automates n8n / Make : e-mails générés et envoyés tout seuls, chaîne créative musicale' },
  { id: 'maze', theme: 'ia', fr: 'The Way of the Maze : un jeu où l’on piège une IA qu’il a entraînée lui-même (PyTorch)' },
  { id: 'guitare', theme: 'musique', fr: 'Guitariste depuis l’enfance, il compose presque tous les jours sous Ableton' },
  { id: 'musique-site', theme: 'musique', fr: 'La musique de son portfolio est composée en code, dans le navigateur' },
  { id: 'shapes', theme: 'musique', fr: 'The Master of the Shapes : jeu multijoueur où l’on sculpte un mot en 3D' },
  { id: 'apps', theme: 'musique', fr: 'Appli de budget hors-ligne et Kanban collaboratif sans serveur' },
  { id: 'dashboard', theme: 'competences', fr: 'Dashboard open data : 276 000 accidents de la route en tableau de bord à filtres croisés (DuckDB, modèle en étoile, kit Power BI)' },
  { id: 'etude', theme: 'competences', fr: 'Étude exploratoire : 57 000 ventes immobilières de la métropole lilloise, issues de 15,8 millions de lignes DVF (data lake, notebook)' },
  { id: 'musique-data', theme: 'musique', fr: 'Musique et générations : analyse des styles écoutés par tranche d’âge et du son des décennies (Spotify)' },
  { id: 'chronique', theme: 'competences', fr: 'La chronique du Top : un automate n8n lancé chaque lundi et mercredi par GitHub Actions lit le Top France Deezer et fait écrire une chronique par une IA, chaque nœud expliqué en coulisses' },
  { id: 'veilles', theme: 'musique', fr: 'Veilles écrites par lui : Unreal Engine, IA et son, musique qui soigne' },
  { id: 'chatbot', theme: 'musique', fr: 'Ce chatbot : conçu par Aymeric, ses réponses sont rédigées par une IA générative à partir de cette fiche' },
];
