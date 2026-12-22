// Clés et coffre local de Vigie. Tout se passe dans ce navigateur :
//  - la paire de clés ECDH P-256 d'un site est créée ici, et seule la clé publique part au relais ;
//  - le jeton de lecture (256 bits aléatoires) n'est envoyé qu'en hachage SHA-256 à la création ;
//  - clés et jetons sont rangés dans IndexedDB (jamais dans un cookie, jamais sur un serveur) ;
//  - la sauvegarde, pour passer sur un autre appareil, est chiffrée par un mot de passe
//    (PBKDF2-SHA-256, 310 000 tours → AES-256-GCM).
const S = crypto.subtle, te = new TextEncoder(), td = new TextDecoder();
export const b64e = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const b64d = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

export async function newSite() {
  const kp = await S.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = b64e(await S.exportKey('raw', kp.publicKey));
  const token = b64e(crypto.getRandomValues(new Uint8Array(32)));
  return { priv: await S.exportKey('jwk', kp.privateKey), pub, token, th: hex(await S.digest('SHA-256', te.encode(token))) };
}

// Empreinte lisible de la clé publique : 4 groupes de 4, pour la comparer d'un coup d'œil.
export async function fingerprint(pub) {
  return hex(await S.digest('SHA-256', b64d(pub))).slice(0, 16).toUpperCase().match(/.{4}/g).join(' ');
}

const privCache = new Map();
async function privKey(site) {
  if (!privCache.has(site.id)) privCache.set(site.id, await S.importKey('jwk', site.priv, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']));
  return privCache.get(site.id);
}
// Ouvre un bloc chiffré par le traceur ou le relais. Renvoie null s'il a été modifié (AES-GCM l'authentifie).
export async function open(site, sealed) {
  try {
    const b = b64d(sealed);
    const epk = await S.importKey('raw', b.slice(0, 65), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const hk = await S.importKey('raw', await S.deriveBits({ name: 'ECDH', public: epk }, await privKey(site), 256), 'HKDF', false, ['deriveKey']);
    const k = await S.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: te.encode('vigie-v1') }, hk, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    return JSON.parse(td.decode(await S.decrypt({ name: 'AES-GCM', iv: b.slice(65, 77) }, k, b.slice(77))));
  } catch { return null; }
}

async function passKey(pass, salt, use) {
  const base = await S.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return S.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 310000 }, base, { name: 'AES-GCM', length: 256 }, false, [use]);
}
export async function lockBackup(sites, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await S.encrypt({ name: 'AES-GCM', iv }, await passKey(pass, salt, 'encrypt'), te.encode(JSON.stringify(sites)));
  return JSON.stringify({ vigie: 1, kdf: 'PBKDF2-SHA256-310000', salt: b64e(salt), iv: b64e(iv), data: b64e(ct) });
}
export async function unlockBackup(text, pass) {
  const f = JSON.parse(text);
  if (f.vigie !== 1) throw new Error('format');
  const pt = await S.decrypt({ name: 'AES-GCM', iv: b64d(f.iv) }, await passKey(pass, b64d(f.salt), 'decrypt'), b64d(f.data));
  return JSON.parse(td.decode(pt));
}

// Petit coffre IndexedDB : une table « sites », clé = id.
const db = () => new Promise((res, rej) => {
  const r = indexedDB.open('vigie', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('sites', { keyPath: 'id' });
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const tx = async (mode, fn) => {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction('sites', mode), st = t.objectStore('sites'), out = fn(st);
    t.oncomplete = () => res(out?.result); t.onerror = () => rej(t.error);
  });
};
export const listSites = () => tx('readonly', (s) => s.getAll()).then((x) => (x || []).sort((a, b) => a.at - b.at));
export const saveSite = (site) => tx('readwrite', (s) => s.put(site));
export const dropSite = (id) => { privCache.delete(id); return tx('readwrite', (s) => s.delete(id)); };
