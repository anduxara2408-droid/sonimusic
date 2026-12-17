// Changement de type de compte : un auditeur ne devient plus artiste, beatmaker ou label en un clic.
// Il envoie une DEMANDE ; un administrateur la valide ou la refuse. Rien ne change avant la validation.
import { notify, notifyAdmins } from './notify.js';
import { cleanCommunity } from './community.js';
import { simpleTpl, para, escapeHtmlEmail } from './emails.js';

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
CREATE INDEX IF NOT EXISTS "RoleRequest_status_idx" ON "RoleRequest" (status, "createdAt");
CREATE UNIQUE INDEX IF NOT EXISTS "RoleRequest_one_pending" ON "RoleRequest" ("userId") WHERE status = 'PENDING';
`;

export const REQUESTABLE = ['ARTIST', 'BEATMAKER', 'LABEL'];
const WHO = { ARTIST: 'artiste', BEATMAKER: 'beatmaker', LABEL: 'label' };
const clean = (v, n) => String(v ?? '').trim().slice(0, n);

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
  return { value: { role, artistName, country: role === 'LABEL' ? country : null, community: role === 'LABEL' ? null : cleanCommunity(body.community), note: clean(body.note, 500) || null } };
}

export function registerRoleRequests(app, { pool, authenticateToken, requireAdmin, rateLimit, sendEmail, invalidateUserCache, frontendUrl }) {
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

  // Ma dernière demande (en attente, ou la dernière décision).
  app.get('/api/account/role-request', authenticateToken, safe(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, role, "artistName", status, reason, "createdAt", "decidedAt" FROM "RoleRequest" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 1`, [req.user.id],
    );
    res.json({ request: rows[0] || null });
  }));

  app.post('/api/account/role-request', authenticateToken, limiter, safe(async (req, res) => {
    const u = (await pool.query('SELECT id, name, role, "emailVerified" FROM "User" WHERE id = $1', [req.user.id])).rows[0];
    const c = checkRequest(u, req.body);
    if (c.error) return res.status(400).json({ error: c.error });
    const v = c.value;
    const ins = await pool.query(
      `INSERT INTO "RoleRequest" ("userId", role, "artistName", community, country, note) VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT DO NOTHING RETURNING id, role, "artistName", status, "createdAt"`,
      [u.id, v.role, v.artistName, v.community, v.country, v.note],
    );
    if (!ins.rows[0]) return res.status(409).json({ error: 'Tu as déjà une demande en cours. Nous te répondons très vite.' });
    await notifyAdmins(pool, { type: 'admin', title: `Demande de compte ${WHO[v.role]}`, message: `${u.name} demande un compte ${WHO[v.role]} (« ${v.artistName} »).`, link: '/admin/demandes', dedupeKey: `rolereq:${ins.rows[0].id}` });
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
      `SELECT r.id, r."userId", r.role, r."artistName", r.community, r.country, r.note, r.status, r.reason, r."createdAt", r."decidedAt",
              u.name, u.email, u."emailVerified", u."createdAt" AS "userCreatedAt"
         FROM "RoleRequest" r JOIN "User" u ON u.id = r."userId"
        WHERE r.status = $1 ORDER BY r."createdAt" ${status === 'PENDING' ? 'ASC' : 'DESC'} LIMIT 100`, [status],
    );
    res.json({ requests: rows });
  }));

  app.post('/api/admin/role-requests/:id/approve', ...A, safe(async (req, res) => {
    const id = Number(req.params.id);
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
