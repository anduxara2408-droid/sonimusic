import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { Resend } from 'resend';
import pkg from 'pg';
import { ensureSchema } from './db-init.js';
import { registerFeatureRoutes, FEATURES_SCHEMA_SQL } from './features.js';
import { registerStudioRoutes, RADIO_SCHEMA_SQL } from './studio.js';
import { registerSupportRoutes, SUPPORT_SCHEMA_SQL } from './support.js';
import { registerReleaseRoutes, RELEASES_SCHEMA_SQL } from './releases.js';
import { registerLabelRoutes, LABEL_SCHEMA_SQL } from './label.js';
import { registerProfileRoutes } from './profile.js';
import { registerAccountRoutes, ACCOUNTS_SCHEMA_SQL } from './accounts.js';
import { registerSpaceRoutes, SPACES_SCHEMA_SQL } from './spaces.js';
import { registerAdminRoutes, ADMIN_SCHEMA_SQL } from './admin.js';
import { registerSecurityRoutes, SECURITY_SCHEMA_SQL } from './security.js';
import { registerKycRoutes, KYC_SCHEMA_SQL } from './kyc.js';
import { registerPaymentRoutes, PAYMENTS_SCHEMA_SQL } from './payments.js';
import { registerCallRoutes } from './calls.js';
import { registerPasskeyRoutes, PASSKEY_SCHEMA_SQL } from './passkeys.js';
import { registerOAuthRoutes } from './oauth.js';
import { registerBackupRoutes, BACKUP_SCHEMA_SQL } from './backup.js';
import { registerDbBackupRoutes, DBBACKUP_SCHEMA_SQL } from './dbbackup.js';
import { registerStatementRoutes, STATEMENTS_SCHEMA_SQL } from './statements.js';
import { registerHealthRoutes, HEALTH_SCHEMA_SQL, bump } from './health.js';
import { registerPostRoutes, POSTS_SCHEMA_SQL } from './posts.js';
import { registerMissionRoutes, MISSIONS_SCHEMA_SQL } from './missions.js';
import { registerCollabRoutes, COLLAB_SCHEMA_SQL } from './collab.js';
import { registerMailingRoutes, MAILING_SCHEMA_SQL } from './mailing.js';
import { registerOfficialRoutes, OFFICIAL_SCHEMA_SQL } from './official.js';
import { cleanCommunity, COMMUNITY_SCHEMA_SQL } from './community.js';
import { registerAssistantRoutes, ASSISTANT_SCHEMA_SQL } from './assistant.js';
import { registerReferralRoutes, REFERRAL_SCHEMA_SQL, linkReferral } from './referral.js';
import { registerBadgeRoutes, BADGE_SCHEMA_SQL, certSql } from './badge.js';
import { registerNotificationRoutes, NOTIFY_SCHEMA_SQL, notify, nameOf } from './notify.js';
import { registerChatRoutes, CHAT_SCHEMA_SQL } from './chat.js';
import { registerPublishingRoutes, PUBLISHING_SCHEMA_SQL } from './publishing.js';
import { registerSocialRoutes, SOCIAL_SCHEMA_SQL } from './social.js';
import { registerBeatRoutes, BEATS_SCHEMA_SQL } from './beats.js';
import { registerProgramRoutes, PROGRAM_SCHEMA_SQL, featureOff, FEATURE_OFF_MSG } from './program.js';
import { registerMonetizeRoutes, MONETIZE_SCHEMA_SQL } from './monetize.js';
import { registerBrandRoutes } from './brand.js';
import { passwordProblem } from './password.js';
import { gzipResponses, publicCache } from './cache.js';
import { registerShareRoutes } from './share.js';
import { registerIdentityRoutes, IDENTITY_SCHEMA_SQL, installRealIp, assignHandle, recordSignup, backfillHandles } from './identity.js';
import { verifyEmailTpl, welcomeTpl, resetPasswordTpl } from './emails.js';
import { registerVerifyReminders, VERIFY_REMINDERS_SCHEMA_SQL } from './verifyReminders.js';
import { registerRoleRequests, ROLE_REQUEST_SCHEMA_SQL, saveDraft } from './roleRequests.js';
import { cleanPhone, PHONE_SCHEMA_SQL } from './phone.js';
import { THEMES_SCHEMA_SQL, registerThemeRoutes } from './themes.js';
import { registerAtlasRoutes } from './atlas.js';
const { Pool } = pkg;

const app = express();
const PORT = process.env.PORT || 5000;

// Render (et la plupart des hébergeurs) placent l'app derrière un proxy :
// nécessaire pour que req.ip soit la vraie IP du client (limiteur de tentatives).
app.set('trust proxy', true);
app.disable('x-powered-by');
// Vraie adresse du téléphone/ordinateur (Cloudflare + proxy Render), pour la sécurité et le limiteur.
installRealIp(app);

// ============================================================
// CONFIGURATION
// ============================================================

// Connexion directe à PostgreSQL.
// rejectUnauthorized n'est activé que si DB_SSL_STRICT=true, pour ne pas casser
// la connexion actuelle (certificat non vérifiable côté hébergeur).
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: process.env.DB_SSL_STRICT === 'true' },
  max: 10,                        // connexions simultanées (le plan gratuit de la base en accepte assez)
  idleTimeoutMillis: 30_000,      // libère les connexions inutilisées
  connectionTimeoutMillis: 15_000, // ne reste jamais bloqué : réveil de la base compris
  statement_timeout: 20_000,      // une requête trop longue est coupée au lieu de bloquer les autres
  keepAlive: true,
});
pool.on('error', (e) => console.error('Erreur connexion base (inactive) :', e.message));

// Resend : client créé seulement si la clé API est définie.
const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

const EMAIL_FROM = `DANBE MUSIC <noreply@${process.env.EMAIL_DOMAIN || 'sonimusic.online'}>`;
const FRONTEND_URL = process.env.FRONTEND_URL || 'https://sonimusic.online';

// Secret JWT : jamais de valeur par défaut dans le code.
let JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 16) {
  JWT_SECRET = crypto.randomBytes(48).toString('hex');
  console.warn('='.repeat(60));
  console.warn('⚠️  JWT_SECRET absent ou trop court (moins de 16 caractères).');
  console.warn('⚠️  Un secret aléatoire TEMPORAIRE a été généré : toutes les sessions');
  console.warn('⚠️  seront invalidées à chaque redémarrage du serveur.');
  console.warn('⚠️  Définissez JWT_SECRET dans les variables d\'environnement.');
  console.warn('='.repeat(60));
}
const JWT_OPTIONS = { algorithm: 'HS256', expiresIn: '7d' };

// did = appareil enregistré : permet de déconnecter un appareil précis.
const signToken = (user, did) =>
  jwt.sign({ id: user.id, email: user.email, role: user.role, tv: user.tokenVersion || 0, ...(did ? { did } : {}) }, JWT_SECRET, JWT_OPTIONS);

const verifyToken = (token) => jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });

// ============================================================
// UTILITAIRES DE VALIDATION
// ============================================================

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_ROLES = ['LISTENER', 'ARTIST', 'LABEL', 'BEATMAKER'];
// Dépendances du module « compte » (complétées plus bas, une fois les fonctions définies).
const accountDeps = {};
let securityApi = null; // rempli plus bas par registerSecurityRoutes

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const normalizeEmail = (email) => (typeof email === 'string' ? email.trim().toLowerCase() : '');

const isValidEmail = (email) =>
  typeof email === 'string' && email.length <= 254 && EMAIL_REGEX.test(email);

const isValidPassword = (password) => !passwordProblem(password);

const isValidName = (name) =>
  typeof name === 'string' && name.trim().length >= 2 && name.trim().length <= 100;

const toPositiveInt = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

const optionalString = (value, max) => {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value !== 'string' || value.length > max) return { ok: false };
  return { ok: true, value };
};

const isValidProfilePicUrl = (value) => {
  if (typeof value !== 'string' || value.length === 0 || value.length > 500) return false;
  if (value.startsWith('/') && !value.startsWith('//')) return true; // chemin relatif
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};

