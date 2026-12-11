// Textes FR / EN et modèles de tableaux
export const T = {
  fr: {
    app: 'Kanban', tagline: 'Des tableaux colorés, à plusieurs, en direct.',
    myBoards: 'Mes tableaux', newBoard: 'Nouveau tableau', create: 'Créer le tableau', boardName: 'Nom du tableau',
    template: 'Modèle', theme: 'Couleur', emoji: 'Emoji', join: 'Rejoindre avec un lien', joinPh: 'Colle un lien de tableau…', go: 'Ouvrir',
    joinBad: 'Ce lien ne ressemble pas à un lien de tableau.', empty: 'Aucun tableau pour l’instant.', cardsDone: '{d}/{n} fait', cardsN: '{n} carte(s)',
    del: 'Supprimer', delBoard: 'Supprimer ce tableau de cet appareil', delSure: 'Clique encore pour confirmer', back: 'Mes tableaux',
    search: 'Rechercher…', mine: 'Mes cartes', late: 'En retard', high: 'Prioritaires', clear: 'Effacer les filtres',
    addCard: 'Ajouter une carte', addCardPh: 'Titre de la carte… (Entrée pour ajouter)', addCol: 'Ajouter une colonne', colName: 'Nom de la colonne',
    share: 'Partager', online: 'En direct', offline: 'Hors ligne', you: 'toi', alone: 'Seul·e pour l’instant',
    rename: 'Renommer', color: 'Couleur', moveL: 'Déplacer à gauche', moveR: 'Déplacer à droite', wip: 'Limite de cartes', wipNone: 'Aucune',
    doneCol: 'Colonne « terminé »', doneHint: 'Les cartes déposées ici comptent comme faites 🎉', delCol: 'Supprimer la colonne', clearCol: 'Archiver les cartes de la colonne',
    title: 'Titre', desc: 'Description', descPh: 'Ajoute des détails, des liens…', labels: 'Étiquettes', newLabel: 'Nouvelle étiquette', prio: 'Priorité',
    prios: ['Aucune', 'Basse', 'Moyenne', 'Haute', 'Urgente'], due: 'Échéance', noDue: 'Pas d’échéance', checklist: 'Checklist', addItem: 'Ajouter un élément…',
    people: 'Membres', column: 'Colonne', dup: 'Dupliquer', close: 'Fermer', copy: 'copie',
    removed: 'Carte supprimée', colRemoved: 'Colonne supprimée', archived: '{n} carte(s) archivée(s)', undo: 'Annuler',
    shareTitle: 'Travailler à plusieurs', shareText: 'Toute personne qui a ce lien peut voir et modifier le tableau. Les changements s’affichent en direct quand vous êtes connectés en même temps, et chacun garde une copie sur son appareil.',
    copyLink: 'Copier le lien', copied: 'Lien copié !', profile: 'Ton profil', yourName: 'Ton prénom', avatar: 'Avatar',
    menu: 'Options du tableau', exportJ: 'Exporter (JSON)', importJ: 'Importer (JSON)', importBad: 'Fichier invalide.', imported: 'Tableau importé',
    dark: 'Mode sombre', light: 'Mode clair', lang: 'English', shortcuts: 'Raccourcis', keys: [['N', 'nouvelle carte'], ['/', 'rechercher'], ['Maj + ← → ↑ ↓', 'déplacer la carte sélectionnée'], ['Échap', 'fermer']],
    waiting: 'Connexion au tableau… Il apparaîtra dès qu’un membre sera en ligne.', today: 'Aujourd’hui', tomorrow: 'Demain', yesterday: 'Hier',
    editing: '{n} modifie cette carte', progress: 'Progression', untitled: 'Sans titre', cards: 'cartes', drag: 'Glisse pour déplacer',
    wipOver: 'Limite dépassée', none: 'Aucune', welcome: 'Bienvenue',
  },
  en: {
    app: 'Kanban', tagline: 'Colourful boards, together, live.',
    myBoards: 'My boards', newBoard: 'New board', create: 'Create board', boardName: 'Board name',
    template: 'Template', theme: 'Colour', emoji: 'Emoji', join: 'Join with a link', joinPh: 'Paste a board link…', go: 'Open',
    joinBad: 'This doesn’t look like a board link.', empty: 'No boards yet.', cardsDone: '{d}/{n} done', cardsN: '{n} card(s)',
    del: 'Delete', delBoard: 'Delete this board from this device', delSure: 'Click again to confirm', back: 'My boards',
    search: 'Search…', mine: 'My cards', late: 'Overdue', high: 'High priority', clear: 'Clear filters',
    addCard: 'Add a card', addCardPh: 'Card title… (Enter to add)', addCol: 'Add a column', colName: 'Column name',
    share: 'Share', online: 'Live', offline: 'Offline', you: 'you', alone: 'Just you for now',
    rename: 'Rename', color: 'Colour', moveL: 'Move left', moveR: 'Move right', wip: 'Card limit', wipNone: 'None',
    doneCol: '“Done” column', doneHint: 'Cards dropped here count as done 🎉', delCol: 'Delete column', clearCol: 'Archive cards in this column',
    title: 'Title', desc: 'Description', descPh: 'Add details, links…', labels: 'Labels', newLabel: 'New label', prio: 'Priority',
    prios: ['None', 'Low', 'Medium', 'High', 'Urgent'], due: 'Due date', noDue: 'No due date', checklist: 'Checklist', addItem: 'Add an item…',
    people: 'Members', column: 'Column', dup: 'Duplicate', close: 'Close', copy: 'copy',
    removed: 'Card deleted', colRemoved: 'Column deleted', archived: '{n} card(s) archived', undo: 'Undo',
    shareTitle: 'Work together', shareText: 'Anyone with this link can view and edit the board. Changes appear live while you are online at the same time, and everyone keeps a copy on their device.',
    copyLink: 'Copy link', copied: 'Link copied!', profile: 'Your profile', yourName: 'Your name', avatar: 'Avatar',
    menu: 'Board options', exportJ: 'Export (JSON)', importJ: 'Import (JSON)', importBad: 'Invalid file.', imported: 'Board imported',
    dark: 'Dark mode', light: 'Light mode', lang: 'Français', shortcuts: 'Shortcuts', keys: [['N', 'new card'], ['/', 'search'], ['Shift + ← → ↑ ↓', 'move the selected card'], ['Esc', 'close']],
    waiting: 'Connecting to the board… It will appear as soon as a member is online.', today: 'Today', tomorrow: 'Tomorrow', yesterday: 'Yesterday',
    editing: '{n} is editing this card', progress: 'Progress', untitled: 'Untitled', cards: 'cards', drag: 'Drag to move',
    wipOver: 'Limit exceeded', none: 'None', welcome: 'Welcome',
  },
};

