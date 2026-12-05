// Chiffrement de bout en bout de la messagerie (WebCrypto, intégré au navigateur).
//
// - Chaque appareil a une paire de clés ECDH P-256. La clé privée est créée « non exportable »
//   et rangée dans IndexedDB : même un script ne peut pas la lire ni l'envoyer ailleurs.
// - Message : clé AES-256-GCM aléatoire, puis cette clé est chiffrée pour chaque appareil
//   (secret ECDH -> HKDF-SHA-256 -> AES-GCM). Le serveur ne voit que des données illisibles.
import api from './api';

const DB = 'sonimusic-e2e';
const STORE = 'keys';
const enc = new TextEncoder();
const dec = new TextDecoder();

export const e2eSupported = () => typeof window !== 'undefined' && window.crypto?.subtle && window.indexedDB;

const idb = () => new Promise((resolve, reject) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
const idbGet = async (k) => { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction(STORE).objectStore(STORE).get(k); t.onsuccess = () => res(t.result); t.onerror = () => rej(t.error); }); };
const idbPut = async (k, v) => { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction(STORE, 'readwrite').objectStore(STORE).put(v, k); t.onsuccess = () => res(); t.onerror = () => rej(t.error); }); };

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

const deviceLabel = () => {
  const ua = navigator.userAgent;
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iPhone/iPad' : /Windows/i.test(ua) ? 'Windows' : /Mac/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : 'Appareil';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Navigateur';
  return `${br} sur ${os}`;
};

let current = null; // { userId, keyId, privateKey, publicJwk }

// Charge (ou crée) la clé de cet appareil pour ce compte, et l'enregistre auprès du serveur.
export const ensureDeviceKey = async (userId) => {
  if (current?.userId === userId) return current;
  const slot = `u${userId}`;
  let saved = await idbGet(slot).catch(() => null);
  if (!saved) {
    const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
    const publicJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
    saved = { privateKey: pair.privateKey, publicJwk: { kty: 'EC', crv: 'P-256', x: publicJwk.x, y: publicJwk.y } };
    await idbPut(slot, saved);
  }
  const { data } = await api.post('/api/chat/keys', { publicKey: saved.publicJwk, label: deviceLabel() });
  if (saved.keyId !== data.keyId) { saved.keyId = data.keyId; await idbPut(slot, saved).catch(() => {}); }
  current = { userId, keyId: data.keyId, privateKey: saved.privateKey, publicJwk: saved.publicJwk };
  return current;
};
export const forgetCurrentKey = () => { current = null; };

const wrapKeys = new Map();
const pairKey = async (privateKey, myKeyId, theirJwk, theirKeyId) => {
  const id = `${myKeyId}:${theirKeyId}`;
  if (wrapKeys.has(id)) return wrapKeys.get(id);
  const pub = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: theirJwk.x, y: theirJwk.y }, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, privateKey, 256);
  const hk = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('sonimusic-e2e-v1'), info: enc.encode('wrap') },
    hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
  wrapKeys.set(id, key);
  return key;
};

const aad = (conversationId, senderKeyId) => enc.encode(`sonimusic:${conversationId}:${senderKeyId}`);

// keys = clés actives des deux participants (fournies par le serveur).
export const encryptMessage = async (me, conversationId, text, keys) => {
  const msgKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(conversationId, me.keyId) }, msgKey, enc.encode(JSON.stringify({ v: 1, t: text })));
  const raw = await crypto.subtle.exportKey('raw', msgKey);
  const envelopes = await Promise.all(keys.map(async (k) => {
    const wk = await pairKey(me.privateKey, me.keyId, k.publicKey, k.id);
    const eiv = crypto.getRandomValues(new Uint8Array(12));
    const wrapped = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: eiv }, wk, raw);
    return { keyId: k.id, iv: b64(eiv), wrapped: b64(wrapped) };
  }));
  return { senderKeyId: me.keyId, iv: b64(iv), body: b64(body), envelopes };
};

// Renvoie le texte, ou null si ce message n'a pas été chiffré pour cet appareil.
export const decryptMessage = async (me, conversationId, m) => {
  if (!m.envelope || !m.senderPublicKey || !m.body) return null;
  try {
    const wk = await pairKey(me.privateKey, me.keyId, m.senderPublicKey, m.senderKeyId);
    const raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(m.envelope.iv) }, wk, unb64(m.envelope.wrapped));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(m.iv), additionalData: aad(conversationId, m.senderKeyId) }, key, unb64(m.body));
    return JSON.parse(dec.decode(plain)).t;
  } catch {
    return null;
  }
};

// Code de sécurité : à comparer de vive voix pour vérifier qu'aucune clé n'a été remplacée.
export const safetyCode = async (keys) => {
  const s = keys.map((k) => `${k.userId}:${k.publicKey.x}.${k.publicKey.y}`).sort().join('|');
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
  const groups = [];
  for (let i = 0; i < 12; i += 2) groups.push(String(((h[i] << 8) | h[i + 1]) % 100000).padStart(5, '0'));
  return groups.join(' ');
};

// ---------- Pièces jointes : vocaux et fichiers (chiffrés avant l'envoi) ----------
// Marqueur placé dans le texte chiffré du message : il contient la clé du fichier, jamais visible du serveur.
export const ATT_PREFIX = '\u0001ATT:';
export const parseAttachment = (text) => {
  if (typeof text !== 'string' || !text.startsWith(ATT_PREFIX)) return null;
  try { return JSON.parse(text.slice(ATT_PREFIX.length)); } catch { return null; }
};
export const encryptFile = async (buffer) => {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, buffer);
  return { cipher, key: b64(await crypto.subtle.exportKey('raw', key)), iv: b64(iv) };
};
export const decryptFile = async (cipher, keyB64, ivB64) => {
  const key = await crypto.subtle.importKey('raw', unb64(keyB64), 'AES-GCM', false, ['decrypt']);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(ivB64) }, key, cipher);
};
