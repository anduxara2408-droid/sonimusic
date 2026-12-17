// Changement de type de compte : un auditeur ne devient plus artiste, beatmaker ou label en un clic.
// Il envoie une DEMANDE ; un administrateur la valide ou la refuse. Rien ne change avant la validation.
import { notify, notifyAdmins } from './notify.js';
import { cleanCommunity } from './community.js';
import { simpleTpl, para, escapeHtmlEmail } from './emails.js';
import crypto from 'node:crypto';

export const ROLE_REQUEST_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "RoleRequest" (
  id SERIAL PRIMARY KEY,
  "userId" INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  "artistName" TEXT NOT NULL,
  community TEXT,
  country TEXT,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING',
  reason TEXT,
  "decidedBy" INTEGER,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "decidedAt" TIMESTAMPTZ
);
ALTER TABLE "RoleRequest" ADD COLUMN IF NOT EXISTS "channelUrl" TEXT;
ALTER TABLE "RoleRequest" ADD COLUMN IF NOT EXISTS "channelKey" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "RoleRequest_channel" ON "RoleRequest" ("channelKey") WHERE status IN ('PENDING', 'APPROVED') AND "channelKey" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "RoleRequest_status_idx" ON "RoleRequest" (status, "createdAt");
CREATE UNIQUE INDEX IF NOT EXISTS "RoleRequest_one_pending" ON "RoleRequest" ("userId") WHERE status = 'PENDING';
`;

export const REQUESTABLE = ['ARTIST', 'BEATMAKER', 'LABEL'];
const WHO = { ARTIST: 'artiste', BEATMAKER: 'beatmaker', LABEL: 'label' };
const clean = (v, n) => String(v ?? '').trim().slice(0, n);

// Code personnel à écrire dans la chaîne (rubrique « À propos » ou description d'une vidéo) : il prouve que la personne la contrôle.
// Calculé à partir du compte et d'un secret du serveur : rien à stocker, et personne ne peut le deviner.
export const proofCodeFor = (secret, userId) => `DM-${crypto.createHmac('sha256', String(secret)).update(`rolereq:${userId}`).digest('hex').slice(0, 6).toUpperCase()}`;

const YOUTUBE = ['youtube.com'];
const BEAT_HOSTS = [...YOUTUBE, 'beatstars.com', 'soundcloud.com', 'instagram.com', 'tiktok.com', 'facebook.com'];

// Vérifie le lien envoyé comme preuve. Artiste : chaîne YouTube obligatoire (pas une simple vidéo).
// Beatmaker : YouTube, BeatStars, SoundCloud, Instagram, TikTok ou Facebook. Label : tout lien https (site, chaîne, page).
export function checkChannel(role, input) {
  let u;
  try { u = new URL(String(input || '').trim()); } catch { return { error: 'Colle le lien complet de ta chaîne, qui commence par https://' }; }
  if (u.protocol !== 'https:') return { error: 'Le lien doit commencer par https://' };
  let host = u.hostname.toLowerCase().replace(/^(www|m)\./, '');
  if (host === 'music.youtube.com') host = 'youtube.com'; // même chaîne, même clé : impossible de la réutiliser sur un autre compte
  const path = u.pathname.replace(/\/+$/, '').toLowerCase();
  if (role === 'ARTIST') {
    if (!YOUTUBE.includes(host)) return { error: 'Pour un compte artiste, envoie le lien de ta chaîne YouTube.' };
    if (!/^\/(@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)/.test(path)) return { error: 'Envoie le lien de ta chaîne (par exemple https://youtube.com/@tonnom), pas celui d’une vidéo.' };
  } else if (role === 'BEATMAKER') {
    if (!BEAT_HOSTS.includes(host)) return { error: 'Envoie le lien de ta chaîne YouTube, de ta boutique BeatStars, ou de ta page SoundCloud, Instagram, TikTok ou Facebook.' };
  }
  if (host.includes('.') === false || host === 'localhost') return { error: 'Lien invalide.' };
  return { url: `https://${host}${u.pathname.replace(/\/+$/, '')}`.slice(0, 300), key: `${host}${path}`.slice(0, 300) };
}

// Vérifie la demande d'un auditeur. Renvoie { error } ou { value }.
export function checkRequest(user, body = {}) {
  if (!user || user.role !== 'LISTENER') return { error: 'Seul un compte auditeur peut faire cette demande.' };
  if (!user.emailVerified) return { error: 'Confirme d’abord ton adresse e-mail.' };
  const role = clean(body.role, 20);
  if (!REQUESTABLE.includes(role)) return { error: 'Type de compte invalide.' };
  const artistName = clean(body.artistName, 100);
  if (artistName.length < 2) return { error: role === 'LABEL' ? 'Nom du label : entre 2 et 100 caractères.' : role === 'BEATMAKER' ? 'Nom de beatmaker : entre 2 et 100 caractères.' : 'Nom d’artiste : entre 2 et 100 caractères.' };
  if (!body.accept) return { error: 'Accepte les conditions pour continuer.' };
  const country = clean(body.country, 60);
  if (role === 'LABEL' && !country) return { error: 'Indique le pays du label.' };
  const ch = checkChannel(role, body.channelUrl);
  if (ch.error) return { error: ch.error };
  return { value: { channelUrl: ch.url, channelKey: ch.key, role, artistName, country: role === 'LABEL' ? country : null, community: role === 'LABEL' ? null : cleanCommunity(body.community), note: clean(body.note, 500) || null } };
}

