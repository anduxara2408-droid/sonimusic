// Compte utilisateur : profil complet, préférences, sécurité (e-mail, mot de passe),
// désactivation / suppression avec délai et rappels, e-mails de nouveautés.
import { cleanCommunity } from './community.js';
import crypto from 'crypto';
import { passwordProblem } from './password.js';
import bcrypt from 'bcryptjs';
import {
  deactivatedTpl, deletedTpl, deletionScheduledTpl, emailChangeConfirmTpl, emailChangeNoticeTpl,
  finalWarningTpl, newsTpl, passwordChangedTpl, reminderTpl, restoredTpl,
} from './emails.js';
import { buckets, deleteObject, storageConfigured } from './s3.js';
import { everyAligned } from './jobs.js';
import { limits } from './health.js';

export const ACCOUNTS_SCHEMA_SQL = `
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS whatsapp TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "whatsappPublic" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "contactEmail" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS website TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "pinnedSongIds" INTEGER[] NOT NULL DEFAULT '{}';
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "emailNews" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "tokenVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "accountStatus" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "closedAt" TIMESTAMPTZ;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "deleteAt" TIMESTAMPTZ;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "closeReason" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "reminderWeek" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "finalWarningSent" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastLoginAt" TIMESTAMPTZ;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "pendingEmail" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "pendingEmailToken" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "pendingEmailExpiry" TIMESTAMPTZ;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastNewsAt" TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS "User_accountStatus_idx" ON "User" ("accountStatus") WHERE "accountStatus" <> 'ACTIVE';
CREATE TABLE IF NOT EXISTS "AccountClosure" (
  id          SERIAL PRIMARY KEY,
  "userId"    INTEGER,
  role        TEXT,
  mode        TEXT NOT NULL,
  reason      TEXT,
  details     TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

export const CLOSE_REASONS = {
  pause: 'Je veux faire une pause',
  notifications: 'Je reçois trop de notifications',
  other_account: 'J’ai un autre compte',
  privacy: 'Je m’inquiète pour ma vie privée',
  not_useful: 'Je ne trouve pas ce que je cherche',
  bugs: 'Le site ne fonctionne pas bien pour moi',
  other: 'Autre raison',
};

const DELETE_GRACE_DAYS = 30;
const DEACTIVATE_MAX_DAYS = 90;
const DAY = 24 * 3600 * 1000;

// Réseaux acceptés : identifiant ou lien vers le bon domaine.
const SOCIALS = {
  facebook: { hosts: ['facebook.com', 'fb.com', 'm.facebook.com'], base: 'https://facebook.com/' },
  instagram: { hosts: ['instagram.com'], base: 'https://instagram.com/' },
  youtube: { hosts: ['youtube.com', 'youtu.be', 'm.youtube.com'], base: 'https://youtube.com/@' },
  tiktok: { hosts: ['tiktok.com', 'vm.tiktok.com'], base: 'https://tiktok.com/@' },
  snapchat: { hosts: ['snapchat.com'], base: 'https://snapchat.com/add/' },
  x: { hosts: ['x.com', 'twitter.com'], base: 'https://x.com/' },
  spotify: { hosts: ['open.spotify.com', 'spotify.com'], base: null },
  deezer: { hosts: ['deezer.com', 'deezer.page.link', 'link.deezer.com'], base: null },
  audiomack: { hosts: ['audiomack.com'], base: 'https://audiomack.com/' },
  boomplay: { hosts: ['boomplay.com', 'boomplaymusic.com'], base: null },
  soundcloud: { hosts: ['soundcloud.com'], base: 'https://soundcloud.com/' },
};

export const normalizeSocial = (key, value) => {
  const net = SOCIALS[key];
  const v = String(value || '').trim();
  if (!net || !v) return null;
  if (v.length > 200) throw new Error(`Lien ${key} trop long`);
  if (/^https?:\/\//i.test(v) || /^[\w.-]+\.[a-z]{2,}\//i.test(v)) {
    let u;
    try { u = new URL(/^https?:/i.test(v) ? v : `https://${v}`); } catch { throw new Error(`Lien ${key} invalide`); }
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (!net.hosts.some((h) => host === h || host.endsWith(`.${h}`))) throw new Error(`Le lien ${key} doit pointer vers ${net.hosts[0]}`);
    u.protocol = 'https:';
    return u.toString();
  }
  if (!net.base) throw new Error(`Colle le lien complet de ta page ${key}`);
  const handle = v.replace(/^@/, '');
  if (!/^[\w.-]{1,60}$/.test(handle)) throw new Error(`Identifiant ${key} invalide`);
  return net.base + handle;
};