// Le frontend lit song.artist.artistName / song.artist.name : on ajoute cet objet.
const SONG_SELECT = `
  SELECT s.*, u.name as "artistName", u.id as "artistId",
         u."artistName" as "artistDisplayName", u."profilePic" as "artistProfilePic",
         (SELECT r.kind FROM "Release" r WHERE r.id = s."releaseId") AS "releaseKind",
         (SELECT r."previewSeconds" FROM "Release" r WHERE r.id = s."releaseId") AS "previewSeconds"
  FROM "Song" s LEFT JOIN "User" u ON s."artistId" = u.id`;

const withArtist = (row) => {
  const { artistDisplayName, artistProfilePic, ...song } = row;
  song.artist = song.artistId
    ? { id: song.artistId, name: song.artistName, artistName: artistDisplayName || song.artistName, profilePic: artistProfilePic || null }
    : null;
  return song;
};

const BAD_LOGIN = 'Email ou mot de passe incorrect. Si tu t’es inscrit avec Google ou Facebook, utilise le bouton correspondant.';
const hashResetToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const sendEmail = async ({ to, subject, html }) => {
  if (!resend) {
    console.warn('📧 RESEND_API_KEY non configurée : email non envoyé.');
    return false;
  }
  const { error } = await resend.emails.send({ from: EMAIL_FROM, to: [to], subject, html });
  if (!error) bump(pool, 'email');
  if (error) {
    console.error('❌ Erreur Resend:', error.message || error.name || 'inconnue');
    return false;
  }
  return true;
};

// ============================================================
// LIMITEUR DE TENTATIVES (en mémoire, par IP)
// ============================================================

const rateLimitStore = new Map();

const rateLimit = ({ name, windowMs, max }) => (req, res, next) => {
  const key = `${name}:${req.ip}`;
  const now = Date.now();
  let entry = rateLimitStore.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    rateLimitStore.set(key, entry);
  }
  entry.count += 1;
  if (entry.count > max) {
    const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    res.set('Retry-After', String(retryAfter));
    return res.status(429).json({ error: 'Trop de tentatives. Veuillez réessayer plus tard.' });
  }
  next();
};

// Nettoyage périodique des entrées expirées
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitStore) {
    if (entry.resetAt <= now) rateLimitStore.delete(key);
  }
}, 5 * 60 * 1000).unref();

const FIFTEEN_MIN = 15 * 60 * 1000;
const ONE_HOUR = 60 * 60 * 1000;
const loginLimiter = rateLimit({ name: 'login', windowMs: FIFTEEN_MIN, max: 20 });
const registerLimiter = rateLimit({ name: 'register', windowMs: ONE_HOUR, max: 10 });
const forgotLimiter = rateLimit({ name: 'forgot', windowMs: ONE_HOUR, max: 5 });
const resetLimiter = rateLimit({ name: 'reset', windowMs: FIFTEEN_MIN, max: 10 });

// ============================================================
// MIDDLEWARE AUTH
// ============================================================

const extractBearer = (req) => {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string') return null;
  const [scheme, token] = authHeader.split(' ');
  if (!token || scheme.toLowerCase() !== 'bearer') return null;
  return token;
};

// Vérifie aussi en base (avec un petit cache) que la session n'a pas été révoquée :
// changement de mot de passe ou d'e-mail, compte désactivé ou supprimé.
const userStateCache = new Map();
const invalidateUserCache = (id) => userStateCache.delete(Number(id));
const sessionStillValid = async (payload) => {
  const id = toPositiveInt(payload?.id);
  if (!id) return false;
  let st = userStateCache.get(id);
  if (!st || st.at < Date.now() - 60 * 1000) {
    const r = await pool.query(
      `SELECT "tokenVersion", "accountStatus",
              (SELECT COALESCE(array_agg(d.id), '{}') FROM "UserDevice" d WHERE d."userId" = u.id AND d."revokedAt" IS NOT NULL) AS revoked
         FROM "User" u WHERE u.id = $1`, [id]);
    if (!r.rows.length) { userStateCache.delete(id); return false; }
    st = { tv: r.rows[0].tokenVersion || 0, status: r.rows[0].accountStatus || 'ACTIVE', revoked: new Set((r.rows[0].revoked || []).map(Number)), at: Date.now() };
    userStateCache.set(id, st);
    if (payload.did) pool.query('UPDATE "UserDevice" SET "lastSeenAt" = NOW() WHERE id = $1', [payload.did]).catch(() => {});
  }
  if (payload.did && st.revoked?.has(Number(payload.did))) return false;
  return st.status === 'ACTIVE' && (payload.tv || 0) === st.tv;
};

const authenticateToken = async (req, res, next) => {
  if (!req.headers.authorization) {
    return res.status(401).json({ error: 'Non authentifié' });
  }
  const token = extractBearer(req);
  let payload;
  try {
    if (!token) throw new Error('missing');
    payload = verifyToken(token);
  } catch (error) {
    return res.status(401).json({ error: 'Token invalide' });
  }
  try {
    if (!(await sessionStillValid(payload))) return res.status(401).json({ error: 'Session expirée, reconnecte-toi.' });
  } catch (e) {
    console.error('Vérification de session:', e.message);
    return res.status(503).json({ error: 'Service momentanément indisponible' });
  }
  req.user = payload;
  next();
};

// Authentification optionnelle : renseigne req.user si un token valide est fourni.
const optionalAuth = async (req, res, next) => {
  const token = extractBearer(req);
  if (token) {
    try {
      const payload = verifyToken(token);
      req.user = (await sessionStillValid(payload)) ? payload : undefined;
    } catch {
      req.user = undefined;
    }
  }
  next();
};

const getDbRole = async (userId) => {
  const id = toPositiveInt(userId);
  if (!id) return null;
  const result = await pool.query('SELECT role FROM "User" WHERE id = $1', [id]);
  return result.rows[0]?.role || null;
};

// Le rôle est vérifié en base, pas seulement dans le token.
const isAdmin = async (req, res, next) => {
  try {
    const role = await getDbRole(req.user?.id);
    if (role !== 'ADMIN') {
      return res.status(403).json({ error: 'Accès réservé aux administrateurs' });
    }
    next();
  } catch (error) {
    console.error('Erreur vérification admin:', error.message);
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

// ============================================================
// MIDDLEWARES GLOBAUX
// ============================================================

app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains'
  });
  next();
});

app.use(cors({
  origin: ['https://sonimusic.online', 'https://www.sonimusic.online', 'https://sonimusic-web.onrender.com', 'http://localhost:5173', 'https://sonimusic-1.onrender.com'],
  credentials: true,
  exposedHeaders: ['Content-Disposition'],
}));
app.use(express.json({ limit: '1mb' }));
app.use(gzipResponses());
// Pages publiques identiques pour tout le monde : calculées une fois, servies pendant quelques secondes.
app.use(publicCache({
  '/api/charts/': 60, '/api/songs': 30, '/api/artists': 60, '/api/albums': 60,
  '/api/store/songs': 30, '/api/store/releases': 30, '/api/announcements': 60,
  '/api/settings/currency': 300, '/api/beats/meta': 300,
}));

// ============================================================
// ROUTE DE SANTÉ
// ============================================================
// Réveil du serveur : ne touche pas la base (qui peut ainsi se rendormir), sert aux pings de maintien en éveil.
app.get('/api/ping', (req, res) => { res.set('Cache-Control', 'no-store').json({ ok: true }); });

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT NOW()');
    res.json({ status: 'OK', message: 'DANBE MUSIC API is running', database: 'connected' });
  } catch (error) {
    console.error('Erreur health check DB:', error.message);
    res.json({ status: 'OK', message: 'DANBE MUSIC API is running', database: 'error' });
  }
});

// ============================================================
// ROUTE D'ACCUEIL
// ============================================================
app.get('/', (req, res) => {
  res.json({
    message: 'DANBE MUSIC API',
    version: '2.0.0',
    endpoints: {
      health: '/api/health',
      login: '/api/auth/login',
      register: '/api/auth/register',
      me: '/api/auth/me',
      forgotPassword: '/api/auth/forgot-password',
      resetPassword: '/api/auth/reset-password',
      favorites: '/api/favorites/my-favorites',
      playlists: '/api/playlists',
      notifications: '/api/notifications',
      comments: '/api/comments',
      songs: '/api/songs',
      artists: '/api/artists',
      albums: '/api/albums',
      users: '/api/users/:id',
      profile: '/api/users/profile',
      profilePic: '/api/users/profile-pic'
    }
  });
});

// ============================================================
// ROUTES D'AUTHENTIFICATION
// ============================================================