// Brouillon : quelqu'un qui s'inscrit en « artiste », « beatmaker » ou « label » reçoit d'abord un compte auditeur.
// Son choix est gardé ici ; il n'a plus qu'à envoyer sa preuve depuis son espace.
export async function saveDraft(pool, userId, { role, artistName, community, country }) {
  if (!REQUESTABLE.includes(role)) return;
  const name = clean(artistName, 100);
  if (name.length < 2) return;
  await pool.query(`DELETE FROM "RoleRequest" WHERE "userId" = $1 AND status = 'DRAFT'`, [userId]);
  await pool.query(
    `INSERT INTO "RoleRequest" ("userId", role, "artistName", community, country, status) VALUES ($1,$2,$3,$4,$5,'DRAFT')`,
    [userId, role, name, role === 'LABEL' ? null : cleanCommunity(community), role === 'LABEL' ? clean(country, 60) || null : null],
  );
}

export function registerRoleRequests(app, { pool, authenticateToken, requireAdmin, rateLimit, sendEmail, invalidateUserCache, frontendUrl, secret }) {
  const limiter = rateLimit({ name: 'role-request', windowMs: 15 * 60 * 1000, max: 10 });
  const A = [authenticateToken, requireAdmin];
  const safe = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => {
    console.error('Demande de compte:', e.message);
    if (!res.headersSent) res.status(500).json({ error: 'Erreur serveur' });
  });
  const audit = (req, action, id, details) => pool.query(
    'INSERT INTO "AuditLog" ("adminId", action, "targetType", "targetId", details, ip) VALUES ($1,$2,$3,$4,$5,$6)',
    [req.user.id, action, 'RoleRequest', String(id), JSON.stringify(details), req.ip],
  ).catch(() => {});

  // Ma dernière demande, mon brouillon éventuel et mon code de preuve.
  app.get('/api/account/role-request', authenticateToken, safe(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, role, "artistName", community, country, status, reason, "channelUrl", "createdAt", "decidedAt" FROM "RoleRequest" WHERE "userId" = $1 ORDER BY "createdAt" DESC, id DESC LIMIT 5`, [req.user.id],
    );
    const request = rows.find((r) => r.status !== 'DRAFT') || null;
    const draft = rows.find((r) => r.status === 'DRAFT') || null;
    res.json({ request, draft, code: proofCodeFor(secret, req.user.id) });
  }));

  app.post('/api/account/role-request', authenticateToken, limiter, safe(async (req, res) => {
    const u = (await pool.query('SELECT id, name, role, "emailVerified" FROM "User" WHERE id = $1', [req.user.id])).rows[0];
    const c = checkRequest(u, req.body);
    if (c.error) return res.status(400).json({ error: c.error });
    const v = c.value;
    const dup = await pool.query(`SELECT 1 FROM "RoleRequest" WHERE "channelKey" = $1 AND status IN ('PENDING','APPROVED') AND "userId" <> $2 LIMIT 1`, [v.channelKey, u.id]);
    if (dup.rows[0]) return res.status(409).json({ error: 'Ce lien est déjà utilisé par un autre compte. Si c’est bien ta chaîne, écris au service client.' });
    const ins = await pool.query(
      `INSERT INTO "RoleRequest" ("userId", role, "artistName", community, country, note, "channelUrl", "channelKey") VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT DO NOTHING RETURNING id, role, "artistName", status, "createdAt"`,
      [u.id, v.role, v.artistName, v.community, v.country, v.note, v.channelUrl, v.channelKey],
    );
    if (!ins.rows[0]) return res.status(409).json({ error: 'Tu as déjà une demande en cours. Nous te répondons très vite.' });
    await pool.query(`DELETE FROM "RoleRequest" WHERE "userId" = $1 AND status = 'DRAFT'`, [u.id]);
    await notifyAdmins(pool, { type: 'admin', title: `Demande de compte ${WHO[v.role]}`, message: `${u.name} demande un compte ${WHO[v.role]} (« ${v.artistName} »). Vérifie le code dans sa chaîne.`, link: '/admin/demandes', dedupeKey: `rolereq:${ins.rows[0].id}` });
    res.json({ success: true, request: ins.rows[0] });
  }));

  app.delete('/api/account/role-request', authenticateToken, safe(async (req, res) => {
    const r = await pool.query(`DELETE FROM "RoleRequest" WHERE "userId" = $1 AND status = 'PENDING'`, [req.user.id]);
    res.json({ success: true, removed: r.rowCount });
  }));

  // ——— Administration ———
  app.get('/api/admin/role-requests', ...A, safe(async (req, res) => {
    const status = ['PENDING', 'APPROVED', 'REJECTED'].includes(req.query.status) ? req.query.status : 'PENDING';
    const { rows } = await pool.query(
      `SELECT r.id, r."userId", r.role, r."artistName", r.community, r.country, r.note, r."channelUrl", r.status, r.reason, r."createdAt", r."decidedAt",
              u.name, u.email, u."emailVerified", u."createdAt" AS "userCreatedAt"
         FROM "RoleRequest" r JOIN "User" u ON u.id = r."userId"
        WHERE r.status = $1 ORDER BY r."createdAt" ${status === 'PENDING' ? 'ASC' : 'DESC'} LIMIT 100`, [status],
    );
    res.json({ requests: rows.map((r) => ({ ...r, proofCode: proofCodeFor(secret, r.userId) })) });
  }));

  app.post('/api/admin/role-requests/:id/approve', ...A, safe(async (req, res) => {
    const id = Number(req.params.id);
    if (req.body?.verified !== true) return res.status(400).json({ error: 'Confirme que tu as vu le code dans la chaîne avant d’accepter.' });
    const r = (await pool.query(`SELECT * FROM "RoleRequest" WHERE id = $1`, [id])).rows[0];
    if (!r || r.status !== 'PENDING') return res.status(404).json({ error: 'Demande introuvable ou déjà traitée.' });
    const done = await pool.query(
      `UPDATE "User" SET role = $1, "artistName" = $2, country = COALESCE(NULLIF($3, ''), country), community = COALESCE(community, $4), "tokenVersion" = "tokenVersion" + 1, "updatedAt" = NOW()
        WHERE id = $5 AND role = 'LISTENER' RETURNING email, name`,
      [r.role, r.artistName, r.country || '', r.community, r.userId],
    );
    if (!done.rows[0]) {
      await pool.query(`UPDATE "RoleRequest" SET status = 'REJECTED', reason = 'Le compte n’est plus un compte auditeur.', "decidedBy" = $2, "decidedAt" = NOW() WHERE id = $1`, [id, req.user.id]);
      return res.status(409).json({ error: 'Ce compte n’est plus un compte auditeur : demande classée.' });
    }
    await pool.query(`UPDATE "RoleRequest" SET status = 'APPROVED', "decidedBy" = $2, "decidedAt" = NOW() WHERE id = $1`, [id, req.user.id]);
    invalidateUserCache?.(r.userId);
    audit(req, 'role.approve', id, { userId: r.userId, to: r.role });
    const home = r.role === 'ARTIST' ? '/artist-dashboard' : r.role === 'LABEL' ? '/label-dashboard' : '/beatmaker';
    await notify(pool, r.userId, { type: 'info', title: `Ton compte ${WHO[r.role]} est ouvert`, message: 'Ta demande est acceptée. Reconnecte-toi si ton menu n’a pas changé.', link: home, dedupeKey: `rolereq-ok:${id}` });
    sendEmail?.({ to: done.rows[0].email, ...simpleTpl({
      subject: `Ton compte ${WHO[r.role]} est ouvert`, title: 'Ta demande est acceptée', badge: 'Bonne nouvelle', accent: 'gold', to: done.rows[0].email,
      bodyHtml: para(`Bonjour ${escapeHtmlEmail(done.rows[0].name)},`) + para(`Ton compte ${WHO[r.role]} « ${escapeHtmlEmail(r.artistName)} » est maintenant ouvert sur DANBE MUSIC. Ton espace est prêt.`),
      cta: { label: 'Ouvrir mon espace', url: `${frontendUrl}${home}` },
    }) })?.catch?.(() => {});
    res.json({ success: true });
  }));

  app.post('/api/admin/role-requests/:id/reject', ...A, safe(async (req, res) => {
    const id = Number(req.params.id);
    const reason = clean(req.body?.reason, 300);
    const r = (await pool.query(
      `UPDATE "RoleRequest" SET status = 'REJECTED', reason = $2, "decidedBy" = $3, "decidedAt" = NOW() WHERE id = $1 AND status = 'PENDING' RETURNING "userId", role`,
      [id, reason || null, req.user.id],
    )).rows[0];
    if (!r) return res.status(404).json({ error: 'Demande introuvable ou déjà traitée.' });
    audit(req, 'role.reject', id, { userId: r.userId, role: r.role });
    await notify(pool, r.userId, { type: 'info', title: 'Ta demande de compte n’a pas été acceptée', message: reason || 'Écris-nous depuis le service client si tu veux en parler.', link: '/dashboard', dedupeKey: `rolereq-no:${id}` });
    res.json({ success: true });
  }));
}
