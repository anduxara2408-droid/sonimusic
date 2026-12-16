// Identité publique et lieu de connexion.
// - Vraie adresse IP du client (derrière Cloudflare et le proxy de Render).
// - Identifiant unique @nom pour distinguer les homonymes (plusieurs « DAVID SONI »).
// - Lieu de connexion : ville d'après l'IP, ou position confirmée par la personne (GPS, avec son accord).
// - Vue administration : où chaque compte s'est inscrit et connecté.
import { locate, isPrivateIp } from './security.js';

export const IDENTITY_SCHEMA_SQL = `
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS handle TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "handleChangedAt" TIMESTAMPTZ;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "signupIp" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "signupLocation" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastIp" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastLocation" TEXT;
ALTER TABLE "UserDevice" ADD COLUMN IF NOT EXISTS "locationSource" TEXT;
ALTER TABLE "UserDevice" ADD COLUMN IF NOT EXISTS "locatedAt" TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS "User_handle_unique" ON "User" (LOWER(handle)) WHERE handle IS NOT NULL;
`;

// ---------- Adresse IP réelle ----------
const cleanOne = (raw) => {
  let s = String(raw || '').trim().replace(/^\[|\]$/g, '');
  if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(s)) s = s.replace(/:\d+$/, '');
  return s.replace(/^::ffff:/, '');
};
const IP_RE = /^(\d{1,3}(\.\d{1,3}){3}|[0-9a-f]*:[0-9a-f:]+)$/i;
const firstPublic = (list) => list.map(cleanOne).find((s) => s && IP_RE.test(s) && !isPrivateIp(s));

export const realIp = (req) => {
  const h = req.headers || {};
  // Cloudflare (devant Render) remplace ces en-têtes : le client ne peut pas les falsifier.
  const direct = [h['cf-connecting-ip'], h['true-client-ip']].filter(Boolean).map(String);
  const fromCf = firstPublic(direct);
  if (fromCf) return fromCf;
  const xff = String(h['x-forwarded-for'] || '').split(',').filter(Boolean);
  return firstPublic(xff) || String(h['x-real-ip'] || '') || String(req.socket?.remoteAddress || '');
};

// À installer avant toutes les routes : req.ip devient la vraie adresse du téléphone/ordinateur.
export const installRealIp = (app) => app.use((req, _res, next) => {
  try { Object.defineProperty(req, 'ip', { value: realIp(req) || req.ip, configurable: true, enumerable: true }); } catch { /* ignore */ }
  next();
});

// ---------- Identifiant @nom ----------
const ACCENTS = 'àâäáãåéèêëíìîïóòôöõúùûüçñÿ';
const PLAIN = 'aaaaaaeeeeiiiiooooouuuucny';
export const plain = (s) => String(s || '').toLowerCase().split('').map((c) => { const i = ACCENTS.indexOf(c); return i >= 0 ? PLAIN[i] : c; }).join('');
export const slug = (s) => plain(s).replace(/[^a-z0-9]+/g, '').slice(0, 20);
export const HANDLE_RE = /^[a-z0-9](?:[a-z0-9._]{1,22}[a-z0-9])$/;
const RESERVED = new Set(['admin', 'administrateur', 'sonimusic', 'support', 'contact', 'aide', 'help', 'moderation', 'staff', 'equipe', 'officiel', 'root', 'system', 'api', 'www']);
export const validHandle = (h) => HANDLE_RE.test(h) && !RESERVED.has(h) && !/[._]{2}/.test(h);

const taken = async (pool, h, exceptId = null) => (await pool.query(
  'SELECT 1 FROM "User" WHERE LOWER(handle) = $1 AND ($2::int IS NULL OR id <> $2)', [h, exceptId],
)).rows.length > 0;

export const freeHandle = async (pool, base, exceptId = null) => {
  let b = slug(base);
  if (b.length < 3) b = `${b}son`.slice(0, 20);
  if (b.length < 3) b = 'artiste';
  if (RESERVED.has(b)) b = `${b}.fan`;
  if (!(await taken(pool, b, exceptId))) return b;
  for (let i = 2; i < 500; i += 1) {
    const c = `${b.slice(0, 20)}${i}`;
    if (!(await taken(pool, c, exceptId))) return c;
  }
  return `${b.slice(0, 14)}${Date.now().toString(36).slice(-6)}`;
};

export const assignHandle = async (pool, user) => {
  if (user.handle) return user.handle;
  for (let tries = 0; tries < 3; tries += 1) {
    const h = await freeHandle(pool, user.artistName || user.name || `user${user.id}`);
    try {
      const r = await pool.query('UPDATE "User" SET handle = $1 WHERE id = $2 AND handle IS NULL RETURNING handle', [h, user.id]);
      return r.rows[0]?.handle || h;
    } catch (e) {
      if (e.code !== '23505') throw e;
    }
  }
  return null;
};

// Comptes déjà créés : on leur donne un identifiant au démarrage.
export const backfillHandles = async (pool) => {
  const rows = (await pool.query('SELECT id, name, "artistName", handle FROM "User" WHERE handle IS NULL ORDER BY id LIMIT 5000')).rows;
  for (const u of rows) await assignHandle(pool, u).catch((e) => console.error('Identifiant:', e.message));
  if (rows.length) console.log(`🔖 Identifiants @ créés : ${rows.length}`);
};