export const THEMES = {
  mango: ['#ff8a3d', '#ffc94d'], lagoon: ['#2fb6a8', '#7be0c3'], grape: ['#8b5cf6', '#e879f9'],
  sky: ['#3b82f6', '#67e8f9'], berry: ['#f43f5e', '#fb923c'], forest: ['#16a34a', '#a3e635'], ink: ['#334155', '#64748b'],
};

export const COLORS = { red: '#ef4444', orange: '#f97316', amber: '#f59e0b', lime: '#84cc16', green: '#22c55e', teal: '#14b8a6', sky: '#0ea5e9', blue: '#3b82f6', violet: '#8b5cf6', pink: '#ec4899', slate: '#64748b' };

export const EMOJIS = ['✨', '🚀', '🎯', '💡', '🔥', '⭐', '🎨', '🐞', '🔧', '🧪', '📦', '📝', '📌', '📅', '📞', '✉️', '💬', '📣', '🛒', '💰', '📈', '🔒', '🌍', '🏠', '🎉', '🏆', '❤️', '👀', '🤝', '🧠', '⚡', '🌱', '🍕', '☕', '🎵', '📚', '🏃', '✈️', '🐛', '🧩', '🛠️', '📷', '🎬', '🎮', '🦄', '🐙', '🌈', '✅'];
export const AVATARS = ['🦊', '🐼', '🐸', '🦁', '🐯', '🐨', '🐵', '🐙', '🦄', '🐝', '🐧', '🦉', '🐳', '🦖', '🐢', '🦋'];

