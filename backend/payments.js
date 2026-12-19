// Paiement par portefeuille mobile (Bankily, Masrvi, Sedad, Click, Wave…), sans intermédiaire.
// Règle d'or : une commande n'est JAMAIS payée parce que le client le dit. Elle passe à PAYÉ
// seulement si l'équipe valide (après avoir vu l'argent arriver) ou si un SMS de confirmation
// reçu sur le téléphone marchand correspond exactement (référence + montant).
import { notify as pushNotify, notifyAdmins } from './notify.js';
import { adminPolicyError } from './adminGuard.js';
import crypto from 'crypto';
import { featureOff, FEATURE_OFF_MSG } from './program.js';
import { presign, storageConfigured } from './s3.js';
import { grantBeatLicense, beatOrderInfo } from './beats.js';
import { layout, para, box, list, hello, fmtDate, escapeHtmlEmail as esc } from './emails.js';
import { everyAligned } from './jobs.js';
import { grantBadgeFromOrder, ACTIVATION_DELAY_MIN } from './badge.js';

export const PAYMENTS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "Order" (
  id              SERIAL PRIMARY KEY,
  ref             TEXT NOT NULL UNIQUE,
  "buyerId"       INTEGER REFERENCES "User"(id) ON DELETE SET NULL,
  "releaseId"     INTEGER REFERENCES "Release"(id) ON DELETE SET NULL,
  "artistId"      INTEGER,
  title           TEXT,
  amount          INTEGER NOT NULL,
  method          TEXT,
  "payCurrency"   TEXT,
  "payAmount"     INTEGER,
  status          TEXT NOT NULL DEFAULT 'PENDING',
  "payerPhone"    TEXT,
  "txRef"         TEXT,
  "artistShare"   INTEGER,
  "platformShare" INTEGER,
  "rejectReason"  TEXT,
  "decidedBy"     INTEGER,
  "smsId"         INTEGER,
  "createdAt"     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "expiresAt"     TIMESTAMPTZ NOT NULL,
  "submittedAt"   TIMESTAMPTZ,
  "paidAt"        TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS "Order_buyer_idx" ON "Order" ("buyerId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "Order_status_idx" ON "Order" (status, "submittedAt");
CREATE UNIQUE INDEX IF NOT EXISTS "Order_tx_unique" ON "Order" (method, upper("txRef")) WHERE "txRef" IS NOT NULL AND status IN ('SUBMITTED', 'PAID');
CREATE TABLE IF NOT EXISTS "Entitlement" (
  id          SERIAL PRIMARY KEY,
  "userId"    INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "releaseId" INTEGER NOT NULL REFERENCES "Release"(id) ON DELETE CASCADE,
  "orderId"   INTEGER,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("userId", "releaseId")
);
CREATE TABLE IF NOT EXISTS "LedgerEntry" (
  id          SERIAL PRIMARY KEY,
  "artistId"  INTEGER NOT NULL,
  "orderId"   INTEGER,
  "payoutId"  INTEGER,
  type        TEXT NOT NULL,
  amount      INTEGER NOT NULL,
  note        TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "LedgerEntry_artist_idx" ON "LedgerEntry" ("artistId", "createdAt" DESC);
CREATE UNIQUE INDEX IF NOT EXISTS "LedgerEntry_order_sale" ON "LedgerEntry" ("orderId") WHERE type = 'SALE';
CREATE UNIQUE INDEX IF NOT EXISTS "LedgerEntry_order_reversal" ON "LedgerEntry" ("orderId") WHERE type = 'REVERSAL';
CREATE TABLE IF NOT EXISTS "Payout" (
  id          SERIAL PRIMARY KEY,
  "artistId"  INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  amount      INTEGER NOT NULL,
  method      TEXT NOT NULL,
  phone       TEXT NOT NULL,
  "holderName" TEXT,
  status      TEXT NOT NULL DEFAULT 'REQUESTED',
  reference   TEXT,
  note        TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "decidedAt" TIMESTAMPTZ,
  "decidedBy" INTEGER
);
DO $$ BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS "Payout_one_open_idx" ON "Payout" ("artistId") WHERE status = 'REQUESTED';
EXCEPTION WHEN OTHERS THEN NULL;
END $$;
CREATE TABLE IF NOT EXISTS "SmsInbox" (
  id           SERIAL PRIMARY KEY,
  sender       TEXT,
  body         TEXT NOT NULL,
  amount       INTEGER,
  "txRef"      TEXT,
  "orderId"    INTEGER,
  "receivedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

// Moyens proposés. Les numéros ne sont PAS dans le code : ils sont saisis dans l'administration
// (table "Setting", clé paymentMethods).
export const METHOD_CATALOG = {
  bankily: { name: 'Bankily', currency: 'MRU', country: 'Mauritanie' },
  masrvi: { name: 'Masrvi', currency: 'MRU', country: 'Mauritanie' },
  sedad: { name: 'Sedad', currency: 'MRU', country: 'Mauritanie' },
  click: { name: 'Click', currency: 'MRU', country: 'Mauritanie' },
  wave: { name: 'Wave', currency: 'XOF', country: 'Sénégal' },
};
const PAY_WINDOW_MIN = 30;
const PAYOUT_MIN = 500;
const ALPH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newRef = () => `SMP-${Array.from(crypto.randomBytes(6), (b) => ALPH[b % ALPH.length]).join('')}`;
const normPhone = (p) => {
  let s = String(p || '').replace(/[^\d+]/g, '');
  if (/^\d{8}$/.test(s)) s = `+222${s}`;
  if (/^00\d+/.test(s)) s = `+${s.slice(2)}`;
  return /^\+?\d{8,15}$/.test(s) ? s : null;
};

// Lecture d'un SMS de confirmation : montant et identifiant de transaction.
// Tolérant : chiffres arabes, « MRU 500 » ou « 500 MRU », « أوقية », références après Ref/ID/Transaction/Code.
// Le format exact de chaque opérateur sera affiné avec de vrais SMS ; en cas de doute rien n'est validé tout seul.
const toLatinDigits = (t) => String(t || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
const CUR = '(?:MRU|MRO|UM|N-?UM|ouguiyas?|أوقية|اوقية|F\\s?CFA|FCFA|XOF)';
const toNumber = (raw) => {
  let n = String(raw).replace(/\s/g, '');
  if (/[.,]\d{3}(?!\d)/.test(n) && !/[.,]\d{1,2}$/.test(n)) n = n.replace(/[.,]/g, '');
  n = n.replace(',', '.');
  const v = Number(n);
  return Number.isFinite(v) ? v : null;
};
export const parseSms = (body) => {
  const t = toLatinDigits(body);
  const m1 = t.match(new RegExp(`(\\d[\\d\\s.,]{0,12})\\s*${CUR}`, 'i'));
  const m2 = t.match(new RegExp(`${CUR}\\s*[:=]?\\s*(\\d[\\d\\s.,]{0,12})`, 'i'));
  const m3 = t.match(/(?:montant|amount|re[cç]u)\s*[:=]?\s*(\d[\d\s.,]{0,12})/i);
  const raw = (m1 || m2 || m3)?.[1];
  const amount = raw ? toNumber(raw.trim().replace(/[.,]$/, '')) : null;
  const tx = t.match(/(?:transaction|trx|txn|trans|ID|رقم العملية|المرجع|r[ée]f(?:[ée]rence)?|code|n[°o])\s*(?:id|n[°o]\.?|#|:)?\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{5,})/i);
  return { amount: amount === null ? null : Math.round(amount), txRef: tx ? tx[1].toUpperCase() : null };
};

export function registerPaymentRoutes(app, deps) {
  const { pool, authenticateToken, rateLimit, sendEmail, frontendUrl, supportEmail } = deps;
  // Express 4 n'attrape pas les erreurs des fonctions async : on les renvoie au gestionnaire d'erreurs.
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const R = Object.fromEntries(['get', 'post', 'put'].map((m) => [m, (path, ...hs) => app[m](path, ...hs.map(wrap))]));
  const orderLimiter = rateLimit({ name: 'orders', windowMs: 60 * 60 * 1000, max: 30 });
  const submitLimiter = rateLimit({ name: 'order-submit', windowMs: 60 * 60 * 1000, max: 20 });

  const getUser = async (id) => (await pool.query('SELECT id, email, name, role, "artistName", "accountStatus" FROM "User" WHERE id = $1', [id])).rows[0];
  const requireAdmin = async (req, res, next) => {
    const u = await getUser(req.user?.id).catch(() => null);
    if (u?.role !== 'ADMIN') return res.status(403).json({ error: 'Accès réservé aux administrateurs' });
    const blocked = await adminPolicyError(pool, req);
    if (blocked) return res.status(blocked.status).json(blocked.body);
    req.admin = u;
    next();
  };
  const audit = (req, action, targetType, targetId, details) => pool.query(
    `INSERT INTO "AuditLog" ("adminId", action, "targetType", "targetId", details, ip) VALUES ($1,$2,$3,$4,$5,$6)`,
    [req.admin?.id || null, action, targetType, String(targetId), JSON.stringify(details || {}), req.ip || null],
  ).catch(() => {});
  const notify = (userId, title, message, link) => pushNotify(pool, userId, { type: 'payment', title, message, link });
  const mail = (to, subject, opts) => sendEmail({ to, subject, html: layout({ preheader: opts.title, to, ...opts }) }).catch(() => {});

  const setting = async (key, fallback) => {
    const r = await pool.query('SELECT value FROM "Setting" WHERE key = $1', [key]).catch(() => ({ rows: [] }));
    return r.rows[0]?.value ?? fallback;
  };
  const saveSetting = (key, value) => pool.query(
    `INSERT INTO "Setting" (key, value, "updatedAt") VALUES ($1, $2, NOW()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = NOW()`,
    [key, JSON.stringify(value)],
  );
  const methods = async () => {
    const saved = await setting('paymentMethods', {});
    return Object.entries(METHOD_CATALOG).map(([id, m]) => ({
      id, ...m, number: saved[id]?.number || '', holder: saved[id]?.holder || '', enabled: Boolean(saved[id]?.enabled && saved[id]?.number),
    }));
  };
  const artistPercent = async () => Math.min(90, Math.max(10, Number(await setting('artistPercent', 60)) || 60));
  const rates = async () => ({ EUR: 0.0223, USD: 0.0251, XOF: 14.62, ...(await setting('currencyRates', {})) });
  const payAmountFor = (m, amount, r) => (m.currency === 'XOF' ? Math.ceil((amount * r.XOF) / 5) * 5 : amount);

  const publicOrder = (o, ms, r) => ({
    ref: o.ref, status: o.status, title: o.title, amount: o.amount, method: o.method, payCurrency: o.payCurrency, payAmount: o.payAmount,
    payerPhone: o.payerPhone, txRef: o.txRef, releaseId: o.releaseId, beatId: o.beatId, kind: o.kind || null, createdAt: o.createdAt, expiresAt: o.expiresAt,
    submittedAt: o.submittedAt, paidAt: o.paidAt, rejectReason: o.rejectReason,
    methods: ms ? ms.filter((m) => m.enabled).map((m) => ({ id: m.id, name: m.name, number: m.number, holder: m.holder, currency: m.currency, country: m.country, payAmount: payAmountFor(m, o.amount, r) })) : undefined,
  });

  // ---------- Acheteur ----------
  R.post('/api/orders', authenticateToken, orderLimiter, async (req, res) => {
    try {
      const buyer = await getUser(req.user.id);
      if (!buyer || buyer.accountStatus !== 'ACTIVE') return res.status(403).json({ error: 'Compte indisponible' });
      const licenseId = Number(req.body?.licenseId) || null;
      const releaseId = Number(req.body?.releaseId);
      let rel; let beat = null;
      if (licenseId) {
        beat = await beatOrderInfo(pool, buyer.id, licenseId);
        if (beat.error) return res.status(beat.code).json({ error: beat.error, owned: beat.owned });
        rel = { id: null, title: beat.title, price: beat.price, artistId: beat.artistId };
      } else {
        rel = (await pool.query(`SELECT id, title, price, "artistId", mode, status FROM "Release" WHERE id = $1`, [releaseId])).rows[0];
        if (!rel || !['PUBLISHED', 'PREORDER'].includes(rel.status) || rel.mode !== 'SALE' || !(rel.price > 0)) return res.status(404).json({ error: 'Ce projet n’est pas en vente.' });
        if (rel.artistId === buyer.id) return res.status(400).json({ error: 'Tu ne peux pas acheter ton propre projet.' });
        const owned = await pool.query('SELECT 1 FROM "Entitlement" WHERE "userId" = $1 AND "releaseId" = $2', [buyer.id, rel.id]);
        if (owned.rows.length) return res.status(409).json({ error: 'Tu as déjà acheté ce projet. Retrouve-le dans « Mes achats ».', owned: true });
      }
      if (!(await methods()).some((m) => m.enabled)) return res.status(503).json({ error: 'Le paiement est momentanément indisponible. Réessaie dans un instant ou écris au service client.' });
      // Une commande en cours pour ce projet ? On la réutilise.
      const open = (await pool.query(
        `SELECT * FROM "Order" WHERE "buyerId" = $1 AND ${licenseId ? '"beatLicenseId" = $2' : '"releaseId" = $2'} AND (status = 'SUBMITTED' OR (status = 'PENDING' AND "expiresAt" > NOW())) ORDER BY id DESC LIMIT 1`,
        [buyer.id, licenseId || rel.id],
      )).rows[0];
      if (open) return res.json({ ref: open.ref, existing: true });
      const pending = Number((await pool.query(`SELECT COUNT(*) FROM "Order" WHERE "buyerId" = $1 AND status = 'PENDING' AND "expiresAt" > NOW()`, [buyer.id])).rows[0].count);
      if (pending >= 5) return res.status(429).json({ error: 'Tu as déjà plusieurs commandes en attente. Termine-les ou attends 30 minutes.' });
      let o;
      for (let i = 0; i < 5 && !o; i += 1) {
        o = (await pool.query(
          `INSERT INTO "Order" (ref, "buyerId", "releaseId", "artistId", title, amount, "expiresAt", "beatLicenseId", "beatId")
           VALUES ($1,$2,$3,$4,$5,$6, NOW() + make_interval(mins => $7), $8, $9) ON CONFLICT (ref) DO NOTHING RETURNING *`,
          [newRef(), buyer.id, rel.id, rel.artistId, rel.title, rel.price, PAY_WINDOW_MIN, licenseId, beat?.beatId || null],
        )).rows[0];
      }
      res.status(201).json({ ref: o.ref });
    } catch (e) {
      console.error('Erreur commande:', e.message);
      res.status(500).json({ error: 'Impossible de créer la commande' });
    }
  });

  // ---------- Pourboires : un fan soutient un artiste avec un petit montant ----------
  const TIP_MIN = 50;
  const TIP_MAX = 50000;
  R.post('/api/tips', authenticateToken, orderLimiter, async (req, res) => {
    try {
      const buyer = await getUser(req.user.id);
      if (!buyer || buyer.accountStatus !== 'ACTIVE') return res.status(403).json({ error: 'Compte indisponible' });
      const artistId = Number(req.body?.artistId);
      const amount = Number(req.body?.amount);
      if (!Number.isInteger(amount) || amount < TIP_MIN || amount > TIP_MAX) return res.status(400).json({ error: `Choisis un montant entre ${TIP_MIN} et ${TIP_MAX} MRU.` });
      const artist = Number.isInteger(artistId) ? (await pool.query(`SELECT id, name, "artistName", role, "accountStatus" FROM "User" WHERE id = $1`, [artistId])).rows[0] : null;
      if (!artist || artist.role !== 'ARTIST' || artist.accountStatus !== 'ACTIVE') return res.status(404).json({ error: 'Artiste introuvable' });
      if (artist.id === buyer.id) return res.status(400).json({ error: 'Tu ne peux pas t’envoyer un pourboire.' });
      if (!(await methods()).some((m) => m.enabled)) return res.status(503).json({ error: 'Le paiement est momentanément indisponible. Réessaie dans un instant ou écris au service client.' });
      const open = (await pool.query(
        `SELECT ref FROM "Order" WHERE "buyerId" = $1 AND kind = 'TIP' AND "artistId" = $2 AND amount = $3 AND (status = 'SUBMITTED' OR (status = 'PENDING' AND "expiresAt" > NOW())) ORDER BY id DESC LIMIT 1`,
        [buyer.id, artist.id, amount],
      )).rows[0];
      if (open) return res.json({ ref: open.ref, existing: true });
      const pending = Number((await pool.query(`SELECT COUNT(*) FROM "Order" WHERE "buyerId" = $1 AND status = 'PENDING' AND "expiresAt" > NOW()`, [buyer.id])).rows[0].count);
      if (pending >= 5) return res.status(429).json({ error: 'Tu as déjà plusieurs commandes en attente. Termine-les ou attends 30 minutes.' });
      let o;
      for (let i = 0; i < 5 && !o; i += 1) {
        o = (await pool.query(
          `INSERT INTO "Order" (ref, "buyerId", "artistId", title, amount, kind, "expiresAt")
           VALUES ($1,$2,$3,$4,$5,'TIP', NOW() + make_interval(mins => $6)) ON CONFLICT (ref) DO NOTHING RETURNING ref`,
          [newRef(), buyer.id, artist.id, `Pourboire pour ${artist.artistName || artist.name}`, amount, PAY_WINDOW_MIN],
        )).rows[0];
      }
      res.status(201).json({ ref: o.ref });
    } catch (e) {
      console.error('Erreur pourboire:', e.message);
      res.status(500).json({ error: 'Impossible de créer le pourboire' });
    }
  });

  const myOrder = async (req) => (await pool.query('SELECT * FROM "Order" WHERE ref = $1 AND "buyerId" = $2', [String(req.params.ref || '').toUpperCase(), req.user.id])).rows[0];

  R.get('/api/orders/:ref', authenticateToken, async (req, res) => {
    const o = await myOrder(req).catch(() => null);
    if (!o) return res.status(404).json({ error: 'Commande introuvable' });
    if (o.status === 'PENDING' && new Date(o.expiresAt) < new Date()) {
      await pool.query(`UPDATE "Order" SET status = 'EXPIRED' WHERE id = $1 AND status = 'PENDING'`, [o.id]);
      o.status = 'EXPIRED';
    }
    res.json(publicOrder(o, await methods(), await rates()));
  });

  // Le client déclare avoir payé : la commande passe « à vérifier », pas « payée ».
  R.post('/api/orders/:ref/submit', authenticateToken, submitLimiter, async (req, res) => {
    try {
      const o = await myOrder(req);
      if (!o) return res.status(404).json({ error: 'Commande introuvable' });
      if (o.status !== 'PENDING') return res.status(400).json({ error: o.status === 'SUBMITTED' ? 'Paiement déjà envoyé, en cours de vérification.' : 'Cette commande n’est plus active.' });
      if (new Date(o.expiresAt) < new Date()) {
        await pool.query(`UPDATE "Order" SET status = 'EXPIRED' WHERE id = $1`, [o.id]);
        return res.status(400).json({ error: 'Délai de 30 minutes dépassé. Relance l’achat. Si tu as déjà payé, contacte le service client avec ta référence de transaction.' });
      }
      const m = (await methods()).find((x) => x.id === req.body?.method && x.enabled);
      if (!m) return res.status(400).json({ error: 'Choisis le moyen de paiement utilisé' });
      const payerPhone = normPhone(req.body?.payerPhone);
      if (!payerPhone) return res.status(400).json({ error: 'Numéro de téléphone invalide' });
      const txRef = String(req.body?.txRef || '').trim().toUpperCase().replace(/\s+/g, '');
      if (!/^[A-Z0-9-]{4,40}$/.test(txRef)) return res.status(400).json({ error: 'Saisis l’identifiant de la transaction reçu par SMS (lettres et chiffres).' });
      const payAmount = payAmountFor(m, o.amount, await rates());
      try {
        await pool.query(
          `UPDATE "Order" SET status = 'SUBMITTED', method = $1, "payCurrency" = $2, "payAmount" = $3, "payerPhone" = $4, "txRef" = $5, "submittedAt" = NOW()
            WHERE id = $6 AND status = 'PENDING'`,
          [m.id, m.currency, payAmount, payerPhone, txRef, o.id],
        );
      } catch (e) {
        if (e.code === '23505' || /Order_tx_unique|duplicate key/.test(e.message || '')) return res.status(409).json({ error: 'Cet identifiant de transaction a déjà été utilisé pour une autre commande.' });
        throw e;
      }
      const buyer = await getUser(req.user.id);
      mail(buyer.email, `Paiement reçu, en vérification (${o.ref})`, {
        badge: 'Commande', title: 'Nous vérifions ton paiement', accent: 'blue',
        bodyHtml: hello(buyer.name) + para(`Merci ! Nous avons bien noté ton paiement pour « <b>${esc(o.title)}</b> ».`)
          + list([`Référence de commande : <b>${o.ref}</b>`, `Montant : <b>${payAmount.toLocaleString('fr-FR')} ${m.currency}</b> par ${m.name}`, `Identifiant de transaction : ${esc(txRef)}`])
          + para('Dès que l’équipe a confirmé la réception, tu reçois ton reçu et l’accès dans « Mes achats ». C’est en général rapide, au plus tard sous 24 heures.'),
        cta: { label: 'Suivre ma commande', url: `${frontendUrl}/paiement/${o.ref}` },
      });
      if (supportEmail) {
        mail(supportEmail, `[Paiement à vérifier] ${o.ref} · ${payAmount} ${m.currency} · ${m.name}`, {
          badge: 'Admin', title: 'Paiement à vérifier',
          bodyHtml: para(`Vérifie sur le téléphone ${m.name} qu’un paiement de <b>${payAmount} ${m.currency}</b> est arrivé depuis le <b>${esc(payerPhone)}</b> (transaction ${esc(txRef)}), puis valide la commande.`),
          cta: { label: 'Ouvrir les paiements', url: `${frontendUrl}/admin/payments` },
        });
      }
      notify(buyer.id, 'Paiement en vérification', `Commande ${o.ref} : nous vérifions la réception de ${payAmount} ${m.currency}.`, `/paiement/${o.ref}`);
      notifyAdmins(pool, { type: 'payment', title: 'Paiement à vérifier', message: `${o.ref} · ${payAmount} ${m.currency} par ${m.name} · « ${o.title} »`, link: '/admin/payments', dedupeKey: `pay:${o.id}` });
      await tryAutoMatch({ ...o, method: m.id, txRef, payAmount, status: 'SUBMITTED' });
      const fresh = (await pool.query('SELECT * FROM "Order" WHERE id = $1', [o.id])).rows[0];
      res.json(publicOrder(fresh));
    } catch (e) {
      console.error('Erreur déclaration paiement:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  R.post('/api/orders/:ref/cancel', authenticateToken, async (req, res) => {
    const o = await myOrder(req).catch(() => null);
    if (!o) return res.status(404).json({ error: 'Commande introuvable' });
    await pool.query(`UPDATE "Order" SET status = 'CANCELLED' WHERE id = $1 AND status = 'PENDING'`, [o.id]);
    res.json({ success: true });
  });

  R.get('/api/me/purchases', authenticateToken, async (req, res) => {
    try {
      const owned = (await pool.query(
        `SELECT e."releaseId", e."createdAt" AS "boughtAt", r.status, r."releaseDate", r.title, r.kind, r."coverUrl", r."downloadAt", COALESCE(u."artistName", u.name) AS artist, r."artistId",
                o.ref, o.amount, o."payAmount", o."payCurrency", o.method
           FROM "Entitlement" e JOIN "Release" r ON r.id = e."releaseId" JOIN "User" u ON u.id = r."artistId"
           LEFT JOIN "Order" o ON o.id = e."orderId"
          WHERE e."userId" = $1 ORDER BY e."createdAt" DESC`, [req.user.id],
      )).rows;
      const orders = (await pool.query(
        `SELECT ref, title, amount, "payAmount", "payCurrency", method, status, "createdAt", "submittedAt", "paidAt", "rejectReason", "expiresAt"
           FROM "Order" WHERE "buyerId" = $1 AND status <> 'CANCELLED' ORDER BY id DESC LIMIT 50`, [req.user.id],
      )).rows;
      res.json({ owned, orders });
    } catch (e) {
      console.error('Erreur achats:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Écoute complète et téléchargement : liens signés de 30 minutes, seulement pour l'acheteur.
  R.get('/api/me/purchases/:releaseId', authenticateToken, async (req, res) => {
    try {
      const releaseId = Number(req.params.releaseId);
      const ok = await pool.query('SELECT 1 FROM "Entitlement" WHERE "userId" = $1 AND "releaseId" = $2', [req.user.id, releaseId]);
      if (!ok.rows.length) return res.status(403).json({ error: 'Tu n’as pas acheté ce projet.' });
      const rel = (await pool.query(`SELECT r.id, r.title, r.kind, r.status, r."releaseDate", r."coverUrl", r."downloadAt", COALESCE(u."artistName", u.name) AS artist FROM "Release" r JOIN "User" u ON u.id = r."artistId" WHERE r.id = $1`, [releaseId])).rows[0];
      const rows = (await pool.query(
        `SELECT t.position, t.title, t.duration, up.bucket, up.key, up.mime
           FROM "ReleaseTrack" t JOIN "Upload" up ON up.id = t."audioUploadId" WHERE t."releaseId" = $1 ORDER BY t.position`, [releaseId],
      )).rows;
      if (rel?.status === 'PREORDER') return res.status(403).json({ error: 'Cette précommande sera disponible le jour de la sortie.', preorder: true, releaseDate: rel.releaseDate });
      const storage = storageConfigured();
      // Avant la date choisie par l'artiste : écoute seulement (liens courts), pas de téléchargement.
      const locked = rel?.downloadAt && new Date(rel.downloadAt) > new Date();
      const safe = (s) => String(s || 'titre').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 80) || 'titre';
      const tracks = rows.map((t) => {
        const ext = (t.key.split('.').pop() || 'mp3').toLowerCase();
        const file = `${String(t.position).padStart(2, '0')} - ${safe(t.title)}.${ext}`;
        return {
          position: t.position, title: t.title, duration: t.duration,
          listenUrl: storage ? presign({ method: 'GET', bucket: t.bucket, key: t.key, expires: locked ? 600 : 1800, query: { 'response-content-type': t.mime || 'audio/mpeg' } }) : null,
          downloadUrl: storage && !locked ? presign({ method: 'GET', bucket: t.bucket, key: t.key, expires: 1800, query: { 'response-content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file)}` } }) : null,
        };
      });
      res.set('Cache-Control', 'private, no-store');
      res.json({ release: rel, tracks, downloadLocked: Boolean(locked) });
    } catch (e) {
      console.error('Erreur accès achat:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  R.get('/api/me/owns/:releaseId', authenticateToken, async (req, res) => {
    const r = await pool.query('SELECT 1 FROM "Entitlement" WHERE "userId" = $1 AND "releaseId" = $2', [req.user.id, Number(req.params.releaseId)]).catch(() => ({ rows: [] }));
    res.json({ owned: r.rows.length > 0 });
  });

  R.get('/api/payments/methods', async (req, res) => {
    const ms = await methods();
    res.set('Cache-Control', 'public, max-age=300');
    res.json(ms.filter((m) => m.enabled).map((m) => ({ id: m.id, name: m.name, currency: m.currency, country: m.country })));
  });

  // ---------- Validation (équipe ou SMS) ----------
  const markPaid = async (orderId, { by = null, smsId = null } = {}) => {
    const client = await pool.connect();
    let o;
    try {
      await client.query('BEGIN');
      o = (await client.query(`SELECT * FROM "Order" WHERE id = $1 FOR UPDATE`, [orderId])).rows[0];
      if (!o || o.status !== 'SUBMITTED') { await client.query('ROLLBACK'); return null; }
      const pct = await artistPercent();
      const isBadge = o.kind === 'BADGE';
      const isTip = o.kind === 'TIP';
      // Pourboire : l'artiste garde la plus grande part (90 % par défaut, réglable : Setting tipArtistPercent).
      const tipPct = Math.min(100, Math.max(50, Number(await setting('tipArtistPercent', 90)) || 90));
      const artistShare = isBadge ? 0 : Math.floor((o.amount * (isTip ? tipPct : pct)) / 100);
      await client.query(
        `UPDATE "Order" SET status = 'PAID', "paidAt" = NOW(), "decidedBy" = $1, "smsId" = $2, "artistShare" = $3, "platformShare" = $4 WHERE id = $5`,
        [by, smsId, artistShare, o.amount - artistShare, o.id],
      );
      let badge = null;
      if (isBadge) badge = await grantBadgeFromOrder(client, o);
      if (o.beatLicenseId) await grantBeatLicense(client, { ...o, status: 'PAID' });
      if (o.buyerId && o.releaseId) {
        await client.query(`INSERT INTO "Entitlement" ("userId", "releaseId", "orderId") VALUES ($1,$2,$3) ON CONFLICT ("userId", "releaseId") DO NOTHING`, [o.buyerId, o.releaseId, o.id]);
      }
      // Précommande : l'argent n'est ajouté au solde de l'artiste qu'à la sortie du projet (voir releases.js).
      const preRel = o.releaseId ? (await client.query(`SELECT status, "releaseDate" FROM "Release" WHERE id = $1`, [o.releaseId])).rows[0] : null;
      const preorder = preRel?.status === 'PREORDER';
      if (o.artistId && !preorder) {
        await client.query(
          `INSERT INTO "LedgerEntry" ("artistId", "orderId", type, amount, note) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
          [o.artistId, o.id, isTip ? 'TIP' : 'SALE', artistShare, isTip ? `Pourboire ${o.ref} (${tipPct} % de ${o.amount} MRU)` : `Vente ${o.ref} : ${o.title} (${pct} % de ${o.amount} MRU)`],
        );
      }
      await client.query('COMMIT');
      o = { ...o, artistShare, status: 'PAID', badge, preorder, releaseDate: preRel?.releaseDate || null };
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
    // Date de sortie (précommandes) : utilisée dans les messages à l'acheteur et à l'artiste.
    const when = o.releaseDate ? new Date(o.releaseDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
    const buyer = o.buyerId && (await getUser(o.buyerId));
    if (buyer && o.kind === 'BADGE') {
      const b = o.badge;
      notify(buyer.id, 'Certification payée', b.extended ? 'Un mois de plus a été ajouté à ta certification.' : `Ton badge et toutes les fonctions s’activent dans ${ACTIVATION_DELAY_MIN} minutes.`, '/certification');
      mail(buyer.email, `Paiement confirmé : certification DANBE MUSIC (${o.ref})`, {
        badge: 'Certification', title: 'Paiement confirmé, merci !', accent: 'blue',
        bodyHtml: hello(buyer.artistName || buyer.name)
          + para('Ton paiement est bien reçu. Voici ce qui se passe maintenant :')
          + (b.identityMissing ? box('<b>Dernière étape : vérifier ton identité.</b> Envoie ta pièce d’identité et un selfie depuis la page Certification. Ton badge s’affichera dès que l’équipe aura validé (sous 48 h ouvrées). Ta période payée ne commence qu’à ce moment : tu ne perds aucun jour.', 'gold') : '')
          + box(b.extended
            ? `Un mois a été ajouté à la suite de ta certification actuelle. Elle est maintenant valable jusqu’au <b>${fmtDate(b.endsAt)}</b>. Rien ne s’interrompt.`
            : `Dans les <b>${ACTIVATION_DELAY_MIN} prochaines minutes</b> (vers ${fmtDate(b.activateAt)}), ton badge bleu apparaît sur ton profil et toutes les fonctions certifiées s’ouvrent : clé de sécurité, connexion par empreinte ou visage, messages vocaux, fichiers et appels entre comptes certifiés.<br>Ta certification est valable jusqu’au <b>${fmtDate(b.endsAt)}</b>.`, 'blue')
          + list([`Référence : <b>${o.ref}</b>`, `Montant : ${o.amount.toLocaleString('fr-FR')} MRU`, `Payé : ${Number(o.payAmount || o.amount).toLocaleString('fr-FR')} ${o.payCurrency || 'MRU'} par ${METHOD_CATALOG[o.method]?.name || o.method}`, `Transaction : ${esc(o.txRef || '')}`])
          + para('Nous t’enverrons un rappel avant la fin pour que tu puisses renouveler à temps. Besoin d’aide ? Réponds simplement à ce message.'),
        cta: { label: 'Voir ma certification', url: `${frontendUrl}/certification` },
      });
    } else if (buyer && o.kind === 'TIP') {
      notify(buyer.id, 'Pourboire envoyé', `Merci ! Ton pourboire de ${o.amount} MRU a bien été reçu.`, o.artistId ? `/artist/${o.artistId}` : '/');
      mail(buyer.email, `Reçu DANBE MUSIC : ${o.title} (${o.ref})`, {
        badge: 'Reçu', title: 'Merci de soutenir l’artiste', accent: 'green',
        bodyHtml: hello(buyer.name) + para(`Ton pourboire est bien reçu. Presque tout va directement à l’artiste.`)
          + box([`Référence : <b>${o.ref}</b>`, esc(o.title), `Montant : ${o.amount.toLocaleString('fr-FR')} MRU`, `Date : ${fmtDate(new Date())}`].join('<br>')),
        cta: { label: 'Retourner sur DANBE MUSIC', url: `${frontendUrl}${o.artistId ? `/artist/${o.artistId}` : ''}` },
      });
    } else if (buyer) {
      notify(buyer.id, o.preorder ? 'Précommande confirmée' : 'Achat confirmé', o.preorder ? `« ${o.title} » sera disponible le ${when} dans Mes achats.` : `« ${o.title} » est disponible dans Mes achats.`, '/achats');
      mail(buyer.email, `Reçu DANBE MUSIC : ${o.title} (${o.ref})`, {
        badge: 'Reçu', title: 'Merci pour ton achat', accent: 'green',
        bodyHtml: hello(buyer.name) + para(o.preorder ? `Ta précommande est confirmée. « <b>${esc(o.title)}</b> » sortira le <b>${when}</b> : tu seras prévenu(e) et pourras l’écouter et la télécharger dans « Mes achats » dès ce jour-là. Si la sortie est annulée, tu es remboursé(e).` : o.beatLicenseId ? `Ton paiement est confirmé. <b>${esc(o.title)}</b> : fichiers et contrat de licence sont dans « Mes achats ».` : `Ton paiement est confirmé. « <b>${esc(o.title)}</b> » est à toi : écoute complète et téléchargement dans « Mes achats ».`)
          + box([
            `Référence : <b>${o.ref}</b>`, `Projet : ${esc(o.title)}`, `Prix : ${o.amount.toLocaleString('fr-FR')} MRU`,
            `Payé : ${Number(o.payAmount || o.amount).toLocaleString('fr-FR')} ${o.payCurrency || 'MRU'} par ${METHOD_CATALOG[o.method]?.name || o.method}`,
            `Transaction : ${esc(o.txRef || '')}`, `Date : ${fmtDate(new Date())}`,
          ].join('<br>'))
          + para('60 % du prix va directement à l’artiste. Merci de soutenir nos artistes !'),
        cta: { label: o.beatLicenseId ? 'Télécharger mon beat et ma licence' : 'Écouter et télécharger', url: `${frontendUrl}/achats` },
      });
    }
    const artist = o.artistId && (await getUser(o.artistId));
    if (artist && o.kind === 'TIP') {
      notify(artist.id, 'Pourboire reçu', `Un fan t’a envoyé un pourboire : +${o.artistShare} MRU sur ton solde.`, '/revenus');
      mail(artist.email, 'Tu as reçu un pourboire sur DANBE MUSIC', {
        badge: 'Pourboire', title: 'Un fan te soutient', accent: 'gold',
        bodyHtml: hello(artist.artistName || artist.name) + para(`Un fan vient de t’envoyer un pourboire : <b>+${o.artistShare.toLocaleString('fr-FR')} MRU</b> ont été ajoutés à ton solde.`)
          + para(`Tu peux demander un versement depuis ton espace dès ${PAYOUT_MIN} MRU de solde.`),
        cta: { label: 'Voir mes revenus', url: `${frontendUrl}/revenus` },
      });
    } else if (artist) {
      notify(artist.id, o.preorder ? 'Nouvelle précommande' : 'Nouvelle vente', o.preorder ? `« ${o.title} » précommandé : +${o.artistShare} MRU seront ajoutés à ton solde à la sortie.` : `« ${o.title} » vendu : +${o.artistShare} MRU sur ton solde.`, '/revenus');
      mail(artist.email, `Nouvelle vente : ${o.title}`, {
        badge: 'Ventes', title: 'Tu as fait une vente', accent: 'gold',
        bodyHtml: hello(artist.artistName || artist.name) + para(o.preorder ? `Un fan vient de précommander « <b>${esc(o.title)}</b> ». <b>+${o.artistShare.toLocaleString('fr-FR')} MRU</b> seront ajoutés à ton solde le jour de la sortie (${when}).` : `Un fan vient d’acheter « <b>${esc(o.title)}</b> ». <b>+${o.artistShare.toLocaleString('fr-FR')} MRU</b> ont été ajoutés à ton solde.`)
          + para(`Tu peux demander un versement depuis ton espace dès ${PAYOUT_MIN} MRU de solde.`),
        cta: { label: 'Voir mes revenus', url: `${frontendUrl}/revenus` },
      });
    }
    return o;
  };

  // Rapprochement automatique : SMS reçu dont la référence ET le montant correspondent à une commande déclarée.
  const tryAutoMatch = async (order) => {
    if (!order?.txRef) return false;
    const sms = (await pool.query(
      `SELECT * FROM "SmsInbox" WHERE "orderId" IS NULL AND upper("txRef") = upper($1) AND "receivedAt" > NOW() - INTERVAL '3 days' ORDER BY id DESC LIMIT 1`, [order.txRef],
    )).rows[0];
    if (!sms || Number(sms.amount) !== Number(order.payAmount)) return false;
    const claimed = await pool.query(`UPDATE "SmsInbox" SET "orderId" = $1 WHERE id = $2 AND "orderId" IS NULL RETURNING id`, [order.id, sms.id]);
    if (!claimed.rows.length) return false;
    return Boolean(await markPaid(order.id, { smsId: sms.id }));
  };

  // Téléphone Android marchand : transfère chaque SMS reçu (application de transfert de SMS).
  // Protégé par un secret partagé (variable d'environnement SMS_INGEST_SECRET).
  R.post('/api/payments/sms', rateLimit({ name: 'sms-ingest', windowMs: 60 * 1000, max: 60 }), async (req, res) => {
    const secret = process.env.SMS_INGEST_SECRET;
    if (!secret || secret.length < 24) return res.status(503).json({ error: 'Réception des SMS non configurée' });
    const given = String(req.headers['x-sms-secret'] || req.query.key || '');
    const a = Buffer.from(given); const b = Buffer.from(secret);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'Non autorisé' });
    try {
      const body = String(req.body?.body || req.body?.message || req.body?.text || '').slice(0, 1000);
      if (!body) return res.status(400).json({ error: 'SMS vide' });
      const sender = String(req.body?.from || req.body?.sender || '').slice(0, 60);
      const p = parseSms(body);
      const sms = (await pool.query(
        `INSERT INTO "SmsInbox" (sender, body, amount, "txRef") VALUES ($1,$2,$3,$4) RETURNING *`, [sender, body, p.amount, p.txRef],
      )).rows[0];
      let matched = false;
      if (p.txRef) {
        const o = (await pool.query(`SELECT * FROM "Order" WHERE status = 'SUBMITTED' AND upper("txRef") = $1 ORDER BY id DESC LIMIT 1`, [p.txRef])).rows[0];
        if (o) matched = await tryAutoMatch(o);
      }
      res.json({ success: true, parsed: p, matched });
    } catch (e) {
      console.error('Erreur SMS:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // ---------- Administration ----------
  R.get('/api/admin/payments', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const status = ['SUBMITTED', 'PAID', 'REJECTED', 'PENDING', 'EXPIRED'].includes(req.query.status) ? req.query.status : 'SUBMITTED';
      const orders = (await pool.query(
        `SELECT o.*, b.email AS "buyerEmail", b.name AS "buyerName", COALESCE(a."artistName", a.name) AS "artistName"
           FROM "Order" o LEFT JOIN "User" b ON b.id = o."buyerId" LEFT JOIN "User" a ON a.id = o."artistId"
          WHERE o.status = $1 ORDER BY COALESCE(o."submittedAt", o."createdAt") DESC LIMIT 200`, [status],
      )).rows;
      const counts = (await pool.query(`SELECT status, COUNT(*)::int AS n FROM "Order" GROUP BY status`)).rows;
      const totals = (await pool.query(
        `SELECT COALESCE(SUM(amount), 0)::int AS revenue, COALESCE(SUM("artistShare"), 0)::int AS artists, COALESCE(SUM("platformShare"), 0)::int AS platform, COUNT(*)::int AS sales
           FROM "Order" WHERE status = 'PAID'`,
      )).rows[0];
      const sms = (await pool.query(`SELECT id, sender, body, amount, "txRef", "orderId", "receivedAt" FROM "SmsInbox" ORDER BY id DESC LIMIT 30`)).rows;
      res.json({ orders, counts, totals, sms, smsEnabled: Boolean(process.env.SMS_INGEST_SECRET && process.env.SMS_INGEST_SECRET.length >= 24) });
    } catch (e) {
      console.error('Erreur admin paiements:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  R.post('/api/admin/payments/:ref/confirm', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const o = (await pool.query('SELECT id, status FROM "Order" WHERE ref = $1', [String(req.params.ref).toUpperCase()])).rows[0];
      if (!o) return res.status(404).json({ error: 'Commande introuvable' });
      if (o.status !== 'SUBMITTED') return res.status(400).json({ error: 'Seule une commande « à vérifier » peut être validée' });
      const done = await markPaid(o.id, { by: req.admin.id });
      if (!done) return res.status(409).json({ error: 'Commande déjà traitée' });
      audit(req, 'payment.confirm', 'Order', req.params.ref, { amount: done.amount, txRef: done.txRef });
      res.json({ success: true });
    } catch (e) {
      console.error('Erreur validation paiement:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  R.post('/api/admin/payments/:ref/reject', authenticateToken, requireAdmin, async (req, res) => {
    const reason = String(req.body?.reason || '').trim().slice(0, 500);
    if (reason.length < 5) return res.status(400).json({ error: 'Indique la raison (envoyée au client)' });
    const o = (await pool.query(
      `UPDATE "Order" SET status = 'REJECTED', "rejectReason" = $1, "decidedBy" = $2 WHERE ref = $3 AND status = 'SUBMITTED' RETURNING *`,
      [reason, req.admin.id, String(req.params.ref).toUpperCase()],
    )).rows[0];
    if (!o) return res.status(404).json({ error: 'Commande introuvable ou déjà traitée' });
    audit(req, 'payment.reject', 'Order', o.ref, { reason });
    notify(o.buyerId, 'Paiement non confirmé', `Commande ${o.ref} : ${reason}`, `/paiement/${o.ref}`);
    const buyer = o.buyerId && (await getUser(o.buyerId));
    if (buyer) {
      mail(buyer.email, `Paiement non confirmé (${o.ref})`, {
        badge: 'Commande', title: 'Nous n’avons pas pu confirmer ton paiement', accent: 'red',
        bodyHtml: hello(buyer.name) + para(`Ta commande <b>${o.ref}</b> pour « ${esc(o.title)} » n’a pas pu être confirmée :`) + box(esc(reason), 'red')
          + para('Si tu as bien payé, réponds au service client avec la capture du SMS de confirmation : nous corrigerons rapidement.'),
        cta: { label: 'Contacter le service client', url: `${frontendUrl}/contact?type=paiement` },
      });
    }
    res.json({ success: true });
  });

  R.get('/api/admin/payments/settings', authenticateToken, requireAdmin, async (req, res) => {
    res.json({ methods: await methods(), artistPercent: await artistPercent(), smsEnabled: Boolean(process.env.SMS_INGEST_SECRET && process.env.SMS_INGEST_SECRET.length >= 24) });
  });

  R.put('/api/admin/payments/settings', authenticateToken, requireAdmin, async (req, res) => {
    const input = req.body?.methods || {};
    const out = {};
    for (const id of Object.keys(METHOD_CATALOG)) {
      const m = input[id] || {};
      const number = String(m.number || '').trim();
      if (number && !normPhone(number)) return res.status(400).json({ error: `Numéro ${METHOD_CATALOG[id].name} invalide` });
      out[id] = { number: number ? normPhone(number) : '', holder: String(m.holder || '').trim().slice(0, 80), enabled: Boolean(m.enabled && number) };
    }
    await saveSetting('paymentMethods', out);
    audit(req, 'payment.settings', 'Setting', 'paymentMethods', { enabled: Object.keys(out).filter((k) => out[k].enabled) });
    res.json({ success: true, methods: await methods() });
  });

  // ---------- Revenus et versements (artistes et labels) ----------
  const balanceOf = async (artistId) => {
    const r = (await pool.query(
      `SELECT COALESCE((SELECT SUM(amount) FROM "LedgerEntry" WHERE "artistId" = $1), 0)::int AS ledger,
              COALESCE((SELECT SUM(amount) FROM "Payout" WHERE "artistId" = $1 AND status = 'REQUESTED'), 0)::int AS reserved`, [artistId],
    )).rows[0];
    return { balance: r.ledger, reserved: r.reserved, available: r.ledger - r.reserved };
  };

  R.get('/api/studio/earnings', authenticateToken, async (req, res) => {
    try {
      const u = await getUser(req.user.id);
      if (!['ARTIST', 'LABEL', 'BEATMAKER'].includes(u?.role)) return res.status(403).json({ error: 'Réservé aux artistes, labels et beatmakers' });
      const b = await balanceOf(u.id);
      const totals = (await pool.query(
        `SELECT COALESCE(SUM(amount) FILTER (WHERE type = 'SALE'), 0)::int AS earned,
                COUNT(*) FILTER (WHERE type = 'SALE')::int AS sales,
                COALESCE(SUM(amount) FILTER (WHERE type = 'SALE' AND "createdAt" > NOW() - INTERVAL '30 days'), 0)::int AS earned30,
                COALESCE(-SUM(amount) FILTER (WHERE type = 'PAYOUT'), 0)::int AS paid
           FROM "LedgerEntry" WHERE "artistId" = $1`, [u.id],
      )).rows[0];
      const entries = (await pool.query(`SELECT id, type, amount, note, "createdAt" FROM "LedgerEntry" WHERE "artistId" = $1 ORDER BY id DESC LIMIT 100`, [u.id])).rows;
      const payouts = (await pool.query(`SELECT id, amount, method, phone, status, reference, note, "createdAt", "decidedAt" FROM "Payout" WHERE "artistId" = $1 ORDER BY id DESC LIMIT 50`, [u.id])).rows;
      const byRelease = (await pool.query(
        `SELECT o."releaseId", o.title, COUNT(*)::int AS sales, SUM(o."artistShare")::int AS earned
           FROM "Order" o WHERE o."artistId" = $1 AND o.status = 'PAID' GROUP BY 1, 2 ORDER BY earned DESC LIMIT 20`, [u.id],
      )).rows;
      res.json({ ...b, ...totals, entries, payouts, byRelease, min: PAYOUT_MIN, percent: await artistPercent(), methods: Object.entries(METHOD_CATALOG).map(([id, m]) => ({ id, name: m.name })) });
    } catch (e) {
      console.error('Erreur revenus:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  R.post('/api/studio/payouts', authenticateToken, rateLimit({ name: 'payout', windowMs: 60 * 60 * 1000, max: 5 }), async (req, res) => {
    try {
      const u = await getUser(req.user.id);
      if (!['ARTIST', 'LABEL', 'BEATMAKER'].includes(u?.role) || u.accountStatus !== 'ACTIVE') return res.status(403).json({ error: 'Réservé aux artistes, labels et beatmakers' });
      if (await featureOff(pool, u.id, 'PAYOUTS')) return res.status(403).json({ error: FEATURE_OFF_MSG });
      const open = await pool.query(`SELECT 1 FROM "Payout" WHERE "artistId" = $1 AND status = 'REQUESTED'`, [u.id]);
      if (open.rows.length) return res.status(400).json({ error: 'Tu as déjà une demande de versement en cours.' });
      const amount = Math.floor(Number(req.body?.amount));
      const { available } = await balanceOf(u.id);
      if (!Number.isFinite(amount) || amount < PAYOUT_MIN) return res.status(400).json({ error: `Montant minimum : ${PAYOUT_MIN} MRU` });
      if (amount > available) return res.status(400).json({ error: `Solde disponible insuffisant (${available} MRU)` });
      const method = METHOD_CATALOG[req.body?.method] ? req.body.method : null;
      const phone = normPhone(req.body?.phone);
      const holderName = String(req.body?.holderName || '').trim().slice(0, 80);
      if (!method || !phone) return res.status(400).json({ error: 'Indique le moyen et le numéro qui recevra l’argent' });
      if (holderName.length < 3) return res.status(400).json({ error: 'Indique le nom du titulaire du compte' });
      const p = (await pool.query(
        `INSERT INTO "Payout" ("artistId", amount, method, phone, "holderName") VALUES ($1,$2,$3,$4,$5) RETURNING id`, [u.id, amount, method, phone, holderName],
      )).rows[0];
      mail(u.email, 'Demande de versement reçue', {
        badge: 'Revenus', title: 'Demande de versement reçue', accent: 'blue',
        bodyHtml: hello(u.artistName || u.name) + para(`Nous avons bien reçu ta demande de versement de <b>${amount.toLocaleString('fr-FR')} MRU</b> sur ${METHOD_CATALOG[method].name} (${esc(phone)}).`)
          + para('Les versements sont faits à la main par l’équipe DANBE MUSIC, en général sous 72 heures ouvrées. Tu recevras un e-mail avec la référence du transfert.'),
        cta: { label: 'Voir mes revenus', url: `${frontendUrl}/revenus` },
      });
      notifyAdmins(pool, { type: 'payout', title: 'Versement demandé', message: `${u.artistName || u.name} demande ${amount} MRU sur ${METHOD_CATALOG[method].name}.`, link: '/admin/payments', dedupeKey: `payout:${p.id}` });
      if (supportEmail) mail(supportEmail, `[Versement à faire] ${amount} MRU · ${u.artistName || u.name}`, { badge: 'Admin', title: 'Versement demandé', bodyHtml: para(`Demande n° ${p.id}.`), cta: { label: 'Ouvrir les paiements', url: `${frontendUrl}/admin/payments` } });
      res.status(201).json({ success: true });
    } catch (e) {
      if (e.code === '23505') return res.status(400).json({ error: 'Tu as déjà une demande de versement en cours.' });
      console.error('Erreur demande versement:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  R.get('/api/admin/payouts', authenticateToken, requireAdmin, async (req, res) => {
    const status = ['REQUESTED', 'PAID', 'REJECTED'].includes(req.query.status) ? req.query.status : 'REQUESTED';
    const rows = (await pool.query(
      `SELECT p.*, COALESCE(u."artistName", u.name) AS "artistName", u.email,
              COALESCE((SELECT SUM(amount) FROM "LedgerEntry" l WHERE l."artistId" = p."artistId"), 0)::int AS balance
         FROM "Payout" p JOIN "User" u ON u.id = p."artistId" WHERE p.status = $1 ORDER BY p.id DESC LIMIT 200`, [status],
    )).rows;
    res.json(rows);
  });

  R.post('/api/admin/payouts/:id/decide', authenticateToken, requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const paid = req.body?.paid === true;
    const reference = String(req.body?.reference || '').trim().slice(0, 80);
    const note = String(req.body?.note || '').trim().slice(0, 300);
    if (paid && reference.length < 3) return res.status(400).json({ error: 'Indique la référence du transfert' });
    if (!paid && note.length < 5) return res.status(400).json({ error: 'Indique la raison du refus' });
    const client = await pool.connect();
    let p;
    try {
      await client.query('BEGIN');
      p = (await client.query(`SELECT * FROM "Payout" WHERE id = $1 AND status = 'REQUESTED' FOR UPDATE`, [id])).rows[0];
      if (!p) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Demande introuvable ou déjà traitée' }); }
      await client.query(`UPDATE "Payout" SET status = $1, reference = $2, note = $3, "decidedAt" = NOW(), "decidedBy" = $4 WHERE id = $5`,
        [paid ? 'PAID' : 'REJECTED', reference || null, note || null, req.admin.id, id]);
      if (paid) {
        await client.query(`INSERT INTO "LedgerEntry" ("artistId", "payoutId", type, amount, note) VALUES ($1,$2,'PAYOUT',$3,$4)`,
          [p.artistId, id, -p.amount, `Versement ${METHOD_CATALOG[p.method]?.name || p.method} · réf. ${reference}`]);
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('Erreur versement:', e.message);
      return res.status(500).json({ error: 'Erreur serveur' });
    } finally {
      client.release();
    }
    audit(req, paid ? 'payout.paid' : 'payout.reject', 'Payout', id, { amount: p.amount, reference, note });
    const u = await getUser(p.artistId);
    notify(p.artistId, paid ? 'Versement envoyé' : 'Versement refusé', paid ? `${p.amount} MRU envoyés (réf. ${reference}).` : note, '/revenus');
    if (u) {
      mail(u.email, paid ? `Versement envoyé : ${p.amount} MRU` : 'Demande de versement refusée', paid ? {
        badge: 'Revenus', title: 'Ton argent est envoyé', accent: 'green',
        bodyHtml: hello(u.artistName || u.name) + para(`Nous venons d’envoyer <b>${p.amount.toLocaleString('fr-FR')} MRU</b> sur ${METHOD_CATALOG[p.method]?.name || p.method} (${esc(p.phone)}).`) + list([`Référence du transfert : <b>${esc(reference)}</b>`, `Date : ${fmtDate(new Date())}`]),
        cta: { label: 'Voir mes revenus', url: `${frontendUrl}/revenus` },
      } : {
        badge: 'Revenus', title: 'Demande de versement refusée', accent: 'red',
        bodyHtml: hello(u.artistName || u.name) + para('Ta demande de versement n’a pas pu être traitée :') + box(esc(note), 'red') + para('Ton solde est intact. Tu peux faire une nouvelle demande.'),
        cta: { label: 'Voir mes revenus', url: `${frontendUrl}/revenus` },
      });
    }
    res.json({ success: true });
  });

  // ---------- Tâche : expiration des commandes non payées ----------
  const paymentsTick = async () => {
    await pool.query(`UPDATE "Order" SET status = 'EXPIRED' WHERE status = 'PENDING' AND "expiresAt" < NOW()`);
    await pool.query(`DELETE FROM "SmsInbox" WHERE "receivedAt" < NOW() - INTERVAL '180 days'`);
  };
  if (!deps.disableJobs) everyAligned(() => paymentsTick().catch((e) => console.error('Tâche paiements:', e.message)));

  return { markPaid, paymentsTick, parseSms };
}