app.post('/api/auth/register', registerLimiter, async (req, res) => {
  try {
    const { name, password, role, artistName, bio, country } = req.body || {};
    const email = normalizeEmail(req.body?.email);

    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Adresse email invalide' });
    }
    if (!isValidName(name)) {
      return res.status(400).json({ error: 'Le nom doit contenir entre 2 et 100 caractères' });
    }
    if (!isValidPassword(password)) {
      return res.status(400).json({ error: passwordProblem(password) });
    }
    const artistNameCheck = optionalString(artistName, 100);
    const bioCheck = optionalString(bio, 1000);
    const countryCheck = optionalString(country, 100);
    if (!artistNameCheck.ok || !bioCheck.ok || !countryCheck.ok) {
      return res.status(400).json({ error: 'Champs de profil invalides ou trop longs' });
    }

    // Seuls LISTENER, ARTIST et LABEL sont acceptés (jamais ADMIN).
    const safeRole = ALLOWED_ROLES.includes(role) ? role : 'LISTENER';
    if (safeRole === 'LABEL') {
      const labelName = (artistNameCheck.value || '').trim();
      if (labelName.length < 2) return res.status(400).json({ error: 'Indique le nom du label (2 caractères minimum).' });
      if (!(countryCheck.value || '').trim()) return res.status(400).json({ error: 'Indique le pays du label.' });
    }
    if (safeRole === 'BEATMAKER' && (artistNameCheck.value || '').trim().length < 2) return res.status(400).json({ error: 'Indique ton nom de beatmaker (2 caractères minimum).' });
    const cleanName = name.trim();
    const ph = cleanPhone(req.body?.phoneCountry, req.body?.phone, req.body?.phoneContactOk);
    if (ph.error) return res.status(400).json({ error: ph.error });

    const existing = await pool.query('SELECT id FROM "User" WHERE LOWER(email) = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'Cet email est déjà utilisé' });
    }
    const hashedPassword = await bcrypt.hash(password, 10);

    // Sans service d'email configuré, impossible de vérifier : le compte est validé directement.
    const needsVerification = Boolean(resend);
    const result = await pool.query(
      `INSERT INTO "User" (email, password, name, role, "artistName", bio, country, "emailVerified", community, "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
       RETURNING id, email, name, role`,
      [email, hashedPassword, cleanName, 'LISTENER', null, bioCheck.value || null, countryCheck.value || null, !needsVerification, null]
    );
    const newUser = result.rows[0];
    // Un compte artiste, beatmaker ou label s'ouvre sur demande, avec une preuve : on garde son choix en brouillon.
    if (safeRole !== 'LISTENER') await saveDraft(pool, newUser.id, { role: safeRole, artistName: artistNameCheck.value, community: req.body?.community, country: countryCheck.value }).catch((e) => console.error('Brouillon de demande:', e.message));
    if (ph.value) await pool.query('UPDATE "User" SET phone = $1, "phoneCountry" = $2, "phoneContactOk" = $3 WHERE id = $4', [ph.value.phone, ph.value.phoneCountry, ph.value.phoneContactOk, newUser.id]).catch((e) => console.error('Téléphone:', e.message));
    await assignHandle(pool, { id: newUser.id, name: cleanName, artistName: artistNameCheck.value }).catch(() => {});
    recordSignup(pool, newUser.id, req).catch(() => {});
    if (req.body?.ref) await linkReferral(pool, newUser.id, req.body.ref);

    if (needsVerification) {
      sendVerificationEmail({ ...newUser, name: cleanName }).then((verifyUrl) => { if (verifyUrl) verifyApi.scheduleReminder(newUser, verifyUrl); }).catch((emailError) => {
        console.error('⚠️ Erreur envoi email de vérification:', emailError.message);
      });
      return res.status(201).json({
        success: true,
        requiresVerification: true,
        creatorPending: safeRole !== 'LISTENER' ? safeRole : null,
        message: 'Inscription réussie ! Vérifiez votre boîte mail pour activer votre compte.',
        user: newUser
      });
    }

    const token = signToken(newUser);
    res.status(201).json({ success: true, creatorPending: safeRole !== 'LISTENER' ? safeRole : null, message: 'Inscription réussie !', token, user: newUser });
  } catch (error) {
    console.error('Erreur inscription:', error);
    res.status(500).json({ error: 'Erreur lors de l\'inscription' });
  }
});

// ============================================================
// VÉRIFICATION DE L'ADRESSE EMAIL
// ============================================================

const VERIFICATION_TTL_MS = 48 * 60 * 60 * 1000;

// Crée un nouveau lien de vérification (seul le hash est stocké) et renvoie son adresse.
async function issueVerifyLink(user, ttlMs = VERIFICATION_TTL_MS) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  await pool.query(
    `UPDATE "User" SET "verificationToken" = $1, "verificationTokenExpiry" = $2 WHERE id = $3`,
    [hashResetToken(rawToken), new Date(Date.now() + ttlMs), user.id]
  );
  return `${FRONTEND_URL}/verify?token=${rawToken}&email=${encodeURIComponent(user.email)}`;
}

// Envoie le lien de vérification et renvoie l'adresse du lien (pour le rappel de 60 secondes).
async function sendVerificationEmail(user) {
  const verifyUrl = await issueVerifyLink(user);
  const ok = await sendEmail({ to: user.email, ...verifyEmailTpl({ name: user.artistName || user.name, role: user.role, url: verifyUrl }) });
  return ok ? verifyUrl : null;
}

app.post('/api/auth/verify', resetLimiter, async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const { token } = req.body || {};
    if (!email || typeof token !== 'string' || token.length === 0 || token.length > 200) {
      return res.status(400).json({ error: 'Lien de vérification invalide ou expiré' });
    }
    const result = await pool.query(
      `UPDATE "User" SET "emailVerified" = true, "verificationToken" = NULL, "verificationTokenExpiry" = NULL, "updatedAt" = NOW()
       WHERE LOWER(email) = $1 AND "verificationToken" = $2
         AND ("verificationTokenExpiry" IS NULL OR "verificationTokenExpiry" > NOW())
       RETURNING id, email, name, role, "artistName"`,
      [email, hashResetToken(token)]
    );
    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'Lien de vérification invalide ou expiré. Connectez-vous pour recevoir un nouveau lien.' });
    }
    const vu = result.rows[0];
    sendEmail({ to: vu.email, ...welcomeTpl({ name: vu.artistName || vu.name, role: vu.role }) }).catch(() => {});
    res.json({ success: true, verified: true, message: 'Email vérifié avec succès !' });
  } catch (error) {
    console.error('Erreur vérification email:', error.message);
    res.status(500).json({ error: 'Erreur lors de la vérification' });
  }
});

app.post('/api/auth/login', loginLimiter, async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const { password } = req.body || {};
    if (!email || typeof password !== 'string' || password.length === 0) {
      return res.status(401).json({ error: BAD_LOGIN });
    }
    const result = await pool.query('SELECT * FROM "User" WHERE LOWER(email) = $1', [email]);
    if (result.rows.length === 0) {
      return res.status(401).json({ error: BAD_LOGIN });
    }
    const user = result.rows[0];
    const locked = securityApi.lockMessage(user);
    if (locked) return res.status(429).json({ error: locked });
    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      await securityApi.onBadPassword(user, req).catch((e) => console.error('Sécurité connexion:', e.message));
      // Même message pour tous les comptes (on ne révèle pas si l'adresse existe).
      return res.status(401).json({ error: BAD_LOGIN });
    }
    if (user.emailVerified === false) {
      // Mot de passe correct mais email non confirmé : on renvoie un nouveau lien.
      if (resend) {
        sendVerificationEmail(user).catch((emailError) => {
          console.error('⚠️ Erreur renvoi email de vérification:', emailError.message);
        });
      }
      return res.status(403).json({
        error: 'Veuillez vérifier votre email avant de vous connecter. Un nouveau lien vient de vous être envoyé.',
        requiresVerification: true
      });
    }
    const step = await securityApi.afterPassword(user, req);
    if (step.block) return res.status(403).json({ error: step.block });
    if (step.challenge) return res.json({ success: false, twoFactorRequired: true, ...step.challenge });
    const lifecycle = accountDeps.onLogin ? await accountDeps.onLogin(user) : { restored: false };
    const token = signToken(user, step.deviceId);
    res.json({
      success: true,
      token,
      restored: lifecycle.restored,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        artistName: user.artistName || null,
        profilePic: user.profilePic || null
      }
    });
  } catch (error) {
    console.error('Erreur connexion:', error);
    res.status(500).json({ error: 'Erreur lors de la connexion' });
  }
});

