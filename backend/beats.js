// Beatmakers : vente de beats sous licence, contrat de licence après achat, services proposés,
// invitations envoyées aux artistes. Le paiement passe par le système de commandes existant
// (payments.js) : un beat n'est livré que lorsque la commande est PAYÉE (validée par l'équipe ou par SMS).
import crypto from 'crypto';
import { featureOff, FEATURE_OFF_MSG } from './program.js';
import { presign, storageConfigured } from './s3.js';
import { notify, nameOf } from './notify.js';
import { simpleTpl, para, box, escapeHtmlEmail as esc } from './emails.js';

export const BEATS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "Beat" (
  id                SERIAL PRIMARY KEY,
  "beatmakerId"     INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  title             TEXT NOT NULL,
  genre             TEXT,
  bpm               INTEGER,
  "musicKey"        TEXT,
  mood              TEXT,
  tags              TEXT[] NOT NULL DEFAULT '{}',
  description       TEXT,
  "coverUploadId"   INTEGER,
  "previewUploadId" INTEGER NOT NULL,
  "masterUploadId"  INTEGER NOT NULL,
  "stemsUploadId"   INTEGER,
  duration          INTEGER,
  status            TEXT NOT NULL DEFAULT 'PUBLISHED',
  plays             INTEGER NOT NULL DEFAULT 0,
  "hiddenReason"    TEXT,
  "createdAt"       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt"       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "Beat_maker_idx" ON "Beat" ("beatmakerId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "Beat_status_idx" ON "Beat" (status, "createdAt" DESC);
CREATE TABLE IF NOT EXISTS "BeatLicense" (
  id        SERIAL PRIMARY KEY,
  "beatId"  INTEGER NOT NULL REFERENCES "Beat"(id) ON DELETE CASCADE,
  tier      TEXT NOT NULL,
  price     INTEGER NOT NULL,
  enabled   BOOLEAN NOT NULL DEFAULT true,
  UNIQUE ("beatId", tier)
);
ALTER TABLE "BeatLicense" ADD COLUMN IF NOT EXISTS rights JSONB;
CREATE TABLE IF NOT EXISTS "BeatPurchase" (
  id            SERIAL PRIMARY KEY,
  number        TEXT NOT NULL UNIQUE,
  "beatId"      INTEGER REFERENCES "Beat"(id) ON DELETE SET NULL,
  "licenseId"   INTEGER,
  tier          TEXT NOT NULL,
  "buyerId"     INTEGER REFERENCES "User"(id) ON DELETE SET NULL,
  "beatmakerId" INTEGER,
  "orderId"     INTEGER UNIQUE,
  price         INTEGER NOT NULL,
  snapshot      JSONB NOT NULL,
  "createdAt"   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "BeatPurchase_buyer_idx" ON "BeatPurchase" ("buyerId", "createdAt" DESC);
CREATE TABLE IF NOT EXISTS "BeatService" (
  id            SERIAL PRIMARY KEY,
  "userId"      INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  description   TEXT,
  "priceFrom"   INTEGER,
  "deliveryDays" INTEGER,
  position      INTEGER NOT NULL DEFAULT 0,
  "createdAt"   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS "BeatInvite" (
  id          SERIAL PRIMARY KEY,
  "fromId"    INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "toId"      INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "beatId"    INTEGER REFERENCES "Beat"(id) ON DELETE SET NULL,
  message     TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "BeatInvite_from_idx" ON "BeatInvite" ("fromId", "createdAt" DESC);
ALTER TABLE "Beat" ADD COLUMN IF NOT EXISTS "freeUploadId" INTEGER;
ALTER TABLE "BeatInvite" ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'PENDING';
ALTER TABLE "BeatInvite" ADD COLUMN IF NOT EXISTS "respondedAt" TIMESTAMPTZ;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "beatLicenseId" INTEGER;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "beatId" INTEGER;
`;

// Conditions de chaque licence. Elles sont copiées dans l'achat (snapshot) : un changement
// ultérieur ne modifie jamais un contrat déjà conclu.
export const TIERS = {
  FREE: {
    name: 'Gratuit', files: ['MP3'], streams: 0, clips: null, exclusive: false, free: true,
    use: { youtube: true, social: true, streaming: false, live: false, radio: false },
    terms: ['Téléchargement gratuit du fichier fourni par le beatmaker (souvent avec son tag vocal).', 'Tu peux poser ta voix dessus et publier le morceau sur YouTube et les réseaux sociaux.', 'Interdit : distribuer le morceau sur Spotify, Apple Music, Deezer, Boomplay ou toute autre plateforme de streaming ou de vente.', 'Usage non commercial : pas de vente du morceau et pas de revenus tirés de lui.', 'Licence non exclusive. Pour distribuer ou gagner de l’argent, achète une licence payante.'],
  },
  BASIC: {
    name: 'Basic', files: ['MP3'], streams: 10000, clips: 1, exclusive: false,
    use: { youtube: true, social: true, streaming: true, live: false, radio: false },
    terms: ['Fichier MP3 sans tag vocal.', 'Jusqu’à 10 000 écoutes cumulées sur l’ensemble des plateformes.', '1 clip vidéo.', 'Licence non exclusive : le beatmaker peut vendre ce beat à d’autres artistes.'],
  },
  PREMIUM: {
    name: 'Premium', files: ['MP3', 'WAV'], streams: 100000, clips: 3, exclusive: false,
    use: { youtube: true, social: true, streaming: true, live: true, radio: true },
    terms: ['Fichier principal (WAV ou MP3, selon l’envoi du beatmaker) sans tag vocal.', 'Jusqu’à 100 000 écoutes cumulées.', '3 clips vidéo.', 'Concerts et radio autorisés.', 'Licence non exclusive.'],
  },
  UNLIMITED: {
    name: 'Illimitée', files: ['MP3', 'WAV', 'STEMS'], streams: null, clips: null, exclusive: false,
    use: { youtube: true, social: true, streaming: true, live: true, radio: true, tv: true },
    terms: ['Fichier principal sans tag vocal, et pistes séparées (stems) si le beatmaker les a fournies.', 'Écoutes et clips illimités.', 'Concerts, radio et télévision autorisés.', 'Licence non exclusive.'],
  },
  EXCLUSIVE: {
    name: 'Exclusive', files: ['MP3', 'WAV', 'STEMS'], streams: null, clips: null, exclusive: true,
    use: { youtube: true, social: true, streaming: true, live: true, radio: true, tv: true },
    terms: ['Tous les fichiers disponibles, stems compris s’ils ont été fournis.', 'Utilisation illimitée.', 'Le beat est retiré de la vente dès l’achat : plus personne ne peut l’acheter.', 'Les licences non exclusives vendues avant l’achat restent valables.'],
  },
};
export const COMMON_TERMS = [
  'Le beatmaker reste l’auteur de la composition. L’artiste devient propriétaire de son enregistrement (voix et paroles).',
  'Crédit obligatoire dans le titre ou la description : « Prod. par <beatmaker> ».',
  'Interdit : revendre ou redistribuer le beat seul, ou le déclarer comme sa propre composition (Content ID, dépôt d’œuvre).',
  'La licence est personnelle : elle ne se transfère pas à un autre artiste sans accord écrit du beatmaker.',
  'Le numéro de licence et la référence de commande prouvent l’achat.',
];

// ---------- Droits d'usage choisis par le beatmaker ----------
// Chaque licence d'un beat porte ses droits (cases cochées par le beatmaker). Sans choix, on utilise les valeurs par défaut du palier.
const FILE_LINE = {
  FREE: 'Téléchargement gratuit du fichier fourni par le beatmaker (souvent avec son tag vocal).',
  BASIC: 'Fichier MP3 sans tag vocal.',
  PREMIUM: 'Fichier principal (WAV ou MP3, selon l’envoi du beatmaker) sans tag vocal.',
  UNLIMITED: 'Fichier principal sans tag vocal, et pistes séparées (stems) si le beatmaker les a fournies.',
  EXCLUSIVE: 'Tous les fichiers disponibles, stems compris s’ils ont été fournis.',
};
export const defaultRights = (tier) => {
  const t = TIERS[tier];
  return { streaming: Boolean(t.use.streaming), monetize: Boolean(t.use.streaming), live: Boolean(t.use.live), radio: Boolean(t.use.radio), tv: Boolean(t.use.tv), streams: t.streams, clips: t.clips };
};
const intOr = (v, min, max, fallback) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= min && n <= max ? n : fallback; };
export function normalizeRights(tier, raw) {
  const d = defaultRights(tier);
  const r = raw && typeof raw === 'object' ? raw : {};
  const b = (k) => (typeof r[k] === 'boolean' ? r[k] : d[k]);
  if (tier === 'FREE') {
    const dist = typeof r.streaming === 'boolean' ? r.streaming : false;
    return { streaming: dist, monetize: dist, live: dist, radio: false, tv: false, streams: dist ? null : 0, clips: null };
  }
  if (tier === 'EXCLUSIVE') return { streaming: true, monetize: true, live: true, radio: true, tv: true, streams: null, clips: null };
  const streaming = b('streaming');
  const streams = tier === 'UNLIMITED' ? null : (streaming ? (r.streams === null ? null : intOr(r.streams, 1000, 100_000_000, d.streams)) : 0);
  const clips = tier === 'UNLIMITED' ? null : (r.clips === null ? null : intOr(r.clips, 1, 100, d.clips));
  return { streaming, monetize: b('monetize'), live: b('live'), radio: b('radio'), tv: b('tv'), streams, clips };
}
const fr = (n) => Number(n).toLocaleString('fr-FR');
// Texte du contrat, les droits d'usage et les limites, à partir des droits choisis.
export function describeLicense(tier, rawRights) {
  const t = TIERS[tier];
  const rights = normalizeRights(tier, rawRights);
  const terms = [FILE_LINE[tier], 'Tu peux poser ta voix dessus et publier le morceau sur YouTube et les réseaux sociaux.'];
  terms.push(rights.monetize ? 'La monétisation YouTube est autorisée.' : 'Sans monétisation : tu ne peux pas gagner d’argent avec les vidéos.');
  if (rights.streaming) terms.push(`Distribution autorisée sur Spotify, Apple Music, Deezer, Boomplay et les autres plateformes${rights.streams === null ? ', sans limite d’écoutes.' : ` jusqu’à ${fr(rights.streams)} écoutes cumulées.`}`);
  else terms.push('Interdit : distribuer le morceau sur Spotify, Apple Music, Deezer, Boomplay ou toute autre plateforme de streaming ou de vente.');
  if (tier !== 'FREE') terms.push(rights.clips === null ? 'Clips vidéo illimités.' : `${rights.clips} clip${rights.clips > 1 ? 's' : ''} vidéo.`);
  terms.push(rights.live ? 'Concerts et spectacles autorisés.' : 'Concerts et spectacles : non inclus.');
  terms.push(rights.radio ? 'Radio autorisée.' : 'Radio : non incluse.');
  if (tier !== 'FREE' && tier !== 'BASIC') terms.push(rights.tv ? 'Télévision autorisée.' : 'Télévision : non incluse.');
  if (tier === 'FREE') terms.push('Interdit : vendre le fichier du beat ou le déclarer comme sa propre composition.');
  if (tier === 'EXCLUSIVE') terms.push(...t.terms.slice(2).filter((x) => /retiré|avant l’achat/.test(x)));
  else terms.push('Licence non exclusive : le beatmaker peut vendre ce beat à d’autres artistes.');
  return { rights, use: { youtube: true, social: true, streaming: rights.streaming, monetize: rights.monetize, live: rights.live, radio: rights.radio, tv: rights.tv }, streams: rights.streams, clips: rights.clips, terms };
}
const TIER_ORDER = ['FREE', 'BASIC', 'PREMIUM', 'UNLIMITED', 'EXCLUSIVE'];
export const BEAT_GENRES = ['Afrobeat', 'Trap', 'Hip-hop', 'Rap', 'Drill', 'Dancehall', 'Coupé-décalé', 'Mbalax', 'Traditionnel soninké', 'RnB', 'Afro-pop', 'Zouk', 'Gospel', 'Autre'];
const KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].flatMap((k) => [`${k} maj`, `${k} min`]);
const MIN_PRICE = 100;
const MAX_PRICE = 2_000_000;

const ALPH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const licenseNumber = () => `LIC-${Array.from(crypto.randomBytes(8), (b) => ALPH[b % ALPH.length]).join('')}`;
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const toId = (v) => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : null; };
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch((e) => {
  console.error('Erreur beats:', e.message);
  if (!res.headersSent) res.status(500).json({ error: 'Erreur serveur' });
});
const mediaPath = (id) => (id ? `/api/media/${id}` : null);

// Copie des conditions au moment de l'achat : un changement ultérieur ne modifie jamais un contrat déjà conclu.
const beatSnapshot = (lic, buyer, buyerId, orderRef, price) => {
  const t = TIERS[lic.tier];
  const d = describeLicense(lic.tier, lic.rights);
  return {
    tier: lic.tier, tierName: t.name, terms: d.terms, common: COMMON_TERMS, streams: d.streams, clips: d.clips, exclusive: t.exclusive, use: d.use, rights: d.rights, free: Boolean(t.free),
    stems: Boolean(lic.stemsUploadId) && t.files.includes('STEMS'),
    beat: { title: lic.title, bpm: lic.bpm, key: lic.musicKey, genre: lic.genre },
    beatmaker: { id: lic.beatmakerId, name: lic.beatmakerName },
    buyer: { id: buyerId, name: buyer?.artistName || buyer?.name || 'Acheteur' },
    orderRef, price,
  };
};

// Appelé par payments.js dans la transaction qui marque la commande payée.
export async function grantBeatLicense(client, order) {
  if (!order.beatLicenseId) return null;
  const lic = (await client.query(
    `SELECT l.*, b.title, b."beatmakerId", b.bpm, b."musicKey", b.genre, b."stemsUploadId", COALESCE(u."artistName", u.name) AS "beatmakerName"
       FROM "BeatLicense" l JOIN "Beat" b ON b.id = l."beatId" JOIN "User" u ON u.id = b."beatmakerId"
      WHERE l.id = $1 FOR UPDATE OF b`, [order.beatLicenseId],
  )).rows[0];
  if (!lic) return null;
  const buyer = (await client.query(`SELECT name, "artistName", email FROM "User" WHERE id = $1`, [order.buyerId])).rows[0];
  const t = TIERS[lic.tier];
  const snapshot = beatSnapshot(lic, buyer, order.buyerId, order.ref, order.amount);
  let p;
  for (let i = 0; i < 5 && !p; i += 1) {
    p = (await client.query(
      `INSERT INTO "BeatPurchase" (number, "beatId", "licenseId", tier, "buyerId", "beatmakerId", "orderId", price, snapshot)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING RETURNING *`,
      [licenseNumber(), lic.beatId, lic.id, lic.tier, order.buyerId, lic.beatmakerId, order.id, order.amount, JSON.stringify(snapshot)],
    )).rows[0];
    if (!p && (await client.query('SELECT 1 FROM "BeatPurchase" WHERE "orderId" = $1', [order.id])).rows.length) return null;
  }
  if (t.exclusive) await client.query(`UPDATE "Beat" SET status = 'SOLD', "updatedAt" = NOW() WHERE id = $1`, [lic.beatId]);
  return p;
}

// Vérifications avant de créer une commande pour une licence (appelé par payments.js).
export async function beatOrderInfo(pool, buyerId, licenseId) {
  const l = (await pool.query(
    `SELECT l.id, l.tier, l.price, l.enabled, b.id AS "beatId", b.title, b.status, b."beatmakerId"
       FROM "BeatLicense" l JOIN "Beat" b ON b.id = l."beatId" WHERE l.id = $1`, [licenseId],
  )).rows[0];
  if (!l || !l.enabled || l.status !== 'PUBLISHED') return { error: 'Cette licence n’est plus en vente.', code: 404 };
  if (l.tier === 'FREE') return { error: 'Ce beat est gratuit : utilise le bouton « Télécharger gratuitement ».', code: 400 };
  if (l.beatmakerId === buyerId) return { error: 'Tu ne peux pas acheter ton propre beat.', code: 400 };
  const owned = (await pool.query(`SELECT tier FROM "BeatPurchase" WHERE "buyerId" = $1 AND "beatId" = $2`, [buyerId, l.beatId])).rows;
  if (owned.some((o) => TIER_ORDER.indexOf(o.tier) >= TIER_ORDER.indexOf(l.tier))) {
    return { error: 'Tu as déjà cette licence (ou une licence supérieure) pour ce beat. Retrouve-la dans « Mes achats ».', code: 409, owned: true };
  }
  if (l.tier === 'EXCLUSIVE') {
    const held = await pool.query(
      `SELECT 1 FROM "Order" WHERE "beatId" = $1 AND "buyerId" <> $2 AND "beatLicenseId" IN (SELECT id FROM "BeatLicense" WHERE "beatId" = $1 AND tier = 'EXCLUSIVE')
          AND (status = 'SUBMITTED' OR (status = 'PENDING' AND "expiresAt" > NOW())) LIMIT 1`, [l.beatId, buyerId],
    );
    if (held.rows.length) return { error: 'Un autre artiste est en train d’acheter ce beat en exclusivité. Réessaie plus tard.', code: 409 };
  }
  return { license: l, title: `Beat « ${l.title} » · licence ${TIERS[l.tier].name}`, artistId: l.beatmakerId, price: l.price, beatId: l.beatId };
}

export function registerBeatRoutes(app, { pool, authenticateToken, optionalAuth, rateLimit, sendEmail, frontendUrl, requireAdmin }) {
  const writeLimiter = rateLimit({ name: 'beats-write', windowMs: 60 * 60 * 1000, max: 60 });
  const previewLimiter = rateLimit({ name: 'beats-preview', windowMs: 60_000, max: 90 });
  const inviteLimiter = rateLimit({ name: 'beats-invite', windowMs: 24 * 60 * 60 * 1000, max: 30 });
  const me = async (id) => (await pool.query(`SELECT id, role, "emailVerified", "accountStatus", COALESCE("artistName", name) AS name FROM "User" WHERE id = $1`, [id])).rows[0];
  const requireBeatmaker = wrap(async (req, res, next) => {
    const u = await me(req.user.id);
    if (u?.role !== 'BEATMAKER' && u?.role !== 'ADMIN') return res.status(403).json({ error: 'Réservé aux comptes Beatmaker.' });
    if (u.role === 'BEATMAKER' && !u.emailVerified) return res.status(403).json({ error: 'Confirme ton adresse e-mail avant de vendre des beats.' });
    if (u.role === 'BEATMAKER' && await featureOff(pool, u.id, 'BEATS')) return res.status(403).json({ error: FEATURE_OFF_MSG });
    req.maker = u;
    next();
  });

  const parseLicenses = (raw) => {
    const out = [];
    for (const tier of TIER_ORDER) {
      const v = raw?.[tier];
      if (!v || !v.enabled) continue;
      const price = tier === 'FREE' ? 0 : Math.round(Number(v.price));
      if (tier !== 'FREE' && (!Number.isFinite(price) || price < MIN_PRICE || price > MAX_PRICE)) return { error: `Prix de la licence ${TIERS[tier].name} : entre ${MIN_PRICE} et ${MAX_PRICE.toLocaleString('fr-FR')} MRU.` };
      out.push({ tier, price, rights: normalizeRights(tier, v.rights) });
    }
    if (!out.length) return { error: 'Choisis « Gratuit » ou indique un prix.' };
    for (let i = 1; i < out.length; i += 1) {
      if (out[i].price < out[i - 1].price) return { error: 'Une licence supérieure ne peut pas coûter moins cher qu’une licence inférieure.' };
    }
    return { list: out };
  };
  const parseFields = (b) => {
    const title = str(b.title, 100);
    if (title.length < 2) return { error: 'Titre du beat : 2 caractères minimum.' };
    const genre = BEAT_GENRES.includes(b.genre) ? b.genre : null;
    if (!genre) return { error: 'Choisis un genre.' };
    const bpm = b.bpm === '' || b.bpm == null ? null : Math.round(Number(b.bpm));
    if (bpm !== null && !(bpm >= 40 && bpm <= 250)) return { error: 'BPM : entre 40 et 250.' };
    const musicKey = KEYS.includes(b.musicKey) ? b.musicKey : null;
    const tags = (Array.isArray(b.tags) ? b.tags : String(b.tags || '').split(','))
      .map((t) => String(t).trim().replace(/^#/, '').slice(0, 24)).filter(Boolean).slice(0, 8);
    return { title, genre, bpm, musicKey, mood: str(b.mood, 40) || null, tags, description: str(b.description, 1000) || null };
  };
  // Les fichiers doivent appartenir au beatmaker, être vérifiés, et du bon type.
  const checkUploads = async (userId, ids) => {
    const want = Object.entries(ids).filter(([, v]) => v);
    if (!want.length) return {};
    const rows = (await pool.query(`SELECT id, kind, status, meta FROM "Upload" WHERE id = ANY($1::int[]) AND "userId" = $2`, [want.map(([, v]) => v), userId])).rows;
    const kinds = { preview: ['beatpreview'], master: ['beat'], stems: ['stems'], cover: ['cover'], free: ['beatpreview'] };
    for (const [k, v] of want) {
      const r = rows.find((x) => x.id === v);
      if (!r || !kinds[k].includes(r.kind) || !['READY', 'ATTACHED'].includes(r.status)) return { error: `Fichier ${k === 'free' ? 'gratuit' : k === 'preview' ? 'd’écoute' : k === 'master' ? 'principal' : k === 'stems' ? 'des stems' : 'de pochette'} invalide ou expiré. Renvoie-le.` };
    }
    return { rows };
  };
  const attach = (ids, userId) => pool.query(`UPDATE "Upload" SET status = 'ATTACHED' WHERE id = ANY($1::int[]) AND "userId" = $2 AND status = 'READY'`, [ids.filter(Boolean), userId]);

  const BEAT_COLS = `b.id, b.title, b.genre, b.bpm, b."musicKey", b.mood, b.tags, b.description, b.duration, b.status, b.plays, b."createdAt",
    b."coverUploadId", (b."stemsUploadId" IS NOT NULL) AS "hasStems", b."beatmakerId",
    COALESCE(u."artistName", u.name) AS "beatmakerName", u.handle AS "beatmakerHandle", u."profilePic" AS "beatmakerPic",
    (SELECT json_agg(json_build_object('id', l.id, 'tier', l.tier, 'price', l.price, 'rights', l.rights) ORDER BY l.price) FROM "BeatLicense" l WHERE l."beatId" = b.id AND l.enabled) AS licenses`;
  const shape = (b) => ({ ...b, cover: mediaPath(b.coverUploadId), coverUploadId: undefined, licenses: (b.licenses || []).map(({ rights, ...l }) => ({ ...l, ...describeLicense(l.tier, rights) })), freeDistribution: (b.licenses || []).some((l) => l.tier === 'FREE' && normalizeRights('FREE', l.rights).streaming), priceFrom: (b.licenses || []).filter((l) => l.tier !== 'FREE')[0]?.price || null, free: (b.licenses || []).some((l) => l.tier === 'FREE') });

  // ---------- Catalogue public ----------
  app.get('/api/beats', optionalAuth, wrap(async (req, res) => {
    const vals = [];
    const where = [`b.status = 'PUBLISHED'`, `u."accountStatus" = 'ACTIVE'`];
    const q = str(req.query.q, 80);
    if (q) { vals.push(`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`); where.push(`(b.title ILIKE $${vals.length} OR u."artistName" ILIKE $${vals.length} OR u.name ILIKE $${vals.length} OR array_to_string(b.tags, ' ') ILIKE $${vals.length} OR b.mood ILIKE $${vals.length})`); }
    if (BEAT_GENRES.includes(req.query.genre)) { vals.push(req.query.genre); where.push(`b.genre = $${vals.length}`); }
    const bpmMin = toId(req.query.bpmMin); const bpmMax = toId(req.query.bpmMax);
    if (bpmMin) { vals.push(bpmMin); where.push(`b.bpm >= $${vals.length}`); }
    if (bpmMax) { vals.push(bpmMax); where.push(`b.bpm <= $${vals.length}`); }
    const maker = toId(req.query.beatmaker);
    if (maker) { vals.push(maker); where.push(`b."beatmakerId" = $${vals.length}`); }
    const order = { popular: 'b.plays DESC, b.id DESC', price: `(SELECT MIN(price) FROM "BeatLicense" WHERE "beatId" = b.id AND enabled) ASC NULLS LAST, b.id DESC` }[req.query.sort] || 'b."createdAt" DESC';
    const offset = Math.min(Math.max(parseInt(req.query.offset, 10) || 0, 0), 2000);
    const { rows } = await pool.query(
      `SELECT ${BEAT_COLS} FROM "Beat" b JOIN "User" u ON u.id = b."beatmakerId" WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT 31 OFFSET ${offset}`, vals,
    );
    res.json({ beats: rows.slice(0, 30).map(shape), more: rows.length > 30, genres: BEAT_GENRES });
  }));

  app.get('/api/beats/meta', (req, res) => res.json({ genres: BEAT_GENRES, keys: KEYS, tiers: Object.fromEntries(TIER_ORDER.map((k) => [k, { ...TIERS[k], ...describeLicense(k, null) }])), common: COMMON_TERMS, order: TIER_ORDER, minPrice: MIN_PRICE }));

  app.get('/api/beats/:id(\\d+)', optionalAuth, wrap(async (req, res) => {
    const b = (await pool.query(`SELECT ${BEAT_COLS} FROM "Beat" b JOIN "User" u ON u.id = b."beatmakerId" WHERE b.id = $1`, [toId(req.params.id)])).rows[0];
    const viewer = req.user?.id;
    const owner = b && (b.beatmakerId === viewer);
    if (!b || (!['PUBLISHED', 'SOLD'].includes(b.status) && !(owner && ['HIDDEN', 'BLOCKED'].includes(b.status)))) return res.status(404).json({ error: 'Beat introuvable' });
    const owned = viewer ? (await pool.query(`SELECT id, tier, number FROM "BeatPurchase" WHERE "buyerId" = $1 AND "beatId" = $2`, [viewer, b.id])).rows : [];
    const sold = b.status === 'SOLD';
    res.json({ ...shape(b), licenses: b.status === 'PUBLISHED' ? shape(b).licenses : [], sold, owner, owned });
  }));

  // Téléchargement gratuit : crée une « licence gratuite » (usage YouTube et réseaux, sans distribution), sans paiement.
  const freeLimiter = rateLimit({ name: 'beats-free', windowMs: 60 * 60 * 1000, max: 30 });
  app.post('/api/beats/:id(\\d+)/free', authenticateToken, freeLimiter, wrap(async (req, res) => {
    const u = await me(req.user.id);
    if (!u || u.accountStatus !== 'ACTIVE') return res.status(403).json({ error: 'Compte indisponible' });
    const lic = (await pool.query(
      `SELECT l.*, b.title, b."beatmakerId", b.bpm, b."musicKey", b.genre, b."stemsUploadId", b."freeUploadId", COALESCE(x."artistName", x.name) AS "beatmakerName"
         FROM "BeatLicense" l JOIN "Beat" b ON b.id = l."beatId" JOIN "User" x ON x.id = b."beatmakerId"
        WHERE l."beatId" = $1 AND l.tier = 'FREE' AND l.enabled AND b.status = 'PUBLISHED'`, [toId(req.params.id)],
    )).rows[0];
    if (!lic || !lic.freeUploadId) return res.status(404).json({ error: 'Ce beat n’est pas disponible en téléchargement gratuit.' });
    if (lic.beatmakerId === u.id) return res.status(400).json({ error: 'C’est ton propre beat.' });
    const have = (await pool.query(`SELECT id, number FROM "BeatPurchase" WHERE "buyerId" = $1 AND "beatId" = $2 AND tier = 'FREE'`, [u.id, lic.beatId])).rows[0];
    if (have) return res.json({ id: have.id, number: have.number, already: true });
    const buyer = (await pool.query(`SELECT name, "artistName" FROM "User" WHERE id = $1`, [u.id])).rows[0];
    let p = null;
    for (let i = 0; i < 5 && !p; i += 1) {
      p = (await pool.query(
        `INSERT INTO "BeatPurchase" (number, "beatId", "licenseId", tier, "buyerId", "beatmakerId", "orderId", price, snapshot)
         VALUES ($1,$2,$3,'FREE',$4,$5,NULL,0,$6) ON CONFLICT DO NOTHING RETURNING id, number`,
        [licenseNumber(), lic.beatId, lic.id, u.id, lic.beatmakerId, JSON.stringify(beatSnapshot(lic, buyer, u.id, null, 0))],
      )).rows[0];
    }
    if (!p) return res.status(500).json({ error: 'Réessaie dans un instant.' });
    notify(pool, lic.beatmakerId, { type: 'beat', title: 'Téléchargement gratuit', message: `${buyer?.artistName || buyer?.name || 'Un artiste'} a téléchargé « ${lic.title} » gratuitement.`, link: `/beat/${lic.beatId}`, actorId: u.id }).catch(() => {});
    res.status(201).json({ id: p.id, number: p.number });
  }));

  // Écoute : version d'écoute (souvent avec tag vocal), lien court.
  app.get('/api/beats/:id(\\d+)/preview', previewLimiter, wrap(async (req, res) => {
    if (!storageConfigured()) return res.status(503).json({ error: 'Stockage indisponible' });
    const r = (await pool.query(
      `SELECT up.bucket, up.key, b.id FROM "Beat" b JOIN "Upload" up ON up.id = b."previewUploadId" WHERE b.id = $1 AND b.status IN ('PUBLISHED', 'SOLD')`, [toId(req.params.id)],
    )).rows[0];
    if (!r) return res.status(404).json({ error: 'Beat introuvable' });
    if (req.query.count === '1') pool.query('UPDATE "Beat" SET plays = plays + 1 WHERE id = $1', [r.id]).catch(() => {});
    res.json({ url: presign({ method: 'GET', bucket: r.bucket, key: r.key, expires: 900 }) });
  }));

  // ---------- Espace beatmaker ----------
  app.get('/api/beatmaker/beats', authenticateToken, requireBeatmaker, wrap(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT ${BEAT_COLS}, b."hiddenReason",
              (SELECT COUNT(*)::int FROM "BeatPurchase" p WHERE p."beatId" = b.id) AS sales,
              (SELECT COALESCE(SUM(price), 0)::int FROM "BeatPurchase" p WHERE p."beatId" = b.id) AS revenue,
              (SELECT json_agg(json_build_object('tier', l.tier, 'price', l.price, 'enabled', l.enabled)) FROM "BeatLicense" l WHERE l."beatId" = b.id) AS "allLicenses"
         FROM "Beat" b JOIN "User" u ON u.id = b."beatmakerId" WHERE b."beatmakerId" = $1 AND b.status <> 'DELETED' ORDER BY b."createdAt" DESC`, [req.maker.id],
    );
    const totals = (await pool.query(
      `SELECT COUNT(*) FILTER (WHERE price > 0)::int AS sales, COUNT(*) FILTER (WHERE price = 0)::int AS downloads, COALESCE(SUM(price), 0)::int AS revenue, COUNT(DISTINCT "buyerId") FILTER (WHERE price > 0)::int AS buyers FROM "BeatPurchase" WHERE "beatmakerId" = $1`, [req.maker.id],
    )).rows[0];
    const recent = (await pool.query(
      `SELECT p.number, p.tier, p.price, p."createdAt", p.snapshot->'beat'->>'title' AS title, p.snapshot->'buyer'->>'name' AS buyer, p."buyerId"
         FROM "BeatPurchase" p WHERE p."beatmakerId" = $1 ORDER BY p.id DESC LIMIT 20`, [req.maker.id],
    )).rows;
    res.json({ beats: rows.map(shape), totals, recent });
  }));

  const saveBeat = (isNew) => wrap(async (req, res) => {
    const b = req.body || {};
    const f = parseFields(b);
    if (f.error) return res.status(400).json({ error: f.error });
    const lic = parseLicenses(b.licenses);
    if (lic.error) return res.status(400).json({ error: lic.error });
    let beat = null;
    if (!isNew) {
      beat = (await pool.query(`SELECT * FROM "Beat" WHERE id = $1 AND "beatmakerId" = $2 AND status <> 'DELETED'`, [toId(req.params.id), req.maker.id])).rows[0];
      if (!beat) return res.status(404).json({ error: 'Beat introuvable' });
      if (beat.status === 'SOLD') return res.status(400).json({ error: 'Ce beat a été vendu en exclusivité : il ne peut plus être modifié.' });
    }
    const ids = {
      preview: toId(b.previewUploadId) || beat?.previewUploadId, master: toId(b.masterUploadId) || beat?.masterUploadId,
      stems: b.stemsUploadId === null ? null : (toId(b.stemsUploadId) || beat?.stemsUploadId || null),
      cover: b.coverUploadId === null ? null : (toId(b.coverUploadId) || beat?.coverUploadId || null),
      free: b.freeUploadId === null ? null : (toId(b.freeUploadId) || beat?.freeUploadId || null),
    };
    if (lic.list.some((l) => l.tier === 'FREE') && !ids.free) return res.status(400).json({ error: 'Pour un téléchargement gratuit, ajoute le fichier gratuit (avec ton tag vocal) : les gens ne reçoivent pas ton beat original.' });
    if (!lic.list.some((l) => l.tier === 'FREE')) ids.free = null;
    if (!ids.preview) return res.status(400).json({ error: 'Ajoute la version d’écoute du beat.' });
    if (!ids.master) return res.status(400).json({ error: 'Ajoute le fichier principal (livré à l’acheteur).' });
    const up = await checkUploads(req.maker.id, ids);
    if (up.error) return res.status(400).json({ error: up.error });
    if (isNew) {
      const n = (await pool.query(`SELECT COUNT(*)::int AS n FROM "Beat" WHERE "beatmakerId" = $1 AND "createdAt" > NOW() - INTERVAL '24 hours'`, [req.maker.id])).rows[0].n;
      if (n >= 30) return res.status(429).json({ error: 'Limite de 30 beats par jour atteinte.' });
    }
    const duration = Math.round(Number(up.rows?.find((r) => r.id === ids.preview)?.meta?.duration)) || beat?.duration || null;
    const status = b.hidden ? 'HIDDEN' : 'PUBLISHED';
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const vals = [f.title, f.genre, f.bpm, f.musicKey, f.mood, f.tags, f.description, ids.cover, ids.preview, ids.master, ids.stems, duration, status, ids.free];
      if (isNew) {
        beat = (await client.query(
          `INSERT INTO "Beat" (title, genre, bpm, "musicKey", mood, tags, description, "coverUploadId", "previewUploadId", "masterUploadId", "stemsUploadId", duration, status, "freeUploadId", "beatmakerId")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`, [...vals, req.maker.id],
        )).rows[0];
      } else {
        beat = (await client.query(
          `UPDATE "Beat" SET title=$1, genre=$2, bpm=$3, "musicKey"=$4, mood=$5, tags=$6, description=$7, "coverUploadId"=$8, "previewUploadId"=$9, "masterUploadId"=$10,
                  "stemsUploadId"=$11, duration=$12, status = CASE WHEN status = 'BLOCKED' THEN status ELSE $13 END, "freeUploadId"=$14, "updatedAt" = NOW() WHERE id = $15 RETURNING *`, [...vals, beat.id],
        )).rows[0];
      }
      await client.query(`UPDATE "BeatLicense" SET enabled = false WHERE "beatId" = $1`, [beat.id]);
      for (const l of lic.list) {
        await client.query(
          `INSERT INTO "BeatLicense" ("beatId", tier, price, enabled, rights) VALUES ($1,$2,$3,true,$4) ON CONFLICT ("beatId", tier) DO UPDATE SET price = EXCLUDED.price, enabled = true, rights = EXCLUDED.rights`,
          [beat.id, l.tier, l.price, JSON.stringify(l.rights)],
        );
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally { client.release(); }
    await attach(Object.values(ids), req.maker.id);
    res.status(isNew ? 201 : 200).json({ id: beat.id, status: beat.status });
  });
  app.post('/api/beatmaker/beats', authenticateToken, writeLimiter, requireBeatmaker, saveBeat(true));
  app.put('/api/beatmaker/beats/:id', authenticateToken, writeLimiter, requireBeatmaker, saveBeat(false));
  app.get('/api/beatmaker/beats/:id', authenticateToken, requireBeatmaker, wrap(async (req, res) => {
    const b = (await pool.query(`SELECT * FROM "Beat" WHERE id = $1 AND "beatmakerId" = $2 AND status <> 'DELETED'`, [toId(req.params.id), req.maker.id])).rows[0];
    if (!b) return res.status(404).json({ error: 'Beat introuvable' });
    const lic = (await pool.query(`SELECT tier, price, enabled, rights FROM "BeatLicense" WHERE "beatId" = $1`, [b.id])).rows;
    res.json({ ...b, cover: mediaPath(b.coverUploadId), licenses: Object.fromEntries(lic.map((l) => [l.tier, { price: l.price, enabled: l.enabled, rights: normalizeRights(l.tier, l.rights) }])) });
  }));
  // Suppression : le beat disparaît du catalogue, les fichiers restent pour les acheteurs.
  app.delete('/api/beatmaker/beats/:id', authenticateToken, requireBeatmaker, wrap(async (req, res) => {
    const r = await pool.query(`UPDATE "Beat" SET status = 'DELETED', "updatedAt" = NOW() WHERE id = $1 AND "beatmakerId" = $2 AND status <> 'DELETED' RETURNING id`, [toId(req.params.id), req.maker.id]);
    if (!r.rows.length) return res.status(404).json({ error: 'Beat introuvable' });
    res.json({ deleted: true });
  }));

  // Services (mixage, mastering, beat sur mesure…).
  app.get('/api/users/:id/services', wrap(async (req, res) => {
    const { rows } = await pool.query(`SELECT id, title, description, "priceFrom", "deliveryDays" FROM "BeatService" WHERE "userId" = $1 ORDER BY position, id`, [toId(req.params.id)]);
    res.json(rows);
  }));
  app.put('/api/beatmaker/services', authenticateToken, writeLimiter, requireBeatmaker, wrap(async (req, res) => {
    const list = Array.isArray(req.body?.services) ? req.body.services.slice(0, 12) : null;
    if (!list) return res.status(400).json({ error: 'Liste invalide' });
    const clean = [];
    for (const s of list) {
      const title = str(s.title, 80);
      if (title.length < 2) return res.status(400).json({ error: 'Chaque service a besoin d’un titre.' });
      const priceFrom = s.priceFrom === '' || s.priceFrom == null ? null : Math.round(Number(s.priceFrom));
      if (priceFrom !== null && !(priceFrom >= 0 && priceFrom <= MAX_PRICE)) return res.status(400).json({ error: `Prix invalide pour « ${title} ».` });
      const days = s.deliveryDays === '' || s.deliveryDays == null ? null : Math.round(Number(s.deliveryDays));
      if (days !== null && !(days >= 1 && days <= 365)) return res.status(400).json({ error: `Délai invalide pour « ${title} » (1 à 365 jours).` });
      clean.push({ title, description: str(s.description, 500) || null, priceFrom, days });
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM "BeatService" WHERE "userId" = $1', [req.maker.id]);
      for (const [i, s] of clean.entries()) {
        await client.query(`INSERT INTO "BeatService" ("userId", title, description, "priceFrom", "deliveryDays", position) VALUES ($1,$2,$3,$4,$5,$6)`, [req.maker.id, s.title, s.description, s.priceFrom, s.days, i]);
      }
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
    res.json({ saved: clean.length });
  }));

  // Inviter un artiste : notification + e-mail, avec un beat ou un service mis en avant.
  app.post('/api/beatmaker/invite', authenticateToken, inviteLimiter, requireBeatmaker, wrap(async (req, res) => {
    const toIdv = toId(req.body?.userId);
    const target = toIdv && (await pool.query(`SELECT id, email, role, name, "artistName", "accountStatus" FROM "User" WHERE id = $1`, [toIdv])).rows[0];
    if (!target || target.accountStatus !== 'ACTIVE' || target.role === 'ADMIN' || target.id === req.maker.id) return res.status(404).json({ error: 'Compte introuvable' });
    const beatId = toId(req.body?.beatId);
    const beat = beatId ? (await pool.query(`SELECT id, title FROM "Beat" WHERE id = $1 AND "beatmakerId" = $2 AND status = 'PUBLISHED'`, [beatId, req.maker.id])).rows[0] : null;
    if (beatId && !beat) return res.status(400).json({ error: 'Beat introuvable dans ton catalogue.' });
    const message = str(req.body?.message, 500);
    if (message.length < 5) return res.status(400).json({ error: 'Écris un petit message (5 caractères minimum).' });
    const dup = await pool.query(`SELECT 1 FROM "BeatInvite" WHERE "fromId" = $1 AND "toId" = $2 AND "createdAt" > NOW() - INTERVAL '7 days'`, [req.maker.id, target.id]);
    if (dup.rows.length) return res.status(429).json({ error: 'Tu as déjà invité ce compte cette semaine.' });
    const inviteId = (await pool.query(`INSERT INTO "BeatInvite" ("fromId", "toId", "beatId", message) VALUES ($1,$2,$3,$4) RETURNING id`, [req.maker.id, target.id, beat?.id || null, message])).rows[0].id;
    const from = req.maker.name;
    const link = `/invitation/${inviteId}`;
    await notify(pool, target.id, { type: 'invite', title: `${from} t’invite`, message: beat ? `Beat « ${beat.title} » : ${message}` : message, link, actorId: req.maker.id });
    if (sendEmail && target.email) {
      const tpl = simpleTpl({
        subject: `${from} te propose ${beat ? 'un beat' : 'ses services'} sur DANBE MUSIC`, title: `${from} t’invite`, badge: 'Beatmaker', accent: 'gold', to: target.email,
        bodyHtml: para(`Le beatmaker <b>${esc(from)}</b> t’a envoyé ce message :`) + box(esc(message)) + (beat ? para(`Beat proposé : <b>${esc(beat.title)}</b>.`) : '')
          + para('Tu peux accepter ou refuser l’invitation sur DANBE MUSIC.'),
        cta: { label: 'Voir l’invitation', url: `${frontendUrl}${link}` },
      });
      sendEmail({ to: target.email, subject: tpl.subject, html: tpl.html }).catch(() => {});
    }
    res.status(201).json({ sent: true });
  }));

  // Voir une invitation (destinataire ou expéditeur) et y répondre.
  app.get('/api/beat-invites/:id', authenticateToken, wrap(async (req, res) => {
    const r = (await pool.query(
      `SELECT i.id, i."fromId", i."toId", i.message, i.status, i."createdAt", i."respondedAt", i."beatId",
              COALESCE(f."artistName", f.name) AS "fromName", f."profilePic" AS "fromPic", COALESCE(t."artistName", t.name) AS "toName",
              b.title AS "beatTitle", b."coverUploadId" AS "beatCover", b.status AS "beatStatus"
         FROM "BeatInvite" i JOIN "User" f ON f.id = i."fromId" JOIN "User" t ON t.id = i."toId" LEFT JOIN "Beat" b ON b.id = i."beatId" WHERE i.id = $1`, [toId(req.params.id)],
    )).rows[0];
    if (!r || (r.toId !== req.user.id && r.fromId !== req.user.id)) return res.status(404).json({ error: 'Invitation introuvable' });
    const services = (await pool.query(`SELECT id, title, "priceFrom", "deliveryDays" FROM "BeatService" WHERE "userId" = $1 ORDER BY position, id LIMIT 6`, [r.fromId])).rows;
    res.json({ id: r.id, mine: r.toId === req.user.id, status: r.status, message: r.message, createdAt: r.createdAt, respondedAt: r.respondedAt,
      from: { id: r.fromId, name: r.fromName, pic: r.fromPic }, to: { id: r.toId, name: r.toName },
      beat: r.beatId && r.beatStatus === 'PUBLISHED' ? { id: r.beatId, title: r.beatTitle, cover: mediaPath(r.beatCover) } : null, services });
  }));
  const respondLimiter = rateLimit({ name: 'beat-invite-respond', windowMs: 60 * 60 * 1000, max: 60 });
  app.post('/api/beat-invites/:id/respond', authenticateToken, respondLimiter, wrap(async (req, res) => {
    const accept = req.body?.accept === true;
    const r = (await pool.query(`UPDATE "BeatInvite" SET status = $2, "respondedAt" = NOW() WHERE id = $1 AND "toId" = $3 AND status = 'PENDING' RETURNING "fromId", "beatId"`, [toId(req.params.id), accept ? 'ACCEPTED' : 'DECLINED', req.user.id])).rows[0];
    if (!r) return res.status(409).json({ error: 'Cette invitation n’existe pas ou a déjà reçu une réponse.' });
    const who = (await pool.query(`SELECT COALESCE("artistName", name) AS name FROM "User" WHERE id = $1`, [req.user.id])).rows[0]?.name || 'Un artiste';
    await notify(pool, r.fromId, accept
      ? { type: 'invite', title: `${who} a accepté ton invitation`, message: 'Tu peux maintenant lui écrire pour continuer.', link: `/invitation/${toId(req.params.id)}`, actorId: req.user.id }
      : { type: 'invite', title: `${who} a décliné ton invitation`, message: 'Pas de souci : tu peux en inviter d’autres.', link: `/invitation/${toId(req.params.id)}`, actorId: req.user.id });
    res.json({ status: accept ? 'ACCEPTED' : 'DECLINED', fromId: r.fromId });
  }));

  // ---------- Acheteur ----------
  app.get('/api/me/beats', authenticateToken, wrap(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT p.id, p.number, p.tier, p.price, p."createdAt", p."beatId", p.snapshot, b."coverUploadId"
         FROM "BeatPurchase" p LEFT JOIN "Beat" b ON b.id = p."beatId" WHERE p."buyerId" = $1 ORDER BY p.id DESC`, [req.user.id],
    );
    res.json(rows.map((r) => ({ ...r, cover: mediaPath(r.coverUploadId), coverUploadId: undefined })));
  }));
  // Contrat de licence : visible par l'acheteur, le beatmaker et l'administration.
  app.get('/api/beats/licenses/:number', authenticateToken, wrap(async (req, res) => {
    const p = (await pool.query(`SELECT * FROM "BeatPurchase" WHERE number = $1`, [String(req.params.number || '').toUpperCase()])).rows[0];
    const u = await me(req.user.id);
    if (!p || (p.buyerId !== u.id && p.beatmakerId !== u.id && u.role !== 'ADMIN')) return res.status(404).json({ error: 'Licence introuvable' });
    res.json({ number: p.number, tier: p.tier, price: p.price, createdAt: p.createdAt, beatId: p.beatId, ...p.snapshot });
  }));
  // Fichiers : liens de téléchargement courts, seulement pour l'acheteur.
  app.get('/api/me/beats/:id/files', authenticateToken, wrap(async (req, res) => {
    if (!storageConfigured()) return res.status(503).json({ error: 'Stockage indisponible' });
    const p = (await pool.query(`SELECT p.*, b."masterUploadId", b."stemsUploadId", b."freeUploadId" FROM "BeatPurchase" p JOIN "Beat" b ON b.id = p."beatId" WHERE p.id = $1 AND p."buyerId" = $2`, [toId(req.params.id), req.user.id])).rows[0];
    if (!p) return res.status(404).json({ error: 'Achat introuvable' });
    const mainId = p.tier === 'FREE' ? p.freeUploadId : p.masterUploadId;
    if (!mainId) return res.status(404).json({ error: 'Fichier indisponible' });
    const ids = [mainId, p.tier !== 'FREE' && p.snapshot?.stems ? p.stemsUploadId : null].filter(Boolean);
    const ups = (await pool.query(`SELECT id, bucket, key, "originalName" FROM "Upload" WHERE id = ANY($1::int[])`, [ids])).rows;
    const safe = (s) => String(s || 'beat').replace(/[^\w.\- ]+/g, '').slice(0, 80) || 'beat';
    const link = (u, label) => u && {
      label,
      url: presign({ method: 'GET', bucket: u.bucket, key: u.key, expires: 900, query: { 'response-content-disposition': `attachment; filename="${safe(`${p.snapshot.beat.title} - ${label}`)}.${(u.originalName || '').split('.').pop() || 'mp3'}"` } }),
    };
    res.json({
      files: [link(ups.find((u) => u.id === mainId), p.tier === 'FREE' ? 'Fichier gratuit' : 'Fichier principal'), link(ups.find((u) => u.id === p.stemsUploadId), 'Stems')].filter(Boolean),
      expiresIn: 900,
    });
  }));

  // ---------- Administration ----------
  app.get('/api/admin/beats', authenticateToken, requireAdmin, wrap(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT ${BEAT_COLS}, b."hiddenReason", (SELECT COUNT(*)::int FROM "BeatPurchase" p WHERE p."beatId" = b.id) AS sales
         FROM "Beat" b JOIN "User" u ON u.id = b."beatmakerId" WHERE b.status <> 'DELETED' ORDER BY b."createdAt" DESC LIMIT 200`,
    );
    res.json(rows.map(shape));
  }));
  app.post('/api/admin/beats/:id/:action(block|unblock)', authenticateToken, requireAdmin, wrap(async (req, res) => {
    const block = req.params.action === 'block';
    const reason = str(req.body?.reason, 300) || null;
    const r = (await pool.query(
      `UPDATE "Beat" SET status = $1, "hiddenReason" = $2, "updatedAt" = NOW() WHERE id = $3 AND status IN ${block ? `('PUBLISHED','HIDDEN')` : `('BLOCKED')`} RETURNING id, "beatmakerId", title`,
      [block ? 'BLOCKED' : 'PUBLISHED', block ? reason : null, toId(req.params.id)],
    )).rows[0];
    if (!r) return res.status(404).json({ error: 'Beat introuvable ou déjà dans cet état' });
    notify(pool, r.beatmakerId, { type: 'beat', title: block ? 'Beat retiré par l’équipe' : 'Beat remis en ligne', message: `« ${r.title} »${block && reason ? ` : ${reason}` : ''}`, link: '/beatmaker' }).catch(() => {});
    res.json({ ok: true });
  }));

  return { nameOf };
}