// Emoji automatique selon les mots du titre
const GUESS = [
  [/bug|erreur|error|crash|fix|corrig/i, '🐞'], [/design|maquette|mockup|ui|logo|couleur|color/i, '🎨'], [/id[ée]e|idea|brainstorm/i, '💡'],
  [/test|qa|v[ée]rif/i, '🧪'], [/appel|call|t[ée]l[ée]phon/i, '📞'], [/mail|courriel|message|newsletter/i, '✉️'], [/r[ée]union|meeting|rdv|rendez/i, '📅'],
  [/d[ée]ploy|release|lancer|launch|mise en ligne|publish|publier/i, '🚀'], [/doc|readme|r[ée]dig|write|[ée]crire|article|blog/i, '📝'], [/achat|acheter|buy|course|shop/i, '🛒'],
  [/budget|facture|invoice|paie|pay|€|\$/i, '💰'], [/s[ée]curit|security|password|mot de passe/i, '🔒'], [/perf|rapide|speed|optimi/i, '⚡'], [/donn[ée]es|data|stat|analytics/i, '📈'],
  [/photo|image|visuel/i, '📷'], [/vid[ée]o|film|montage/i, '🎬'], [/sport|course à pied|run|gym/i, '🏃'], [/voyage|travel|vol|flight/i, '✈️'], [/lire|read|livre|book/i, '📚'],
];
const FALLBACK = ['✨', '🎯', '📌', '🧩', '⭐', '🌱'];
export function guessEmoji(title) {
  for (const [re, e] of GUESS) if (re.test(title)) return e;
  return FALLBACK[Math.floor(Math.random() * FALLBACK.length)];
}

// Modèles : colonnes [emoji, nom, couleur, terminé ?] et cartes d'exemple [colonne, emoji, titre, couleur, extra]
export const TEMPLATES = {
  fr: {
    simple: { name: 'Simple', emoji: '🗂️', desc: 'À faire, en cours, fait.', cols: [['📥', 'À faire', 'sky'], ['🚧', 'En cours', 'amber'], ['✅', 'Fait', 'green', true]], cards: [] },
    project: { name: 'Projet', emoji: '🚀', desc: 'Des idées à la mise en ligne.', cols: [['💡', 'Idées', 'violet'], ['📥', 'À faire', 'sky'], ['🚧', 'En cours', 'amber'], ['👀', 'En revue', 'pink'], ['🏁', 'Terminé', 'green', true]],
      cards: [[0, '💡', 'Noter les idées en vrac', 'violet'], [1, '🎨', 'Maquette de la page d’accueil', 'pink', { prio: 2, labels: [0] }], [1, '📝', 'Rédiger le brief', 'sky'], [2, '🛠️', 'Mettre en place le projet', 'orange', { prio: 3, labels: [1] }]] },
    sprint: { name: 'Sprint', emoji: '⚡', desc: 'Backlog, sprint, tests, livré.', cols: [['📦', 'Backlog', 'slate'], ['🎯', 'Sprint', 'blue'], ['🚧', 'En cours', 'amber', false, 3], ['🧪', 'Tests', 'violet'], ['🚀', 'Livré', 'green', true]],
      cards: [[0, '🐞', 'Corriger le bug de connexion', 'red', { prio: 4, labels: [2] }], [1, '⚡', 'Accélérer le chargement', 'amber', { prio: 2, labels: [1] }], [1, '🔒', 'Revoir la sécurité des mots de passe', 'teal', { prio: 3 }]] },
    perso: { name: 'Perso', emoji: '🌱', desc: 'Ta semaine, tes envies.', cols: [['🗓️', 'Cette semaine', 'orange'], ['⏳', 'Plus tard', 'sky'], ['🎉', 'Fait !', 'green', true]],
      cards: [[0, '🛒', 'Faire les courses', 'lime'], [0, '📞', 'Appeler mamie', 'pink'], [1, '📚', 'Finir mon livre', 'violet'], [1, '✈️', 'Préparer les vacances', 'sky']] },
  },
  en: {
    simple: { name: 'Simple', emoji: '🗂️', desc: 'To do, doing, done.', cols: [['📥', 'To do', 'sky'], ['🚧', 'Doing', 'amber'], ['✅', 'Done', 'green', true]], cards: [] },
    project: { name: 'Project', emoji: '🚀', desc: 'From ideas to launch.', cols: [['💡', 'Ideas', 'violet'], ['📥', 'To do', 'sky'], ['🚧', 'Doing', 'amber'], ['👀', 'Review', 'pink'], ['🏁', 'Done', 'green', true]],
      cards: [[0, '💡', 'Jot down ideas', 'violet'], [1, '🎨', 'Home page mockup', 'pink', { prio: 2, labels: [0] }], [1, '📝', 'Write the brief', 'sky'], [2, '🛠️', 'Set up the project', 'orange', { prio: 3, labels: [1] }]] },
    sprint: { name: 'Sprint', emoji: '⚡', desc: 'Backlog, sprint, testing, shipped.', cols: [['📦', 'Backlog', 'slate'], ['🎯', 'Sprint', 'blue'], ['🚧', 'Doing', 'amber', false, 3], ['🧪', 'Testing', 'violet'], ['🚀', 'Shipped', 'green', true]],
      cards: [[0, '🐞', 'Fix the login bug', 'red', { prio: 4, labels: [2] }], [1, '⚡', 'Speed up loading', 'amber', { prio: 2, labels: [1] }], [1, '🔒', 'Review password security', 'teal', { prio: 3 }]] },
    perso: { name: 'Personal', emoji: '🌱', desc: 'Your week, your plans.', cols: [['🗓️', 'This week', 'orange'], ['⏳', 'Later', 'sky'], ['🎉', 'Done!', 'green', true]],
      cards: [[0, '🛒', 'Grocery shopping', 'lime'], [0, '📞', 'Call grandma', 'pink'], [1, '📚', 'Finish my book', 'violet'], [1, '✈️', 'Plan the holidays', 'sky']] },
  },
};