// Comparaison de noms qui ignore majuscules, accents, espaces et ponctuation.
const NORM_SQL = (col) => `regexp_replace(translate(LOWER(${col}), '${ACCENTS}', '${PLAIN}'), '[^a-z0-9]', '', 'g')`;
const norm = (s) => plain(s).replace(/[^a-z0-9]/g, '');

const titleCase = (s) => String(s).trim().replace(/\s+/g, ' ');

export const recordSignup = async (pool, userId, req) => {
  const ip = String(req.ip || '').replace(/^::ffff:/, '').slice(0, 64);
  await pool.query('UPDATE "User" SET "signupIp" = $1, "lastIp" = $1 WHERE id = $2', [ip || null, userId]).catch(() => {});
  const loc = await locate(ip);
  if (loc) await pool.query('UPDATE "User" SET "signupLocation" = $1, "lastLocation" = $1 WHERE id = $2', [loc, userId]).catch(() => {});
};

// Géocodage inverse (OpenStreetMap / Nominatim, gratuit). On ne garde que la ville, jamais les coordonnées.
const reverseGeocode = async (lat, lon) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 4000);
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=fr&lat=${lat}&lon=${lon}`, {
      signal: ctrl.signal, headers: { 'User-Agent': 'DanbeMusic/1.0 (contact@sonimusic.online)' },
    });
    const d = await r.json();
    const a = d?.address || {};
    const city = a.city || a.town || a.village || a.municipality || a.county || a.state_district;
    return [city, a.state && a.state !== city ? a.state : null, a.country].filter(Boolean).join(', ').slice(0, 120) || null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
};

export function registerIdentityRoutes(app, { pool, authenticateToken, rateLimit, requireAdmin }) {
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const checkLimiter = rateLimit({ name: 'name-check', windowMs: 60 * 1000, max: 40 });
  const geoLimiter = rateLimit({ name: 'geo', windowMs: 60 * 1000, max: 6 });

  // Inscription : ce nom d'artiste existe-t-il déjà ? On montre les comptes et on propose d'autres noms.
  app.get('/api/identity/name-check', checkLimiter, wrap(async (req, res) => {
    const name = titleCase(String(req.query.name || '')).slice(0, 100);
    const n = norm(name);
    if (n.length < 2) return res.json({ taken: false, matches: [], suggestions: [] });
    const matches = (await pool.query(
      `SELECT u.id, COALESCE(u."artistName", u.name) AS name, u.handle, u.role, u."profilePic", u.country, u."labelVerified",
              (SELECT COUNT(*)::int FROM "Song" s WHERE s."artistId" = u.id AND s.status = 'ACCEPTED') AS songs,
              (SELECT COUNT(*)::int FROM "Follow" f WHERE f."artistId" = u.id) AS followers
         FROM "User" u
        WHERE u."accountStatus" = 'ACTIVE' AND u.role IN ('ARTIST','LABEL')
          AND ${NORM_SQL('COALESCE(u."artistName", u.name)')} = $1
        ORDER BY songs DESC, u.id LIMIT 5`, [n],
    )).rows;
    const country = String(req.query.country || '').trim();
    const candidates = [
      `${name} Officiel`, `${name} Music`, country ? `${name} ${country}` : `${name} MR`, `${name} Soninké`, `${name} Jr`, `The Real ${name}`,
    ];
    const suggestions = [];
    for (const c of candidates) {
      if (suggestions.length >= 4) break;
      const exists = (await pool.query(`SELECT 1 FROM "User" WHERE ${NORM_SQL('COALESCE("artistName", name)')} = $1 LIMIT 1`, [norm(c)])).rows.length;
      if (!exists) suggestions.push({ name: c, handle: await freeHandle(pool, c) });
    }
    res.json({ taken: matches.length > 0, matches, suggestions, handle: await freeHandle(pool, name) });
  }));

  // Identifiant disponible ?
  app.get('/api/identity/handle-check', checkLimiter, wrap(async (req, res) => {
    const h = String(req.query.handle || '').trim().toLowerCase().replace(/^@/, '');
    if (!validHandle(h)) return res.json({ available: false, reason: 'De 3 à 24 caractères : lettres, chiffres, point ou tiret bas.' });
    res.json({ available: !(await taken(pool, h, req.query.me ? Number(req.query.me) : null)) });
  }));

  // Profil à partir de l'identifiant (lien sonimusic.online/@nom).
  app.get('/api/identity/resolve/:handle', wrap(async (req, res) => {
    const h = String(req.params.handle || '').toLowerCase().replace(/^@/, '');
    const u = (await pool.query(`SELECT id, role FROM "User" WHERE LOWER(handle) = $1 AND "accountStatus" = 'ACTIVE'`, [h])).rows[0];
    if (!u || u.role === 'ADMIN') return res.status(404).json({ error: 'Compte introuvable' });
    res.json({ id: u.id, role: u.role });
  }));

  // Changer son identifiant (une fois tous les 30 jours, pour éviter l'usurpation).
  app.put('/api/me/handle', authenticateToken, wrap(async (req, res) => {
    const h = String(req.body?.handle || '').trim().toLowerCase().replace(/^@/, '');
    if (!validHandle(h)) return res.status(400).json({ error: 'Identifiant invalide : de 3 à 24 caractères, lettres, chiffres, point ou tiret bas.' });
    const u = (await pool.query('SELECT handle, "handleChangedAt" FROM "User" WHERE id = $1', [req.user.id])).rows[0];
    if (u?.handle === h) return res.json({ handle: h });
    if (u?.handleChangedAt && new Date(u.handleChangedAt) > new Date(Date.now() - 30 * 86400000)) {
      return res.status(429).json({ error: 'Tu as déjà changé ton identifiant il y a moins de 30 jours.' });
    }
    if (await taken(pool, h, req.user.id)) return res.status(409).json({ error: 'Cet identifiant est déjà pris.' });
    try {
      await pool.query('UPDATE "User" SET handle = $1, "handleChangedAt" = NOW() WHERE id = $2', [h, req.user.id]);
    } catch (e) {
      if (e.code === '23505') return res.status(409).json({ error: 'Cet identifiant est déjà pris.' });
      throw e;
    }
    res.json({ handle: h });
  }));

  // Appelé à l'ouverture du site : met à jour l'adresse et la ville de cet appareil.
  app.post('/api/security/seen', authenticateToken, wrap(async (req, res) => {
    const ip = String(req.ip || '').replace(/^::ffff:/, '').slice(0, 64);
    const did = req.user.did || null;
    const dev = did ? (await pool.query('SELECT id, ip, location, "locationSource", "locatedAt" FROM "UserDevice" WHERE id = $1 AND "userId" = $2', [did, req.user.id])).rows[0] : null;
    const gpsFresh = dev?.locationSource === 'gps' && dev.locatedAt && new Date(dev.locatedAt) > new Date(Date.now() - 24 * 3600000) && dev.ip === ip;
    let location = dev?.location || null;
    if (!gpsFresh && (!dev || dev.ip !== ip || !dev.location)) {
      location = (await locate(ip)) || (dev?.ip === ip ? dev?.location : null);
      if (dev) await pool.query(`UPDATE "UserDevice" SET ip = $1, location = $2, "locationSource" = 'ip', "locatedAt" = NOW(), "lastSeenAt" = NOW() WHERE id = $3`, [ip, location, dev.id]);
    } else if (dev) {
      await pool.query('UPDATE "UserDevice" SET "lastSeenAt" = NOW() WHERE id = $1', [dev.id]);
    }
    await pool.query('UPDATE "User" SET "lastIp" = $1, "lastLocation" = COALESCE($2, "lastLocation") WHERE id = $3', [ip || null, location, req.user.id]);
    res.json({ ip, location, source: gpsFresh ? 'gps' : 'ip' });
  }));

  // « Confirmer ma position » : la personne accepte la géolocalisation de son téléphone.
  app.post('/api/security/location', authenticateToken, geoLimiter, wrap(async (req, res) => {
    const lat = Number(req.body?.lat);
    const lon = Number(req.body?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return res.status(400).json({ error: 'Position invalide' });
    const location = await reverseGeocode(lat.toFixed(3), lon.toFixed(3));
    if (!location) return res.status(502).json({ error: 'Impossible de trouver la ville pour le moment. Réessaie plus tard.' });
    const ip = String(req.ip || '').replace(/^::ffff:/, '').slice(0, 64);
    if (req.user.did) {
      await pool.query(`UPDATE "UserDevice" SET location = $1, "locationSource" = 'gps', "locatedAt" = NOW(), ip = $2 WHERE id = $3 AND "userId" = $4`, [location, ip, req.user.did, req.user.id]);
    }
    await pool.query('UPDATE "User" SET "lastLocation" = $1 WHERE id = $2', [location, req.user.id]);
    res.json({ location, source: 'gps' });
  }));

  // Administration : d'où ce compte s'est inscrit et connecté.
  app.get('/api/admin/users/:id/locations', authenticateToken, requireAdmin, wrap(async (req, res) => {
    const id = Number(req.params.id);
    const u = (await pool.query(
      `SELECT id, email, name, "artistName", handle, role, "createdAt", "lastLoginAt", "signupIp", "signupLocation", "lastIp", "lastLocation", country
         FROM "User" WHERE id = $1`, [id],
    )).rows[0];
    if (!u) return res.status(404).json({ error: 'Compte introuvable' });
    const devices = (await pool.query(
      `SELECT id, label, ip, location, "locationSource", "createdAt", "lastSeenAt", "revokedAt" FROM "UserDevice" WHERE "userId" = $1 ORDER BY "lastSeenAt" DESC LIMIT 30`, [id],
    )).rows;
    const events = (await pool.query(
      `SELECT id, type, label, ip, location, status, "createdAt" FROM "SecurityEvent" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 40`, [id],
    )).rows;
    res.json({ user: u, devices, events });
  }));
}
