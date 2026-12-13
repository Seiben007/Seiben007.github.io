// Mots à faire deviner : des objets qu'on peut construire avec des formes, de la couleur et des coupes
const fr = `maison, château, tour Eiffel, pyramide, igloo, phare, moulin, tente, pont, église, gratte-ciel, cabane,
voiture, camion, bus, train, avion, fusée, bateau, sous-marin, vélo, trottinette, tracteur, hélicoptère, montgolfière, skateboard,
pomme, banane, fraise, cerise, ananas, pastèque, citron, carotte, champignon, brocoli, tomate, poire, raisin, avocat,
pizza, hamburger, gâteau, donut, glace, croissant, baguette, fromage, sushi, frites, hot-dog, sandwich, crêpe, biscuit, œuf, bonbon, sucette,
chat, chien, lapin, poisson, tortue, serpent, escargot, araignée, abeille, papillon, éléphant, girafe, cochon, vache, poule, canard, pingouin,
requin, baleine, pieuvre, dinosaure, dragon, licorne, hibou, souris, grenouille, crocodile, lion, singe, ours, renard, mouton, cheval, crabe,
arbre, sapin, fleur, cactus, palmier, volcan, montagne, île, nuage, soleil, lune, étoile, arc-en-ciel, éclair, flocon, planète, comète,
table, chaise, lit, canapé, lampe, horloge, réveil, télévision, ordinateur, téléphone, clavier, souris d’ordinateur, frigo, four, baignoire,
tasse, théière, bouteille, verre, assiette, fourchette, cuillère, couteau, casserole, poêle, bougie, clé, cadenas, parapluie, valise, sac à dos,
chapeau, couronne, lunettes, chaussure, botte, chaussette, t-shirt, cravate, montre, bague, collier, gant, écharpe, casquette,
ballon, dé, puzzle, robot, poupée, toupie, cerf-volant, trophée, médaille, guitare, piano, batterie, trompette, micro, casque audio,
marteau, tournevis, scie, échelle, brouette, pelle, seau, arrosoir, boîte aux lettres, feu rouge, panneau stop, banc, fontaine, statue,
cadeau, sapin de Noël, bonhomme de neige, citrouille, fantôme, squelette, momie, sorcière, pirate, chevalier, ninja, astronaute, extraterrestre,
cœur, diamant, aimant, ampoule, pile, loupe, boussole, carte au trésor, coffre, épée, bouclier, arc, canon, ancre, bouée, tonneau, œil, nez, dent`;

const en = `house, castle, Eiffel Tower, pyramid, igloo, lighthouse, windmill, tent, bridge, church, skyscraper, hut,
car, truck, bus, train, plane, rocket, boat, submarine, bike, scooter, tractor, helicopter, hot air balloon, skateboard,
apple, banana, strawberry, cherry, pineapple, watermelon, lemon, carrot, mushroom, broccoli, tomato, pear, grapes, avocado,
pizza, burger, cake, donut, ice cream, croissant, baguette, cheese, sushi, fries, hot dog, sandwich, pancake, cookie, egg, candy, lollipop,
cat, dog, rabbit, fish, turtle, snake, snail, spider, bee, butterfly, elephant, giraffe, pig, cow, chicken, duck, penguin,
shark, whale, octopus, dinosaur, dragon, unicorn, owl, mouse, frog, crocodile, lion, monkey, bear, fox, sheep, horse, crab,
tree, pine tree, flower, cactus, palm tree, volcano, mountain, island, cloud, sun, moon, star, rainbow, lightning, snowflake, planet, comet,
table, chair, bed, sofa, lamp, clock, alarm clock, television, computer, phone, keyboard, computer mouse, fridge, oven, bathtub,
mug, teapot, bottle, glass, plate, fork, spoon, knife, saucepan, frying pan, candle, key, padlock, umbrella, suitcase, backpack,
hat, crown, glasses, shoe, boot, sock, t-shirt, tie, watch, ring, necklace, glove, scarf, cap,
ball, dice, puzzle, robot, doll, spinning top, kite, trophy, medal, guitar, piano, drums, trumpet, microphone, headphones,
hammer, screwdriver, saw, ladder, wheelbarrow, shovel, bucket, watering can, mailbox, traffic light, stop sign, bench, fountain, statue,
gift, Christmas tree, snowman, pumpkin, ghost, skeleton, mummy, witch, pirate, knight, ninja, astronaut, alien,
heart, diamond, magnet, light bulb, battery, magnifying glass, compass, treasure map, chest, sword, shield, bow, cannon, anchor, lifebuoy, barrel, eye, nose, tooth`;

const split = (s) => s.split(/[,\n]/).map((w) => w.trim()).filter(Boolean);
export const WORDS = { fr: split(fr), en: split(en) };

// Mots perso : séparés par des virgules ou des retours à la ligne
export const parseCustom = (s) => [...new Set(split(s || '').map((w) => w.slice(0, 30)))].slice(0, 300);

// Comparaison tolérante : sans accents, sans majuscules, sans ponctuation
export const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, ' ').trim();

export function levenshtein(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}
