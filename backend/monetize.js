// Revenus du site (pubs et sponsors directs), annonces publiées depuis l'administration
// et calcul de la part mensuelle des créateurs. Les versements restent manuels.
import { notify } from './notify.js';
import { programSettings } from './program.js';

export const MONETIZE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "SiteAd" (
  id SERIAL PRIMARY KEY,
  advertiser TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL DEFAULT '',
  "imageUrl" TEXT,
  "linkUrl" TEXT NOT NULL,
  placements TEXT[] NOT NULL DEFAULT '{HOME}',
  active BOOLEAN NOT NULL DEFAULT true,
  "startsAt" TIMESTAMPTZ,
  "endsAt" TIMESTAMPTZ,
  impressions INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS "SiteAnnouncement" (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  "linkUrl" TEXT,
  "linkLabel" TEXT,
  kind TEXT NOT NULL DEFAULT 'NEWS',
  level TEXT NOT NULL DEFAULT 'INFO',
  published BOOLEAN NOT NULL DEFAULT false,
  "startsAt" TIMESTAMPTZ,
  "endsAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS "SiteRevenue" (
  id SERIAL PRIMARY KEY,
  month TEXT NOT NULL,
  source TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'MRU',
  note TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "SiteRevenue_month_idx" ON "SiteRevenue" (month);
CREATE TABLE IF NOT EXISTS "CreatorShare" (
  id SERIAL PRIMARY KEY,
  month TEXT NOT NULL,
  "userId" INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  plays INTEGER NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'MRU',
  status TEXT NOT NULL DEFAULT 'PENDING',
  "paidAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (month, "userId")
);
`;

export const PLACEMENTS = { HOME: 'Accueil', SEARCH: 'Recherche', BEATS: 'Beats', PROFILE: 'Profils artistes' };
export const SOURCES = { SPONSOR: 'Sponsor direct', ADS: 'Réseau de pub', FEATURED: 'Mise en avant payante', COMMISSION: 'Commissions', OTHER: 'Autre' };

const wrap = (fn) => (req, res, next) => fn(req, res, next).catch((e) => {
  console.error('Erreur monétisation:', e.message);
  if (!res.headersSent) res.status(500).json({ error: 'Erreur serveur' });
});
const toId = (v) => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : null; };
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const url = (v, httpsOnly = false) => {
  const s = str(v, 500);
  if (!s) return null;
  try {
    const u = new URL(s);
    if (u.protocol === 'https:' || (!httpsOnly && u.protocol === 'http:')) return u.toString();
  } catch { /* adresse invalide */ }
  return undefined;
};
const date = (v) => { if (!v) return null; const d = new Date(v); return Number.isNaN(d.getTime()) ? undefined : d.toISOString(); };
const monthOk = (m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m || ''));
const money = (v) => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) && n >= 0 && n <= 1e9 ? Math.round(n * 100) / 100 : null; };
export const thisMonth = () => new Date().toISOString().slice(0, 7);

export const DEFAULT_ADSENSE = { enabled: false, client: 'ca-pub-5939162609389994', slot: '' };

export function registerMonetizeRoutes(app, { pool, authenticateToken, requireAdmin, rateLimit }) {
  const A = [authenticateToken, requireAdmin];
  const audit = (req, action, targetType, targetId, details) => pool.query(
    `INSERT INTO "AuditLog" ("adminId", action, "targetType", "targetId", details, ip) VALUES ($1,$2,$3,$4,$5,$6)`,
    [req.user?.id || null, action, targetType, String(targetId), JSON.stringify(details || {}), req.ip || null],
  ).catch(() => {});
  const viewLimiter = rateLimit({ name: 'ad-view', windowMs: 60_000, max: 120 });
  const clickLimiter = rateLimit({ name: 'ad-click', windowMs: 60_000, max: 30 });
  const adsenseSettings = async () => {
    const r = await pool.query(`SELECT value FROM "Setting" WHERE key = 'adsense'`).catch(() => ({ rows: [] }));
    return { ...DEFAULT_ADSENSE, ...(r.rows[0]?.value || {}) };
  };
  const LIVE = `active AND ("startsAt" IS NULL OR "startsAt" <= NOW()) AND ("endsAt" IS NULL OR "endsAt" > NOW())`;

  // ───────── Public : pubs ─────────
  app.get('/api/ads', wrap(async (req, res) => {
    const place = String(req.query.placement || '');
    if (!PLACEMENTS[place]) return res.json({ ad: null, adsense: null });
    const { rows } = await pool.query(
      `SELECT id, advertiser, title, text, "imageUrl", "linkUrl" FROM "SiteAd" WHERE ${LIVE} AND $1 = ANY(placements) ORDER BY RANDOM() LIMIT 1`, [place],
    );
    // Sans sponsor direct, le site peut afficher une pub AdSense (seulement si l'administration l'a activée).
    const g = rows[0] ? null : await adsenseSettings();
    res.json({ ad: rows[0] || null, adsense: g?.enabled && g.slot ? { client: g.client, slot: g.slot } : null });
  }));
  app.post('/api/ads/:id/view', viewLimiter, wrap(async (req, res) => {
    const id = toId(req.params.id);
    if (id) await pool.query(`UPDATE "SiteAd" SET impressions = impressions + 1 WHERE id = $1 AND ${LIVE}`, [id]);
    res.json({ ok: true });
  }));
  app.post('/api/ads/:id/click', clickLimiter, wrap(async (req, res) => {
    const id = toId(req.params.id);
    if (id) await pool.query(`UPDATE "SiteAd" SET clicks = clicks + 1 WHERE id = $1 AND ${LIVE}`, [id]);
    res.json({ ok: true });
  }));

  // ───────── Public : annonces ─────────
  app.get('/api/announcements', wrap(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, title, body, "linkUrl", "linkLabel", kind, level, "createdAt" FROM "SiteAnnouncement"
        WHERE published AND ("startsAt" IS NULL OR "startsAt" <= NOW()) AND ("endsAt" IS NULL OR "endsAt" > NOW())
        ORDER BY "createdAt" DESC LIMIT 50`,
    );
    res.json(rows);
  }));

  // ───────── Admin : réglage AdSense ─────────
  app.get('/api/admin/adsense', ...A, wrap(async (req, res) => res.json(await adsenseSettings())));
  app.put('/api/admin/adsense', ...A, wrap(async (req, res) => {
    const b = req.body || {};
    const client = str(b.client, 40);
    const slot = str(b.slot, 30);
    if (!/^ca-pub-\d{10,20}$/.test(client)) return res.status(400).json({ error: 'Identifiant éditeur invalide (ca-pub-…).' });
    if (slot && !/^\d{6,20}$/.test(slot)) return res.status(400).json({ error: 'Numéro de bloc invalide (chiffres seulement).' });
    const v = { enabled: Boolean(b.enabled) && Boolean(slot), client, slot };
    await pool.query(`INSERT INTO "Setting" (key, value, "updatedAt") VALUES ('adsense', $1, NOW()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = NOW()`, [JSON.stringify(v)]);
    audit(req, 'adsense.settings', 'Setting', 'adsense', { enabled: v.enabled });
    res.json(v);
  }));

  // ───────── Admin : pubs ─────────
  const adBody = (b) => {
    const placements = [...new Set((Array.isArray(b.placements) ? b.placements : []).filter((p) => PLACEMENTS[p]))];
    const linkUrl = url(b.linkUrl);
    const imageUrl = url(b.imageUrl, true);
    const startsAt = date(b.startsAt);
    const endsAt = date(b.endsAt);
    const advertiser = str(b.advertiser, 80);
    if (!advertiser) return { error: 'Indique le nom du sponsor.' };
    if (!linkUrl) return { error: 'Adresse du lien invalide (elle doit commencer par https://).' };
    if (imageUrl === undefined) return { error: 'Adresse de l’image invalide (https:// obligatoire).' };
    if (startsAt === undefined || endsAt === undefined) return { error: 'Date invalide.' };
    if (!placements.length) return { error: 'Choisis au moins un emplacement.' };
    if (!imageUrl && !str(b.title, 120)) return { error: 'Ajoute une image ou un titre.' };
    return { v: [advertiser, str(b.title, 120), str(b.text, 240), imageUrl, linkUrl, placements, b.active !== false, startsAt, endsAt] };
  };
  app.get('/api/admin/ads', ...A, wrap(async (req, res) => {
    const { rows } = await pool.query(`SELECT *, (${LIVE}) AS live FROM "SiteAd" ORDER BY id DESC LIMIT 200`);
    res.json({ ads: rows, placements: PLACEMENTS });
  }));
  app.post('/api/admin/ads', ...A, wrap(async (req, res) => {
    const r = adBody(req.body || {});
    if (r.error) return res.status(400).json({ error: r.error });
    const { rows } = await pool.query(
      `INSERT INTO "SiteAd" (advertiser, title, text, "imageUrl", "linkUrl", placements, active, "startsAt", "endsAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`, r.v,
    );
    audit(req, 'ad.create', 'SiteAd', rows[0].id, { advertiser: r.v[0] });
    res.json({ id: rows[0].id });
  }));
  app.put('/api/admin/ads/:id', ...A, wrap(async (req, res) => {
    const id = toId(req.params.id);
    const r = adBody(req.body || {});
    if (r.error) return res.status(400).json({ error: r.error });
    const u = id && await pool.query(
      `UPDATE "SiteAd" SET advertiser=$2, title=$3, text=$4, "imageUrl"=$5, "linkUrl"=$6, placements=$7, active=$8, "startsAt"=$9, "endsAt"=$10 WHERE id=$1 RETURNING id`, [id, ...r.v],
    );
    if (!u?.rows.length) return res.status(404).json({ error: 'Pub introuvable' });
    audit(req, 'ad.update', 'SiteAd', id, { advertiser: r.v[0], active: r.v[6] });
    res.json({ ok: true });
  }));
  app.delete('/api/admin/ads/:id', ...A, wrap(async (req, res) => {
    const id = toId(req.params.id);
    if (id) await pool.query('DELETE FROM "SiteAd" WHERE id = $1', [id]);
    audit(req, 'ad.delete', 'SiteAd', id, {});
    res.json({ ok: true });
  }));

  // ───────── Admin : annonces ─────────
  const annBody = (b) => {
    const title = str(b.title, 140);
    const linkUrl = url(b.linkUrl);
    const startsAt = date(b.startsAt);
    const endsAt = date(b.endsAt);
    if (!title) return { error: 'Le titre est obligatoire.' };
    if (linkUrl === undefined) return { error: 'Adresse du lien invalide.' };
    if (startsAt === undefined || endsAt === undefined) return { error: 'Date invalide.' };
    const kind = ['NEWS', 'BANNER'].includes(b.kind) ? b.kind : 'NEWS';
    const level = ['INFO', 'PROMO', 'WARNING'].includes(b.level) ? b.level : 'INFO';
    return { v: [title, str(b.body, 4000), linkUrl, linkUrl ? str(b.linkLabel, 40) || 'En savoir plus' : null, kind, level, Boolean(b.published), startsAt, endsAt] };
  };
  app.get('/api/admin/announcements', ...A, wrap(async (req, res) => {
    const { rows } = await pool.query('SELECT * FROM "SiteAnnouncement" ORDER BY "createdAt" DESC LIMIT 200');
    res.json(rows);
  }));
  app.post('/api/admin/announcements', ...A, wrap(async (req, res) => {
    const r = annBody(req.body || {});
    if (r.error) return res.status(400).json({ error: r.error });
    const { rows } = await pool.query(
      `INSERT INTO "SiteAnnouncement" (title, body, "linkUrl", "linkLabel", kind, level, published, "startsAt", "endsAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`, r.v,
    );
    audit(req, 'announcement.create', 'SiteAnnouncement', rows[0].id, { title: r.v[0], published: r.v[6] });
    res.json({ id: rows[0].id });
  }));
  app.put('/api/admin/announcements/:id', ...A, wrap(async (req, res) => {
    const id = toId(req.params.id);
    const r = annBody(req.body || {});
    if (r.error) return res.status(400).json({ error: r.error });
    const u = id && await pool.query(
      `UPDATE "SiteAnnouncement" SET title=$2, body=$3, "linkUrl"=$4, "linkLabel"=$5, kind=$6, level=$7, published=$8, "startsAt"=$9, "endsAt"=$10, "updatedAt"=NOW() WHERE id=$1 RETURNING id`, [id, ...r.v],
    );
    if (!u?.rows.length) return res.status(404).json({ error: 'Annonce introuvable' });
    audit(req, 'announcement.update', 'SiteAnnouncement', id, { title: r.v[0], published: r.v[6] });
    res.json({ ok: true });
  }));
  app.delete('/api/admin/announcements/:id', ...A, wrap(async (req, res) => {
    const id = toId(req.params.id);
    if (id) await pool.query('DELETE FROM "SiteAnnouncement" WHERE id = $1', [id]);
    audit(req, 'announcement.delete', 'SiteAnnouncement', id, {});
    res.json({ ok: true });
  }));

  // ───────── Admin : revenus encaissés du site ─────────
  app.get('/api/admin/revenue', ...A, wrap(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, month, source, amount::float AS amount, currency, note, "createdAt" FROM "SiteRevenue" ORDER BY month DESC, id DESC LIMIT 300`,
    );
    const ads = (await pool.query('SELECT COALESCE(SUM(impressions),0)::int AS impressions, COALESCE(SUM(clicks),0)::int AS clicks FROM "SiteAd"')).rows[0];
    res.json({ entries: rows, sources: SOURCES, ads });
  }));
  app.post('/api/admin/revenue', ...A, wrap(async (req, res) => {
    const b = req.body || {};
    const amount = money(b.amount);
    if (!monthOk(b.month)) return res.status(400).json({ error: 'Mois invalide (AAAA-MM).' });
    if (!SOURCES[b.source]) return res.status(400).json({ error: 'Source invalide.' });
    if (amount === null || amount <= 0) return res.status(400).json({ error: 'Montant invalide.' });
    const { rows } = await pool.query(
      `INSERT INTO "SiteRevenue" (month, source, amount, note) VALUES ($1,$2,$3,$4) RETURNING id`, [b.month, b.source, amount, str(b.note, 200) || null],
    );
    audit(req, 'revenue.add', 'SiteRevenue', rows[0].id, { month: b.month, source: b.source, amount });
    res.json({ id: rows[0].id });
  }));
  app.delete('/api/admin/revenue/:id', ...A, wrap(async (req, res) => {
    const id = toId(req.params.id);
    if (id) await pool.query('DELETE FROM "SiteRevenue" WHERE id = $1', [id]);
    audit(req, 'revenue.delete', 'SiteRevenue', id, {});
    res.json({ ok: true });
  }));

  // ───────── Admin : part du mois des créateurs ─────────
  // Part = pourcentage choisi du revenu encaissé, répartie entre les créateurs éligibles au prorata de leurs écoutes du mois.
  const compute = async (month, revenue, percent) => {
    const cfg = await programSettings(pool);
    const start = `${month}-01T00:00:00Z`;
    const { rows } = await pool.query(
      `WITH mp AS (
         SELECT s."artistId" AS uid, COUNT(*)::int AS plays
           FROM "Play" p JOIN "Song" s ON s.id = p."songId"
          WHERE p."createdAt" >= $1::timestamptz AND p."createdAt" < ($1::timestamptz + interval '1 month')
          GROUP BY s."artistId"
       )
       SELECT u.id, COALESCE(u."artistName", u.name) AS name, u.role, mp.plays,
              (SELECT COUNT(*)::int FROM "Follow" f WHERE f."artistId" = u.id) AS followers,
              (SELECT COUNT(*)::int FROM "Play" p JOIN "Song" s ON s.id = p."songId"
                WHERE s."artistId" = u.id AND p."createdAt" <= ($1::timestamptz + interval '1 month')
                  AND p."createdAt" > ($1::timestamptz + interval '1 month') - make_interval(days => $2)) AS "periodPlays"
         FROM mp JOIN "User" u ON u.id = mp.uid
        WHERE u.role IN ('ARTIST','LABEL','BEATMAKER') AND u."accountStatus" = 'ACTIVE' AND NOT ('PAYOUTS' = ANY(u."disabledFeatures"))
        ORDER BY mp.plays DESC`, [start, cfg.days],
    );
    const eligible = rows.filter((r) => r.followers >= cfg.followers && r.periodPlays >= cfg.plays);
    const pool_ = Math.round(revenue * percent) / 100;
    const total = eligible.reduce((s, r) => s + r.plays, 0);
    const creators = eligible.map((r) => ({ ...r, amount: total ? Math.floor((pool_ * r.plays * 100) / total) / 100 : 0 }));
    return { month, revenue, percent, pool: pool_, totalPlays: total, creators, program: cfg, considered: rows.length };
  };
  app.get('/api/admin/share', ...A, wrap(async (req, res) => {
    const month = monthOk(req.query.month) ? req.query.month : thisMonth();
    const sum = (await pool.query('SELECT COALESCE(SUM(amount),0)::float AS s FROM "SiteRevenue" WHERE month = $1', [month])).rows[0].s;
    const revenue = req.query.revenue !== undefined && req.query.revenue !== '' ? money(req.query.revenue) : sum;
    const percent = Math.min(100, Math.max(0, Number(req.query.percent ?? 20) || 0));
    if (revenue === null) return res.status(400).json({ error: 'Montant invalide.' });
    const saved = (await pool.query(
      `SELECT c.id, c."userId", COALESCE(u."artistName", u.name) AS name, c.plays, c.amount::float AS amount, c.currency, c.status, c."paidAt"
         FROM "CreatorShare" c JOIN "User" u ON u.id = c."userId" WHERE c.month = $1 ORDER BY c.amount DESC`, [month],
    )).rows;
    res.json({ ...(await compute(month, revenue, percent)), recorded: sum, saved });
  }));
  app.post('/api/admin/share', ...A, wrap(async (req, res) => {
    const b = req.body || {};
    if (!monthOk(b.month)) return res.status(400).json({ error: 'Mois invalide.' });
    const revenue = money(b.revenue);
    const percent = Math.min(100, Math.max(0, Number(b.percent) || 0));
    if (revenue === null || revenue <= 0 || percent <= 0) return res.status(400).json({ error: 'Indique un revenu et un pourcentage.' });
    if (b.month >= thisMonth()) return res.status(400).json({ error: 'Le mois doit être terminé avant d’enregistrer la répartition.' });
    const exists = (await pool.query('SELECT COUNT(*)::int AS n FROM "CreatorShare" WHERE month = $1', [b.month])).rows[0].n;
    if (exists) return res.status(409).json({ error: 'Ce mois est déjà enregistré.' });
    const r = await compute(b.month, revenue, percent);
    const rows = r.creators.filter((c) => c.amount > 0);
    for (const c of rows) {
      await pool.query(`INSERT INTO "CreatorShare" (month, "userId", plays, amount) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [b.month, c.id, c.plays, c.amount]);
    }
    audit(req, 'share.save', 'CreatorShare', b.month, { revenue, percent, creators: rows.length, pool: r.pool });
    res.json({ saved: rows.length });
  }));
  app.put('/api/admin/share/:id/paid', ...A, wrap(async (req, res) => {
    const id = toId(req.params.id);
    const u = id && await pool.query(
      `UPDATE "CreatorShare" SET status = 'PAID', "paidAt" = NOW() WHERE id = $1 AND status = 'PENDING' RETURNING "userId", month, amount::float AS amount, currency`, [id],
    );
    if (!u?.rows.length) return res.status(404).json({ error: 'Part introuvable ou déjà payée' });
    const s = u.rows[0];
    audit(req, 'share.paid', 'CreatorShare', id, { month: s.month, amount: s.amount });
    notify(pool, s.userId, { type: 'share', title: 'Part du mois versée', message: `Ta part du programme créateurs pour ${s.month} (${s.amount} ${s.currency}) a été versée.`, link: '/revenus', dedupeKey: `share:${id}` }).catch(() => {});
    res.json({ ok: true });
  }));

  // ───────── Admin : tableau de bord de l'argent ─────────
  // Estimation à partir des commandes validées et des versements enregistrés : à comparer avec tes soldes Bankily/Masrvi.
  app.get('/api/admin/finance', ...A, wrap(async (req, res) => {
    const month = monthOk(req.query.month) ? req.query.month : thisMonth();
    const start = `${month}-01T00:00:00Z`;
    const one = async (sql, vals = []) => (await pool.query(sql, vals)).rows[0];
    const range = `"paidAt" >= $1::timestamptz AND "paidAt" < ($1::timestamptz + interval '1 month')`;
    const sales = await one(`SELECT COUNT(*)::int AS orders, COALESCE(SUM(amount),0)::int AS gross, COALESCE(SUM("artistShare"),0)::int AS "artistShare", COALESCE(SUM("platformShare"),0)::int AS "platformShare" FROM "Order" WHERE status = 'PAID' AND ${range}`, [start]);
    const allTime = await one(`SELECT COUNT(*)::int AS orders, COALESCE(SUM(amount),0)::int AS gross, COALESCE(SUM("platformShare"),0)::int AS "platformShare" FROM "Order" WHERE status = 'PAID'`);
    const daily = (await pool.query(
      `SELECT to_char(d::date,'YYYY-MM-DD') AS day,
              COALESCE((SELECT SUM(amount) FROM "Order" WHERE status = 'PAID' AND "paidAt"::date = d::date), 0)::int AS gross
         FROM generate_series($1::date, LEAST(($1::date + interval '1 month' - interval '1 day'), CURRENT_DATE), interval '1 day') d ORDER BY d`, [start],
    )).rows;
    const byMethod = (await pool.query(`SELECT COALESCE(method,'—') AS method, COUNT(*)::int AS orders, SUM(amount)::int AS gross FROM "Order" WHERE status = 'PAID' AND ${range} GROUP BY 1 ORDER BY gross DESC`, [start])).rows;
    const top = (await pool.query(
      `SELECT o."releaseId", COALESCE(o.title,'—') AS title, COUNT(*)::int AS sales, SUM(o.amount)::int AS gross
         FROM "Order" o WHERE o.status = 'PAID' AND o."paidAt" >= $1::timestamptz AND o."paidAt" < ($1::timestamptz + interval '1 month') GROUP BY 1, 2 ORDER BY gross DESC LIMIT 5`, [start],
    )).rows;
    // Ce que le site doit aux créateurs (soldes) et ce qui a déjà été versé.
    const owed = await one(`SELECT COALESCE(SUM(balance) FILTER (WHERE balance > 0),0)::int AS owed, COUNT(*) FILTER (WHERE balance >= 500)::int AS "readyCreators"
                              FROM (SELECT "artistId", SUM(amount) AS balance FROM "LedgerEntry" GROUP BY 1) x`);
    const payouts = await one(`SELECT COALESCE(SUM(amount) FILTER (WHERE status = 'PAID'),0)::int AS "paidAll",
                                      COALESCE(SUM(amount) FILTER (WHERE status = 'PAID' AND "decidedAt" >= $1::timestamptz AND "decidedAt" < ($1::timestamptz + interval '1 month')),0)::int AS "paidMonth",
                                      COALESCE(SUM(amount) FILTER (WHERE status = 'REQUESTED'),0)::int AS "requestedSum",
                                      COUNT(*) FILTER (WHERE status = 'REQUESTED')::int AS "requestedCount" FROM "Payout"`, [start]);
    const pending = await one(`SELECT COUNT(*)::int AS n, COALESCE(EXTRACT(EPOCH FROM (NOW() - MIN("submittedAt")))/3600, 0)::float AS "oldestHours", COALESCE(SUM(amount),0)::int AS amount FROM "Order" WHERE status = 'SUBMITTED'`);
    const pendingList = (await pool.query(`SELECT ref, title, amount, method, "submittedAt" FROM "Order" WHERE status = 'SUBMITTED' ORDER BY "submittedAt" LIMIT 5`)).rows;
    const extra = await one(`SELECT COALESCE(SUM(amount) FILTER (WHERE month = $1),0)::float AS "month", COALESCE(SUM(amount),0)::float AS "all" FROM "SiteRevenue"`, [month]);
    const shares = await one(`SELECT COALESCE(SUM(amount) FILTER (WHERE status = 'PENDING'),0)::float AS pending, COALESCE(SUM(amount) FILTER (WHERE status = 'PAID'),0)::float AS paid FROM "CreatorShare"`);
    // Estimation de l'argent reçu sur les portefeuilles, de ce qui revient aux créateurs et de ce qui reste au site.
    const received = allTime.gross + Math.round(extra.all);
    const out = payouts.paidAll + Math.round(shares.paid);
    const toKeep = owed.owed + Math.round(shares.pending);
    res.json({ month, sales, allTime, daily, byMethod, top, owed, payouts, pending, pendingList, extra, shares,
      estimate: { received, out, onHand: received - out, toKeep, siteOwn: received - out - toKeep } });
  }));

  // ───────── Créateur : ses parts ─────────
  app.get('/api/studio/shares', authenticateToken, wrap(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT month, plays, amount::float AS amount, currency, status, "paidAt" FROM "CreatorShare" WHERE "userId" = $1 ORDER BY month DESC LIMIT 24`, [req.user.id],
    );
    res.json(rows);
  }));
}
