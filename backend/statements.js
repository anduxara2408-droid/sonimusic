// Relevés officiels en PDF : achats d'un auditeur et gains d'un artiste, label ou beatmaker.
// Chaque relevé a un numéro unique et une empreinte (SHA-256) enregistrés sur le serveur : n'importe qui peut vérifier
// qu'un relevé est authentique sur la page publique /verifier, sans voir aucune donnée privée.
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { Pdf, loadLogo, textWidth, wrap } from './pdf.js';

export const STATEMENTS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "Statement" (
  id          SERIAL PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,
  "userId"    INTEGER REFERENCES "User"(id) ON DELETE SET NULL,
  kind        TEXT NOT NULL,
  hash        TEXT NOT NULL,
  summary     JSONB NOT NULL DEFAULT '{}',
  ip          TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

const here = path.dirname(fileURLToPath(import.meta.url));
const LOGO = loadLogo(path.join(here, 'assets', 'logo.jpg'));

const BLACK = [0.047, 0.043, 0.035]; const CREAM = [0.984, 0.922, 0.78]; const AMBER = [1, 0.69, 0.03];
const GRAY = [0.4, 0.4, 0.4]; const LIGHT = [0.96, 0.95, 0.92];
const MARGIN = 40;

const pad = (n) => String(n).padStart(2, '0');
export const fmtUtc = (d) => { const x = new Date(d); return `${pad(x.getUTCDate())}/${pad(x.getUTCMonth() + 1)}/${x.getUTCFullYear()} ${pad(x.getUTCHours())}:${pad(x.getUTCMinutes())}:${pad(x.getUTCSeconds())} UTC`; };
const fmtLocal = (d, tz) => {
  try {
    return new Intl.DateTimeFormat('fr-FR', { timeZone: tz, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(d));
  } catch { return null; }
};
const fmtDay = (d) => { const x = new Date(d); return `${pad(x.getUTCDate())}/${pad(x.getUTCMonth() + 1)}/${x.getUTCFullYear()}`; };
const mru = (n) => `${Number(n || 0).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ')} MRU`;
const maskPhone = (p) => { const d = String(p || '').replace(/\D/g, ''); return d.length >= 4 ? `•••• ${d.slice(-3)}` : ''; };
const maskName = (n) => { const s = String(n || '').trim(); if (!s) return ''; return s.split(/\s+/).map((w, i) => (i === 0 ? w : `${w[0]}***`)).join(' '); };

const ORDER_STATUS = { PENDING: 'En attente de paiement', SUBMITTED: 'Paiement en vérification', PAID: 'Payée', REJECTED: 'Refusée', EXPIRED: 'Expirée', CANCELLED: 'Annulée' };
const ROLE = { LISTENER: 'Auditeur', ARTIST: 'Artiste', BEATMAKER: 'Beatmaker', LABEL: 'Label', ADMIN: 'Administration' };

const newCode = () => {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const r = crypto.randomBytes(8);
  let s = ''; for (let i = 0; i < 8; i++) s += alphabet[r[i] % alphabet.length];
  const d = new Date();
  return `RLV-${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${s}`;
};

// Mise en page : en-tête noir avec le logo, blocs, tableaux qui passent à la page suivante, pied de page numéroté.
export function renderStatement(doc) {
  const pdf = new Pdf({ title: doc.title, author: 'DANBE MUSIC', jpeg: LOGO.jpeg, jpegSize: LOGO.size });
  const CW = pdf.W - MARGIN * 2;
  let y = 0;

  const header = () => {
    pdf.rect(0, 0, pdf.W, 78, BLACK);
    if (LOGO.jpeg) pdf.image(MARGIN, 14, 50, 50);
    pdf.text(MARGIN + 62, 38, 'DANBE MUSIC', { size: 20, bold: true, color: CREAM });
    pdf.text(MARGIN + 62, 55, 'Ce qui nous lie prend voix.', { size: 9, color: AMBER });
    pdf.text(MARGIN, 36, 'RELEVÉ OFFICIEL', { size: 11, bold: true, color: AMBER, align: 'right', width: CW });
    pdf.text(MARGIN, 52, doc.title, { size: 9, color: CREAM, align: 'right', width: CW });
    y = 100;
  };
  const newPage = () => { pdf.addPage(); header(); };
  const need = (h) => { if (y + h > pdf.H - 70) newPage(); };

  newPage();
  // Numéro et dates
  pdf.text(MARGIN, y, `Relevé n° ${doc.code}`, { size: 13, bold: true });
  y += 18;
  const meta = [
    ['Généré le', fmtUtc(doc.generatedAt) + (doc.localTime ? `  (heure de l'appareil : ${doc.localTime})` : '')],
    ['Adresse IP du téléchargement', doc.ip || 'non disponible'],
    ['Fuseau horaire de l\'appareil', doc.tz || 'non communiqué'],
    ...(doc.period ? [['Période couverte', doc.period]] : []),
  ];
  for (const [k, v] of meta) {
    pdf.text(MARGIN, y, k, { size: 9, color: GRAY });
    for (const l of wrap(v, CW - 170, 9)) { pdf.text(MARGIN + 170, y, l, { size: 9 }); y += 12; }
  }
  y += 8;

  const heading = (t) => { need(40); pdf.rect(MARGIN, y - 11, CW, 18, LIGHT); pdf.text(MARGIN + 6, y + 2, t, { size: 10.5, bold: true }); y += 24; };
  const kv = (rows) => {
    for (const [k, v] of rows) {
      const lines = wrap(v, CW - 170, 9.5);
      need(lines.length * 13 + 4);
      pdf.text(MARGIN + 6, y, k, { size: 9, color: GRAY });
      lines.forEach((l, i) => pdf.text(MARGIN + 176, y + i * 13, l, { size: 9.5, bold: false }));
      y += lines.length * 13 + 2;
    }
    y += 8;
  };
  const table = ({ cols, rows, empty }) => {
    const total = cols.reduce((n, c) => n + c.w, 0);
    const widths = cols.map((c) => (c.w / total) * CW);
    const head = () => {
      need(30);
      pdf.rect(MARGIN, y - 10, CW, 16, BLACK);
      let x = MARGIN;
      cols.forEach((c, i) => { pdf.text(x + 4, y + 1, c.h, { size: 8, bold: true, color: CREAM, align: c.right ? 'right' : 'left', width: widths[i] - 8 }); x += widths[i]; });
      y += 14;
    };
    head();
    if (!rows.length) { pdf.text(MARGIN + 4, y + 2, empty || 'Aucune ligne.', { size: 9, color: GRAY }); y += 22; return; }
    rows.forEach((r, ri) => {
      const cells = r.map((v, i) => wrap(v, widths[i] - 8, 8.5));
      const h = Math.max(...cells.map((c) => c.length)) * 11 + 6;
      if (y + h > pdf.H - 70) { newPage(); head(); }
      if (ri % 2) pdf.rect(MARGIN, y - 9, CW, h, [0.985, 0.98, 0.965]);
      let x = MARGIN;
      cells.forEach((lines, i) => {
        lines.forEach((l, li) => pdf.text(x + 4, y + 1 + li * 11, l, { size: 8.5, align: cols[i].right ? 'right' : 'left', width: widths[i] - 8 }));
        x += widths[i];
      });
      pdf.line(MARGIN, y - 9 + h, MARGIN + CW, y - 9 + h, [0.9, 0.9, 0.9], 0.4);
      y += h;
    });
    y += 10;
  };

  for (const s of doc.sections) {
    heading(s.heading);
    if (s.kv) kv(s.kv);
    if (s.table) table(s.table);
    if (s.note) { for (const l of wrap(s.note, CW - 12, 8.5)) { need(12); pdf.text(MARGIN + 6, y, l, { size: 8.5, color: GRAY }); y += 11; } y += 6; }
  }
  if (doc.totals?.length) {
    need(24 + doc.totals.length * 16);
    pdf.rect(MARGIN, y - 11, CW, 18, BLACK); pdf.text(MARGIN + 6, y + 2, 'Totaux', { size: 10.5, bold: true, color: CREAM }); y += 24;
    for (const [k, v, strong] of doc.totals) {
      pdf.text(MARGIN + 6, y, k, { size: 9.5, bold: !!strong });
      pdf.text(MARGIN, y, v, { size: 9.5, bold: true, align: 'right', width: CW - 6 });
      y += 16;
    }
    y += 6;
  }
  // Bloc de vérification
  need(110);
  pdf.rect(MARGIN, y - 11, CW, 18, LIGHT); pdf.text(MARGIN + 6, y + 2, 'Vérifier l’authenticité de ce relevé', { size: 10.5, bold: true }); y += 24;
  for (const l of wrap(`Ce relevé a été produit par le serveur de DANBE MUSIC. Pour vérifier qu’il est authentique et qu’il n’a pas été modifié, ouvre la page « Vérifier un relevé » du site (adresse : ${doc.verifyUrl}) et saisis le numéro ${doc.code}. L’empreinte affichée par le site doit être identique à celle imprimée ci-dessous.`, CW - 12, 9)) { pdf.text(MARGIN + 6, y, l, { size: 9 }); y += 12; }
  y += 4;
  pdf.text(MARGIN + 6, y, 'Empreinte (SHA-256) :', { size: 8.5, color: GRAY }); y += 11;
  pdf.text(MARGIN + 6, y, doc.hash.slice(0, 32), { size: 8.5, bold: true }); y += 11;
  pdf.text(MARGIN + 6, y, doc.hash.slice(32), { size: 8.5, bold: true }); y += 16;
  for (const l of wrap('Ce document donne des informations sur les opérations enregistrées sur DANBE MUSIC à la date indiquée. Il ne remplace ni un contrat ni une facture légale. DANBE MUSIC, Basra, BP 5118, Nouakchott, Mauritanie.', CW - 12, 8)) { pdf.text(MARGIN + 6, y, l, { size: 8, color: GRAY }); y += 10; }

  // Pied de page numéroté, sur chaque page.
  const n = pdf.pages.length;
  pdf.pages.forEach((p, i) => {
    pdf.cur = p;
    pdf.line(MARGIN, pdf.H - 46, pdf.W - MARGIN, pdf.H - 46, [0.8, 0.8, 0.8], 0.5);
    pdf.text(MARGIN, pdf.H - 32, `${doc.code} · empreinte ${doc.hash.slice(0, 16)}`, { size: 8, color: GRAY });
    pdf.text(MARGIN, pdf.H - 32, `Page ${i + 1} / ${n}`, { size: 8, color: GRAY, align: 'right', width: CW });
    pdf.text(MARGIN, pdf.H - 20, `Vérification : ${doc.verifyUrl}`, { size: 8, color: GRAY });
  });
  return pdf.build();
}

export function registerStatementRoutes(app, { pool, authenticateToken, rateLimit, frontendUrl = 'https://sonimusic.online' }) {
  const limiter = rateLimit({ name: 'statement', windowMs: 60 * 60 * 1000, max: 30 });
  const verifyLimiter = rateLimit({ name: 'statement-verify', windowMs: 60 * 1000, max: 30 });
  const verifyUrl = `${String(frontendUrl).replace(/\/+$/, '').replace(/^https?:\/\//, '')}/verifier`;

  const loadAccount = async (id) => (await pool.query(
    `SELECT id, name, "artistName", handle, email, role, phone, "createdAt" FROM "User" WHERE id = $1`, [id],
  )).rows[0];
  const accountSection = (u) => ({
    heading: 'Titulaire du compte',
    kv: [
      ['Nom', u.name || '—'],
      ...(u.artistName ? [['Nom d’artiste', u.artistName]] : []),
      ['Identifiant', u.handle ? `@${u.handle}` : '—'],
      ['E-mail', u.email || '—'],
      ['Type de compte', ROLE[u.role] || u.role],
      ['Numéro de compte', String(u.id)],
      ['Inscrit depuis le', u.createdAt ? fmtDay(u.createdAt) : '—'],
    ],
  });

  // Enregistre le relevé (numéro + empreinte) puis fabrique le PDF.
  const issue = async ({ req, user, kind, title, period, sections, totals, summary }) => {
    const generatedAt = new Date();
    const tzRaw = String(req.query.tz || '').slice(0, 40);
    const tz = /^[A-Za-z_]+(\/[A-Za-z_+\-0-9]+){0,2}$/.test(tzRaw) ? tzRaw : '';
    const ip = String(req.ip || '').replace(/^::ffff:/, '');
    let code = ''; let hash = '';
    const payload = { kind, userId: user.id, email: user.email, generatedAt: generatedAt.toISOString(), period, sections, totals };
    for (let k = 0; k < 5; k++) {
      code = newCode();
      hash = crypto.createHash('sha256').update(JSON.stringify({ code, ...payload })).digest('hex');
      try {
        await pool.query(
          `INSERT INTO "Statement" (code, "userId", kind, hash, summary, ip) VALUES ($1,$2,$3,$4,$5,$6)`,
          [code, user.id, kind, hash, JSON.stringify({ ...summary, holder: maskName(user.artistName || user.name), generatedAt: generatedAt.toISOString() }), ip || null],
        );
        break;
      } catch (e) { if (e.code !== '23505' || k === 4) throw e; }
    }
    const buf = renderStatement({ title, code, hash, generatedAt, ip, tz, localTime: tz ? fmtLocal(generatedAt, tz) : null, period, sections, totals, verifyUrl });
    return { code, buf };
  };
  const send = (res, code, kind, buf) => {
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="releve-${kind}-${code}.pdf"`, 'Cache-Control': 'no-store', 'Content-Length': buf.length });
    res.send(buf);
  };
  const wrapR = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => { console.error('[releve]', e.message); res.status(500).json({ error: 'Impossible de produire le relevé pour le moment.' }); });

  // Relevé des achats (toute personne connectée).
  app.get('/api/me/statements/purchases', authenticateToken, limiter, wrapR(async (req, res) => {
    const u = await loadAccount(req.user.id);
    if (!u) return res.status(404).json({ error: 'Compte introuvable' });
    const orders = (await pool.query(
      `SELECT o.ref, o.title, o.amount, o."payAmount", o."payCurrency", o.method, o.status, o."txRef", o."payerPhone", o."createdAt", o."paidAt",
              COALESCE(ua."artistName", ua.name) AS artist,
              CASE WHEN o.status = 'PAID' AND o."releaseId" IS NOT NULL THEN EXISTS (SELECT 1 FROM "Entitlement" e WHERE e."userId" = o."buyerId" AND e."releaseId" = o."releaseId") END AS "hasAccess"
         FROM "Order" o LEFT JOIN "User" ua ON ua.id = o."artistId"
        WHERE o."buyerId" = $1 AND o.status <> 'CANCELLED' ORDER BY o.id DESC LIMIT 500`, [u.id],
    )).rows;
    const paid = orders.filter((o) => o.status === 'PAID');
    const total = paid.reduce((n, o) => n + (o.amount || 0), 0);
    const rows = orders.map((o) => [
      fmtDay(o.paidAt || o.createdAt), o.ref, `${o.title || '—'}${o.artist ? `\n${o.artist}` : ''}`,
      mru(o.amount), [o.method, o.txRef ? `réf. ${o.txRef}` : '', maskPhone(o.payerPhone)].filter(Boolean).join(' · ') || '—',
      `${ORDER_STATUS[o.status] || o.status}${o.status === 'PAID' && o.hasAccess != null ? (o.hasAccess ? ' · accès actif' : ' · accès retiré') : ''}`,
    ]);
    const sections = [
      accountSection(u),
      { heading: `Achats et commandes (${orders.length})`, table: { cols: [{ h: 'Date', w: 58 }, { h: 'Commande', w: 92 }, { h: 'Titre et artiste', w: 128 }, { h: 'Montant', w: 62, right: true }, { h: 'Paiement', w: 92 }, { h: 'Statut', w: 83 }], rows, empty: 'Aucun achat enregistré sur ce compte.' } },
    ];
    const totals = [['Commandes payées', String(paid.length)], ['Total payé', mru(total), true]];
    const { code, buf } = await issue({ req, user: u, kind: 'purchases', title: 'Relevé des achats', period: 'Depuis l’inscription', sections, totals, summary: { lines: orders.length, paid: paid.length, total } });
    send(res, code, 'achats', buf);
  }));

  // Relevé des gains (artiste, label, beatmaker).
  app.get('/api/me/statements/earnings', authenticateToken, limiter, wrapR(async (req, res) => {
    const u = await loadAccount(req.user.id);
    if (!u || !['ARTIST', 'LABEL', 'BEATMAKER'].includes(u.role)) return res.status(403).json({ error: 'Réservé aux artistes, labels et beatmakers' });
    const days = { 30: 30, 90: 90, 365: 365 }[String(req.query.period)] || 0;
    const since = days ? new Date(Date.now() - days * 86400000) : null;
    const rows = (await pool.query(
      `SELECT l.id, l.type, l.amount, l.note, l."createdAt", o.ref, o.title, o.amount AS gross
         FROM "LedgerEntry" l LEFT JOIN "Order" o ON o.id = l."orderId"
        WHERE l."artistId" = $1 AND ($2::timestamptz IS NULL OR l."createdAt" >= $2) ORDER BY l.id DESC LIMIT 1000`, [u.id, since],
    )).rows;
    const sum = (t) => rows.filter((r) => r.type === t).reduce((n, r) => n + r.amount, 0);
    const sales = rows.filter((r) => r.type === 'SALE'); const rev = rows.filter((r) => r.type === 'REVERSAL'); const pay = rows.filter((r) => r.type === 'PAYOUT');
    const balance = Number((await pool.query('SELECT COALESCE(SUM(amount),0)::int AS b FROM "LedgerEntry" WHERE "artistId" = $1', [u.id])).rows[0].b);
    const sections = [
      accountSection(u),
      { heading: `Ventes (${sales.length})`, table: { cols: [{ h: 'Date', w: 58 }, { h: 'Commande', w: 92 }, { h: 'Titre', w: 190 }, { h: 'Prix payé', w: 70, right: true }, { h: 'Ta part', w: 70, right: true }], rows: sales.map((r) => [fmtDay(r.createdAt), r.ref || '—', r.title || r.note || '—', r.gross != null ? mru(r.gross) : '—', mru(r.amount)]), empty: 'Aucune vente sur cette période.' } , note: 'Ta part est calculée au moment de chaque vente, à partir du prix payé par l’acheteur.' },
    ];
    if (rev.length) sections.push({ heading: `Ventes annulées (${rev.length})`, table: { cols: [{ h: 'Date', w: 58 }, { h: 'Commande', w: 92 }, { h: 'Détail', w: 260 }, { h: 'Montant', w: 70, right: true }], rows: rev.map((r) => [fmtDay(r.createdAt), r.ref || '—', r.note || '—', mru(r.amount)]) }, note: 'Ventes annulées après le retrait d’une sortie ; les acheteurs sont remboursés par le service client.' });
    sections.push({ heading: `Versements (${pay.length})`, table: { cols: [{ h: 'Date', w: 70 }, { h: 'Détail', w: 360 }, { h: 'Montant', w: 80, right: true }], rows: pay.map((r) => [fmtDay(r.createdAt), r.note || 'Versement', mru(-r.amount)]), empty: 'Aucun versement sur cette période.' } });
    const totals = [['Ventes (ta part)', mru(sum('SALE'))], ['Ventes annulées', mru(sum('REVERSAL'))], ['Versements effectués', mru(-sum('PAYOUT'))], ['Solde disponible aujourd’hui (toute la durée du compte)', mru(balance), true]];
    const period = days ? `${days} derniers jours (depuis le ${fmtDay(since)})` : 'Depuis l’inscription';
    const { code, buf } = await issue({ req, user: u, kind: 'earnings', title: 'Relevé des gains', period, sections, totals, summary: { lines: rows.length, sales: sales.length, total: sum('SALE'), balance } });
    send(res, code, 'gains', buf);
  }));

  // Détail d'un projet : les ventes une par une (nom de l'acheteur masqué).
  const ROLES_PAID = ['ARTIST', 'LABEL', 'BEATMAKER'];
  const mustBePaid = async (req, res) => {
    const u = await loadAccount(req.user.id);
    if (!u || !ROLES_PAID.includes(u.role)) { res.status(403).json({ error: 'Réservé aux artistes, labels et beatmakers' }); return null; }
    return u;
  };
  const light = rateLimit({ name: 'earnings-detail', windowMs: 60 * 1000, max: 60 });
  app.get('/api/studio/earnings/sales', authenticateToken, light, async (req, res) => {
    try {
      const u = await mustBePaid(req, res); if (!u) return;
      const releaseId = Number(req.query.releaseId);
      const byId = Number.isInteger(releaseId) && releaseId > 0;
      const title = String(req.query.title || '').slice(0, 200);
      if (!byId && !title) return res.status(400).json({ error: 'Projet manquant' });
      const rows = (await pool.query(
        `SELECT o.ref, o.amount, o."artistShare", o.method, o."paidAt", o."createdAt", ub.name AS "buyerName", ub."artistName" AS "buyerArtist"
           FROM "Order" o LEFT JOIN "User" ub ON ub.id = o."buyerId"
          WHERE o."artistId" = $1 AND o.status = 'PAID' AND ${byId ? 'o."releaseId" = $2' : 'o."releaseId" IS NULL AND o.title = $2'}
          ORDER BY o.id DESC LIMIT 100`, [u.id, byId ? releaseId : title],
      )).rows;
      res.json({ sales: rows.map((r) => ({ ref: r.ref, amount: r.amount, share: r.artistShare, method: r.method, at: r.paidAt || r.createdAt, buyer: maskName(r.buyerName || r.buyerArtist) })) });
    } catch (e) { console.error('[releve]', e.message); res.status(500).json({ error: 'Erreur serveur' }); }
  });

  // Relevé détaillé, page par page (50 lignes), avec la commande liée.
  app.get('/api/studio/earnings/entries', authenticateToken, light, async (req, res) => {
    try {
      const u = await mustBePaid(req, res); if (!u) return;
      const days = { 30: 30, 90: 90, 365: 365 }[String(req.query.period)] || 0;
      const since = days ? new Date(Date.now() - days * 86400000) : null;
      const before = Number.isInteger(Number(req.query.before)) && Number(req.query.before) > 0 ? Number(req.query.before) : null;
      const rows = (await pool.query(
        `SELECT l.id, l.type, l.amount, l.note, l."createdAt", o.ref, o.title, o.amount AS gross
           FROM "LedgerEntry" l LEFT JOIN "Order" o ON o.id = l."orderId"
          WHERE l."artistId" = $1 AND ($2::timestamptz IS NULL OR l."createdAt" >= $2) AND ($3::int IS NULL OR l.id < $3)
          ORDER BY l.id DESC LIMIT 51`, [u.id, since, before],
      )).rows;
      res.json({ entries: rows.slice(0, 50), hasMore: rows.length > 50 });
    } catch (e) { console.error('[releve]', e.message); res.status(500).json({ error: 'Erreur serveur' }); }
  });

  // Vérification publique : aucune donnée privée, seulement de quoi confirmer l'authenticité.
  app.get('/api/statements/verify', verifyLimiter, async (req, res) => {
    try {
      const code = String(req.query.code || '').trim().toUpperCase().slice(0, 40);
      if (!/^RLV-\d{8}-[A-Z0-9]{8}$/.test(code)) return res.status(400).json({ error: 'Numéro invalide. Il ressemble à RLV-20261219-ABCD2345.' });
      const r = (await pool.query('SELECT kind, hash, summary, "createdAt" FROM "Statement" WHERE code = $1', [code])).rows[0];
      if (!r) return res.json({ valid: false });
      const m = r.summary || {};
      const figures = r.kind === 'purchases'
        ? [['Commandes payées', String(m.paid ?? 0)], ['Total payé', mru(m.total)]]
        : [['Ventes', String(m.sales ?? 0)], ['Gains (ta part)', mru(m.total)], ['Solde à la date du relevé', mru(m.balance)]];
      res.json({ valid: true, kind: r.kind, generatedAt: r.createdAt, holder: m.holder || '', lines: m.lines ?? null, figures, hash: r.hash });
    } catch (e) { res.status(500).json({ error: 'Erreur serveur' }); }
  });
}
