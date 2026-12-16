// Publication : brouillons enregistrés automatiquement, featurings, label crédité,
// date de téléchargement, discographie publique.
import { notify, nameOf } from './notify.js';
import { simpleTpl, para, escapeHtmlEmail as esc } from './emails.js';
import { everyAligned } from './jobs.js';

export const PUBLISHING_SCHEMA_SQL = `
ALTER TABLE "Release" ADD COLUMN IF NOT EXISTS "featuringIds" INTEGER[] NOT NULL DEFAULT '{}';
ALTER TABLE "Release" ADD COLUMN IF NOT EXISTS "draftData" JSONB;
ALTER TABLE "Release" ADD COLUMN IF NOT EXISTS "rejectionParts" JSONB;
ALTER TABLE "Release" ADD COLUMN IF NOT EXISTS "labelId" INTEGER;
ALTER TABLE "Release" ADD COLUMN IF NOT EXISTS "labelAccess" TEXT;
ALTER TABLE "Release" ADD COLUMN IF NOT EXISTS "labelStatus" TEXT;
ALTER TABLE "Release" ADD COLUMN IF NOT EXISTS "downloadAt" TIMESTAMPTZ;
ALTER TABLE "ReleaseTrack" ADD COLUMN IF NOT EXISTS "featuringIds" INTEGER[] NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS "Release_feat_idx" ON "Release" USING GIN ("featuringIds");
CREATE INDEX IF NOT EXISTS "Release_label_idx" ON "Release" ("labelId");
CREATE TABLE IF NOT EXISTS "ReleaseDraft" (
  id           SERIAL PRIMARY KEY,
  "userId"     INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  number       INTEGER NOT NULL,
  title        TEXT,
  step         INTEGER NOT NULL DEFAULT 0,
  data         JSONB NOT NULL DEFAULT '{}'::jsonb,
  "uploadIds"  INTEGER[] NOT NULL DEFAULT '{}',
  "remindedAt" TIMESTAMPTZ,
  "createdAt"  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt"  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS "ReleaseDraft_num_idx" ON "ReleaseDraft" ("userId", number);
CREATE INDEX IF NOT EXISTS "ReleaseDraft_uploads_idx" ON "ReleaseDraft" USING GIN ("uploadIds");
`;

export const MAX_FEATURING = 10;
export const LABEL_ACCESS = ['CREDIT', 'STATS', 'FULL'];
export const DRAFT_DAYS = 30;

// Condition SQL pour le nettoyage des fichiers : un fichier utilisé par un brouillon récent est gardé.
export const DRAFT_KEEP_SQL = `NOT EXISTS (SELECT 1 FROM "ReleaseDraft" d WHERE "Upload".id = ANY(d."uploadIds") AND d."updatedAt" > NOW() - INTERVAL '${DRAFT_DAYS} days')`;

const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

// Featurings : [{ id?, name }] (artistes du site ou noms libres), 10 maximum.
// Accepte aussi l'ancien format texte « A, B ».
export const parseFeaturing = async (pool, raw, selfId) => {
  let list = Array.isArray(raw) ? raw : String(raw || '').split(',').map((name) => ({ name }));
  list = list.map((f) => (typeof f === 'string' ? { name: f } : f || {}))
    .map((f) => ({ id: Number(f.id) > 0 ? Number(f.id) : null, name: clip(f.name, 80) }))
    .filter((f) => f.id || f.name);
  if (list.length > MAX_FEATURING) return { error: `${MAX_FEATURING} featurings au maximum.` };
  const ids = [...new Set(list.map((f) => f.id).filter((id) => id && id !== Number(selfId)))];
  const found = ids.length ? (await pool.query(
    `SELECT id, COALESCE("artistName", name) AS name FROM "User" WHERE id = ANY($1::int[]) AND "accountStatus" = 'ACTIVE' AND role IN ('ARTIST','LABEL','BEATMAKER')`, [ids],
  )).rows : [];
  const byId = new Map(found.map((u) => [u.id, u.name]));
  const seen = new Set();
  const out = [];
  for (const f of list) {
    const id = f.id && byId.has(f.id) ? f.id : null;
    const name = id ? byId.get(id) : f.name;
    const k = id ? `#${id}` : name.toLowerCase();
    if (!name || seen.has(k)) continue;
    seen.add(k);
    out.push({ id, name });
  }
  return { list: out, text: out.map((f) => f.name).join(', ').slice(0, 900), ids: out.filter((f) => f.id).map((f) => f.id) };
};