app.get('/api/auth/me', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, email, name, role, "artistName", bio, country, city, "profilePic", "emailVerified", "createdAt",
              socials, whatsapp, "whatsappPublic", website, "pinnedSongIds", "emailNews", "labelVerified", handle, "passwordSet"
       FROM "User" WHERE id = $1`,
      [req.user.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Utilisateur non trouvé' });
    const { passwordSet, ...me } = result.rows[0];
    res.json({ ...me, hasPassword: passwordSet !== false });
  } catch (error) {
    console.error('Erreur /me:', error);
    res.status(401).json({ error: 'Token invalide' });
  }
});

// ============================================================
// MOT DE PASSE OUBLIÉ AVEC RESEND
// ============================================================

const FORGOT_PASSWORD_RESPONSE = {
  success: true,
  message: 'Si un compte existe avec cet email, un lien de réinitialisation vous a été envoyé.'
};

// Jeton « sans état » : signé avec le secret du serveur et lié au mot de passe actuel.
// Plusieurs e-mails demandés à la suite restent donc tous valables (2 h), et le lien meurt dès que le mot de passe change.
const RESET_TTL_MS = 2 * ONE_HOUR;
const resetSig = (id, exp, passwordHash) => crypto.createHmac('sha256', JWT_SECRET).update(`reset:${id}:${exp}:${passwordHash}`).digest('hex');
const makeResetToken = (u) => { const exp = Date.now() + RESET_TTL_MS; return `${exp}.${resetSig(u.id, exp, u.password)}`; };
const resetTokenValid = (u, token) => {
  const [expStr, sig] = String(token).split('.');
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now() || !sig || sig.length !== 64) return false;
  const good = Buffer.from(resetSig(u.id, exp, u.password));
  const got = Buffer.from(sig);
  return good.length === got.length && crypto.timingSafeEqual(good, got);
};

const processForgotPassword = async (email) => {
  const userResult = await pool.query('SELECT id, email, name, password FROM "User" WHERE LOWER(email) = $1', [email]);
  if (userResult.rows.length === 0) return;

  const user = userResult.rows[0];
  const resetUrl = `${FRONTEND_URL}/reset-password?token=${makeResetToken(user)}&email=${encodeURIComponent(user.email)}`;

  await sendEmail({ to: user.email, ...resetPasswordTpl({ name: user.name, url: resetUrl }) });
};

app.post('/api/auth/forgot-password', forgotLimiter, (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Adresse email invalide' });
  }

  // Réponse identique que le compte existe ou non, envoyée sans attendre l'email.
  res.json(FORGOT_PASSWORD_RESPONSE);

  processForgotPassword(email).catch((error) => {
    console.error('❌ Erreur forgot-password:', error.message);
  });
});

// ============================================================
// RÉINITIALISATION DU MOT DE PASSE
// ============================================================

app.post('/api/auth/reset-password', resetLimiter, async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const { token, newPassword } = req.body || {};
    if (!email || typeof token !== 'string' || token.length === 0 || token.length > 200) {
      return res.status(400).json({ error: 'Token invalide ou expiré' });
    }
    if (!isValidPassword(newPassword)) {
      return res.status(400).json({ error: passwordProblem(newPassword) });
    }
    const userResult = await pool.query('SELECT id, password FROM "User" WHERE LOWER(email) = $1', [email]);
    const user = userResult.rows[0];
    if (!user || !resetTokenValid(user, token)) {
      return res.status(400).json({ error: 'Lien invalide ou expiré. Demande un nouveau lien.' });
    }
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await pool.query(
      `UPDATE "User" SET password = $1, "passwordSet" = true, "resetToken" = NULL, "resetTokenExpiry" = NULL, "emailVerified" = true, "tokenVersion" = "tokenVersion" + 1, "failedLogins" = 0, "lockedUntil" = NULL, "updatedAt" = NOW() WHERE id = $2`,
      [hashedPassword, user.id]
    );
    invalidateUserCache(user.id);
    res.json({ success: true, message: 'Mot de passe réinitialisé avec succès !' });
  } catch (error) {
    console.error('Erreur reset-password:', error);
    res.status(500).json({ error: 'Erreur lors de la réinitialisation' });
  }
});

// ============================================================
// ROUTES SONGS
// ============================================================

app.get('/api/songs', async (req, res) => {
  try {
    const result = await pool.query(`${SONG_SELECT}
      WHERE s.status = 'ACCEPTED' ORDER BY s."createdAt" DESC, s.id ASC LIMIT 50
    `);
    res.json(result.rows.map(withArtist));
  } catch (error) {
    console.error('Erreur récupération musiques:', error);
    res.status(500).json({ error: 'Erreur lors de la récupération des musiques' });
  }
});

app.get('/api/songs/:id', optionalAuth, async (req, res) => {
  try {
    const id = toPositiveInt(req.params.id);
    if (!id) return res.status(404).json({ error: 'Musique non trouvée' });
    const result = await pool.query(`${SONG_SELECT} WHERE s.id = $1`, [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Musique non trouvée' });
    const song = withArtist(result.rows[0]);

    // Un morceau non validé n'est visible que par son artiste ou un admin.
    if (song.status !== 'ACCEPTED') {
      const requesterId = toPositiveInt(req.user?.id);
      const isOwner = requesterId !== null && requesterId === Number(song.artistId);
      const isAdminUser = !isOwner && requesterId !== null && (await getDbRole(requesterId)) === 'ADMIN';
      if (!isOwner && !isAdminUser) {
        return res.status(404).json({ error: 'Musique non trouvée' });
      }
    }
    res.json(song);
  } catch (error) {
    console.error('Erreur récupération musique:', error);
    res.status(500).json({ error: 'Erreur lors de la récupération de la musique' });
  }
});

// ============================================================
// ROUTES ARTISTES
// ============================================================

app.get('/api/artists', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT id, name, "artistName", bio, country, "profilePic", community
      FROM "User" WHERE role = 'ARTIST' AND "accountStatus" = 'ACTIVE' ORDER BY name
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Erreur récupération artistes:', error);
    res.status(500).json({ error: 'Erreur lors de la récupération des artistes' });
  }
});

// Artistes fondateurs (badge donné à la main par l'équipe) : section de l'accueil.
app.get('/api/artists/founders', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT id, name, "artistName", handle, "profilePic", "founderSince"
      FROM "User" WHERE founder = true AND role IN ('ARTIST', 'LABEL') AND "accountStatus" = 'ACTIVE'
        AND COALESCE(handle, '') <> 'sonimusic'
      ORDER BY "founderSince" NULLS LAST, id LIMIT 24
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Erreur artistes fondateurs:', error);
    res.status(500).json({ error: 'Erreur lors de la récupération des artistes fondateurs' });
  }
});

app.get('/api/artists/:id', async (req, res) => {
  try {
    const id = toPositiveInt(req.params.id);
    if (!id) return res.status(404).json({ error: 'Artiste non trouvé' });
    const artistResult = await pool.query(`
      SELECT id, name, "artistName", bio, country, "profilePic"
      FROM "User" WHERE id = $1 AND role = 'ARTIST' AND "accountStatus" = 'ACTIVE'
    `, [id]);
    if (artistResult.rows.length === 0) return res.status(404).json({ error: 'Artiste non trouvé' });
    const songsResult = await pool.query(`
      SELECT * FROM "Song" WHERE "artistId" = $1 AND status = 'ACCEPTED' ORDER BY "createdAt" DESC
    `, [id]);
    const artist = artistResult.rows[0];
    artist.songs = songsResult.rows;
    artist.stats = { totalSongs: songsResult.rows.length, totalPlays: 0, totalFavorites: 0 };
    res.json(artist);
  } catch (error) {
    console.error('Erreur récupération artiste:', error);
    res.status(500).json({ error: 'Erreur lors de la récupération de l\'artiste' });
  }
});

// ============================================================
// ROUTES ALBUMS
// ============================================================

app.get('/api/albums', async (req, res) => {
  try {
    // Aucun album publié pour l'instant (les albums seront gérés par les artistes et labels).
    const albums = [];
    res.json(albums);
  } catch (error) {
    console.error('Erreur récupération albums:', error);
    res.status(500).json({ error: 'Erreur lors de la récupération des albums' });
  }
});

// ============================================================
// ROUTES USERS
// ============================================================

app.get('/api/users/:id', optionalAuth, async (req, res) => {
  try {
    const id = toPositiveInt(req.params.id);
    if (!id) return res.status(404).json({ error: 'Utilisateur non trouvé' });
    const result = await pool.query(
      `SELECT id, email, name, role, "artistName", handle, bio, country, city, "profilePic", "createdAt", socials, website, "labelVerified", ${certSql('"User"')} AS verified, verified AS "teamVerified", founder, "founderNote", "founderSince",
              CASE WHEN "whatsappPublic" THEN whatsapp END AS whatsapp
         FROM "User" WHERE id = $1 AND "accountStatus" = 'ACTIVE'`,
      [id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Utilisateur non trouvé' });
    const user = result.rows[0];

    // L'email n'est visible que par l'utilisateur lui-même ou un admin.
    const requesterId = toPositiveInt(req.user?.id);
    const isSelf = requesterId !== null && requesterId === id;
    const canSeeEmail = isSelf || (requesterId !== null && (await getDbRole(requesterId)) === 'ADMIN');
    if (!canSeeEmail) delete user.email;

    res.json(user);
  } catch (error) {
    console.error('Erreur récupération utilisateur:', error);
    res.status(500).json({ error: 'Erreur lors de la récupération de l\'utilisateur' });
  }
});

// ============================================================
// ROUTES GESTION DE PROFIL
// ============================================================

app.put('/api/users/profile-pic', authenticateToken, async (req, res) => {
  try {
    const { profilePic } = req.body || {};
    if (!profilePic) return res.status(400).json({ error: 'URL de la photo requise' });
    if (!isValidProfilePicUrl(profilePic)) {
      return res.status(400).json({ error: 'URL de la photo invalide (http, https ou chemin relatif, 500 caractères max)' });
    }
    const result = await pool.query(
      `UPDATE "User" SET "profilePic" = $1, "updatedAt" = NOW() WHERE id = $2
       RETURNING id, email, name, "profilePic", role`,
      [profilePic, req.user.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Utilisateur non trouvé' });
    res.json({ success: true, message: 'Photo de profil mise à jour', user: result.rows[0] });
  } catch (error) {
    console.error('Erreur mise à jour photo:', error);
    res.status(500).json({ error: 'Erreur lors de la mise à jour de la photo' });
  }
});

// PUT /api/users/profile : voir accounts.js (profil complet).

// ============================================================
// ROUTES FAVORIS
// ============================================================

app.get('/api/favorites/my-favorites', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(`${SONG_SELECT}
      JOIN "Favorite" f ON f."songId" = s.id
      WHERE f."userId" = $1 AND s.status = 'ACCEPTED' ORDER BY f."createdAt" DESC
    `, [req.user.id]);
    res.json(result.rows.map(withArtist));
  } catch (error) {
    console.error('Erreur favoris:', error);
    res.status(500).json({ error: 'Erreur lors de la récupération des favoris' });
  }
});

app.post('/api/favorites/toggle', authenticateToken, async (req, res) => {
  try {
    const songId = toPositiveInt(req.body?.songId);
    if (!songId) return res.status(400).json({ error: 'songId invalide' });
    const songCheck = await pool.query(`SELECT id FROM "Song" WHERE id = $1 AND status = 'ACCEPTED'`, [songId]);
    if (songCheck.rows.length === 0) return res.status(404).json({ error: 'Musique non trouvée' });
    const existing = await pool.query('SELECT * FROM "Favorite" WHERE "userId" = $1 AND "songId" = $2', [req.user.id, songId]);
    if (existing.rows.length > 0) {
      await pool.query('DELETE FROM "Favorite" WHERE "userId" = $1 AND "songId" = $2', [req.user.id, songId]);
      res.json({ liked: false, message: 'Retiré des favoris' });
    } else {
      await pool.query('INSERT INTO "Favorite" ("userId", "songId", "createdAt") VALUES ($1, $2, NOW())', [req.user.id, songId]);
      res.json({ liked: true, message: 'Ajouté aux favoris' });
      const song = (await pool.query('SELECT title, "artistId" FROM "Song" WHERE id = $1', [songId])).rows[0];
      if (song?.artistId) {
        notify(pool, song.artistId, { type: 'like', title: 'Nouveau j’aime', message: `${await nameOf(pool, req.user.id)} aime « ${song.title} ».`,
          link: `/song/${songId}`, actorId: req.user.id, dedupeKey: `like:${req.user.id}:${songId}` });
      }
    }
  } catch (error) {
    console.error('Erreur toggle favori:', error);
    res.status(500).json({ error: 'Erreur lors du toggle du favori' });
  }
});

// ============================================================
// ROUTES PLAYLISTS
// ============================================================

app.get('/api/playlists/my', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(`SELECT p.*, (SELECT COUNT(*)::int FROM "PlaylistSong" ps WHERE ps."playlistId" = p.id) AS "songCount" FROM "Playlist" p WHERE p."userId" = $1 ORDER BY p."createdAt" DESC`, [req.user.id]);
    res.json(result.rows);
  } catch (error) {
    console.error('Erreur playlists:', error);
    res.status(500).json({ error: 'Erreur lors de la récupération des playlists' });
  }
});

app.post('/api/playlists', authenticateToken, async (req, res) => {
  try {
    const { name, description, isPublic } = req.body || {};
    if (!name) return res.status(400).json({ error: 'Nom requis' });
    const result = await pool.query(
      `INSERT INTO "Playlist" (name, description, "isPublic", "userId", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, NOW(), NOW()) RETURNING *`,
      [name, description || '', isPublic !== false, req.user.id]
    );
    res.json({ success: true, playlist: result.rows[0] });
  } catch (error) {
    console.error('Erreur création playlist:', error);
    res.status(500).json({ error: 'Erreur lors de la création de la playlist' });
  }
});

app.post('/api/playlists/:id/add-song', authenticateToken, async (req, res) => {
  try {
    const playlistId = parseInt(req.params.id);
    const { songId } = req.body || {};
    const playlistCheck = await pool.query('SELECT * FROM "Playlist" WHERE id = $1 AND "userId" = $2', [playlistId, req.user.id]);
    if (playlistCheck.rows.length === 0) return res.status(404).json({ error: 'Playlist non trouvée' });
    const existing = await pool.query('SELECT * FROM "PlaylistSong" WHERE "playlistId" = $1 AND "songId" = $2', [playlistId, songId]);
    if (existing.rows.length === 0) {
      await pool.query('INSERT INTO "PlaylistSong" ("playlistId", "songId", "addedAt") VALUES ($1, $2, NOW())', [playlistId, songId]);
    }
    res.json({ success: true });
  } catch (error) {
    console.error('Erreur ajout à playlist:', error);
    res.status(500).json({ error: 'Erreur lors de l\'ajout à la playlist' });
  }
});

// Détail d'une playlist : la sienne, ou une playlist publique.
app.get('/api/playlists/:id', optionalAuth, async (req, res) => {
  try {
    const playlistId = parseInt(req.params.id, 10);
    const p = (await pool.query(
      `SELECT p.*, COALESCE(u."artistName", u.name) AS "ownerName" FROM "Playlist" p LEFT JOIN "User" u ON u.id = p."userId" WHERE p.id = $1`, [playlistId],
    )).rows[0];
    if (!p || (!p.isPublic && p.userId !== req.user?.id)) return res.status(404).json({ error: 'Playlist introuvable' });
    const songs = (await pool.query(`${SONG_SELECT}
      JOIN "PlaylistSong" ps ON ps."songId" = s.id
      WHERE ps."playlistId" = $1 AND s.status = 'ACCEPTED' ORDER BY ps."addedAt" ASC`, [playlistId])).rows.map(withArtist);
    res.json({ ...p, isOwner: p.userId === req.user?.id, songs });
  } catch (error) {
    console.error('Erreur détail playlist:', error);
    res.status(500).json({ error: 'Erreur lors de la récupération de la playlist' });
  }
});

app.delete('/api/playlists/:id/songs/:songId', authenticateToken, async (req, res) => {
  try {
    const playlistId = parseInt(req.params.id, 10);
    const own = await pool.query('SELECT 1 FROM "Playlist" WHERE id = $1 AND "userId" = $2', [playlistId, req.user.id]);
    if (!own.rows.length) return res.status(404).json({ error: 'Playlist introuvable' });
    await pool.query('DELETE FROM "PlaylistSong" WHERE "playlistId" = $1 AND "songId" = $2', [playlistId, parseInt(req.params.songId, 10)]);
    res.json({ success: true });
  } catch (error) {
    console.error('Erreur retrait playlist:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

app.delete('/api/playlists/:id', authenticateToken, async (req, res) => {
  try {
    const playlistId = parseInt(req.params.id);
    await pool.query('DELETE FROM "Playlist" WHERE id = $1 AND "userId" = $2', [playlistId, req.user.id]);
    res.json({ success: true });
  } catch (error) {
    console.error('Erreur suppression playlist:', error);
    res.status(500).json({ error: 'Erreur lors de la suppression de la playlist' });
  }
});

// ============================================================
// ROUTES NOTIFICATIONS
// ============================================================

// Routes : voir notify.js (registerNotificationRoutes).

// ============================================================
// ROUTES COMMENTAIRES
// ============================================================

const REACTIONS = ['like', 'love', 'haha', 'wow', 'sad', 'angry'];

app.get('/api/comments', optionalAuth, async (req, res) => {
  try {
    const songId = toPositiveInt(req.query.songId);
    if (!songId) return res.status(400).json({ error: 'SongId requis' });
    const me = req.user?.id || 0;
    const result = await pool.query(`
      SELECT c.id, c.content, c."userId", c."songId", c."parentId", c."createdAt", c."editedAt",
             COALESCE(u."artistName", u.name) as "userName", u.role as "userRole", u."profilePic" as "userProfilePic",
             COALESCE((SELECT jsonb_object_agg(r.type, r.n) FROM (SELECT type, COUNT(*)::int AS n FROM "CommentReaction" WHERE "commentId" = c.id GROUP BY type) r), '{}'::jsonb) AS reactions,
             (SELECT type FROM "CommentReaction" WHERE "commentId" = c.id AND "userId" = $2) AS "myReaction"
      FROM "Comment" c JOIN "User" u ON c."userId" = u.id
      WHERE c."songId" = $1 ORDER BY c."createdAt" DESC LIMIT 500
    `, [songId, me]);
    const commentMap = {};
    const rootComments = [];
    result.rows.forEach(c => {
      const total = Object.values(c.reactions || {}).reduce((n, v) => n + v, 0);
      commentMap[c.id] = { ...c, name: c.userName, profilePic: c.userProfilePic, likes: total, replies: [] };
    });
    result.rows.forEach(c => {
      if (c.parentId && commentMap[c.parentId]) {
        commentMap[c.parentId].replies.unshift(commentMap[c.id]);
      } else {
        rootComments.push(commentMap[c.id]);
      }
    });
    res.json(rootComments);
  } catch (error) {
    console.error('Erreur commentaires:', error);
    res.status(500).json({ error: 'Erreur lors de la récupération des commentaires' });
  }
});

// Modifier son commentaire (dans les 24 h).
app.put('/api/comments/:id', authenticateToken, async (req, res) => {
  try {
    const commentId = toPositiveInt(req.params.id);
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (!content || content.length > 1000) return res.status(400).json({ error: 'Le commentaire doit contenir entre 1 et 1000 caractères' });
    const c = (await pool.query('SELECT "userId", "createdAt" FROM "Comment" WHERE id = $1', [commentId])).rows[0];
    if (!c) return res.status(404).json({ error: 'Commentaire non trouvé' });
    if (c.userId !== req.user.id) return res.status(403).json({ error: 'Tu ne peux modifier que tes propres commentaires' });
    if (Date.now() - new Date(c.createdAt).getTime() > 24 * 3600 * 1000) return res.status(403).json({ error: 'Un commentaire ne peut plus être modifié après 24 heures' });
    await pool.query('UPDATE "Comment" SET content = $1, "editedAt" = NOW(), "updatedAt" = NOW() WHERE id = $2', [content, commentId]);
    res.json({ success: true });
  } catch (error) {
    console.error('Erreur modification commentaire:', error);
    res.status(500).json({ error: 'Erreur lors de la modification' });
  }
});

// Réagir à un commentaire (une réaction par personne ; même réaction = retrait).
app.post('/api/comments/:id/react', authenticateToken, async (req, res) => {
  try {
    const commentId = toPositiveInt(req.params.id);
    const type = String(req.body?.type || '');
    if (!REACTIONS.includes(type)) return res.status(400).json({ error: 'Réaction inconnue' });
    const exists = await pool.query('SELECT 1 FROM "Comment" WHERE id = $1', [commentId]);
    if (!exists.rowCount) return res.status(404).json({ error: 'Commentaire non trouvé' });
    const cur = (await pool.query('SELECT type FROM "CommentReaction" WHERE "commentId" = $1 AND "userId" = $2', [commentId, req.user.id])).rows[0];
    if (cur?.type === type) {
      await pool.query('DELETE FROM "CommentReaction" WHERE "commentId" = $1 AND "userId" = $2', [commentId, req.user.id]);
    } else {
      await pool.query(
        `INSERT INTO "CommentReaction" ("commentId", "userId", type) VALUES ($1,$2,$3)
         ON CONFLICT ("commentId", "userId") DO UPDATE SET type = EXCLUDED.type, "createdAt" = NOW()`, [commentId, req.user.id, type]);
    }
    if (cur?.type !== type) {
      const c = (await pool.query('SELECT "userId", "songId", content FROM "Comment" WHERE id = $1', [commentId])).rows[0];
      if (c) notify(pool, c.userId, { type: 'reaction', title: 'Réaction à ton commentaire', message: `${await nameOf(pool, req.user.id)} a réagi à « ${String(c.content).slice(0, 80)} »`, link: `/song/${c.songId}#c${commentId}`, actorId: req.user.id, dedupeKey: `react:${req.user.id}:${commentId}` });
    }
    const { rows } = await pool.query('SELECT type, COUNT(*)::int AS n FROM "CommentReaction" WHERE "commentId" = $1 GROUP BY type', [commentId]);
    const reactions = Object.fromEntries(rows.map((r) => [r.type, r.n]));
    res.json({ success: true, reactions, myReaction: cur?.type === type ? null : type });
  } catch (error) {
    console.error('Erreur réaction commentaire:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

app.post('/api/comments', authenticateToken, async (req, res) => {
  try {
    if (await featureOff(pool, req.user.id, 'COMMENT')) return res.status(403).json({ error: FEATURE_OFF_MSG });
    const { content } = req.body || {};
    const songId = toPositiveInt(req.body?.songId);
    if (!songId || !content) return res.status(400).json({ error: 'SongId et contenu requis' });

    let parentId = null;
    if (req.body.parentId !== undefined && req.body.parentId !== null && req.body.parentId !== '') {
      parentId = toPositiveInt(req.body.parentId);
      if (!parentId) return res.status(400).json({ error: 'parentId invalide' });
    }
    if (typeof content !== 'string' || content.trim().length < 1 || content.length > 1000) {
      return res.status(400).json({ error: 'Le commentaire doit contenir entre 1 et 1000 caractères' });
    }

    const userResult = await pool.query('SELECT id, name, "profilePic" FROM "User" WHERE id = $1', [req.user.id]);
    const user = userResult.rows[0];
    if (!user) return res.status(401).json({ error: 'Token invalide' });

    const result = await pool.query(
      `INSERT INTO "Comment" (content, "userId", "songId", "parentId", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, NOW(), NOW()) RETURNING *`,
      [content, req.user.id, songId, parentId]
    );
    const newComment = {
      ...result.rows[0],
      userName: user.name,
      name: user.name,
      userProfilePic: user.profilePic,
      profilePic: user.profilePic,
      replies: [],
      likes: 0,
      likedBy: []
    };
    res.json({ success: true, comment: newComment });
    // Notifications : l'artiste du titre, et l'auteur du commentaire auquel on répond.
    const song = (await pool.query('SELECT title, "artistId" FROM "Song" WHERE id = $1', [songId])).rows[0];
    const who = await nameOf(pool, req.user.id);
    const excerpt = content.trim().slice(0, 120);
    let parentAuthor = null;
    if (parentId) {
      parentAuthor = (await pool.query('SELECT "userId" FROM "Comment" WHERE id = $1', [parentId])).rows[0]?.userId;
      if (parentAuthor) notify(pool, parentAuthor, { type: 'comment', title: 'Nouvelle réponse', message: `${who} a répondu à ton commentaire : « ${excerpt} »`, link: `/song/${songId}#c${result.rows[0].id}`, actorId: req.user.id });
    }
    if (song?.artistId && song.artistId !== parentAuthor) {
      notify(pool, song.artistId, { type: 'comment', title: 'Nouveau commentaire', message: `${who} a commenté « ${song?.title} » : « ${excerpt} »`, link: `/song/${songId}#c${result.rows[0].id}`, actorId: req.user.id });
    }
  } catch (error) {
    console.error('Erreur ajout commentaire:', error);
    res.status(500).json({ error: 'Erreur lors de l\'ajout du commentaire' });
  }
});

// Ancienne route « j'aime » : conservée, elle bascule la réaction « like ».
app.post('/api/comments/:id/like', authenticateToken, async (req, res) => {
  try {
    const commentId = toPositiveInt(req.params.id);
    const exists = commentId && (await pool.query('SELECT 1 FROM "Comment" WHERE id = $1', [commentId])).rowCount;
    if (!exists) return res.status(404).json({ error: 'Commentaire non trouvé' });
    const del = await pool.query(`DELETE FROM "CommentReaction" WHERE "commentId" = $1 AND "userId" = $2 AND type = 'like'`, [commentId, req.user.id]);
    if (!del.rowCount) {
      await pool.query(`INSERT INTO "CommentReaction" ("commentId", "userId", type) VALUES ($1,$2,'like')
        ON CONFLICT ("commentId", "userId") DO UPDATE SET type = 'like'`, [commentId, req.user.id]);
    }
    const n = (await pool.query('SELECT COUNT(*)::int AS n FROM "CommentReaction" WHERE "commentId" = $1', [commentId])).rows[0].n;
    res.json({ success: true, likes: n, liked: !del.rowCount });
  } catch (error) {
    console.error('Erreur like commentaire:', error);
    res.status(500).json({ error: 'Erreur lors du like du commentaire' });
  }
});

app.delete('/api/comments/:id', authenticateToken, async (req, res) => {
  try {
    const commentId = toPositiveInt(req.params.id);
    if (!commentId) return res.status(404).json({ error: 'Commentaire non trouvé' });
    const commentResult = await pool.query('SELECT * FROM "Comment" WHERE id = $1', [commentId]);
    if (commentResult.rows.length === 0) return res.status(404).json({ error: 'Commentaire non trouvé' });
    const comment = commentResult.rows[0];
    const userRole = await getDbRole(req.user.id);
    if (comment.userId !== req.user.id && userRole !== 'ADMIN') {
      return res.status(403).json({ error: 'Non autorisé' });
    }
    await pool.query('DELETE FROM "Comment" WHERE id = $1', [commentId]);
    res.json({ success: true });
  } catch (error) {
    console.error('Erreur suppression commentaire:', error);
    res.status(500).json({ error: 'Erreur lors de la suppression du commentaire' });
  }
});

// ============================================================
// ADMIN - ROUTES
// ============================================================

app.get('/api/admin/songs/pending', authenticateToken, isAdmin, async (req, res) => {
  try {
    const result = await pool.query(`${SONG_SELECT}
      WHERE s.status = 'PENDING' ORDER BY s."createdAt" DESC
    `);
    res.json(result.rows.map(withArtist));
  } catch (error) {
    console.error('Erreur récupération musiques en attente:', error);
    res.status(500).json({ error: 'Erreur lors de la récupération des musiques en attente' });
  }
});

app.post('/api/admin/songs/:id/approve', authenticateToken, isAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await pool.query('UPDATE "Song" SET status = \'ACCEPTED\', "isVerified" = true WHERE id = $1', [id]);
    res.json({ success: true, message: 'Musique approuvée' });
  } catch (error) {
    console.error('Erreur approbation musique:', error);
    res.status(500).json({ error: 'Erreur lors de l\'approbation' });
  }
});

