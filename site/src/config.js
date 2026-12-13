// Réglages personnels du site — à compléter.
export const NAME = 'Aymeric Petit';
export const INITIALS = 'AP';
export const GITHUB_REPO = 'https://github.com/Seiben007/Seiben007.github.io';
export const LINKEDIN = 'https://www.linkedin.com/in/aymeric-petit-4b24101b9/';
// Date de naissance : l'âge affiché est calculé au moment de la construction du site.
export const BIRTHDATE = '2001-09-07';
export const ageOn = (d = new Date()) => { const b = new Date(BIRTHDATE); return d.getFullYear() - b.getFullYear() - (d < new Date(d.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0); };
// Coordonnées affichées sur la page Contact (publiées à la demande d'Aymeric).
export const EMAIL = 'aymeric.petit7@gmail.com';
export const PHONE = '06 52 88 15 32';
export const PHONE_INTL = '+33652881532';