// Label crédité : un compte LABEL actif. La mention publique n'apparaît qu'après confirmation du label.
export const parseLabel = async (pool, labelId, access) => {
  const id = Number(labelId) || null;
  if (!id) return { labelId: null, labelAccess: null, labelStatus: null };
  const l = (await pool.query(`SELECT id FROM "User" WHERE id = $1 AND role = 'LABEL' AND "accountStatus" = 'ACTIVE'`, [id])).rows[0];
  if (!l) return { error: 'Ce label n’existe pas ou n’est plus actif.' };
  return { labelId: id, labelAccess: LABEL_ACCESS.includes(access) ? access : 'STATS', labelStatus: 'PENDING' };
};

// Date à partir de laquelle les acheteurs peuvent télécharger (vente seulement). Vide = tout de suite.
export const parseDownloadAt = (v) => {
  if (!v) return { downloadAt: null };
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return { error: 'Date de téléchargement invalide.' };
  if (d > new Date(Date.now() + 366 * 86400000)) return { error: 'La date de téléchargement doit être dans les 12 prochains mois.' };
  return { downloadAt: d <= new Date() ? null : d };
};

const ACCESS_TEXT = {
  CREDIT: 'ton nom de label apparaît sur la sortie',
  STATS: 'ton nom apparaît et tu vois les écoutes et les j’aime de cette sortie',
  FULL: 'ton nom apparaît et tu vois les écoutes, les j’aime, les ventes et les revenus de cette sortie',
};

// Prévient le label crédité (dès l'envoi) et les artistes en featuring (à la mise en ligne).
export const announceCredits = async (pool, releaseId, { sendEmail, frontendUrl, published }) => {
  const r = (await pool.query(
    `SELECT r.id, r.title, r.kind, r."artistId", r."featuringIds", r."labelId", r."labelAccess", r."labelStatus", r.status,
            COALESCE(u."artistName", u.name) AS who
       FROM "Release" r JOIN "User" u ON u.id = r."artistId" WHERE r.id = $1`, [releaseId],
  )).rows[0];
  if (!r) return;
  const trackFeat = (await pool.query(`SELECT DISTINCT unnest("featuringIds") AS id FROM "ReleaseTrack" WHERE "releaseId" = $1`, [releaseId])).rows.map((x) => x.id);
  const featIds = [...new Set([...(r.featuringIds || []), ...trackFeat])].filter((id) => id !== r.artistId);
  const mailTo = async (id, subject, title, html, link) => {
    const u = (await pool.query(`SELECT email, COALESCE("artistName", name) AS n FROM "User" WHERE id = $1 AND "accountStatus" = 'ACTIVE'`, [id])).rows[0];
    if (!u?.email || !sendEmail) return;
    const tpl = simpleTpl({ subject, title, badge: 'Crédit', bodyHtml: `${para(`Bonjour ${esc(u.n)},`)}${html}`, cta: { label: 'Voir', url: `${frontendUrl}${link}` }, to: u.email });
    sendEmail({ to: u.email, subject: tpl.subject, html: tpl.html }).catch(() => {});
  };

  if (r.labelId && r.labelStatus === 'PENDING') {
    const n = await notify(pool, r.labelId, {
      type: 'label', title: 'Ton label est crédité', actorId: r.artistId, link: '/label-dashboard?tab=credits',
      message: `${r.who} a crédité ton label sur « ${r.title} ». Confirme ou refuse le crédit.`, dedupeKey: `labelcredit:${r.id}`,
    });
    if (n) {
      await mailTo(r.labelId, `${r.who} a crédité ton label sur « ${r.title} »`, 'Nouveau crédit de label',
        para(`<b>${esc(r.who)}</b> a indiqué ton label pour « <b>${esc(r.title)}</b> »${r.status === 'PUBLISHED' ? ', qui est en ligne' : ', en cours de vérification'}. Avec l’accès choisi par l’artiste, ${ACCESS_TEXT[r.labelAccess] || ACCESS_TEXT.STATS}.`)
        + para('Confirme le crédit pour que ton nom apparaisse sur la sortie, ou refuse-le si cet artiste ne fait pas partie de ton label.'),
        '/label-dashboard?tab=credits');
    }
  }

  if (published || r.status === 'PUBLISHED') {
    if (r.labelId && r.labelStatus === 'CONFIRMED') {
      notify(pool, r.labelId, { type: 'release', title: 'Ton artiste a publié', actorId: r.artistId, link: `/release/${r.id}`, message: `${r.who} a publié « ${r.title} ».`, dedupeKey: `labelpub:${r.id}` });
    }
    for (const id of featIds) {
      // eslint-disable-next-line no-await-in-loop
      const n = await notify(pool, id, { type: 'release', title: 'Tu es en featuring', actorId: r.artistId, link: `/release/${r.id}`, message: `${r.who} t’a crédité en featuring sur « ${r.title} ».`, dedupeKey: `feat:${r.id}` });
      // eslint-disable-next-line no-await-in-loop
      if (n) await mailTo(id, `Tu es en featuring sur « ${r.title} »`, 'Tu es crédité en featuring', para(`<b>${esc(r.who)}</b> t’a crédité en featuring sur « <b>${esc(r.title)}</b> », maintenant en ligne sur DANBE MUSIC. La sortie apparaît aussi sur ton profil.`), `/release/${r.id}`);
    }
  }
};

