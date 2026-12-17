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

import { siteFacts } from './site-facts.js';

export const facts = [
  { id: 'qui', theme: 'profil', fr: 'Aymeric Petit, ingénieur informatique : full stack, IA et data' },
  { id: 'situation', theme: 'profil', fr: 'En recherche d’emploi, disponible immédiatement (sa mission chez Gexia est terminée)' },
  { id: 'age', theme: 'profil', fr: '{AGE} ans, né le 7 septembre 2001' },
  { id: 'lieu', theme: 'profil', fr: 'Basé à Lille (Hauts-de-France)' },
  { id: 'mobilite', theme: 'profil', fr: 'Mobilité : véhiculé et prêt à travailler autour de Lille, avec une préférence pratique pour la Métropole européenne de Lille (MEL), où il peut venir en transports en commun' },
  { id: 'poste', theme: 'profil', fr: 'Poste recherché : très ouvert à tout poste en informatique, avec une préférence pour l’IA et l’automatisation ; sa plus grande expérience est en développement (web, mobile, back-end). En CDI ou en freelance selon le besoin' },
  { id: 'salaire', theme: 'profil', fr: 'Prétentions salariales en CDI : entre 32 k€ et 36 k€ brut par an. En freelance : un TJM d’environ 300 € HT par jour (entre 250 € et 350 € selon la mission et sa durée)' },
  { id: 'permis', theme: 'profil', fr: 'Permis B et véhiculé' },
  { id: 'linkedin', theme: 'profil', fr: 'LinkedIn : linkedin.com/in/aymeric-petit-4b24101b9' },
  { id: 'atout', theme: 'profil', fr: 'Sa force : relier IA, data et dev, et mener un projet seul de A à Z' },
  { id: 'qualites', theme: 'profil', fr: 'Autonome, curieux, collaboratif, créatif, autodidacte' },
  { id: 'qualite', theme: 'profil', fr: 'Sa plus grande qualité : très débrouillard, toujours à l’affût des nouveautés' },
  { id: 'amelioration', theme: 'profil', p: 2, fr: 'Point d’amélioration (à présenter positivement) : il s’intègre très bien dans une équipe, mais apprécie aussi de travailler de façon autonome ; le télétravail est un cadre où il est encore plus efficace' },
  { id: 'avenir', theme: 'profil', p: 2, fr: 'Projet à 3–5 ans : un poste d’ingénieur stable, tout en continuant à développer des idées et des projets personnels à côté' },
  { id: 'langues', theme: 'profil', fr: 'Français natif, anglais B2 (TOEIC 805/990)' },
  { id: 'toeic', theme: 'profil', fr: 'Le score de 805/990 au TOEIC correspond au niveau B2 : un anglais professionnel, suffisant pour travailler au quotidien en anglais' },
  { id: 'allemand', theme: 'profil', fr: 'Il ne parle pas allemand. Pendant son stage en Allemagne (Worldline, Constance, 2024), il travaillait en anglais sur un projet professionnel avec une équipe internationale : collègues américains, chinois, singapouriens et allemands' },
  { id: 'espagnol', theme: 'profil', p: 2, fr: 'Il apprend l’espagnol, sa troisième langue, mais n’a pas encore un niveau professionnel' },
  { id: 'contact', theme: 'profil', fr: 'aymeric.petit7@gmail.com | 06 52 88 15 32' },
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
  { id: 'pfe', theme: 'experience', fr: 'Projet de fin d’études (2025, pendant son alternance) : il a automatisé les tests de non-régression d’une application web métier avec Puppeteer (Node.js) ; développé en local puis conteneurisé avec Docker et déployé sur Google Cloud Run (secrets dans Secret Manager) ; rapport JSON, captures et logs colorés ; outil choisi par une matrice de décision face à Playwright, Selenium et Cypress ; gestion de projet agile, documentation Confluence et transfert à l’équipe de maintenance' },
  { id: 'pfe-confidentiel', theme: 'experience', p: 2, fr: 'Le client, les chiffres et les détails internes de ce projet de fin d’études sont confidentiels : n’en invente aucun' },
  { id: 'agile', theme: 'competences', fr: 'Méthodes : il préfère travailler en Agile, a l’expérience de Scrum et reste ouvert à toute organisation ; il maîtrise Jira, GitLab et Confluence, utilisés au quotidien chez Worldline' },
  { id: 'tests', theme: 'competences', p: 2, fr: 'Tests : il sait faire tous les types de tests (unitaires, intégration, API, bout en bout, non-régression, performance) ; spécialité tests automatisés d’interface avec Puppeteer' },
  { id: 'bdd', theme: 'competences', p: 2, fr: 'Bases de données : à l’aise avec toutes les bases courantes, relationnelles (SQL) comme NoSQL, y compris dans le cloud' },
  { id: 'certifs', theme: 'competences', p: 2, fr: 'Question sur une certification (cloud, Agile, langage…) : réponds qu’il sait faire et maîtrise la technologie en pratique, preuves à l’appui (projets, expériences)' },
  { id: 'llm', theme: 'ia', fr: 'LLM et prompt engineering, intégrés dans de vraies applis' },
  { id: 'n8n', theme: 'ia', fr: 'Automates n8n / Make : e-mails générés et envoyés tout seuls, chaîne créative musicale' },
  { id: 'guitare', theme: 'musique', fr: 'Guitariste depuis l’enfance, il compose presque tous les jours sous Ableton' },
  { id: 'musique-site', theme: 'musique', fr: 'La musique de son portfolio est composée en code, dans le navigateur ; bientôt, ce sera une vraie composition de sa main' },
  { id: 'musique-pro', theme: 'musique', p: 2, fr: 'La musique est pour lui une compétence (guitare, composition, production sous Ableton), pas un portfolio public : il garde ses morceaux à part de sa vie professionnelle' },
  { id: 'paiement', theme: 'competences', fr: 'Il sait intégrer un système de paiement ou de prélèvement sur un site : il l’a déjà fait, après avoir comparé les solutions du marché ; Stripe lui semble la meilleure dans de nombreux cas' },
  { id: 'emails', theme: 'competences', fr: 'Il sait développer l’envoi d’e-mails sans n8n : formulaire de contact de son portfolio qui envoie le message par e-mail (FormSubmit), envoi d’e-mails depuis une application web, et e-mails automatiques avec n8n / Make' },
  { id: 'portfolio', theme: 'competences', fr: 'Son portfolio (seiben007.github.io) est fait main avec Astro, sans template : Terre en 3D (WebGL) à l’accueil, traînée d’encre en Canvas, textes qui s’allument au défilement, compteurs animés, cartes inclinables en 3D, boutons aimantés, cube 3D à manipuler et à peindre (Three.js), musique et pads jouables (Web Audio API), bilingue, mode sombre, accessible, hébergé gratuitement et déployé par GitHub Actions' },
  { id: 'animations', theme: 'competences', fr: 'Animations web 2D et 3D : CSS, Canvas 2D, SVG animé, WebGL / Three.js, animations liées au défilement ; toujours fluides (transform et opacity) et respectueuses du réglage « réduire les animations ». Exemples : son portfolio, ce chatbot écrit à la craie, le schéma animé des coulisses de la chronique du Top' },
  { id: 'prefere', theme: 'ia', fr: 'Son domaine préféré : l’IA. L’aspect mathématique le fascine, surtout le fonctionnement des modèles en réseaux de neurones, et il aime approfondir les technologies' },
  { id: 'claude-code', theme: 'ia', fr: 'Développement assisté par IA : il a construit son portfolio et ses projets avec Claude Code (agent de code d’Anthropic), en cadrant, relisant et testant chaque modification' },
  { id: 'chatbot', theme: 'musique', fr: 'Ce chatbot : conçu par Aymeric, ses réponses sont rédigées par une IA générative à partir de cette fiche' },
  // Tout ce qui est publié sur le site (projets, veilles, compétences), généré automatiquement
  ...siteFacts,
];
