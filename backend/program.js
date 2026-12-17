// Programme créateurs (éligibilité à seuils) et droits par compte réglables par l'administration.
// Aucun versement automatique : le programme ne fait que mesurer l'éligibilité ; les paiements restent manuels.
export const PROGRAM_SCHEMA_SQL = `
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "disabledFeatures" TEXT[] NOT NULL DEFAULT '{}';
`;

// Fonctions que l'administration peut couper pour un compte.
export const FEATURES = {
  PUBLISH: 'Publier des sorties',
  BEATS: 'Vendre des beats',
  MESSAGES: 'Messagerie',
  FOLLOW: 'S’abonner à des comptes',
  PAYOUTS: 'Demander des versements',
  COMMENT: 'Commenter',
};

// Fonctions qui ont un sens pour chaque type de compte : l'administration ne voit que celles-là.
export const FEATURES_BY_ROLE = {
  LISTENER: ['COMMENT', 'FOLLOW', 'MESSAGES'],
  ARTIST: ['PUBLISH', 'PAYOUTS', 'COMMENT', 'FOLLOW', 'MESSAGES'],
  LABEL: ['PUBLISH', 'PAYOUTS', 'COMMENT', 'FOLLOW', 'MESSAGES'],
  BEATMAKER: ['BEATS', 'PAYOUTS', 'COMMENT', 'FOLLOW', 'MESSAGES'],
};
export const featuresFor = (role) => Object.fromEntries((FEATURES_BY_ROLE[role] || []).map((k) => [k, FEATURES[k]]));
export const DEFAULT_PROGRAM = { enabled: false, followers: 10000, plays: 10000, days: 365 };

const toId = (v) => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : null; };
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch((e) => {
  console.error('Erreur programme:', e.message);
  if (!res.headersSent) res.status(500).json({ error: 'Erreur serveur' });
});

// true si la fonction est coupée pour ce compte.
export const featureOff = async (pool, userId, key) => {
  const r = await pool.query('SELECT "disabledFeatures" AS d FROM "User" WHERE id = $1', [userId]).catch(() => ({ rows: [] }));
  return Boolean(r.rows[0]?.d?.includes(key));
};
export const FEATURE_OFF_MSG = 'Cette fonction est désactivée sur ton compte. Contacte le service client pour en savoir plus.';

export const programSettings = async (pool) => {
  const r = await pool.query(`SELECT value FROM "Setting" WHERE key = 'creatorProgram'`).catch(() => ({ rows: [] }));
  return { ...DEFAULT_PROGRAM, ...(r.rows[0]?.value || {}) };
};

export function registerProgramRoutes(app, { pool, authenticateToken, requireAdmin }) {
  const A = [authenticateToken, requireAdmin];
  const audit = (req, action, targetType, targetId, details) => pool.query(
    `INSERT INTO "AuditLog" ("adminId", action, "targetType", "targetId", details, ip) VALUES ($1,$2,$3,$4,$5,$6)`,
    [req.user?.id || null, action, targetType, String(targetId), JSON.stringify(details || {}), req.ip || null],
  ).catch(() => {});

  // Progression du créateur vers les seuils.
  app.get('/api/studio/program', authenticateToken, wrap(async (req, res) => {
    const u = (await pool.query('SELECT role FROM "User" WHERE id = $1', [req.user.id])).rows[0];
    if (!['ARTIST', 'LABEL', 'BEATMAKER'].includes(u?.role)) return res.status(403).json({ error: 'Réservé aux créateurs' });
    const cfg = await programSettings(pool);
    const s = (await pool.query(
      `SELECT (SELECT COUNT(*)::int FROM "Follow" WHERE "artistId" = $1) AS followers,
              (SELECT COUNT(*)::int FROM "Play" p JOIN "Song" s ON s.id = p."songId" WHERE s."artistId" = $1 AND p."createdAt" > NOW() - make_interval(days => $2)) AS plays`,
      [req.user.id, cfg.days],
    )).rows[0];
    const followersOk = s.followers >= cfg.followers;
    const playsOk = s.plays >= cfg.plays;
    res.json({ ...cfg, followersNow: s.followers, playsNow: s.plays, followersOk, playsOk, eligible: followersOk && playsOk });
  }));

  app.get('/api/admin/program', ...A, wrap(async (req, res) => res.json(await programSettings(pool))));
  app.put('/api/admin/program', ...A, wrap(async (req, res) => {
    const b = req.body || {};
    const num = (v, min, max, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
    const cfg = { enabled: Boolean(b.enabled), followers: num(b.followers, 1, 10_000_000, 10000), plays: num(b.plays, 1, 1_000_000_000, 10000), days: num(b.days, 1, 730, 365) };
    await pool.query(`INSERT INTO "Setting" (key, value, "updatedAt") VALUES ('creatorProgram', $1, NOW()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = NOW()`, [JSON.stringify(cfg)]);
    audit?.(req, 'program.settings', 'Setting', 'creatorProgram', cfg);
    res.json(cfg);
  }));

  // Droits par compte.
  app.get('/api/admin/users/:id/features', ...A, wrap(async (req, res) => {
    const u = (await pool.query('SELECT role, "disabledFeatures" AS d FROM "User" WHERE id = $1', [toId(req.params.id)])).rows[0];
    if (!u) return res.status(404).json({ error: 'Compte introuvable' });
    const features = featuresFor(u.role);
    res.json({ role: u.role, features, disabled: (u.d || []).filter((k) => features[k]) });
  }));
  app.put('/api/admin/users/:id/features', ...A, wrap(async (req, res) => {
    const id = toId(req.params.id);
    const t = id && (await pool.query('SELECT id, role FROM "User" WHERE id = $1', [id])).rows[0];
    if (!t) return res.status(404).json({ error: 'Compte introuvable' });
    if (t.role === 'ADMIN') return res.status(403).json({ error: 'Impossible de limiter un administrateur' });
    const allowed = featuresFor(t.role);
    const disabled = [...new Set((Array.isArray(req.body?.disabled) ? req.body.disabled : []).filter((k) => allowed[k]))];
    await pool.query('UPDATE "User" SET "disabledFeatures" = $1::text[] WHERE id = $2', [disabled, id]);
    audit?.(req, 'user.features', 'User', id, { disabled });
    res.json({ disabled });
  }));
}
