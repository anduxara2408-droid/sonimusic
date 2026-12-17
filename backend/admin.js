// Administration unique : vue d'ensemble, comptes, titres, service client, journal.
// Le rôle ADMIN est toujours vérifié en base, et chaque action est journalisée.
import { COMMUNITIES } from './community.js';
import { notify as pushNotify, notifyAdmins, notifyFollowers } from './notify.js';
import { adminPolicyError } from './adminGuard.js';
import { simpleTpl, para, box, fmtDate, escapeHtmlEmail } from './emails.js';
import { TICKET_CATEGORIES } from './support.js';

export const ADMIN_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "AuditLog" (
  id          BIGSERIAL PRIMARY KEY,
  "adminId"   INTEGER,
  action      TEXT NOT NULL,
  "targetType" TEXT,
  "targetId"  TEXT,
  details     JSONB,
  ip          TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "AuditLog_created_idx" ON "AuditLog" ("createdAt" DESC);
CREATE TABLE IF NOT EXISTS "TicketReply" (
  id          SERIAL PRIMARY KEY,
  "ticketId"  INTEGER NOT NULL REFERENCES "Ticket"(id) ON DELETE CASCADE,
  "adminId"   INTEGER,
  message     TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

const toInt = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};
const like = (q) => `%${String(q || '').trim().slice(0, 80).replace(/[%_\\]/g, '')}%`;

export function registerAdminRoutes(app, deps) {
  const { pool, authenticateToken, sendEmail, invalidateUserCache, purgeUser, frontendUrl, liftSuspension } = deps;

  const requireAdmin = async (req, res, next) => {
    try {
      const r = await pool.query('SELECT role FROM "User" WHERE id = $1', [req.user?.id]);
      if (r.rows[0]?.role !== 'ADMIN') return res.status(403).json({ error: 'Accès réservé aux administrateurs' });
      const blocked = await adminPolicyError(pool, req);
      if (blocked) return res.status(blocked.status).json(blocked.body);
      next();
    } catch {
      res.status(500).json({ error: 'Erreur serveur' });
    }
  };
  const audit = (req, action, targetType, targetId, details = {}) => pool.query(
    'INSERT INTO "AuditLog" ("adminId", action, "targetType", "targetId", details, ip) VALUES ($1,$2,$3,$4,$5,$6)',
    [req.user.id, action, targetType, targetId == null ? null : String(targetId), JSON.stringify(details), req.ip],
  ).catch(() => {});
  const A = [authenticateToken, requireAdmin];
  // Express 4 ne capture pas les erreurs des fonctions async : on les renvoie proprement.
  const safe = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch((e) => {
    console.error('Admin:', req.method, req.path, e.message);
    if (!res.headersSent) res.status(500).json({ error: 'Erreur serveur' });
  });

  // ---------- Vue d'ensemble ----------
  app.get('/api/admin/overview', ...A, safe(async (req, res) => {
    try {
      const since = (await pool.query(`SELECT value FROM "Setting" WHERE key = 'statsSince'`).catch(() => ({ rows: [] }))).rows[0]?.value?.at || '1970-01-01T00:00:00Z';
      const n = (await pool.query(`SELECT
        (SELECT COUNT(*) FROM "User")::int AS users,
        (SELECT COUNT(*) FROM "User" WHERE role = 'LISTENER')::int AS listeners,
        (SELECT COUNT(*) FROM "User" WHERE role = 'ARTIST')::int AS artists,
        (SELECT COUNT(*) FROM "User" WHERE role = 'LABEL')::int AS labels,
        (SELECT COUNT(*) FROM "User" WHERE "createdAt" > GREATEST(NOW() - INTERVAL '7 days', $1::timestamptz))::int AS "newUsers7",
        (SELECT COUNT(*) FROM "User" WHERE "accountStatus" <> 'ACTIVE')::int AS "closedAccounts",
        (SELECT COUNT(*) FROM "Song" WHERE status = 'ACCEPTED')::int AS songs,
        (SELECT COUNT(*) FROM "Song" WHERE status = 'ACCEPTED' AND "isForSale" = true)::int AS "forSale",
        (SELECT COUNT(*) FROM "Release" WHERE status = 'PENDING_REVIEW')::int AS "pendingReleases",
        (SELECT COUNT(*) FROM "RoleRequest" WHERE status = 'PENDING')::int AS "roleRequests",
        (SELECT COUNT(*) FROM "Ticket" WHERE status IN ('OPEN','IN_PROGRESS'))::int AS "openTickets",
        (SELECT COUNT(*) FROM "LabelVerification" WHERE status = 'PENDING')::int AS "labelsToVerify",
        (SELECT COUNT(*) FROM "Order" WHERE status = 'SUBMITTED')::int AS "paymentsToVerify",
        (SELECT COALESCE(EXTRACT(EPOCH FROM (NOW() - MIN("submittedAt")))/3600, 0) FROM "Order" WHERE status = 'SUBMITTED')::int AS "oldestPaymentHours",
        (SELECT COUNT(*) FROM "Payout" WHERE status = 'REQUESTED')::int AS "payoutsToDo",
        (SELECT COUNT(*) FROM "User" WHERE "lastLoginAt" > GREATEST(NOW() - INTERVAL '7 days', $1::timestamptz))::int AS active7,
        (SELECT COALESCE(SUM(amount),0) FROM "Order" WHERE status = 'PAID' AND "paidAt" > GREATEST(NOW() - INTERVAL '30 days', $1::timestamptz))::int AS sales30,
        (SELECT COALESCE(SUM("platformShare"),0) FROM "Order" WHERE status = 'PAID' AND "paidAt" > GREATEST(NOW() - INTERVAL '30 days', $1::timestamptz))::int AS platform30,
        (SELECT COUNT(*) FROM "Order" WHERE status = 'PAID' AND "paidAt" > GREATEST(NOW() - INTERVAL '30 days', $1::timestamptz))::int AS orders30,
        (SELECT COUNT(*) FROM "Play" WHERE "createdAt" > GREATEST(NOW() - INTERVAL '7 days', $1::timestamptz))::int AS plays7,
        (SELECT COUNT(*) FROM "Play" WHERE "createdAt" > GREATEST(NOW() - INTERVAL '14 days', $1::timestamptz) AND "createdAt" <= GREATEST(NOW() - INTERVAL '7 days', $1::timestamptz))::int AS "playsPrev7",
        (SELECT COUNT(*) FROM "User" WHERE "createdAt" > GREATEST(NOW() - INTERVAL '14 days', $1::timestamptz) AND "createdAt" <= GREATEST(NOW() - INTERVAL '7 days', $1::timestamptz))::int AS "newUsersPrev7",
        (SELECT COUNT(DISTINCT "listenerKey") FROM "Play" WHERE "createdAt" > GREATEST(NOW() - INTERVAL '7 days', $1::timestamptz))::int AS listeners7`, [since])).rows[0];
      const daily = (await pool.query(`SELECT to_char(d::date,'YYYY-MM-DD') AS day,
          (SELECT COUNT(*) FROM "User" WHERE "createdAt"::date = d::date AND "createdAt" >= $1::timestamptz)::int AS signups,
          (SELECT COUNT(*) FROM "Play" WHERE "createdAt"::date = d::date AND "createdAt" >= $1::timestamptz)::int AS plays,
          (SELECT COALESCE(SUM(amount),0) FROM "Order" WHERE status = 'PAID' AND "paidAt"::date = d::date AND "paidAt" >= $1::timestamptz)::int AS sales
        FROM generate_series(CURRENT_DATE - INTERVAL '29 days', CURRENT_DATE, INTERVAL '1 day') d ORDER BY d`, [since])).rows;
      const recentUsers = (await pool.query(`SELECT id, name, "artistName", email, role, "createdAt", "profilePic" FROM "User" ORDER BY "createdAt" DESC LIMIT 8`)).rows;
      const topSongs = (await pool.query(`SELECT s.id, s.title, s.plays, COALESCE(u."artistName", u.name) AS artist FROM "Song" s LEFT JOIN "User" u ON u.id = s."artistId" WHERE s.status = 'ACCEPTED' ORDER BY s.plays DESC NULLS LAST LIMIT 8`)).rows;
      const closures = (await pool.query(`SELECT reason, mode, COUNT(*)::int AS n FROM "AccountClosure" WHERE "createdAt" > GREATEST(NOW() - INTERVAL '90 days', $1::timestamptz) GROUP BY reason, mode ORDER BY n DESC`, [since]).catch(() => ({ rows: [] }))).rows;
      res.json({ totals: n, daily, recentUsers, topSongs, closures, statsSince: since === '1970-01-01T00:00:00Z' ? null : since });
    } catch (e) {
      console.error('Admin overview:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  }));

  // Remise à zéro des chiffres : ne supprime rien. Les compteurs (ventes, écoutes, inscriptions, actifs) repartent d'aujourd'hui.
  app.post('/api/admin/stats/reset', ...A, safe(async (req, res) => {
    const restore = req.body?.restore === true;
    if (restore) await pool.query(`DELETE FROM "Setting" WHERE key = 'statsSince'`);
    else await pool.query(`INSERT INTO "Setting" (key, value, "updatedAt") VALUES ('statsSince', $1, NOW()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = NOW()`, [JSON.stringify({ at: new Date().toISOString() })]);
    audit(req, restore ? 'stats.restore' : 'stats.reset', 'Setting', 'statsSince', {});
    res.json({ success: true });
  }));

  // ---------- Comptes ----------
  app.get('/api/admin/users', ...A, safe(async (req, res) => {
    const role = ['LISTENER', 'ARTIST', 'LABEL', 'BEATMAKER', 'ADMIN'].includes(req.query.role) ? req.query.role : null;
    const status = ['ACTIVE', 'DEACTIVATED', 'PENDING_DELETION', 'SUSPENDED'].includes(req.query.status) ? req.query.status : null;
    const page = Math.max(1, Number(req.query.page) || 1);
    const q = String(req.query.q || '').trim();
    const where = ['($1::text IS NULL OR role = $1)', '($2::text IS NULL OR "accountStatus" = $2)'];
    const vals = [role, status];
    if (q) { vals.push(like(q)); where.push(`(email ILIKE $${vals.length} OR handle ILIKE $${vals.length} OR name ILIKE $${vals.length} OR "artistName" ILIKE $${vals.length})`); }
    const w = where.join(' AND ');
    const total = (await pool.query(`SELECT COUNT(*)::int AS n FROM "User" WHERE ${w}`, vals)).rows[0].n;
    vals.push((page - 1) * 30);
    const { rows } = await pool.query(
      `SELECT u.id, u.email, u.name, u."artistName", u.community, u.phone, u."phoneCountry", u."phoneContactOk", u.handle, u."signupLocation", u."lastLocation", u.role, u."accountStatus", u."emailVerified", u."labelVerified", u.founder, u.verified, (u.verified OR EXISTS (SELECT 1 FROM "BadgeSub" bs WHERE bs."userId" = u.id AND bs."activateAt" <= NOW() AND bs."endsAt" > NOW())) AS certified, (SELECT bs."endsAt" FROM "BadgeSub" bs WHERE bs."userId" = u.id) AS "badgeEndsAt", u."founderNote", u.country, u."profilePic",
              u."createdAt", u."lastLoginAt", u."deleteAt", u."adminDeleteAt", u."suspendedUntil", u."closeReason",
              (SELECT COUNT(*)::int FROM "Song" s WHERE s."artistId" = u.id AND s.status = 'ACCEPTED') AS songs,
              (SELECT COUNT(*)::int FROM "Strike" k WHERE k."userId" = u.id AND k."expiresAt" > NOW()) AS strikes
         FROM "User" u WHERE ${w} ORDER BY u."createdAt" DESC LIMIT 30 OFFSET $${vals.length}`, vals,
    );
    res.json({ users: rows, total, page, pages: Math.max(1, Math.ceil(total / 30)) });
  }));

  // Contacts ayant accepté d'être joints (pour les groupes et annonces). Jamais exposés ailleurs.
  app.get('/api/admin/contacts', ...A, safe(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, name, "artistName", role, community, phone, "phoneCountry", email FROM "User"
        WHERE phone IS NOT NULL AND "phoneContactOk" = true AND "accountStatus" = 'ACTIVE' ORDER BY "createdAt" DESC LIMIT 5000`,
    );
    audit(req, 'contacts.export', 'User', 'all', { count: rows.length });
    res.json({ contacts: rows });
  }));

  app.patch('/api/admin/users/:id', ...A, safe(async (req, res) => {
    const id = toInt(req.params.id);
    const target = id && (await pool.query('SELECT id, role, email, name, "accountStatus" FROM "User" WHERE id = $1', [id])).rows[0];
    if (!target) return res.status(404).json({ error: 'Compte introuvable' });
    if (target.id === req.user.id) return res.status(400).json({ error: 'Tu ne peux pas modifier ton propre compte ici.' });
    const { role, action } = req.body || {};
    // Communauté : choisie à la création du compte, ensuite seul l'admin la change (à la demande de l'artiste).
    if (req.body?.community !== undefined) {
      const c = String(req.body.community || '').trim();
      if (c && !COMMUNITIES.includes(c)) return res.status(400).json({ error: 'Communauté invalide' });
      await pool.query('UPDATE "User" SET community = $1, "updatedAt" = NOW() WHERE id = $2', [c || null, id]);
      audit(req, 'user.community', 'User', id, { to: c || null });
    }
    if (role !== undefined) {
      if (!['LISTENER', 'ARTIST', 'LABEL', 'BEATMAKER'].includes(role)) return res.status(400).json({ error: 'Rôle invalide (le rôle administrateur ne se donne pas depuis le site)' });
      if (target.role === 'ADMIN') return res.status(403).json({ error: 'Impossible de modifier un administrateur' });
      await pool.query('UPDATE "User" SET role = $1, "tokenVersion" = "tokenVersion" + 1 WHERE id = $2', [role, id]);
      audit(req, 'user.role', 'User', id, { from: target.role, to: role });
    }
    if (action === 'suspend' || action === 'unsuspend') {
      if (target.role === 'ADMIN') return res.status(403).json({ error: 'Impossible de suspendre un administrateur' });
      const reason = String(req.body?.reason || '').trim().slice(0, 500);
      let until = null;
      if (action === 'suspend') {
        if (reason.length < 5) return res.status(400).json({ error: 'Indique la raison de la suspension' });
        // Durée en heures : 0 = jusqu'à décision de l'équipe. Sinon levée automatique à l'échéance.
        const hours = Number(req.body?.hours);
        if (![0, 1, 24, 72, 168, 720].includes(hours)) return res.status(400).json({ error: 'Choisis la durée de la suspension' });
        until = hours ? new Date(Date.now() + hours * 3600000) : null;
        await pool.query(`UPDATE "User" SET "accountStatus" = 'SUSPENDED', "closeReason" = $1, "suspendedUntil" = $2, "tokenVersion" = "tokenVersion" + 1 WHERE id = $3`, [reason, until, id]);
        await pool.query(`UPDATE "Song" SET status = 'ACCOUNT_HIDDEN' WHERE "artistId" = $1 AND status = 'ACCEPTED'`, [id]);
        const when = until
          ? para(`Durée de la suspension : <b>jusqu’au ${fmtDate(until)}</b> (heure de Nouakchott). Ton compte sera <b>réactivé automatiquement</b> à cette date, sans aucune démarche de ta part.`)
          : para('Durée : jusqu’à nouvel examen de ton dossier par l’équipe. Tu peux nous écrire pour demander une révision.');
        sendEmail({ to: target.email, ...simpleTpl({ subject: 'Ton compte DANBE MUSIC est suspendu', title: 'Compte suspendu', badge: 'Compte', accent: 'red', to: target.email,
          bodyHtml: para(`Bonjour ${escapeHtmlEmail(target.name || '')},`) + para('Ton compte a été suspendu par l’équipe DANBE MUSIC pour la raison suivante :') + box(escapeHtmlEmail(reason), 'red') + when
            + para('Pendant la suspension, tu ne peux pas te connecter et ta musique n’est plus visible. Si tu penses qu’il s’agit d’une erreur, contacte le service client.'),
          cta: { label: 'Contacter le service client', url: `${frontendUrl}/contact?type=compte` } }) }).catch(() => {});
      } else if (liftSuspension) {
        await liftSuspension(target);
      } else {
        await pool.query(`UPDATE "User" SET "accountStatus" = 'ACTIVE', "closeReason" = NULL, "suspendedUntil" = NULL WHERE id = $1`, [id]);
        await pool.query(`UPDATE "Song" SET status = 'ACCEPTED' WHERE "artistId" = $1 AND status = 'ACCOUNT_HIDDEN'`, [id]);
      }
      if (action === 'unsuspend') await pool.query('UPDATE "User" SET "adminDeleteAt" = NULL WHERE id = $1', [id]); // lever la suspension annule aussi une suppression programmée
      audit(req, `user.${action}`, 'User', id, { reason, until });
    }
    if (action === 'certify' || action === 'uncertify') {
      if (target.role === 'ADMIN') return res.status(400).json({ error: 'Pas de badge pour un administrateur.' });
      await pool.query('UPDATE "User" SET verified = $1 WHERE id = $2', [action === 'certify', id]);
      audit(req, `user.${action}`, 'User', id);
    }
    if (action === 'founder' || action === 'unfounder') {
      if (!['ARTIST', 'LABEL', 'BEATMAKER'].includes(target.role)) return res.status(400).json({ error: 'Le badge fondateur est réservé aux artistes, labels et beatmakers.' });
      const note = String(req.body?.note || '').trim().slice(0, 400) || null;
      await pool.query('UPDATE "User" SET founder = $1, "founderNote" = $2, "founderSince" = CASE WHEN $1 THEN COALESCE("founderSince", NOW()) ELSE NULL END WHERE id = $3', [action === 'founder', action === 'founder' ? note : null, id]);
      audit(req, `user.${action}`, 'User', id);
    }
    if (action === 'verify-email') {
      await pool.query('UPDATE "User" SET "emailVerified" = true WHERE id = $1', [id]);
      audit(req, 'user.verify-email', 'User', id);
    }
    invalidateUserCache(id);
    res.json({ success: true });
  }));

  // Compte officiel (DANBE MUSIC) : jamais supprimable depuis l'administration.
  const isOfficial = (t) => t.role === 'LABEL' && t.handle === 'sonimusic';

  // Suppression avec compte à rebours : le compte est suspendu, puis supprimé à l'échéance, sauf si tu annules avant.
  app.post('/api/admin/users/:id/schedule-delete', ...A, safe(async (req, res) => {
    const id = toInt(req.params.id);
    const target = id && (await pool.query('SELECT * FROM "User" WHERE id = $1', [id])).rows[0];
    if (!target) return res.status(404).json({ error: 'Compte introuvable' });
    if (target.id === req.user.id || target.role === 'ADMIN') return res.status(403).json({ error: 'Impossible de supprimer un administrateur' });
    if (isOfficial(target)) return res.status(403).json({ error: 'Le compte officiel DANBE MUSIC ne peut pas être supprimé.' });
    if (String(req.body?.confirm || '').trim().toLowerCase() !== String(target.email).trim().toLowerCase()) return res.status(400).json({ error: 'Recopie l’adresse e-mail du compte pour confirmer' });
    const days = Number(req.body?.days);
    if (![1, 3, 7, 14, 30].includes(days)) return res.status(400).json({ error: 'Choisis le délai avant la suppression' });
    const at = new Date(Date.now() + days * 86400000);
    await pool.query(`UPDATE "User" SET "accountStatus" = 'SUSPENDED', "closeReason" = 'Suppression programmée par l’équipe', "suspendedUntil" = NULL, "adminDeleteAt" = $1, "tokenVersion" = "tokenVersion" + 1 WHERE id = $2`, [at, id]);
    await pool.query(`UPDATE "Song" SET status = 'ACCOUNT_HIDDEN' WHERE "artistId" = $1 AND status = 'ACCEPTED'`, [id]);
    invalidateUserCache(id);
    audit(req, 'user.schedule-delete', 'User', id, { email: target.email, days });
    sendEmail({ to: target.email, ...simpleTpl({ subject: 'Ton compte DANBE MUSIC sera supprimé', title: 'Suppression de ton compte programmée', badge: 'Compte', accent: 'red', to: target.email,
      bodyHtml: para(`Bonjour ${escapeHtmlEmail(target.name || '')},`) + para(`L’équipe DANBE MUSIC a programmé la suppression définitive de ton compte le <b>${fmtDate(at)}</b>. D’ici là, ton compte est suspendu.`)
        + para('Si tu penses qu’il s’agit d’une erreur, contacte-nous avant cette date.'),
      cta: { label: 'Contacter le service client', url: `${frontendUrl}/contact?type=compte` } }) }).catch(() => {});
    res.json({ success: true, adminDeleteAt: at });
  }));

  app.post('/api/admin/users/:id/cancel-delete', ...A, safe(async (req, res) => {
    const id = toInt(req.params.id);
    const target = id && (await pool.query('SELECT * FROM "User" WHERE id = $1 AND "adminDeleteAt" IS NOT NULL', [id])).rows[0];
    if (!target) return res.status(404).json({ error: 'Aucune suppression programmée pour ce compte' });
    await pool.query('UPDATE "User" SET "adminDeleteAt" = NULL WHERE id = $1', [id]);
    if (liftSuspension) await liftSuspension(target);
    else {
      await pool.query(`UPDATE "User" SET "accountStatus" = 'ACTIVE', "closeReason" = NULL, "suspendedUntil" = NULL WHERE id = $1`, [id]);
      await pool.query(`UPDATE "Song" SET status = 'ACCEPTED' WHERE "artistId" = $1 AND status = 'ACCOUNT_HIDDEN'`, [id]);
    }
    invalidateUserCache(id);
    audit(req, 'user.cancel-delete', 'User', id, { email: target.email });
    res.json({ success: true });
  }));

  app.delete('/api/admin/users/:id', ...A, safe(async (req, res) => {
    const id = toInt(req.params.id);
    const target = id && (await pool.query('SELECT * FROM "User" WHERE id = $1', [id])).rows[0];
    if (!target) return res.status(404).json({ error: 'Compte introuvable' });
    if (target.role === 'ADMIN') return res.status(403).json({ error: 'Impossible de supprimer un administrateur' });
    if (isOfficial(target)) return res.status(403).json({ error: 'Le compte officiel DANBE MUSIC ne peut pas être supprimé.' });
    if (String(req.body?.confirm || '').trim().toLowerCase() !== String(target.email).trim().toLowerCase()) return res.status(400).json({ error: 'Recopie l’adresse e-mail du compte pour confirmer' });
    await purgeUser(target);
    invalidateUserCache(id);
    audit(req, 'user.delete', 'User', id, { email: target.email, role: target.role });
    res.json({ success: true });
  }));

  // ---------- Titres ----------
  app.get('/api/admin/songs', ...A, safe(async (req, res) => {
    const status = ['ACCEPTED', 'PENDING', 'REJECTED', 'TAKEN_DOWN', 'ACCOUNT_HIDDEN'].includes(req.query.status) ? req.query.status : null;
    const page = Math.max(1, Number(req.query.page) || 1);
    const vals = [status];
    let w = '($1::text IS NULL OR s.status = $1)';
    if (req.query.q) { vals.push(like(req.query.q)); w += ` AND (s.title ILIKE $${vals.length} OR u."artistName" ILIKE $${vals.length} OR u.name ILIKE $${vals.length})`; }
    const total = (await pool.query(`SELECT COUNT(*)::int AS n FROM "Song" s LEFT JOIN "User" u ON u.id = s."artistId" WHERE ${w}`, vals)).rows[0].n;
    vals.push((page - 1) * 30);
    const { rows } = await pool.query(
      `SELECT s.id, s.title, s.status, s.plays, s.genre, s."coverArt", s."isForSale", s.price, s."releaseId", s."createdAt",
              u.id AS "artistId", COALESCE(u."artistName", u.name) AS artist,
              (SELECT COUNT(*)::int FROM "Comment" c WHERE c."songId" = s.id) AS comments
         FROM "Song" s LEFT JOIN "User" u ON u.id = s."artistId" WHERE ${w} ORDER BY s."createdAt" DESC LIMIT 30 OFFSET $${vals.length}`, vals,
    );
    res.json({ songs: rows, total, page, pages: Math.max(1, Math.ceil(total / 30)) });
  }));

  app.post('/api/admin/songs/:id/:action', ...A, safe(async (req, res) => {
    const id = toInt(req.params.id);
    const { action } = req.params;
    const reason = String(req.body?.reason || '').trim().slice(0, 500);
    if (!['hide', 'restore'].includes(action)) return res.status(400).json({ error: 'Action inconnue' });
    if (action === 'hide' && reason.length < 5) return res.status(400).json({ error: 'Indique la raison du retrait' });
    const r = await pool.query(
      action === 'hide'
        ? `UPDATE "Song" SET status = 'TAKEN_DOWN', "rejectionReason" = $2 WHERE id = $1 AND status <> 'TAKEN_DOWN' RETURNING id, title, "artistId"`
        : `UPDATE "Song" SET status = 'ACCEPTED', "rejectionReason" = NULL WHERE id = $1 AND status IN ('TAKEN_DOWN','REJECTED') RETURNING id, title, "artistId"`,
      action === 'hide' ? [id, reason] : [id],
    );
    if (!r.rowCount) return res.status(404).json({ error: 'Titre introuvable ou déjà dans cet état' });
    const song = r.rows[0];
    if (song.artistId) {
      pushNotify(pool, song.artistId, { type: 'song', title: action === 'hide' ? 'Titre retiré' : 'Titre rétabli', message: action === 'hide' ? `« ${song.title} » a été retiré : ${reason}` : `« ${song.title} » est de nouveau en ligne.`, link: '/my-songs' });
    }
    audit(req, `song.${action}`, 'Song', id, { reason, title: song.title });
    res.json({ success: true });
  }));

  // ---------- Service client ----------
  app.get('/api/admin/tickets', ...A, safe(async (req, res) => {
    const status = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(req.query.status) ? req.query.status : null;
    const { rows } = await pool.query(
      `SELECT t.*, (SELECT COUNT(*)::int FROM "TicketReply" r WHERE r."ticketId" = t.id) AS replies
         FROM "Ticket" t WHERE ($1::text IS NULL OR t.status = $1) ORDER BY (t.status IN ('OPEN','IN_PROGRESS')) DESC, t."createdAt" DESC LIMIT 200`, [status],
    );
    const counts = (await pool.query(`SELECT status, COUNT(*)::int AS n FROM "Ticket" GROUP BY status`)).rows;
    res.json({ tickets: rows.map((t) => ({ ...t, categoryLabel: TICKET_CATEGORIES[t.category] || t.category })), counts });
  }));

  app.get('/api/admin/tickets/:id', ...A, safe(async (req, res) => {
    const id = toInt(req.params.id);
    const t = (await pool.query('SELECT * FROM "Ticket" WHERE id = $1', [id])).rows[0];
    if (!t) return res.status(404).json({ error: 'Demande introuvable' });
    const replies = (await pool.query('SELECT * FROM "TicketReply" WHERE "ticketId" = $1 ORDER BY "createdAt"', [id])).rows;
    res.json({ ticket: { ...t, categoryLabel: TICKET_CATEGORIES[t.category] || t.category }, replies });
  }));

  app.post('/api/admin/tickets/:id/reply', ...A, safe(async (req, res) => {
    const id = toInt(req.params.id);
    const message = String(req.body?.message || '').trim();
    const status = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(req.body?.status) ? req.body.status : null;
    const t = (await pool.query('SELECT * FROM "Ticket" WHERE id = $1', [id])).rows[0];
    if (!t) return res.status(404).json({ error: 'Demande introuvable' });
    if (!message && !status) return res.status(400).json({ error: 'Écris une réponse ou change le statut' });
    if (message.length > 5000) return res.status(400).json({ error: 'Réponse trop longue' });
    if (message) {
      await pool.query('INSERT INTO "TicketReply" ("ticketId", "adminId", message) VALUES ($1,$2,$3)', [id, req.user.id, message]);
      const safe = message.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/\n/g, '<br>');
      sendEmail({ to: t.email, ...simpleTpl({
        subject: `[${t.ref}] Réponse du service client DANBE MUSIC`, title: 'Réponse à ta demande', badge: `Demande ${t.ref}`, accent: 'blue', to: t.email,
        bodyHtml: para(`Bonjour ${t.name.replace(/[<>&]/g, '')},`) + para(`Voici notre réponse à ta demande « ${t.subject.replace(/[<>&]/g, '')} » :`) + box(safe, 'blue') + para('Tu peux répondre en ouvrant une nouvelle demande en rappelant ce numéro.'),
        cta: { label: 'Contacter le service client', url: `${frontendUrl}/contact` },
      }) }).catch(() => {});
    }
    if (message && t.userId) pushNotify(pool, t.userId, { type: 'ticket', title: 'Réponse du service client', message: `${t.ref} : ${message.slice(0, 200)}`, link: '/contact' });
    const newStatus = status || (message ? 'IN_PROGRESS' : t.status);
    await pool.query('UPDATE "Ticket" SET status = $1, "updatedAt" = NOW() WHERE id = $2', [newStatus, id]);
    audit(req, 'ticket.reply', 'Ticket', id, { status: newStatus, replied: Boolean(message) });
    res.json({ success: true, status: newStatus });
  }));

  // ---------- Journal ----------
  app.get('/api/admin/audit', ...A, safe(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT a.*, COALESCE(u."artistName", u.name) AS "adminName" FROM "AuditLog" a LEFT JOIN "User" u ON u.id = a."adminId" ORDER BY a."createdAt" DESC LIMIT 200`,
    );
    res.json(rows);
  }));

  return { audit, requireAdmin };
}