export const normalizePhone = (value) => {
  const v = String(value || '').replace(/[\s.()-]/g, '');
  if (!v) return null;
  if (!/^\+?\d{8,15}$/.test(v)) throw new Error('Numéro WhatsApp invalide (8 à 15 chiffres, indicatif conseillé, ex. +222…)');
  return v.startsWith('+') ? v : (v.length === 8 ? `+222${v}` : `+${v}`);
};

const normalizeWebsite = (value) => {
  const v = String(value || '').trim();
  if (!v) return null;
  let u;
  try { u = new URL(/^https?:/i.test(v) ? v : `https://${v}`); } catch { throw new Error('Site web invalide'); }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) throw new Error('Site web invalide');
  return u.toString().slice(0, 200);
};

const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');

export function registerAccountRoutes(app, deps) {
  const {
    pool, authenticateToken, rateLimit, sendEmail, normalizeEmail, isValidEmail, isValidPassword,
    frontendUrl, jwtSecret, invalidateUserCache, SONG_SELECT, withArtist,
  } = deps;
  const sensitiveLimiter = rateLimit({ name: 'account-sensitive', windowMs: 15 * 60 * 1000, max: 10 });

  const getMe = async (id) => (await pool.query('SELECT * FROM "User" WHERE id = $1', [id])).rows[0];

  const publicUser = (u) => ({
    id: u.id, email: u.email, name: u.name, role: u.role, artistName: u.artistName, bio: u.bio, country: u.country, community: u.community || null,
    city: u.city, profilePic: u.profilePic, socials: u.socials || {}, whatsapp: u.whatsapp, whatsappPublic: u.whatsappPublic, contactEmail: u.contactEmail || '',
    website: u.website, pinnedSongIds: u.pinnedSongIds || [], emailNews: u.emailNews, emailVerified: u.emailVerified,
    pendingEmail: u.pendingEmail && u.pendingEmailExpiry > new Date() ? u.pendingEmail : null,
    labelVerified: u.labelVerified, createdAt: u.createdAt,
    handle: u.handle, handleChangedAt: u.handleChangedAt, hideFollowing: Boolean(u.hideFollowing),
    hasPassword: u.passwordSet !== false,
  });

  const unsubToken = (id) => crypto.createHmac('sha256', jwtSecret).update(`news:${id}`).digest('hex').slice(0, 32);
  const unsubUrl = (id, base) => `${base}/api/email/unsubscribe?u=${id}&t=${unsubToken(id)}`;

  // Masquer / réafficher les titres d'un compte fermé.
  const hideContent = (userId) => pool.query(`UPDATE "Song" SET status = 'ACCOUNT_HIDDEN' WHERE "artistId" = $1 AND status = 'ACCEPTED'`, [userId]);
  const showContent = (userId) => pool.query(`UPDATE "Song" SET status = 'ACCEPTED' WHERE "artistId" = $1 AND status = 'ACCOUNT_HIDDEN'`, [userId]);

  // ---------- Profil ----------
  app.get('/api/account', authenticateToken, async (req, res) => {
    const u = await getMe(req.user.id);
    if (!u) return res.status(404).json({ error: 'Compte introuvable' });
    let mySongs = [];
    if (u.role === 'ARTIST' || u.role === 'LABEL' || u.role === 'ADMIN') {
      mySongs = (await pool.query(`SELECT id, title, "coverArt", plays FROM "Song" WHERE "artistId" = $1 AND status = 'ACCEPTED' ORDER BY plays DESC NULLS LAST, id DESC LIMIT 200`, [u.id])).rows;
    }
    res.json({ user: publicUser(u), mySongs, closeReasons: CLOSE_REASONS });
  });

  app.put('/api/users/profile', authenticateToken, async (req, res) => {
    try {
      const u = await getMe(req.user.id);
      if (!u) return res.status(404).json({ error: 'Compte introuvable' });
      const b = req.body || {};
      const text = (v, max, label, min = 0) => {
        if (v === undefined) return undefined;
        const s = String(v ?? '').trim();
        if (s.length > max) throw new Error(`${label} : ${max} caractères maximum`);
        if (min && s.length < min) throw new Error(`${label} : ${min} caractères minimum`);
        return s || null;
      };
      const name = text(b.name, 100, 'Nom', 2);
      const isCreator = ['ARTIST', 'LABEL', 'BEATMAKER', 'ADMIN'].includes(u.role);
      const artistName = isCreator ? text(b.artistName, 100, u.role === 'LABEL' ? 'Nom du label' : u.role === 'BEATMAKER' ? 'Nom de beatmaker' : 'Nom d’artiste', 2) : undefined;
      if (isCreator && b.artistName !== undefined && !artistName) throw new Error(u.role === 'LABEL' ? 'Le nom du label est obligatoire' : 'Le nom d’artiste est obligatoire');
      const bio = text(b.bio, 1500, 'Bio');
      const country = text(b.country, 100, 'Pays');
      const city = text(b.city, 100, 'Ville');
      // Les comptes auditeurs n'ont aucun lien public (ni réseaux, ni site, ni e-mail de contact).
      const publicLinks = u.role !== 'LISTENER';
      const whatsapp = b.whatsapp === undefined ? undefined : normalizePhone(b.whatsapp);
      const website = !publicLinks || b.website === undefined ? undefined : normalizeWebsite(b.website);
      let contactEmail;
      if (publicLinks && b.contactEmail !== undefined) {
        const v = String(b.contactEmail || '').trim().toLowerCase();
        if (v && (v.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v))) throw new Error('E-mail de contact invalide');
        contactEmail = v || null;
      }
      let socials;
      if (publicLinks && b.socials !== undefined) {
        if (typeof b.socials !== 'object' || b.socials === null) throw new Error('Réseaux sociaux invalides');
        socials = {};
        for (const key of Object.keys(SOCIALS)) {
          const val = normalizeSocial(key, b.socials[key]);
          if (val) socials[key] = val;
        }
      }
      const whatsappPublic = !publicLinks || b.whatsappPublic === undefined ? undefined : Boolean(b.whatsappPublic);

      const sets = [];
      const vals = [];
      const add = (col, v) => { if (v !== undefined) { vals.push(v); sets.push(`"${col}" = $${vals.length}`); } };
      add('name', name === null ? u.name : name);
      add('artistName', artistName);
      add('bio', bio);
      add('country', country);
      add('city', city);
      add('whatsapp', whatsapp);
      add('whatsappPublic', whatsappPublic);
      add('website', website);
      add('contactEmail', contactEmail);
      if (socials !== undefined) { vals.push(JSON.stringify(socials)); sets.push(`socials = $${vals.length}::jsonb`); }
      if (!sets.length) return res.json({ success: true, user: publicUser(u) });
      vals.push(u.id);
      const { rows } = await pool.query(`UPDATE "User" SET ${sets.join(', ')}, "updatedAt" = NOW() WHERE id = $${vals.length} RETURNING *`, vals);
      res.json({ success: true, message: 'Profil enregistré', user: publicUser(rows[0]) });
    } catch (e) {
      if (e.message && !e.code) return res.status(400).json({ error: e.message });
      console.error('Erreur profil:', e.message);
      res.status(500).json({ error: 'Impossible d’enregistrer le profil' });
    }
  });

  // Jusqu'à 3 titres épinglés en haut du profil.
  app.put('/api/account/pins', authenticateToken, async (req, res) => {
    const ids = Array.isArray(req.body?.songIds) ? [...new Set(req.body.songIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))] : null;
    if (!ids || ids.length > 3) return res.status(400).json({ error: 'Choisis jusqu’à 3 titres' });
    if (ids.length) {
      const own = await pool.query(`SELECT id FROM "Song" WHERE id = ANY($1::int[]) AND "artistId" = $2 AND status = 'ACCEPTED'`, [ids, req.user.id]);
      if (own.rowCount !== ids.length) return res.status(400).json({ error: 'Tu ne peux épingler que tes propres titres en ligne' });
    }
    await pool.query('UPDATE "User" SET "pinnedSongIds" = $1::int[] WHERE id = $2', [ids, req.user.id]);
    res.json({ success: true, pinnedSongIds: ids });
  });

  // Juste après une inscription Google / Facebook : mot de passe solide obligatoire + choix du type de compte
  // (auditeur, artiste, beatmaker, label). Le type n'est modifiable qu'une fois, dans l'heure suivant la création.
  app.post('/api/account/choose-type', authenticateToken, sensitiveLimiter, async (req, res) => {
    const u = await getMe(req.user.id);
    if (!u || u.passwordSet !== false) {
      return res.status(400).json({ error: 'Ton compte a déjà un mot de passe. Le type de compte se change avec « Devenir artiste » dans ton espace.' });
    }
    const problem = passwordProblem(req.body?.password);
    if (problem) return res.status(400).json({ error: problem });
    const role = String(req.body?.role || 'LISTENER');
    const wantsCreator = role !== 'LISTENER';
    let artistName = u.artistName;
    let country = String(req.body?.country || '').trim().slice(0, 100);
    if (wantsCreator) {
      if (!['ARTIST', 'BEATMAKER', 'LABEL'].includes(role)) return res.status(400).json({ error: 'Type de compte invalide.' });
      if (u.role !== 'LISTENER' || Date.now() - new Date(u.createdAt).getTime() > 60 * 60 * 1000) {
        return res.status(400).json({ error: 'Le type de compte ne peut plus être choisi ici. Utilise « Devenir artiste » dans ton espace.' });
      }
      artistName = String(req.body?.artistName || '').trim();
      if (artistName.length < 2 || artistName.length > 100) return res.status(400).json({ error: role === 'LABEL' ? 'Nom du label : entre 2 et 100 caractères.' : role === 'BEATMAKER' ? 'Nom de beatmaker : entre 2 et 100 caractères.' : 'Nom d’artiste : entre 2 et 100 caractères.' });
      if (role === 'LABEL' && !country) return res.status(400).json({ error: 'Indique le pays du label.' });
    }
    const hash = await bcrypt.hash(req.body.password, 10);
    await pool.query(
      `UPDATE "User" SET password = $1, "passwordSet" = true, role = $2, "artistName" = $3, country = COALESCE(NULLIF($4, ''), country), community = COALESCE(community, $6), "tokenVersion" = "tokenVersion" + 1, "updatedAt" = NOW() WHERE id = $5`,
      [hash, wantsCreator ? role : u.role, artistName, country, u.id, ['ARTIST', 'BEATMAKER'].includes(role) ? cleanCommunity(req.body?.community) : null],
    );
    invalidateUserCache(u.id);
    const fresh = await getMe(u.id);
    res.json({ success: true, token: deps.signToken(fresh, req.user.did), user: publicUser(fresh) });
  });

  // Un auditeur devient artiste (nom d'artiste obligatoire, e-mail confirmé).
  app.post('/api/account/become-artist', authenticateToken, sensitiveLimiter, async (req, res) => {
    const u = await getMe(req.user.id);
    if (!u || u.role !== 'LISTENER') return res.status(400).json({ error: 'Ton compte est déjà un compte créateur.' });
    if (!u.emailVerified) return res.status(403).json({ error: 'Confirme d’abord ton adresse e-mail.' });
    const artistName = String(req.body?.artistName || '').trim();
    if (artistName.length < 2 || artistName.length > 100) return res.status(400).json({ error: 'Nom d’artiste : entre 2 et 100 caractères.' });
    if (!req.body?.accept) return res.status(400).json({ error: 'Accepte la charte des artistes pour continuer.' });
    await pool.query(`UPDATE "User" SET role = 'ARTIST', "artistName" = $1, community = COALESCE(community, $3), "tokenVersion" = "tokenVersion" + 1, "updatedAt" = NOW() WHERE id = $2`, [artistName, u.id, cleanCommunity(req.body?.community)]);
    invalidateUserCache(u.id);
    const fresh = await getMe(u.id);
    res.json({ success: true, token: deps.signToken(fresh, req.user.did), user: publicUser(fresh) });
  });

  // Un auditeur devient beatmaker (vente de beats sous licence).
  app.post('/api/account/become-beatmaker', authenticateToken, sensitiveLimiter, async (req, res) => {
    const u = await getMe(req.user.id);
    if (!u || u.role !== 'LISTENER') return res.status(400).json({ error: 'Seul un compte auditeur peut devenir beatmaker.' });
    if (!u.emailVerified) return res.status(403).json({ error: 'Confirme d’abord ton adresse e-mail.' });
    const artistName = String(req.body?.artistName || '').trim();
    if (artistName.length < 2 || artistName.length > 100) return res.status(400).json({ error: 'Nom de beatmaker : entre 2 et 100 caractères.' });
    if (!req.body?.accept) return res.status(400).json({ error: 'Accepte les conditions de vente des beats pour continuer.' });
    await pool.query(`UPDATE "User" SET role = 'BEATMAKER', "artistName" = $1, community = COALESCE(community, $3), "tokenVersion" = "tokenVersion" + 1, "updatedAt" = NOW() WHERE id = $2`, [artistName, u.id, cleanCommunity(req.body?.community)]);
    invalidateUserCache(u.id);
    const fresh = await getMe(u.id);
    res.json({ success: true, token: deps.signToken(fresh, req.user.did), user: publicUser(fresh) });
  });

  app.put('/api/account/preferences', authenticateToken, async (req, res) => {
    const emailNews = Boolean(req.body?.emailNews);
    await pool.query('UPDATE "User" SET "emailNews" = $1 WHERE id = $2', [emailNews, req.user.id]);
    res.json({ success: true, emailNews });
  });

  // ---------- Sécurité ----------
  app.post('/api/account/password', authenticateToken, sensitiveLimiter, async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    const u = await getMe(req.user.id);
    // Compte créé avec Google / Facebook : aucun mot de passe actuel à donner, on en crée un.
    const neverSet = u?.passwordSet === false;
    if (!u || (!neverSet && (typeof currentPassword !== 'string' || !(await bcrypt.compare(currentPassword, u.password))))) {
      return res.status(400).json({ error: 'Mot de passe actuel incorrect' });
    }
    if (!isValidPassword(newPassword)) return res.status(400).json({ error: passwordProblem(newPassword) });
    if (!neverSet && await bcrypt.compare(newPassword, u.password)) return res.status(400).json({ error: 'Choisis un mot de passe différent de l’actuel' });
    await pool.query('UPDATE "User" SET password = $1, "passwordSet" = true, "tokenVersion" = "tokenVersion" + 1, "updatedAt" = NOW() WHERE id = $2', [await bcrypt.hash(newPassword, 10), u.id]);
    invalidateUserCache(u.id);
    const mail = passwordChangedTpl({ name: u.name, to: u.email });
    sendEmail({ to: u.email, ...mail }).catch(() => {});
    const fresh = await getMe(u.id);
    res.json({ success: true, token: deps.signToken(fresh, req.user.did) });
  });

  app.post('/api/account/email', authenticateToken, sensitiveLimiter, async (req, res) => {
    const newEmail = normalizeEmail(req.body?.newEmail);
    const u = await getMe(req.user.id);
    if (!u || (u.passwordSet !== false && (typeof req.body?.password !== 'string' || !(await bcrypt.compare(req.body.password, u.password))))) {
      return res.status(400).json({ error: 'Mot de passe incorrect' });
    }
    if (!isValidEmail(newEmail)) return res.status(400).json({ error: 'Adresse e-mail invalide' });
    if (newEmail === u.email.toLowerCase()) return res.status(400).json({ error: 'C’est déjà ton adresse actuelle' });
    const taken = await pool.query('SELECT 1 FROM "User" WHERE LOWER(email) = $1', [newEmail]);
    if (taken.rowCount) return res.status(409).json({ error: 'Cette adresse est déjà utilisée par un autre compte' });
    const raw = crypto.randomBytes(32).toString('hex');
    await pool.query(
      'UPDATE "User" SET "pendingEmail" = $1, "pendingEmailToken" = $2, "pendingEmailExpiry" = NOW() + INTERVAL \'24 hours\' WHERE id = $3',
      [newEmail, hash(raw), u.id],
    );
    const url = `${frontendUrl}/confirm-email-change?token=${raw}`;
    const ok = await sendEmail({ to: newEmail, ...emailChangeConfirmTpl({ name: u.name, url, newEmail }) });
    sendEmail({ to: u.email, ...emailChangeNoticeTpl({ name: u.name, newEmail, to: u.email, done: false }) }).catch(() => {});
    if (!ok) return res.status(502).json({ error: 'L’e-mail de confirmation n’a pas pu être envoyé. Réessaie plus tard.' });
    res.json({ success: true, message: `Un lien de confirmation a été envoyé à ${newEmail}.` });
  });

  app.post('/api/auth/confirm-email-change', sensitiveLimiter, async (req, res) => {
    const token = String(req.body?.token || '');
    if (!/^[a-f0-9]{64}$/.test(token)) return res.status(400).json({ error: 'Lien invalide ou expiré' });
    const u = (await pool.query('SELECT * FROM "User" WHERE "pendingEmailToken" = $1 AND "pendingEmailExpiry" > NOW()', [hash(token)])).rows[0];
    if (!u) return res.status(400).json({ error: 'Lien invalide ou expiré' });
    const taken = await pool.query('SELECT 1 FROM "User" WHERE LOWER(email) = $1 AND id <> $2', [u.pendingEmail, u.id]);
    if (taken.rowCount) return res.status(409).json({ error: 'Cette adresse est déjà utilisée par un autre compte' });
    const oldEmail = u.email;
    await pool.query(
      `UPDATE "User" SET email = "pendingEmail", "emailVerified" = true, "pendingEmail" = NULL, "pendingEmailToken" = NULL,
              "pendingEmailExpiry" = NULL, "tokenVersion" = "tokenVersion" + 1, "updatedAt" = NOW() WHERE id = $1`, [u.id],
    );
    invalidateUserCache(u.id);
    sendEmail({ to: oldEmail, ...emailChangeNoticeTpl({ name: u.name, newEmail: u.pendingEmail, to: oldEmail, done: true }) }).catch(() => {});
    res.json({ success: true, message: 'Adresse e-mail modifiée. Reconnecte-toi avec ta nouvelle adresse.' });
  });

  // ---------- Fermeture du compte ----------
  app.post('/api/account/close', authenticateToken, sensitiveLimiter, async (req, res) => {
    const { mode, reason, details, password } = req.body || {};
    if (!['deactivate', 'delete'].includes(mode)) return res.status(400).json({ error: 'Choix invalide' });
    if (!CLOSE_REASONS[reason]) return res.status(400).json({ error: 'Indique la raison' });
    const u = await getMe(req.user.id);
    if (!u) return res.status(404).json({ error: 'Compte introuvable' });
    if (u.role === 'ADMIN') return res.status(403).json({ error: 'Un compte administrateur ne peut pas être fermé depuis le site.' });
    if (typeof password !== 'string' || !(await bcrypt.compare(password, u.password))) return res.status(400).json({ error: 'Mot de passe incorrect' });
    const days = mode === 'delete' ? DELETE_GRACE_DAYS : DEACTIVATE_MAX_DAYS;
    const deleteAt = new Date(Date.now() + days * DAY);
    const status = mode === 'delete' ? 'PENDING_DELETION' : 'DEACTIVATED';
    await pool.query(
      `UPDATE "User" SET "accountStatus" = $1, "closedAt" = NOW(), "deleteAt" = $2, "closeReason" = $3, "reminderWeek" = 0,
              "finalWarningSent" = false, "tokenVersion" = "tokenVersion" + 1, "updatedAt" = NOW() WHERE id = $4`,
      [status, deleteAt, reason, u.id],
    );
    await pool.query('INSERT INTO "AccountClosure" ("userId", role, mode, reason, details) VALUES ($1,$2,$3,$4,$5)',
      [u.id, u.role, mode, reason, typeof details === 'string' ? details.trim().slice(0, 1000) : null]);
    await hideContent(u.id);
    invalidateUserCache(u.id);
    const tpl = mode === 'delete' ? deletionScheduledTpl : deactivatedTpl;
    sendEmail({ to: u.email, ...tpl({ name: u.name, to: u.email, when: deleteAt }) }).catch(() => {});
    res.json({ success: true, status, deleteAt });
  });

  // Appelé à la connexion : réactive un compte désactivé ou en cours de suppression.
  deps.onLogin = async (u) => {
    await pool.query('UPDATE "User" SET "lastLoginAt" = NOW() WHERE id = $1', [u.id]).catch(() => {});
    if (u.accountStatus && u.accountStatus !== 'ACTIVE') {
      await pool.query(
        `UPDATE "User" SET "accountStatus" = 'ACTIVE', "closedAt" = NULL, "deleteAt" = NULL, "reminderWeek" = 0, "finalWarningSent" = false WHERE id = $1`,
        [u.id],
      );
      await showContent(u.id);
      invalidateUserCache(u.id);
      sendEmail({ to: u.email, ...restoredTpl({ name: u.name, to: u.email }) }).catch(() => {});
      return { restored: true, previous: u.accountStatus };
    }
    return { restored: false };
  };

  // Désabonnement des nouveautés (lien signé dans l'e-mail).
  app.get('/api/email/unsubscribe', async (req, res) => {
    const id = Number(req.query.u);
    const t = String(req.query.t || '');
    const valid = Number.isInteger(id) && t.length === 32 && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(unsubToken(id)));
    if (valid) await pool.query('UPDATE "User" SET "emailNews" = false WHERE id = $1', [id]).catch(() => {});
    res.redirect(302, `${frontendUrl}/settings?unsubscribed=${valid ? 1 : 0}`);
  });

  // ---------- Tâches automatiques ----------
  const publicApi = deps.publicApiUrl;

  const latestNews = async (since, limit = 6) => (await pool.query(
    `SELECT s.id, s.title, s."coverArt", s."isForSale", s."releaseId", COALESCE(u."artistName", u.name) AS artist
       FROM "Song" s JOIN "User" u ON u.id = s."artistId"
      WHERE s.status = 'ACCEPTED' AND s."createdAt" > $1 ORDER BY s.plays DESC NULLS LAST, s."createdAt" DESC LIMIT $2`, [since, limit],
  )).rows.map((s) => ({
    title: s.title, artist: s.artist, cover: s.coverArt && /^https:/.test(s.coverArt) ? s.coverArt : null, sale: s.isForSale,
    url: s.isForSale && s.releaseId ? `${frontendUrl}/release/${s.releaseId}` : `${frontendUrl}/song/${s.id}`,
  }));

  const purge = async (u) => {
    // Fichiers dans le stockage, puis titres, puis le compte (les tables liées suivent en cascade).
    if (storageConfigured()) {
      const ups = (await pool.query('SELECT bucket, key FROM "Upload" WHERE "userId" = $1', [u.id])).rows;
      for (const up of ups) await deleteObject(up.bucket, up.key).catch(() => {});
      const pub = buckets().public;
      if (u.profilePic && u.profilePic.includes(`/${pub}/avatars/u${u.id}/`)) {
        await deleteObject(pub, decodeURIComponent(u.profilePic.split(`/${pub}/`)[1])).catch(() => {});
      }
    }
    // Justificatifs d'identité (stockage privé) : effacés avec le compte.
    if (storageConfigured()) {
      const kyc = (await pool.query('SELECT "idKey", "selfieKey" FROM "LabelVerification" WHERE "labelId" = $1', [u.id]).catch(() => ({ rows: [] }))).rows;
      for (const k of kyc) for (const key of [k.idKey, k.selfieKey]) if (key) await deleteObject(buckets().private, key).catch(() => {});
    }
    await pool.query('DELETE FROM "Song" WHERE "artistId" = $1', [u.id]);
    await pool.query('UPDATE "AccountClosure" SET "userId" = NULL WHERE "userId" = $1', [u.id]);
    await pool.query('DELETE FROM "User" WHERE id = $1', [u.id]);
    sendEmail({ to: u.email, ...deletedTpl({ name: u.name, to: u.email }) }).catch(() => {});
  };

  const lifecycleTick = async () => {
    // Suppressions programmées par l'administrateur : à l'échéance (jamais un admin ni le compte officiel).
    const due = (await pool.query(`SELECT * FROM "User" WHERE "adminDeleteAt" IS NOT NULL AND "adminDeleteAt" <= NOW() AND role <> 'ADMIN' AND NOT (role = 'LABEL' AND handle = 'sonimusic')`)).rows;
    for (const u of due) { try { await purge(u); } catch (e) { console.error('Suppression programmée:', u.id, e.message); } }
    const { rows } = await pool.query(`SELECT * FROM "User" WHERE "accountStatus" IN ('DEACTIVATED','PENDING_DELETION') AND "deleteAt" IS NOT NULL`);
    const now = Date.now();
    for (const u of rows) {
      try {
        const deleteAt = new Date(u.deleteAt).getTime();
        if (deleteAt <= now) { await purge(u); continue; }
        if (deleteAt - now <= DAY) {
          if (!u.finalWarningSent) {
            await pool.query('UPDATE "User" SET "finalWarningSent" = true WHERE id = $1', [u.id]);
            await sendEmail({ to: u.email, ...finalWarningTpl({ name: u.name, to: u.email, when: u.deleteAt }) });
          }
          continue;
        }
        // Un rappel par semaine écoulée ; toutes les 3 semaines, un avertissement plus ferme.
        const week = Math.floor((now - new Date(u.closedAt).getTime()) / (7 * DAY));
        if (week >= 1 && week > u.reminderWeek) {
          await pool.query('UPDATE "User" SET "reminderWeek" = $1 WHERE id = $2', [week, u.id]);
          const daysLeft = Math.ceil((deleteAt - now) / DAY);
          const news = u.accountStatus === 'DEACTIVATED' ? await latestNews(new Date(now - 7 * DAY), 4).catch(() => []) : [];
          await sendEmail({ to: u.email, ...reminderTpl({ name: u.name, to: u.email, when: u.deleteAt, mode: u.accountStatus, daysLeft, strong: week % 3 === 0, news }) });
        }
      } catch (e) {
        console.error('Cycle de vie du compte', u.id, e.message);
      }
    }
  };

  // Nouveautés : au plus un e-mail par semaine et par personne, seulement s'il y a des sorties.
  const newsTick = async () => {
    const since = new Date(Date.now() - 7 * DAY);
    const items = await latestNews(since, 6);
    if (!items.length) return;
    // On garde toujours 30 e-mails de réserve par jour pour les messages importants (vérification, mot de passe oublié...).
    const sent = (await pool.query(`SELECT COALESCE(n, 0)::int AS n FROM (SELECT 1) x LEFT JOIN "DailyCounter" ON day = (NOW() AT TIME ZONE 'UTC')::date AND key = 'email'`)).rows[0].n;
    const room = Math.min(80, limits().emailDay - 30 - sent);
    if (room <= 0) return;
    const { rows } = await pool.query(
      `SELECT id, email, name FROM "User" WHERE "emailNews" = true AND "emailVerified" = true AND "accountStatus" = 'ACTIVE'
         AND ("lastNewsAt" IS NULL OR "lastNewsAt" < NOW() - INTERVAL '7 days') ORDER BY id LIMIT $1`, [room],
    );
    for (const u of rows) {
      await pool.query('UPDATE "User" SET "lastNewsAt" = NOW() WHERE id = $1', [u.id]);
      await sendEmail({ to: u.email, ...newsTpl({ name: u.name, to: u.email, items, unsubscribeUrl: unsubUrl(u.id, publicApi) }) }).catch(() => {});
      await new Promise((r) => setTimeout(r, 600)); // ménage la limite d'envoi
    }
  };

  // Pour l'administration : combien d'abonnés, combien déjà servis cette semaine, et envoi d'un essai à l'admin.
  const newsStats = async () => {
    const s = (await pool.query(`SELECT
        COUNT(*) FILTER (WHERE "emailNews" AND "emailVerified" AND "accountStatus" = 'ACTIVE')::int AS subscribers,
        COUNT(*) FILTER (WHERE "emailNews" AND "emailVerified" AND "accountStatus" = 'ACTIVE' AND "lastNewsAt" > NOW() - INTERVAL '7 days')::int AS "sentWeek",
        MAX("lastNewsAt") AS "lastSendAt"
      FROM "User"`)).rows[0];
    const items = await latestNews(new Date(Date.now() - 7 * DAY), 6);
    return { ...s, items: items.length };
  };
  const newsTest = async (adminId) => {
    const u = (await pool.query('SELECT id, email, name FROM "User" WHERE id = $1', [adminId])).rows[0];
    const items = await latestNews(new Date(Date.now() - 7 * DAY), 6);
    if (!u || !items.length) return { sent: false, reason: 'Aucune sortie cette semaine : rien à envoyer.' };
    const ok = await sendEmail({ to: u.email, ...newsTpl({ name: u.name, to: u.email, items, unsubscribeUrl: unsubUrl(u.id, publicApi) }) });
    return { sent: Boolean(ok), reason: ok ? '' : 'L’envoi a échoué (voir les journaux).' };
  };

  if (!deps.disableJobs) {
    const run = (fn, name) => fn().catch((e) => console.error(`Tâche ${name}:`, e.message));
    setTimeout(() => run(lifecycleTick, 'comptes'), 60 * 1000).unref?.();
    everyAligned(() => run(lifecycleTick, 'comptes'));
    // Nouveautés : vérification toutes les 6 heures, envoi le vendredi (jour de sortie) uniquement.
    everyAligned(() => { if (new Date().getUTCDay() === 5 && new Date().getUTCHours() % 6 === 0) run(newsTick, 'nouveautés'); });
  }

  // Place restante pour les e-mails du jour (30 gardés en réserve pour les messages importants).
  const emailRoom = async () => {
    const sent = (await pool.query(`SELECT COALESCE(n, 0)::int AS n FROM (SELECT 1) x LEFT JOIN "DailyCounter" ON day = (NOW() AT TIME ZONE 'UTC')::date AND key = 'email'`)).rows[0].n;
    return limits().emailDay - 30 - sent;
  };

  return { lifecycleTick, newsTick, newsStats, newsTest, purge, publicUser, unsubUrl, publicApi, latestNews, emailRoom };
}
