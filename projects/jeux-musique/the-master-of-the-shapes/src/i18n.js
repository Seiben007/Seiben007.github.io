// Textes du jeu en français et en anglais
const fr = {
  'app.tag': 'Le jeu de devinettes où l’on sculpte en 3D', 'app.title': 'The Master of the Shapes · le jeu où l’on sculpte en 3D', 'ui.skip': 'Aller au contenu',
  'ui.sound': 'Son', 'ui.lang': 'Language: English', 'ui.leave': 'Quitter',

  'home.you': 'Ton perso', 'home.name': 'Ton pseudo', 'home.random': 'Au hasard',
  'home.create': 'Créer une room', 'home.join': 'Rejoindre !', 'home.invited': 'Tu es invité·e dans la room',
  'home.other': 'Créer ma propre room', 'home.how': 'Comment on joue ?',
  'home.how1': 'Crée une room et envoie le lien à tes amis.',
  'home.how2': 'À ton tour, sculpte le mot secret en 3D : formes, couleurs, coupes…',
  'home.how3': 'Les autres devinent dans le chat. Plus on trouve vite, plus on gagne de points !',
  'home.connecting': 'Connexion à la room…', 'home.nameNeeded': 'Choisis un pseudo',
  'av.color': 'Couleur', 'av.eyes': 'Yeux', 'av.mouth': 'Bouche', 'av.hat': 'Chapeau', 'av.prev': 'Précédent', 'av.next': 'Suivant',

  'lobby.room': 'Room', 'lobby.invite': 'Copier le lien d’invitation', 'lobby.copied': 'Lien copié !',
  'lobby.players': 'Joueurs', 'lobby.wait': 'L’hôte va lancer la partie…', 'lobby.start': 'Lancer la partie',
  'lobby.need2': 'Il faut au moins 2 joueurs', 'lobby.tab.settings': 'Paramètres', 'lobby.tab.tuto': 'Tuto & entraînement',
  'lobby.host': 'Hôte', 'lobby.you': 'toi', 'lobby.hostOnly': 'Seul l’hôte peut modifier les paramètres.',

  'set.rounds': 'Manches', 'set.rounds.help': 'Chaque joueur sculpte une fois par manche',
  'set.time': 'Temps pour sculpter', 'set.choices': 'Mots proposés', 'set.hints': 'Indices (lettres révélées)',
  'set.max': 'Joueurs max', 'set.lang': 'Langue des mots', 'set.custom': 'Vos propres mots',
  'set.custom.ph': 'Séparez-les par des virgules : licorne, tour Eiffel, pizza…', 'set.customOnly': 'Uniquement nos mots',
  'set.count': 'mots', 'set.sec': 's',

  'tuto.title': 'Apprends à sculpter', 'tuto.lead': 'Fais chaque étape sur la forme ci-dessous en attendant le lancement.',
  'tuto.s1': 'Glisse dans le vide pour faire tourner la forme', 'tuto.s2': 'Attrape un coin (il s’allume) pour l’arrondir',
  'tuto.s3': 'Tire une arête pour changer la taille', 'tuto.s4': 'Change la couleur de la forme',
  'tuto.s5': 'Pinceau : peins sur la forme, même d’une face à l’autre', 'tuto.s6': 'Ajouter : colle une autre forme sur la première',
  'tuto.s7': 'Couper : trace un trait à travers une forme', 'tuto.s8': 'Change la forme de base (cylindre, pyramide, diamant…)',
  'tuto.done': 'Bravo, tu es The Master of the Shapes !', 'tuto.reset': 'Recommencer',

  'g.round': 'Manche', 'g.choose': 'Choisis le mot à faire deviner', 'g.choosing': 'choisit un mot…',
  'g.sculpts': 'sculpte !', 'g.yourWord': 'Fais deviner :', 'g.guessPh': 'Écris ta réponse ici…', 'g.guessPhDrawer': 'Discute avec ceux qui ont trouvé…',
  'g.found': 'a trouvé le mot !', 'g.close': 'tu y es presque !', 'g.youFound': 'Bravo, tu as trouvé !',
  'g.wordWas': 'Le mot était', 'g.timeUp': 'Temps écoulé !', 'g.allFound': 'Tout le monde a trouvé !', 'g.drawerLeft': 'Le sculpteur est parti.',
  'g.skipped': 'Le sculpteur n’a pas choisi de mot.',
  'g.podium': 'Podium', 'g.again': 'Retour au salon', 'g.joined': 'a rejoint la room', 'g.left': 'est parti·e',
  'g.newHost': 'est maintenant l’hôte', 'g.backLobby': 'Pas assez de joueurs : retour au salon.', 'g.chat': 'Discussion',
  'g.letters': 'lettres', 'g.ready': 'Prêts ?', 'g.go': 'Sculptez !', 'g.pts': 'pts', 'g.nobody': 'Personne n’a trouvé…',
  'g.winner': 'gagne la partie !', 'g.waitHost': 'L’hôte peut relancer une partie depuis le salon.',

  'err.noRoom': 'Impossible de rejoindre la room. Vérifie le lien, ou l’hôte a peut-être fermé sa page.',
  'err.full': 'Cette room est pleine.', 'err.retry': 'Réessayer',

  'ed.t.move': 'Bouger', 'ed.t.fill': 'Couleur', 'ed.t.paint': 'Pinceau', 'ed.t.cut': 'Couper', 'ed.t.add': 'Ajouter',
  'ed.undo': 'Annuler', 'ed.clear': 'Tout effacer',
  'ed.h.corner': 'Glisse pour arrondir', 'ed.h.edge': 'Glisse pour agrandir', 'ed.h.face': 'Glisse pour tourner',
  'ed.h.slide': 'Glisse pour déplacer cette forme', 'ed.h.add': 'Clique pour coller', 'ed.h.cut': 'Trace un trait à travers une forme',
  'ed.h.fill': 'Clique pour colorier cette forme',
  'ed.orbit': 'Glisse pour tourner autour · double-clic pour recentrer',
  'ed.placeTip': 'Clique sur l’objet pour y recoller la forme', 'ed.full': 'Maximum de formes atteint',
  'ed.cutMiss': 'Le trait doit traverser une forme de part en part', 'ed.cutMax': 'Maximum de coupes atteint pour cette forme',
  'ed.selected': 'Forme choisie :', 'ed.base': 'base', 'ed.place': 'Déplacer', 'ed.delete': 'Supprimer', 'ed.cuts': 'coupes',
  'ed.tip.move': 'Coin = arrondir · arête = taille · glisser dans le vide = tourner · glisser une forme collée = la déplacer · molette = taille (Maj : arrondi)',
  'ed.tip.fill': 'Choisis une couleur, puis clique sur une forme pour la colorier entièrement.',
  'ed.tip.paint': 'Peins directement sur l’objet. Le cercle montre exactement la taille du trait.',
  'ed.tip.cut': 'Trace un trait à travers une forme, comme avec un couteau : le plus petit morceau (en rouge) tombe. « Annuler » le recolle.',
  'ed.tip.add': 'Choisis une forme, puis clique sur l’objet pour la coller.',
  'ed.colorOf': 'Couleur de la forme', 'ed.g.shape': 'Forme et taille', 'ed.g.material': 'Matière', 'ed.g.view': 'Vue',
  'ed.round': 'Arrondi', 'ed.size': 'Taille', 'ed.w': 'Largeur', 'ed.h': 'Hauteur', 'ed.d': 'Profondeur', 'ed.spin': 'Pivoter',
  'ed.gloss': 'Brillance', 'ed.metal': 'Métal', 'ed.rot': 'Rotation horizontale', 'ed.tilt': 'Rotation verticale',
  'ed.brush': 'Taille du pinceau', 'ed.custom': 'Couleur perso', 'ed.clearPaint': 'Effacer la peinture',
  'shape.cube': 'Cube', 'shape.pave': 'Pavé', 'shape.plaque': 'Plaque', 'shape.cylindre': 'Cylindre', 'shape.prisme': 'Prisme', 'shape.pyramide': 'Pyramide', 'shape.diamant': 'Diamant',
};