export const DEFAULT_LABELS = {
  fr: [['Design', 'pink'], ['Dev', 'blue'], ['Bug', 'red'], ['Idée', 'amber'], ['Client', 'teal']],
  en: [['Design', 'pink'], ['Dev', 'blue'], ['Bug', 'red'], ['Idea', 'amber'], ['Client', 'teal']],
};

// Tableau de bienvenue : un mini-tutoriel fait de vraies cartes
export const WELCOME = {
  fr: { name: 'Bienvenue 👋', emoji: '👋', cols: [['📥', 'À faire', 'sky'], ['🚧', 'En cours', 'amber'], ['✅', 'Fait', 'green', true]],
    cards: [[0, '✋', 'Glisse-moi dans « Fait » pour des confettis', 'orange', { prio: 2 }], [0, '👆', 'Clique sur une carte pour l’ouvrir', 'sky', { desc: 'Ici tu peux changer l’emoji, la couleur, ajouter des étiquettes, une échéance, une checklist et des membres.' }],
      [0, '⌨️', 'Tape N pour créer une carte, / pour chercher', 'violet'], [1, '🔗', 'Clique sur « Partager » pour inviter quelqu’un', 'pink', { checklist: [['Copier le lien', false], ['L’envoyer à un ami', false], ['Travailler ensemble en direct', false]] }],
      [1, '🎨', 'Les colonnes aussi ont un emoji et une couleur', 'teal', { labels: [0] }], [2, '🎉', 'Crée ton premier tableau depuis l’accueil', 'green']] },
  en: { name: 'Welcome 👋', emoji: '👋', cols: [['📥', 'To do', 'sky'], ['🚧', 'Doing', 'amber'], ['✅', 'Done', 'green', true]],
    cards: [[0, '✋', 'Drag me to “Done” for confetti', 'orange', { prio: 2 }], [0, '👆', 'Click a card to open it', 'sky', { desc: 'Here you can change the emoji and colour, add labels, a due date, a checklist and members.' }],
      [0, '⌨️', 'Press N for a new card, / to search', 'violet'], [1, '🔗', 'Click “Share” to invite someone', 'pink', { checklist: [['Copy the link', false], ['Send it to a friend', false], ['Work together live', false]] }],
      [1, '🎨', 'Columns have an emoji and a colour too', 'teal', { labels: [0] }], [2, '🎉', 'Create your first board from the home screen', 'green']] },
};