app.post('/api/admin/songs/:id/reject', authenticateToken, isAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await pool.query('UPDATE "Song" SET status = \'REJECTED\' WHERE id = $1', [id]);
    res.json({ success: true, message: 'Musique refusée' });
  } catch (error) {
    console.error('Erreur refus musique:', error);
    res.status(500).json({ error: 'Erreur lors du refus' });
  }
});

// ============================================================
// FONCTIONNALITÉS COMMUNAUTAIRES ET CLASSEMENTS
// ============================================================
registerFeatureRoutes(app, {
  pool, authenticateToken, optionalAuth, rateLimit, SONG_SELECT, withArtist, jwtSecret: JWT_SECRET
});
registerStudioRoutes(app, { pool, authenticateToken, SONG_SELECT, withArtist, rateLimit });
registerSupportRoutes(app, {
  pool, optionalAuth, authenticateToken, rateLimit, sendEmail, escapeHtml, normalizeEmail, isValidEmail,
  supportEmail: process.env.SUPPORT_EMAIL || 'contact@sonimusic.online'
});
registerReleaseRoutes(app, {
  pool, authenticateToken, rateLimit, sendEmail, escapeHtml,
  supportEmail: process.env.SUPPORT_EMAIL || 'contact@sonimusic.online',
  frontendUrl: FRONTEND_URL,
  publicApiUrl: (process.env.PUBLIC_API_URL || 'https://sonimusic-1.onrender.com').replace(/\/+$/, '')
});
registerLabelRoutes(app, { pool, authenticateToken, rateLimit, sendEmail, escapeHtml, frontendUrl: FRONTEND_URL, SONG_SELECT, withArtist });
registerProfileRoutes(app, { pool, authenticateToken, rateLimit });
Object.assign(accountDeps, {
  pool, authenticateToken, rateLimit, sendEmail, normalizeEmail, isValidEmail, isValidPassword, signToken,
  frontendUrl: FRONTEND_URL, jwtSecret: JWT_SECRET, invalidateUserCache, SONG_SELECT, withArtist,
  publicApiUrl: (process.env.PUBLIC_API_URL || 'https://sonimusic-1.onrender.com').replace(/\/+$/, ''),
});
const accountApi = registerAccountRoutes(app, accountDeps);
const verifyApi = registerVerifyReminders({
  pool, sendEmail, issueVerifyLink, latestNews: accountApi.latestNews, unsubUrl: accountApi.unsubUrl, publicApi: accountApi.publicApi,
  emailRoom: accountApi.emailRoom, disableJobs: process.env.DISABLE_JOBS === '1',
});
securityApi = registerSecurityRoutes(app, {
  pool, authenticateToken, rateLimit, sendEmail, signToken, invalidateUserCache, frontendUrl: FRONTEND_URL, jwtSecret: JWT_SECRET,
  sendPasswordReset: processForgotPassword, onLogin: (u) => (accountDeps.onLogin ? accountDeps.onLogin(u) : { restored: false }),
});
const adminApi = registerAdminRoutes(app, { pool, authenticateToken, sendEmail, invalidateUserCache, purgeUser: accountApi.purge, frontendUrl: FRONTEND_URL, liftSuspension: (u) => securityApi.liftSuspension(u) });
registerSpaceRoutes(app, { pool, authenticateToken, SONG_SELECT, withArtist });
registerKycRoutes(app, { pool, authenticateToken, rateLimit, sendEmail, frontendUrl: FRONTEND_URL, supportEmail: process.env.SUPPORT_EMAIL || 'contact@sonimusic.online' });
registerNotificationRoutes(app, { pool, authenticateToken });
registerChatRoutes(app, { pool, authenticateToken, rateLimit, sendEmail, frontendUrl: FRONTEND_URL, disableJobs: process.env.DISABLE_JOBS === '1' });
registerIdentityRoutes(app, { pool, authenticateToken, rateLimit, requireAdmin: adminApi.requireAdmin });
registerPublishingRoutes(app, { pool, authenticateToken, rateLimit, sendEmail, frontendUrl: FRONTEND_URL });
registerSocialRoutes(app, { pool, authenticateToken, optionalAuth, rateLimit });
registerProgramRoutes(app, { pool, authenticateToken, requireAdmin: adminApi.requireAdmin });
registerThemeRoutes(app, { pool, authenticateToken });
registerAtlasRoutes(app, { pool, rateLimit });
registerRoleRequests(app, { pool, authenticateToken, requireAdmin: adminApi.requireAdmin, rateLimit, sendEmail, invalidateUserCache, frontendUrl: FRONTEND_URL, secret: JWT_SECRET, rawImage: express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: 8 * 1024 * 1024 }) });
registerShareRoutes(app, { pool, rateLimit, frontendUrl: FRONTEND_URL, publicApiUrl: (process.env.PUBLIC_API_URL || 'https://sonimusic-1.onrender.com').replace(/\/+$/, '') });
registerMonetizeRoutes(app, { pool, authenticateToken, requireAdmin: adminApi.requireAdmin, rateLimit });
registerBrandRoutes(app, { pool, authenticateToken, requireAdmin: adminApi.requireAdmin });
registerBeatRoutes(app, { pool, authenticateToken, optionalAuth, rateLimit, sendEmail, frontendUrl: FRONTEND_URL, requireAdmin: adminApi.requireAdmin });
registerCallRoutes(app, { pool, authenticateToken, rateLimit });
registerPasskeyRoutes(app, { pool, authenticateToken, rateLimit, signToken, securityApi, accountDeps, frontendUrl: FRONTEND_URL });
registerAssistantRoutes(app, { pool, authenticateToken, rateLimit, requireAdmin: adminApi.requireAdmin, rawImage: express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: 4 * 1024 * 1024 }) });
registerOAuthRoutes(app, { pool, rateLimit, signToken, securityApi, accountDeps, assignHandle, recordSignup, linkReferral, normalizeEmail, frontendUrl: FRONTEND_URL, jwtSecret: JWT_SECRET });
registerBackupRoutes(app, { pool, authenticateToken, requireAdmin: adminApi.requireAdmin, disableJobs: process.env.DISABLE_JOBS === '1' });
registerDbBackupRoutes(app, { pool, authenticateToken, requireAdmin: adminApi.requireAdmin, disableJobs: process.env.DISABLE_JOBS === '1' });
registerStatementRoutes(app, { pool, authenticateToken, rateLimit, frontendUrl: FRONTEND_URL });
app.get('/api/admin/newsletter', authenticateToken, adminApi.requireAdmin, async (req, res) => {
  try { res.json(await accountApi.newsStats()); } catch (e) { console.error('Newsletter:', e.message); res.status(500).json({ error: 'Erreur serveur' }); }
});
app.post('/api/admin/newsletter/test', authenticateToken, adminApi.requireAdmin, rateLimit({ name: 'news-test', windowMs: 60 * 60 * 1000, max: 5 }), async (req, res) => {
  try { res.json(await accountApi.newsTest(req.user.id)); } catch (e) { console.error('Newsletter essai:', e.message); res.status(500).json({ error: 'Erreur serveur' }); }
});
registerHealthRoutes(app, { pool, authenticateToken, requireAdmin: adminApi.requireAdmin, rateLimit, sendEmail, frontendUrl: FRONTEND_URL, disableJobs: process.env.DISABLE_JOBS === '1' });
registerPostRoutes(app, { pool, authenticateToken, optionalAuth, requireAdmin: adminApi.requireAdmin, rateLimit });
registerOfficialRoutes(app, { pool, authenticateToken, optionalAuth, requireAdmin: adminApi.requireAdmin, rateLimit, SONG_SELECT, withArtist, disableJobs: process.env.DISABLE_JOBS === '1' });
registerMissionRoutes(app, { pool, authenticateToken, disableJobs: process.env.DISABLE_JOBS === '1' });
registerCollabRoutes(app, { pool, authenticateToken, rateLimit });
registerMailingRoutes(app, { pool, authenticateToken, requireAdmin: adminApi.requireAdmin, rateLimit, sendEmail, unsubUrl: accountApi.unsubUrl, publicApi: accountApi.publicApi });
registerReferralRoutes(app, { pool, authenticateToken, frontendUrl: FRONTEND_URL });
registerBadgeRoutes(app, { pool, authenticateToken, rateLimit, sendEmail, frontendUrl: FRONTEND_URL, disableJobs: process.env.DISABLE_JOBS === '1' });
registerPaymentRoutes(app, { pool, authenticateToken, rateLimit, sendEmail, frontendUrl: FRONTEND_URL, supportEmail: process.env.SUPPORT_EMAIL || 'contact@sonimusic.online', disableJobs: process.env.DISABLE_JOBS === '1' });