const en = {
  'app.tag': 'The guessing game where you sculpt in 3D', 'app.title': 'The Master of the Shapes · the game where you sculpt in 3D', 'ui.skip': 'Skip to content',
  'ui.sound': 'Sound', 'ui.lang': 'Langue : français', 'ui.leave': 'Leave',

  'home.you': 'Your character', 'home.name': 'Your nickname', 'home.random': 'Random',
  'home.create': 'Create a room', 'home.join': 'Join!', 'home.invited': 'You are invited to room',
  'home.other': 'Create my own room', 'home.how': 'How to play?',
  'home.how1': 'Create a room and send the link to your friends.',
  'home.how2': 'On your turn, sculpt the secret word in 3D: shapes, colours, cuts…',
  'home.how3': 'The others guess in the chat. The faster you guess, the more points you score!',
  'home.connecting': 'Connecting to the room…', 'home.nameNeeded': 'Pick a nickname',
  'av.color': 'Colour', 'av.eyes': 'Eyes', 'av.mouth': 'Mouth', 'av.hat': 'Hat', 'av.prev': 'Previous', 'av.next': 'Next',

  'lobby.room': 'Room', 'lobby.invite': 'Copy invite link', 'lobby.copied': 'Link copied!',
  'lobby.players': 'Players', 'lobby.wait': 'The host will start the game…', 'lobby.start': 'Start the game',
  'lobby.need2': 'You need at least 2 players', 'lobby.tab.settings': 'Settings', 'lobby.tab.tuto': 'Tutorial & practice',
  'lobby.host': 'Host', 'lobby.you': 'you', 'lobby.hostOnly': 'Only the host can change the settings.',

  'set.rounds': 'Rounds', 'set.rounds.help': 'Each player sculpts once per round',
  'set.time': 'Time to sculpt', 'set.choices': 'Words to choose from', 'set.hints': 'Hints (revealed letters)',
  'set.max': 'Max players', 'set.lang': 'Word language', 'set.custom': 'Your own words',
  'set.custom.ph': 'Separate them with commas: unicorn, Eiffel Tower, pizza…', 'set.customOnly': 'Only our words',
  'set.count': 'words', 'set.sec': 's',

  'tuto.title': 'Learn to sculpt', 'tuto.lead': 'Do each step on the shape below while you wait for the start.',
  'tuto.s1': 'Drag empty space to spin the shape', 'tuto.s2': 'Grab a corner (it lights up) to round it',
  'tuto.s3': 'Pull an edge to change the size', 'tuto.s4': 'Change the shape’s colour',
  'tuto.s5': 'Brush: paint on the shape, even across faces', 'tuto.s6': 'Add: stick another shape onto the first one',
  'tuto.s7': 'Cut: draw a line across a shape', 'tuto.s8': 'Change the base shape (cylinder, pyramid, diamond…)',
  'tuto.done': 'Well done, you are The Master of the Shapes!', 'tuto.reset': 'Start over',

  'g.round': 'Round', 'g.choose': 'Pick the word to make them guess', 'g.choosing': 'is picking a word…',
  'g.sculpts': 'is sculpting!', 'g.yourWord': 'Make them guess:', 'g.guessPh': 'Type your guess here…', 'g.guessPhDrawer': 'Chat with those who found it…',
  'g.found': 'guessed the word!', 'g.close': 'you’re so close!', 'g.youFound': 'Well done, you got it!',
  'g.wordWas': 'The word was', 'g.timeUp': 'Time’s up!', 'g.allFound': 'Everybody found it!', 'g.drawerLeft': 'The sculptor left.',
  'g.skipped': 'The sculptor didn’t pick a word.',
  'g.podium': 'Podium', 'g.again': 'Back to the lobby', 'g.joined': 'joined the room', 'g.left': 'left',
  'g.newHost': 'is now the host', 'g.backLobby': 'Not enough players: back to the lobby.', 'g.chat': 'Chat',
  'g.letters': 'letters', 'g.ready': 'Ready?', 'g.go': 'Sculpt!', 'g.pts': 'pts', 'g.nobody': 'Nobody found it…',
  'g.winner': 'wins the game!', 'g.waitHost': 'The host can start a new game from the lobby.',

  'err.noRoom': 'Couldn’t join the room. Check the link, or the host may have closed their page.',
  'err.full': 'This room is full.', 'err.retry': 'Try again',

  'ed.t.move': 'Move', 'ed.t.fill': 'Colour', 'ed.t.paint': 'Brush', 'ed.t.cut': 'Cut', 'ed.t.add': 'Add',
  'ed.undo': 'Undo', 'ed.clear': 'Clear all',
  'ed.h.corner': 'Drag to round', 'ed.h.edge': 'Drag to resize', 'ed.h.face': 'Drag to rotate',
  'ed.h.slide': 'Drag to move this shape', 'ed.h.add': 'Click to stick', 'ed.h.cut': 'Draw a line across a shape',
  'ed.h.fill': 'Click to colour this shape',
  'ed.orbit': 'Drag to look around · double-click to recentre',
  'ed.placeTip': 'Click on the object to stick the shape there', 'ed.full': 'Maximum number of shapes reached',
  'ed.cutMiss': 'The line must go right across a shape', 'ed.cutMax': 'Maximum number of cuts reached for this shape',
  'ed.selected': 'Selected shape:', 'ed.base': 'base', 'ed.place': 'Move', 'ed.delete': 'Delete', 'ed.cuts': 'cuts',
  'ed.tip.move': 'Corner = round · edge = size · drag empty space = rotate · drag a stuck shape = move it · wheel = size (Shift: roundness)',
  'ed.tip.fill': 'Pick a colour, then click on a shape to colour all of it.',
  'ed.tip.paint': 'Paint right on the object. The circle shows the exact size of the stroke.',
  'ed.tip.cut': 'Draw a line across a shape, like with a knife: the smaller piece (in red) falls off. “Undo” sticks it back.',
  'ed.tip.add': 'Pick a shape, then click on the object to stick it.',
  'ed.colorOf': 'Shape colour', 'ed.g.shape': 'Shape and size', 'ed.g.material': 'Material', 'ed.g.view': 'View',
  'ed.round': 'Roundness', 'ed.size': 'Size', 'ed.w': 'Width', 'ed.h': 'Height', 'ed.d': 'Depth', 'ed.spin': 'Spin',
  'ed.gloss': 'Gloss', 'ed.metal': 'Metal', 'ed.rot': 'Horizontal rotation', 'ed.tilt': 'Vertical rotation',
  'ed.brush': 'Brush size', 'ed.custom': 'Custom colour', 'ed.clearPaint': 'Clear paint',
  'shape.cube': 'Cube', 'shape.pave': 'Block', 'shape.plaque': 'Slab', 'shape.cylindre': 'Cylinder', 'shape.prisme': 'Prism', 'shape.pyramide': 'Pyramid', 'shape.diamant': 'Diamond',
};

const dicts = { fr, en };
// Langue : celle choisie dans le jeu, sinon celle du portfolio, sinon celle du navigateur
let lang = localStorage.getItem('fm-lang') || localStorage.getItem('lang') || (navigator.language?.startsWith('fr') ? 'fr' : 'en');
if (!dicts[lang]) lang = 'fr';
const listeners = new Set();

export const getLang = () => lang;
export function setLang(l) {
  lang = l;
  localStorage.setItem('fm-lang', l);
  document.documentElement.lang = l;
  applyI18n(document);
  listeners.forEach((f) => f(l));
}
export const onLang = (f) => listeners.add(f);
export const t = (k) => dicts[lang][k] ?? dicts.fr[k] ?? k;

export function applyI18n(root) {
  if (root === document) document.title = t('app.title');
  root.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
  root.querySelectorAll('[data-i18n-ph]').forEach((e) => { e.placeholder = t(e.dataset.i18nPh); });
  root.querySelectorAll('[data-i18n-title]').forEach((e) => { e.title = t(e.dataset.i18nTitle); e.setAttribute('aria-label', t(e.dataset.i18nTitle)); });
}
document.documentElement.lang = lang;
applyI18n(document);
