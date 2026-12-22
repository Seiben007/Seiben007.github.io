// Crée une version plus légère (« -sm ») des grandes images, pour les écrans de téléphone.
// Les pages la proposent via srcset : le navigateur choisit seul, l'image reste identique à l'œil.
// Usage : node scripts/images-mobiles.mjs (à relancer après l'ajout d'une image).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import crypto from 'node:crypto';

const PUB = new URL('../public/', import.meta.url).pathname;
const OUT = new URL('../src/data/image-variants.json', import.meta.url).pathname;
const DIRS = ['projets', 'veilles'];
const SM = 720; // ≈ largeur affichée sur téléphone × densité d'écran courante

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const map = {};
for (const dir of DIRS) {
  for (const file of walk(path.join(PUB, dir))) {
    if (!file.endsWith('.webp') || file.endsWith('-sm.webp')) continue;
    const { width, height } = await sharp(file).metadata();
    if (width < SM * 1.3) continue; // déjà léger
    const sm = file.replace(/\.webp$/, '-sm.webp');
    if (!fs.existsSync(sm) || fs.statSync(sm).mtimeMs < fs.statSync(file).mtimeMs) {
      await sharp(file).resize({ width: SM }).webp({ quality: 80 }).toFile(sm);
    }
    // empreinte du fichier : ajoutée à l'adresse (?v=), elle change dès que l'image change,
    // et le navigateur ne garde pas l'ancienne en cache
    const v = (f) => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex').slice(0, 8);
    map[path.relative(PUB, file)] = { w: width, h: height, sm: path.relative(PUB, sm), smw: SM, v: v(file), smv: v(sm) };
  }
}
fs.writeFileSync(OUT, JSON.stringify(map, null, 1) + '\n');
console.log(Object.keys(map).length, 'images avec une version mobile');