// ============================================================
// GESTIONNAIRE D'ERREURS FINAL (JSON)
// ============================================================
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Requête trop volumineuse' });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON invalide' });
  }
  console.error('Erreur non gérée:', err?.message || err);
  bump(pool, 'http5xx');
  if (res.headersSent) return next(err);
  res.status(err?.status && err.status >= 400 && err.status < 500 ? err.status : 500)
    .json({ error: 'Erreur serveur' });
});

// ============================================================
// DÉMARRAGE DU SERVEUR
// ============================================================
app.listen(PORT, () => {
  console.log('='.repeat(60));
  console.log('🎵 DANBE MUSIC API - Version 2.0 (avec Resend)');
  console.log('='.repeat(60));
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📡 Health check: /api/health`);
  console.log(`🔐 Login: /api/auth/login`);
  console.log(`🎵 Songs: /api/songs`);
  console.log(`🎤 Artists: /api/artists`);
  console.log(`💬 Comments: /api/comments`);
  console.log(`📸 Profile: /api/users/profile`);
  console.log(`📧 Email: Resend (${resend ? '✅ Configuré' : '❌ Non configuré'})`);
  console.log('='.repeat(60));

  // Vérification de la connexion à la base au démarrage (sans afficher l'URL).
  if (!process.env.DATABASE_URL) {
    console.error('🗄️ Base de données : ❌ DATABASE_URL non définie');
  } else {
    pool.query('SELECT 1')
      .then(() => {
        console.log('🗄️ Base de données : ✅ connectée');
        return ensureSchema(pool)
          .then(() => pool.query(FEATURES_SCHEMA_SQL + SUPPORT_SCHEMA_SQL + RELEASES_SCHEMA_SQL + LABEL_SCHEMA_SQL + ACCOUNTS_SCHEMA_SQL + SPACES_SCHEMA_SQL + ADMIN_SCHEMA_SQL + SECURITY_SCHEMA_SQL + KYC_SCHEMA_SQL + PAYMENTS_SCHEMA_SQL + BADGE_SCHEMA_SQL + PASSKEY_SCHEMA_SQL + NOTIFY_SCHEMA_SQL + CHAT_SCHEMA_SQL + IDENTITY_SCHEMA_SQL + PUBLISHING_SCHEMA_SQL + SOCIAL_SCHEMA_SQL + BEATS_SCHEMA_SQL + PROGRAM_SCHEMA_SQL + MONETIZE_SCHEMA_SQL + REFERRAL_SCHEMA_SQL + ASSISTANT_SCHEMA_SQL + RADIO_SCHEMA_SQL + BACKUP_SCHEMA_SQL + HEALTH_SCHEMA_SQL + POSTS_SCHEMA_SQL + MISSIONS_SCHEMA_SQL + COLLAB_SCHEMA_SQL + MAILING_SCHEMA_SQL + OFFICIAL_SCHEMA_SQL + COMMUNITY_SCHEMA_SQL + VERIFY_REMINDERS_SCHEMA_SQL + ROLE_REQUEST_SCHEMA_SQL + PHONE_SCHEMA_SQL + THEMES_SCHEMA_SQL + DBBACKUP_SCHEMA_SQL + STATEMENTS_SCHEMA_SQL))
          .then(() => backfillHandles(pool))
          .then(() => console.log('🗄️ Schéma : ✅ tables vérifiées'))
          .catch((err) => console.error('🗄️ Schéma : ❌ échec de l\'initialisation -', err.code || err.message));
      })
      .catch((err) => console.error('🗄️ Base de données : ❌ connexion impossible -', err.code || 'erreur inconnue'));
  }
});

process.on('uncaughtException', (error) => {
  console.error('💥 Uncaught Exception:', error);
});

process.on('unhandledRejection', (reason) => {
  console.error('💥 Unhandled Rejection:', reason);
});
