// Vérification des labels et des identités : pièce d'identité du responsable, puis photo de son visage
// (importée ou prise avec le téléphone). Le visage et le nom légal doivent être identiques à la pièce.
// Les fichiers sont dans le stockage PRIVÉ, visibles seulement par l'administrateur via des liens de 5 minutes
// (consultation ou téléchargement). Ils sont conservés après la décision, pour pouvoir corriger un problème ;
// ils ne sont effacés qu'à la suppression définitive du compte.
import { notify as pushNotify, notifyAdmins } from './notify.js';
import { adminPolicyError } from './adminGuard.js';
import crypto from 'crypto';
import express from 'express';
import { Readable } from 'stream';
import { buckets, deleteObject, presign, putStream, storageConfigured } from './s3.js';
import { parseImageHeader } from './media.js';
import { layout, para, box, list, hello, escapeHtmlEmail as esc } from './emails.js';

export const KYC_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "LabelVerification" (
  id               SERIAL PRIMARY KEY,
  "labelId"        INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  status           TEXT NOT NULL DEFAULT 'DRAFT',
  "ownerName"      TEXT,
  "idType"         TEXT,
  "idKey"          TEXT,
  "selfieKey"      TEXT,
  "charterAccepted" BOOLEAN NOT NULL DEFAULT false,
  reason           TEXT,
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "submittedAt"    TIMESTAMPTZ,
  "decidedAt"      TIMESTAMPTZ,
  "decidedBy"      INTEGER,
  "filesDeletedAt" TIMESTAMPTZ
);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "identityVerified" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS "LabelVerification_label_idx" ON "LabelVerification" ("labelId", "createdAt" DESC);
`;

const ID_TYPES = { nni: 'Carte d’identité nationale', passport: 'Passeport', residence: 'Carte de séjour', other: 'Autre pièce officielle' };
const MIME = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const MAX = 8 * 1024 * 1024;

const VPATHS = (suffix) => [`/api/label/verification${suffix}`, `/api/identity/verification${suffix}`];

export function registerKycRoutes(app, deps) {
  const { pool, authenticateToken, rateLimit, sendEmail, frontendUrl, supportEmail } = deps;
  const limiter = rateLimit({ name: 'kyc', windowMs: 60 * 60 * 1000, max: 20 });
  const PRIV = () => buckets().private;

  const getUser = async (id) => (await pool.query('SELECT id, email, name, role, "artistName", "labelVerified", "identityVerified", "emailVerified" FROM "User" WHERE id = $1', [id])).rows[0];
  const latest = async (labelId) => (await pool.query('SELECT * FROM "LabelVerification" WHERE "labelId" = $1 ORDER BY id DESC LIMIT 1', [labelId])).rows[0];
  const requireLabel = async (req, res, next) => {
    const u = await getUser(req.user?.id).catch(() => null);
    if (!u || !['LABEL', 'ARTIST', 'BEATMAKER'].includes(u.role)) return res.status(403).json({ error: 'Réservé aux comptes label, artiste et beatmaker' });
    req.label = u;
    next();
  };
  const requireAdmin = async (req, res, next) => {
    const u = await getUser(req.user?.id).catch(() => null);
    if (u?.role !== 'ADMIN') return res.status(403).json({ error: 'Accès réservé aux administrateurs' });
    const blocked = await adminPolicyError(pool, req);
    if (blocked) return res.status(blocked.status).json(blocked.body);
    req.admin = u;
    next();
  };
  const publicView = (v) => v && ({
    id: v.id, status: v.status, ownerName: v.ownerName, idType: v.idType, hasId: Boolean(v.idKey), hasSelfie: Boolean(v.selfieKey),
    reason: v.reason, submittedAt: v.submittedAt, decidedAt: v.decidedAt,
  });
  const mail = (u, subject, title, body, accent, cta) => sendEmail({
    to: u.email, subject, html: layout({ preheader: title, badge: 'Vérification', title, bodyHtml: hello(u.artistName || u.name) + body, accent, cta, to: u.email }),
  }).catch(() => {});

  app.get(VPATHS(''), authenticateToken, requireLabel, async (req, res) => {
    const v = await latest(req.label.id);
    res.json({ verified: Boolean(req.label.labelVerified || req.label.identityVerified), role: req.label.role, verification: publicView(v), idTypes: ID_TYPES });
  });

  app.post(VPATHS('/file'), authenticateToken, limiter, requireLabel,
    express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: MAX }),
    async (req, res) => {
      try {
        if (!storageConfigured()) return res.status(503).json({ error: 'Stockage indisponible pour le moment.' });
        if (req.label.labelVerified || req.label.identityVerified) return res.status(400).json({ error: 'Ton identité est déjà vérifiée.' });
        const kind = req.query.kind === 'selfie' ? 'selfie' : req.query.kind === 'id' ? 'id' : null;
        if (!kind) return res.status(400).json({ error: 'Type de photo inconnu' });
        const buf = req.body;
        const img = Buffer.isBuffer(buf) && buf.length > 1000 ? parseImageHeader(buf) : null;
        if (!img || !MIME[img.format]) return res.status(400).json({ error: 'Envoie une photo JPG, PNG ou WebP.' });
        if (img.width && img.height && Math.min(img.width, img.height) < 400) return res.status(400).json({ error: 'Photo trop petite ou floue : 400 pixels minimum de côté.' });

        let v = await latest(req.label.id);
        if (v?.status === 'PENDING') return res.status(400).json({ error: 'Ta demande est déjà en cours d’examen.' });
        if (!v || v.status !== 'DRAFT') {
          v = (await pool.query(`INSERT INTO "LabelVerification" ("labelId") VALUES ($1) RETURNING *`, [req.label.id])).rows[0];
        }
        const key = `kyc/l${req.label.id}/${kind}-${crypto.randomBytes(12).toString('hex')}.${img.format === 'jpeg' ? 'jpg' : img.format}`;
        await putStream(PRIV(), key, Readable.from(buf), { contentType: MIME[img.format], contentLength: buf.length });
        const col = kind === 'id' ? '"idKey"' : '"selfieKey"';
        const old = kind === 'id' ? v.idKey : v.selfieKey;
        await pool.query(`UPDATE "LabelVerification" SET ${col} = $1 WHERE id = $2`, [key, v.id]);
        if (old) deleteObject(PRIV(), old).catch(() => {});
        res.json({ success: true, verification: publicView(await latest(req.label.id)) });
      } catch (e) {
        console.error('Erreur vérification label (photo):', e.message);
        res.status(500).json({ error: 'Impossible d’envoyer la photo. Réessaie.' });
      }
    });

  app.post(VPATHS('/submit'), authenticateToken, limiter, requireLabel, async (req, res) => {
    try {
      if (!req.label.emailVerified) return res.status(403).json({ error: 'Confirme d’abord ton adresse e-mail.' });
      const v = await latest(req.label.id);
      if (!v || v.status !== 'DRAFT') return res.status(400).json({ error: 'Ajoute d’abord les deux photos.' });
      if (!v.idKey || !v.selfieKey) return res.status(400).json({ error: 'Il manque la pièce d’identité ou la photo de ton visage.' });
      const ownerName = String(req.body?.ownerName || '').trim().replace(/\s+/g, ' ').slice(0, 120);
      const idType = ID_TYPES[req.body?.idType] ? req.body.idType : null;
      if (ownerName.length < 4) return res.status(400).json({ error: 'Indique ton nom légal complet, exactement comme sur la pièce d’identité.' });
      if (!idType) return res.status(400).json({ error: 'Choisis le type de pièce d’identité' });
      if (req.label.role === 'LABEL' && req.body?.charter !== true) return res.status(400).json({ error: 'Tu dois accepter la charte des labels' });
      await pool.query(
        `UPDATE "LabelVerification" SET status = 'PENDING', "ownerName" = $1, "idType" = $2, "charterAccepted" = true, "submittedAt" = NOW() WHERE id = $3`,
        [ownerName, idType, v.id],
      );
      mail(req.label, 'Demande de vérification reçue', req.label.role === 'LABEL' ? 'Nous vérifions ton label' : 'Nous vérifions ton identité',
        para('Nous avons bien reçu ta pièce d’identité et ta photo. L’équipe vérifie ta demande sous 48 heures ouvrées.')
        + para('Ton visage et ton nom légal doivent être identiques à ceux de la pièce d’identité. Tes documents sont stockés dans un espace privé, vus uniquement par l’administrateur, et ne servent qu’à la vérification et à la résolution d’éventuels problèmes.'),
        'blue', { label: req.label.role === 'LABEL' ? 'Voir mon espace label' : 'Voir ma certification', url: req.label.role === 'LABEL' ? `${frontendUrl}/label-dashboard` : `${frontendUrl}/certification` });
      notifyAdmins(pool, { title: req.label.role === 'LABEL' ? 'Label à vérifier' : 'Identité à vérifier', message: `${req.label.artistName || req.label.name} a envoyé ses documents.`, link: '/admin/labels', dedupeKey: `kyc:${v.id}:${Date.now()}` });
      pushNotify(pool, req.label.id, { type: 'label', title: 'Vérification en cours', message: 'Nous examinons tes documents sous 48 h ouvrées. Tu recevras un e-mail avec la décision.', link: '/label-dashboard', dedupeKey: `kyc-sent:${v.id}` });
      // E-mail à l'équipe : adresse de contact + e-mails des comptes administrateurs.
      const adminMails = (await pool.query(`SELECT email FROM "User" WHERE role = 'ADMIN' AND "accountStatus" = 'ACTIVE'`).catch(() => ({ rows: [] }))).rows.map((r) => r.email);
      const labelName = req.label.artistName || req.label.name;
      for (const to of [...new Set([supportEmail, ...adminMails].filter(Boolean).map((e) => String(e).toLowerCase()))]) {
        sendEmail({ to, subject: `Vérification d’identité à traiter : ${labelName}`,
          html: layout({ title: 'Nouvelle demande de vérification', badge: 'Admin', bodyHtml: para(`Le compte <b>${esc(labelName)}</b> (${req.label.role}) a envoyé ses documents (responsable : ${esc(ownerName)}). Décision attendue sous 48 h ouvrées.`), cta: { label: 'Ouvrir l’administration', url: `${frontendUrl}/admin/labels` }, to }) }).catch(() => {});
      }
      res.json({ success: true, verification: publicView(await latest(req.label.id)) });
    } catch (e) {
      console.error('Erreur vérification label:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // ---------- Administration ----------
  app.get('/api/admin/label-verifications', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const status = ['PENDING', 'APPROVED', 'REJECTED'].includes(req.query.status) ? req.query.status : 'PENDING';
      const { rows } = await pool.query(
        `SELECT v.*, u.email, u.name, u.role, u."artistName" AS "labelName", u.country, u."createdAt" AS "accountCreatedAt"
           FROM "LabelVerification" v JOIN "User" u ON u.id = v."labelId"
          WHERE v.status = $1 ORDER BY v."submittedAt" DESC NULLS LAST LIMIT 100`, [status],
      );
      const storage = storageConfigured();
      const dl = (v, key, what) => presign({ method: 'GET', bucket: PRIV(), key, expires: 300,
        query: { 'response-content-disposition': `attachment; filename="${what}-${String(v.ownerName || v.labelId).replace(/[^A-Za-z0-9]+/g, '-').slice(0, 40)}-${v.id}${key.slice(key.lastIndexOf('.'))}"` } });
      res.json(rows.map((v) => ({
        id: v.id, labelId: v.labelId, role: v.role, labelName: v.labelName || v.name, email: v.email, country: v.country, accountCreatedAt: v.accountCreatedAt,
        status: v.status, ownerName: v.ownerName, idType: ID_TYPES[v.idType] || v.idType, submittedAt: v.submittedAt, decidedAt: v.decidedAt, reason: v.reason,
        idUrl: storage && v.idKey && !v.filesDeletedAt ? presign({ method: 'GET', bucket: PRIV(), key: v.idKey, expires: 300 }) : null,
        selfieUrl: storage && v.selfieKey && !v.filesDeletedAt ? presign({ method: 'GET', bucket: PRIV(), key: v.selfieKey, expires: 300 }) : null,
        idDownloadUrl: storage && v.idKey && !v.filesDeletedAt ? dl(v, v.idKey, 'piece-identite') : null,
        selfieDownloadUrl: storage && v.selfieKey && !v.filesDeletedAt ? dl(v, v.selfieKey, 'visage') : null,
        filesDeleted: Boolean(v.filesDeletedAt),
      })));
    } catch (e) {
      console.error('Erreur liste vérifications:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  app.post('/api/admin/label-verifications/:id/decide', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const approve = req.body?.approve === true;
      const reason = String(req.body?.reason || '').trim().slice(0, 600);
      if (!approve && reason.length < 5) return res.status(400).json({ error: 'Explique au label pourquoi sa demande est refusée' });
      const v = (await pool.query(`SELECT * FROM "LabelVerification" WHERE id = $1 AND status = 'PENDING'`, [id])).rows[0];
      if (!v) return res.status(404).json({ error: 'Demande introuvable ou déjà traitée' });
      await pool.query(
        `UPDATE "LabelVerification" SET status = $1, reason = $2, "decidedAt" = NOW(), "decidedBy" = $3 WHERE id = $4`,
        [approve ? 'APPROVED' : 'REJECTED', approve ? null : reason, req.admin.id, id],
      );
      if (approve) {
        await pool.query(`UPDATE "User" SET "labelVerified" = (role = 'LABEL') OR "labelVerified", "identityVerified" = true WHERE id = $1`, [v.labelId]);
        // Certification déjà payée ou en essai pendant l'examen : la durée ne commence qu'à la validation (aucun jour perdu).
        await pool.query(
          `UPDATE "BadgeSub" SET "endsAt" = "endsAt" + (NOW() - "activateAt"), "activateAt" = NOW(), "activatedMailAt" = NULL, "remindedDays" = 999, "dripStep" = 0, "updatedAt" = NOW()
            WHERE "userId" = $1 AND "activateAt" < NOW() AND "endsAt" > "activateAt"`, [v.labelId],
        ).catch((e) => console.error('Décalage certification:', e.message));
      }
      await pool.query(
        `INSERT INTO "AuditLog" ("adminId", action, "targetType", "targetId", details) VALUES ($1, $2, 'User', $3, $4)`,
        [req.admin.id, approve ? 'identity.approve' : 'identity.reject', v.labelId, JSON.stringify({ reason: reason || null })],
      ).catch(() => {});
      const label = await getUser(v.labelId);
      const isLabel = label?.role === 'LABEL';
      pushNotify(pool, v.labelId, { type: 'label', title: approve ? (isLabel ? 'Label vérifié' : 'Identité vérifiée') : 'Vérification à refaire', message: approve ? (isLabel ? 'Ton label est vérifié : tu peux inviter des artistes.' : 'Ton identité est vérifiée. Ta certification peut s’activer.') : reason, link: isLabel ? '/label-dashboard' : '/certification' });
      if (label && !isLabel) {
        if (approve) {
          mail(label, 'Ton identité est vérifiée sur DANBE MUSIC', 'Identité vérifiée',
            para('Bonne nouvelle : ton identité est <b>vérifiée</b>. Si tu as déjà un essai ou un abonnement de certification, il démarre maintenant avec sa durée complète, sans jour perdu. Ton badge bleu apparaît d’ici quelques minutes.'),
            'green', { label: 'Voir ma certification', url: `${frontendUrl}/certification` });
        } else {
          mail(label, 'Vérification de ton identité : à refaire', 'Demande non validée',
            para('Nous n’avons pas pu valider ta demande pour la raison suivante :') + box(esc(reason), 'red')
            + para('Tu peux envoyer une nouvelle demande depuis la page Certification.'),
            'red', { label: 'Refaire ma demande', url: `${frontendUrl}/certification` });
        }
      } else if (label) {
        if (approve) {
          mail(label, 'Ton label est vérifié sur DANBE MUSIC', 'Label vérifié',
            para('Bonne nouvelle : ton label est maintenant <b>vérifié</b>. Le badge apparaît sur ta page et tu peux inviter des artistes à te rejoindre.')
            + list(['Invite tes artistes depuis ton espace label', 'Chaque artiste doit accepter ton invitation', 'Respecte la charte des labels : contrat écrit, partage clair des revenus, liberté de partir']),
            'green', { label: 'Inviter mes artistes', url: `${frontendUrl}/label-dashboard` });
        } else {
          mail(label, 'Vérification de ton label : à refaire', 'Demande non validée',
            para('Nous n’avons pas pu valider ta demande pour la raison suivante :') + box(esc(reason), 'red')
            + para('Tu peux envoyer une nouvelle demande depuis ton espace label.'),
            'red', { label: 'Refaire ma demande', url: `${frontendUrl}/label-dashboard` });
        }
      }
      res.json({ success: true });
    } catch (e) {
      console.error('Erreur décision vérification:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });
}