export function registerPublishingRoutes(app, { pool, authenticateToken, rateLimit, sendEmail, frontendUrl }) {
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const searchLimiter = rateLimit({ name: 'people-search', windowMs: 60 * 1000, max: 60 });
  const draftLimiter = rateLimit({ name: 'drafts', windowMs: 60 * 1000, max: 90 });

  // Recherche de comptes pour les featurings et le label (et la recherche du site).
  app.get('/api/people/search', searchLimiter, wrap(async (req, res) => {
    const q = String(req.query.q || '').trim().replace(/^@/, '').slice(0, 60);
    const roles = String(req.query.role || 'ARTIST,LABEL,BEATMAKER').split(',').filter((x) => ['ARTIST', 'LABEL', 'BEATMAKER', 'LISTENER'].includes(x));
    if (q.length < 1 || !roles.length) return res.json([]);
    const like = `%${q.replace(/[%_\\]/g, '')}%`;
    const rows = (await pool.query(
      `SELECT u.id, COALESCE(u."artistName", u.name) AS name, u.handle, u.role, u."profilePic", u."labelVerified", u.country,
              (SELECT COUNT(*)::int FROM "Follow" f WHERE f."artistId" = u.id) AS followers
         FROM "User" u
        WHERE u."accountStatus" = 'ACTIVE' AND u.role = ANY($2::text[])
          AND (u."artistName" ILIKE $1 OR u.name ILIKE $1 OR u.handle ILIKE $1)
        ORDER BY (LOWER(COALESCE(u."artistName", u.name)) = LOWER($3)) DESC, (LOWER(u.handle) = LOWER($3)) DESC, followers DESC, u.id
        LIMIT 10`, [like, roles, q],
    )).rows;
    res.set('Cache-Control', 'no-store');
    res.json(rows);
  }));

  // ---------- Brouillons ----------
  const uploadIdsOf = (data) => {
    const ids = new Set();
    const add = (v) => { const n = Number(v); if (Number.isInteger(n) && n > 0) ids.add(n); };
    (data?.tracks || []).forEach((t) => { add(t.uploadId); add(t.previewId); });
    add(data?.cover?.uploadId);
    (data?.proofs || []).forEach((p) => add(p.uploadId));
    return [...ids].slice(0, 80);
  };
  const ownUploads = async (userId, ids) => (ids.length ? (await pool.query(
    `SELECT id FROM "Upload" WHERE id = ANY($1::int[]) AND "userId" = $2 AND status <> 'DELETED'`, [ids, userId],
  )).rows.map((r) => r.id) : []);
  const cleanData = (d) => {
    const s = JSON.stringify(d || {});
    if (s.length > 200000) return null;
    return JSON.parse(s);
  };
  const view = (d) => ({ id: d.id, number: d.number, title: d.title, step: d.step, data: d.data, createdAt: d.createdAt, updatedAt: d.updatedAt, expiresAt: new Date(new Date(d.updatedAt).getTime() + DRAFT_DAYS * 86400000) });

  app.get('/api/releases/drafts', authenticateToken, wrap(async (req, res) => {
    const rows = (await pool.query(
      `SELECT id, number, title, step, data, "createdAt", "updatedAt" FROM "ReleaseDraft" WHERE "userId" = $1 AND "updatedAt" > NOW() - INTERVAL '${DRAFT_DAYS} days' ORDER BY "updatedAt" DESC LIMIT 20`, [req.user.id],
    )).rows;
    res.set('Cache-Control', 'no-store');
    res.json(rows.map((d) => ({ ...view(d), data: undefined, summary: { mode: d.data?.mode, kind: d.data?.kind, tracks: (d.data?.tracks || []).length, cover: Boolean(d.data?.cover?.uploadId), coverUrl: d.data?.cover?.url || null } })));
  }));

  app.get('/api/releases/drafts/:id', authenticateToken, wrap(async (req, res) => {
    const d = (await pool.query('SELECT * FROM "ReleaseDraft" WHERE id = $1 AND "userId" = $2', [Number(req.params.id), req.user.id])).rows[0];
    if (!d) return res.status(404).json({ error: 'Brouillon introuvable' });
    // Fichiers encore disponibles ?
    const ids = d.uploadIds || [];
    const alive = new Set(await ownUploads(req.user.id, ids));
    res.set('Cache-Control', 'no-store');
    res.json({ ...view(d), missingUploads: ids.filter((x) => !alive.has(x)) });
  }));

  // Création ou mise à jour (appelé automatiquement par la page de publication).
  app.put('/api/releases/drafts/:id?', authenticateToken, draftLimiter, wrap(async (req, res) => {
    const data = cleanData(req.body?.data);
    if (!data) return res.status(413).json({ error: 'Brouillon trop volumineux.' });
    const step = Math.max(0, Math.min(4, Number(req.body?.step) || 0));
    const title = clip(data?.info?.title, 120) || null;
    const uploads = await ownUploads(req.user.id, uploadIdsOf(data));
    const id = Number(req.params.id) || null;
    if (id) {
      const r = await pool.query(
        `UPDATE "ReleaseDraft" SET data = CASE WHEN data ? 'rejection' AND NOT ($1::jsonb ? 'rejection')
                                               THEN $1::jsonb || jsonb_build_object('rejection', data->'rejection') ELSE $1::jsonb END,
                step = $2, title = $3, "uploadIds" = $4, "updatedAt" = NOW(), "remindedAt" = NULL
          WHERE id = $5 AND "userId" = $6 RETURNING id, number, title, step, data, "createdAt", "updatedAt"`,
        [data, step, title, uploads, id, req.user.id],
      );
      if (r.rows[0]) return res.json(view(r.rows[0]));
    }
    const count = (await pool.query(`SELECT COUNT(*)::int AS n FROM "ReleaseDraft" WHERE "userId" = $1`, [req.user.id])).rows[0].n;
    if (count >= 20) return res.status(429).json({ error: 'Tu as déjà 20 brouillons. Termine ou supprime-en un.' });
    for (let tries = 0; tries < 3; tries += 1) {
      try {
        // eslint-disable-next-line no-await-in-loop
        const r = await pool.query(
          `INSERT INTO "ReleaseDraft" ("userId", number, data, step, title, "uploadIds")
           VALUES ($1, COALESCE((SELECT MAX(number) FROM "ReleaseDraft" WHERE "userId" = $1), 0) + 1, $2, $3, $4, $5)
           RETURNING id, number, title, step, data, "createdAt", "updatedAt"`,
          [req.user.id, data, step, title, uploads],
        );
        return res.status(201).json(view(r.rows[0]));
      } catch (e) {
        if (e.code !== '23505' && !/duplicate key/.test(e.message)) throw e;
      }
    }
    return res.status(409).json({ error: 'Réessaie.' });
  }));

  app.delete('/api/releases/drafts/:id', authenticateToken, wrap(async (req, res) => {
    await pool.query('DELETE FROM "ReleaseDraft" WHERE id = $1 AND "userId" = $2', [Number(req.params.id), req.user.id]);
    res.json({ success: true });
  }));

  // ---------- Label : crédit et droits choisis par l'artiste ----------
  app.put('/api/releases/:id/label', authenticateToken, wrap(async (req, res) => {
    const r = (await pool.query('SELECT id, "artistId", "labelId" FROM "Release" WHERE id = $1', [Number(req.params.id)])).rows[0];
    if (!r || r.artistId !== req.user.id) return res.status(404).json({ error: 'Sortie introuvable' });
    const access = LABEL_ACCESS.includes(req.body?.access) ? req.body.access : null;
    if (req.body?.labelId === null || req.body?.labelId === '') {
      await pool.query(`UPDATE "Release" SET "labelId" = NULL, "labelAccess" = NULL, "labelStatus" = NULL, "updatedAt" = NOW() WHERE id = $1`, [r.id]);
      return res.json({ labelId: null });
    }
    if (req.body?.labelId && Number(req.body.labelId) !== r.labelId) {
      const l = await parseLabel(pool, req.body.labelId, access);
      if (l.error) return res.status(400).json({ error: l.error });
      await pool.query(`UPDATE "Release" SET "labelId" = $1, "labelAccess" = $2, "labelStatus" = 'PENDING', "updatedAt" = NOW() WHERE id = $3`, [l.labelId, l.labelAccess, r.id]);
      await announceCredits(pool, r.id, { sendEmail, frontendUrl });
      return res.json(l);
    }
    if (!access) return res.status(400).json({ error: 'Accès invalide' });
    await pool.query(`UPDATE "Release" SET "labelAccess" = $1, "updatedAt" = NOW() WHERE id = $2`, [access, r.id]);
    if (r.labelId) notify(pool, r.labelId, { type: 'label', title: 'Accès modifié', actorId: req.user.id, link: '/label-dashboard?tab=credits', message: `L’artiste a changé ton accès pour une sortie : ${ACCESS_TEXT[access]}.` });
    res.json({ labelAccess: access });
  }));

  const requireLabel = wrap(async (req, res, next) => {
    const u = (await pool.query('SELECT role FROM "User" WHERE id = $1', [req.user.id])).rows[0];
    if (u?.role !== 'LABEL') return res.status(403).json({ error: 'Réservé aux labels' });
    return next();
  });

  // Sorties qui créditent ce label, avec ce que l'artiste autorise à voir.
  app.get('/api/label/credits', authenticateToken, requireLabel, wrap(async (req, res) => {
    const rows = (await pool.query(
      `SELECT r.id, r.title, r.kind, r.mode, r.status, r."coverUrl", r."labelAccess", r."labelStatus", r."createdAt", r."artistId",
              COALESCE(u."artistName", u.name) AS "artistName", u.handle,
              (SELECT COALESCE(SUM(s.plays), 0)::int FROM "Song" s WHERE s."releaseId" = r.id) AS plays,
              (SELECT COUNT(*)::int FROM "Favorite" f JOIN "Song" s ON s.id = f."songId" WHERE s."releaseId" = r.id) AS likes,
              (SELECT COUNT(*)::int FROM "Entitlement" e WHERE e."releaseId" = r.id) AS sales,
              (SELECT COALESCE(SUM(o.amount), 0)::int FROM "Order" o WHERE o."releaseId" = r.id AND o.status = 'PAID') AS revenue
         FROM "Release" r JOIN "User" u ON u.id = r."artistId"
        WHERE r."labelId" = $1 AND r."labelStatus" IN ('PENDING','CONFIRMED') ORDER BY r.id DESC LIMIT 200`, [req.user.id],
    ).catch(async (e) => {
      // Tables de ventes absentes (tests) : on renvoie sans chiffres de vente.
      if (!/does not exist/.test(e.message)) throw e;
      return pool.query(`SELECT r.id, r.title, r.kind, r.mode, r.status, r."coverUrl", r."labelAccess", r."labelStatus", r."createdAt", r."artistId", COALESCE(u."artistName", u.name) AS "artistName", u.handle, 0 AS plays, 0 AS likes, 0 AS sales, 0 AS revenue FROM "Release" r JOIN "User" u ON u.id = r."artistId" WHERE r."labelId" = $1 AND r."labelStatus" IN ('PENDING','CONFIRMED') ORDER BY r.id DESC LIMIT 200`, [req.user.id]);
    })).rows;
    res.set('Cache-Control', 'no-store');
    res.json(rows.map((r) => {
      const seeStats = r.labelStatus === 'CONFIRMED' && ['STATS', 'FULL'].includes(r.labelAccess);
      const seeSales = r.labelStatus === 'CONFIRMED' && r.labelAccess === 'FULL';
      return {
        ...r,
        plays: seeStats ? r.plays : null, likes: seeStats ? r.likes : null,
        sales: seeSales ? r.sales : null, revenue: seeSales ? r.revenue : null,
      };
    }));
  }));

  app.post('/api/label/credits/:id/:action(confirm|decline)', authenticateToken, requireLabel, wrap(async (req, res) => {
    const r = (await pool.query(`SELECT id, title, "artistId", status FROM "Release" WHERE id = $1 AND "labelId" = $2`, [Number(req.params.id), req.user.id])).rows[0];
    if (!r) return res.status(404).json({ error: 'Sortie introuvable' });
    const confirm = req.params.action === 'confirm';
    await pool.query(
      confirm ? `UPDATE "Release" SET "labelStatus" = 'CONFIRMED' WHERE id = $1`
        : `UPDATE "Release" SET "labelStatus" = 'DECLINED', "labelId" = NULL, "labelAccess" = NULL WHERE id = $1`, [r.id],
    );
    const label = await nameOf(pool, req.user.id);
    notify(pool, r.artistId, {
      type: 'label', actorId: req.user.id, link: '/my-songs',
      title: confirm ? 'Crédit de label confirmé' : 'Crédit de label refusé',
      message: confirm ? `${label} a confirmé être le label de « ${r.title} ».` : `${label} a refusé d’être crédité sur « ${r.title} ». Le nom du label a été retiré.`,
    });
    res.json({ success: true, labelStatus: confirm ? 'CONFIRMED' : 'DECLINED' });
  }));

  // ---------- Discographie publique d'un artiste ----------
  app.get('/api/artists/:id/releases', wrap(async (req, res) => {
    const id = Number(req.params.id);
    const cols = `r.id, r.kind, r.mode, r.title, r."primaryArtist", r.featuring, r.genre, r."coverUrl", r.price, r."releaseDate", r."reviewedAt", r."createdAt", r."artistId",
                  COALESCE(u."artistName", u.name) AS "artistName",
                  (SELECT COUNT(*)::int FROM "ReleaseTrack" rt WHERE rt."releaseId" = r.id) AS tracks`;
    const own = (await pool.query(
      `SELECT ${cols} FROM "Release" r JOIN "User" u ON u.id = r."artistId" WHERE r."artistId" = $1 AND r.status = 'PUBLISHED' ORDER BY COALESCE(r."releaseDate", r."createdAt"::date) DESC, r.id DESC LIMIT 200`, [id],
    )).rows;
    const appearances = (await pool.query(
      `SELECT ${cols} FROM "Release" r JOIN "User" u ON u.id = r."artistId"
        WHERE r.status = 'PUBLISHED' AND r."artistId" <> $1
          AND ($1 = ANY(r."featuringIds") OR EXISTS (SELECT 1 FROM "ReleaseTrack" t WHERE t."releaseId" = r.id AND $1 = ANY(t."featuringIds")))
        ORDER BY r.id DESC LIMIT 60`, [id],
    )).rows;
    res.json({ releases: own, appearances });
  }));

  // ---------- Rappel des brouillons oubliés + ménage ----------
  const tick = async () => {
    try {
      const rows = (await pool.query(
        `UPDATE "ReleaseDraft" SET "remindedAt" = NOW()
          WHERE "remindedAt" IS NULL AND "updatedAt" < NOW() - INTERVAL '24 hours' AND "updatedAt" > NOW() - INTERVAL '${DRAFT_DAYS - 2} days'
          RETURNING id, "userId", number, title`,
      )).rows;
      for (const d of rows) {
        notify(pool, d.userId, {
          type: 'draft', title: `Brouillon n°${d.number} à terminer`, link: `/studio/publish?draft=${d.id}`,
          message: `${d.title ? `« ${d.title} » : ` : ''}ta publication n’est pas terminée. Reprends-la là où tu l’as laissée (gardée ${DRAFT_DAYS} jours).`,
          dedupeKey: `draft:${d.id}:${Date.now() - (Date.now() % 86400000)}`,
        });
      }
      await pool.query(`DELETE FROM "ReleaseDraft" WHERE "updatedAt" < NOW() - INTERVAL '${DRAFT_DAYS} days'`);
    } catch (e) {
      console.error('Brouillons:', e.message);
    }
  };
  setTimeout(tick, 90 * 1000).unref?.();
  everyAligned(tick);
  return { tick };
}
