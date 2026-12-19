// Publication de musique : envois sécurisés, contrôles automatiques,
// validation par l'équipe, avertissements et diffusion protégée.
import { rewardReferrer } from './referral.js';
import { adminPolicyError } from './adminGuard.js';
import { parseFeaturing, parseLabel, parseDownloadAt, announceCredits, DRAFT_KEEP_SQL } from './publishing.js';
import { notify as pushNotify, notifyAdmins, notifyFollowers } from './notify.js';
import { layout } from './emails.js';
import crypto from 'crypto';
import express from 'express';
import { Readable } from 'stream';
import { featureOff, FEATURE_OFF_MSG } from './program.js';
import {
  storageConfigured, buckets, presign, publicUrl, headObject, readRange, deleteObject, putStream,
} from './s3.js';
import {
  parseAudioHeader, auditAudio, parseImageHeader, auditCover, isValidGtin, isValidIsrc, normalizeIsrc,
} from './media.js';
import { everyAligned } from './jobs.js';
import { cleanThemes } from './themes.js';
import { PrintIndex, decodePacked, MAX_TRACKS as PRINT_MAX } from './fingerprint.js';

export const RELEASES_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "Upload" (
  id             SERIAL PRIMARY KEY,
  "userId"       INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL,
  bucket         TEXT NOT NULL,
  key            TEXT NOT NULL UNIQUE,
  "originalName" TEXT,
  mime           TEXT,
  size           BIGINT,
  status         TEXT NOT NULL DEFAULT 'PENDING',
  meta           JSONB,
  checks         JSONB,
  sha256         TEXT,
  fingerprint    JSONB,
  "expiresAt"    TIMESTAMPTZ,
  "createdAt"    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "Upload" ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMPTZ;
ALTER TABLE "Upload" ADD COLUMN IF NOT EXISTS "parentId" INTEGER;
CREATE TABLE IF NOT EXISTS "AudioPrint" (
  "uploadId"  INTEGER PRIMARY KEY REFERENCES "Upload"(id) ON DELETE CASCADE,
  prints      BYTEA NOT NULL,
  n           INTEGER NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS "SongLyrics" (
  "songId"    INTEGER PRIMARY KEY REFERENCES "Song"(id) ON DELETE CASCADE,
  body        TEXT NOT NULL,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE "SongLyrics" ADD COLUMN IF NOT EXISTS synced JSONB;
ALTER TABLE "SongLyrics" ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'APPROVED';
ALTER TABLE "SongLyrics" ADD COLUMN IF NOT EXISTS reason TEXT;
ALTER TABLE "SongLyrics" ADD COLUMN IF NOT EXISTS "pendingBody" TEXT;
ALTER TABLE "SongLyrics" ADD COLUMN IF NOT EXISTS "pendingSynced" JSONB;
ALTER TABLE "SongLyrics" ADD COLUMN IF NOT EXISTS "submittedAt" TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS "SongLyrics_status_idx" ON "SongLyrics" (status) WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS "Upload_parent_idx" ON "Upload" ("parentId") WHERE "parentId" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "Upload_user_idx" ON "Upload" ("userId");
CREATE INDEX IF NOT EXISTS "Upload_sha_idx" ON "Upload" (sha256);

CREATE TABLE IF NOT EXISTS "Release" (
  id                SERIAL PRIMARY KEY,
  ref               TEXT UNIQUE,
  "artistId"        INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  mode              TEXT NOT NULL,
  kind              TEXT NOT NULL,
  title             TEXT NOT NULL,
  "primaryArtist"   TEXT,
  featuring         TEXT,
  genre             TEXT,
  language          TEXT,
  "releaseDate"     DATE,
  description       TEXT,
  explicit          BOOLEAN NOT NULL DEFAULT false,
  "coverUploadId"   INTEGER REFERENCES "Upload"(id) ON DELETE SET NULL,
  "coverUrl"        TEXT,
  upc               TEXT,
  price             INTEGER,
  "beatSource"      TEXT,
  "beatProducer"    TEXT,
  "beatLicense"     TEXT,
  "noteToTeam"      TEXT,
  proofs            JSONB NOT NULL DEFAULT '[]'::jsonb,
  declarations      JSONB,
  checks            JSONB,
  status            TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
  "reviewReasons"   JSONB,
  "rejectionReason" TEXT,
  "reviewedBy"      INTEGER,
  "reviewedAt"      TIMESTAMPTZ,
  "submittedIp"     TEXT,
  "createdAt"       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt"       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "Release_artist_idx" ON "Release" ("artistId");
CREATE INDEX IF NOT EXISTS "Release_status_idx" ON "Release" (status);
ALTER TABLE "Release" ADD COLUMN IF NOT EXISTS preorder BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "ReleaseTrack" (
  id                SERIAL PRIMARY KEY,
  "releaseId"       INTEGER NOT NULL REFERENCES "Release"(id) ON DELETE CASCADE,
  position          INTEGER NOT NULL,
  title             TEXT NOT NULL,
  featuring         TEXT,
  isrc              TEXT,
  explicit          BOOLEAN NOT NULL DEFAULT false,
  "audioUploadId"   INTEGER REFERENCES "Upload"(id) ON DELETE SET NULL,
  "previewUploadId" INTEGER REFERENCES "Upload"(id) ON DELETE SET NULL,
  duration          INTEGER,
  credits           JSONB,
  "songId"          INTEGER REFERENCES "Song"(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS "ReleaseTrack_release_idx" ON "ReleaseTrack" ("releaseId");
CREATE INDEX IF NOT EXISTS "ReleaseTrack_song_idx" ON "ReleaseTrack" ("songId");

CREATE TABLE IF NOT EXISTS "Strike" (
  id          SERIAL PRIMARY KEY,
  "userId"    INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "releaseId" INTEGER REFERENCES "Release"(id) ON DELETE SET NULL,
  reason      TEXT NOT NULL,
  "createdBy" INTEGER,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "expiresAt" TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '90 days')
);
CREATE INDEX IF NOT EXISTS "Strike_user_idx" ON "Strike" ("userId");

ALTER TABLE "Song" ADD COLUMN IF NOT EXISTS "releaseId" INTEGER;
ALTER TABLE "Song" ADD COLUMN IF NOT EXISTS "isForSale" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Song" ADD COLUMN IF NOT EXISTS price INTEGER;
ALTER TABLE "Release" ADD COLUMN IF NOT EXISTS "ownerHidden" BOOLEAN NOT NULL DEFAULT false;
-- Durée de l'extrait gratuit d'une sortie à vendre : 0 = aucune écoute avant achat, NULL = anciennes sorties (environ 45 s).
ALTER TABLE "Release" ADD COLUMN IF NOT EXISTS "previewSeconds" INTEGER;
ALTER TABLE "Song" ADD COLUMN IF NOT EXISTS explicit BOOLEAN NOT NULL DEFAULT false;
`;

// Limites par type de fichier.
const UPLOAD_RULES = {
  audio: { max: 250 * 1024 * 1024, ext: ['mp3', 'wav', 'flac'], bucket: 'private' },
  preview: { max: 15 * 1024 * 1024, ext: ['wav', 'mp3'], bucket: 'private' },
  cover: { max: 10 * 1024 * 1024, ext: ['jpg', 'jpeg', 'png'], bucket: 'public' },
  covthumb: { max: 1024 * 1024, ext: ['jpg'], bucket: 'public' }, // version légère (affichage), l'original reste intact
  proof: { max: 10 * 1024 * 1024, ext: ['jpg', 'jpeg', 'png', 'webp', 'pdf'], bucket: 'private' },
  beat: { max: 250 * 1024 * 1024, ext: ['mp3', 'wav', 'flac'], bucket: 'private' },
  beatpreview: { max: 30 * 1024 * 1024, ext: ['mp3', 'wav'], bucket: 'private' },
  stems: { max: 600 * 1024 * 1024, ext: ['zip'], bucket: 'private' },
};

const MIME_BY_EXT = {
  mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  png: 'image/png', webp: 'image/webp', pdf: 'application/pdf', zip: 'application/zip',
};

const MAX_ACTIVE_STRIKES = 3;
const KIND_TRACKS = { SINGLE: [1, 3], EP: [2, 7], MIXTAPE: [3, 40], ALBUM: [6, 30] };
const BEAT_SOURCES = ['own', 'exclusive', 'lease', 'free'];
const REQUIRED_DECLARATIONS = {
  FREE: ['rights', 'samples', 'terms', 'accuracy'],
  SALE: ['rights', 'samples', 'terms', 'accuracy', 'commission', 'beat'],
};

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const toInt = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

// Similarité entre deux empreintes (enveloppes d'énergie normalisées).
const correlation = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b)) return 0;
  const n = Math.min(a.length, b.length);
  if (n < 16) return 0;
  let ma = 0; let mb = 0;
  for (let i = 0; i < n; i += 1) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let num = 0; let da = 0; let db = 0;
  for (let i = 0; i < n; i += 1) {
    const x = a[i] - ma; const y = b[i] - mb;
    num += x * y; da += x * x; db += y * y;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
};

const sanitizeFingerprint = (fp) => (Array.isArray(fp)
  ? fp.slice(0, 256).map((v) => Math.round(Math.max(0, Math.min(1000, Number(v) || 0))))
  : null);

export function registerReleaseRoutes(app, deps) {
  const {
    pool, authenticateToken, rateLimit, sendEmail, escapeHtml, supportEmail, frontendUrl, publicApiUrl,
  } = deps;

  const uploadLimiter = rateLimit({ name: 'upload-sign', windowMs: 60 * 60 * 1000, max: 80 });
  const submitLimiter = rateLimit({ name: 'release-submit', windowMs: 60 * 60 * 1000, max: 10 });
  const streamLimiter = rateLimit({ name: 'stream', windowMs: 60 * 1000, max: 120 });

  const getUser = async (id) => (await pool.query(
    'SELECT id, email, name, role, "artistName", "emailVerified" FROM "User" WHERE id = $1', [id],
  )).rows[0];

  const requireCreator = async (req, res, next) => {
    try {
      const u = await getUser(req.user?.id);
      if (!u) return res.status(401).json({ error: 'Compte introuvable' });
      const beatKind = ['beat', 'beatpreview', 'stems'].includes(req.body?.kind);
      if (!(beatKind ? ['BEATMAKER'] : ['ARTIST', 'LABEL']).includes(u.role) && !(u.role === 'BEATMAKER' && ['cover', 'covthumb'].includes(req.body?.kind))) {
        return res.status(403).json({ error: beatKind ? 'Réservé aux comptes Beatmaker.' : 'La publication est réservée aux comptes Artiste ou Label.' });
      }
      if (!u.emailVerified) {
        return res.status(403).json({ error: 'Confirme ton adresse e-mail avant de publier.' });
      }
      if (await featureOff(pool, u.id, 'PUBLISH')) return res.status(403).json({ error: FEATURE_OFF_MSG });
      req.creator = u;
      next();
    } catch (e) {
      console.error('Erreur vérification créateur:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  };

  const requireAdmin = async (req, res, next) => {
    try {
      const u = await getUser(req.user?.id);
      if (u?.role !== 'ADMIN') return res.status(403).json({ error: 'Accès réservé aux administrateurs' });
      const blocked = await adminPolicyError(pool, req);
      if (blocked) return res.status(blocked.status).json(blocked.body);
      req.admin = u;
      next();
    } catch (e) {
      res.status(500).json({ error: 'Erreur serveur' });
    }
  };

  const requireStorage = (req, res, next) => {
    if (!storageConfigured()) return res.status(503).json({ error: 'Le stockage des fichiers est momentanément indisponible.' });
    next();
  };

  const activeStrikes = async (userId) => Number((await pool.query(
    'SELECT COUNT(*)::int AS n FROM "Strike" WHERE "userId" = $1 AND "expiresAt" > NOW()', [userId],
  )).rows[0].n);

  const notify = (userId, title, message, link = '/my-songs') => pushNotify(pool, userId, { type: 'release', title, message, link });

  const emailLayout = (title, body, accent = 'gold') => layout({ title, bodyHtml: body, badge: 'Mes sorties', accent, cta: { label: 'Ouvrir mon espace', url: `${frontendUrl}/artist-dashboard` } });

  // ------------------------------------------------------------
  // 1. Demande d'envoi : le serveur choisit l'emplacement du fichier.
  // ------------------------------------------------------------
  app.post('/api/uploads/sign', authenticateToken, uploadLimiter, requireStorage, requireCreator, async (req, res) => {
    try {
      const kind = str(req.body?.kind, 20);
      const rule = UPLOAD_RULES[kind];
      if (!rule) return res.status(400).json({ error: 'Type de fichier inconnu' });
      const fileName = str(req.body?.fileName, 200) || 'fichier';
      const ext = (fileName.split('.').pop() || '').toLowerCase();
      if (!rule.ext.includes(ext)) {
        return res.status(400).json({ error: `Format refusé. Formats acceptés : ${rule.ext.join(', ').toUpperCase()}.` });
      }
      const size = Number(req.body?.size);
      if (!Number.isFinite(size) || size <= 0) return res.status(400).json({ error: 'Taille de fichier invalide' });
      if (size > rule.max) return res.status(400).json({ error: `Fichier trop lourd (${Math.round(rule.max / 1024 / 1024)} Mo maximum).` });

      const pending = await pool.query(
        `SELECT COUNT(*)::int AS n FROM "Upload" WHERE "userId" = $1 AND status IN ('PENDING','READY') AND "createdAt" > NOW() - INTERVAL '24 hours'`,
        [req.creator.id],
      );
      if (pending.rows[0].n >= 120) return res.status(429).json({ error: 'Trop de fichiers en attente. Termine ou supprime tes envois en cours.' });

      let parentId = null;
      if (kind === 'covthumb') {
        parentId = toInt(req.body?.parentId);
        const par = parentId ? (await pool.query(`SELECT 1 FROM "Upload" WHERE id = $1 AND "userId" = $2 AND kind = 'cover' AND status IN ('PENDING','READY','ATTACHED')`, [parentId, req.creator.id])).rows[0] : null;
        if (!par) return res.status(400).json({ error: 'Pochette introuvable.' });
      }
      const bucket = buckets()[rule.bucket];
      const key = `u${req.creator.id}/${kind}/${new Date().toISOString().slice(0, 7)}/${crypto.randomBytes(16).toString('hex')}.${ext}`;
      const mime = MIME_BY_EXT[ext];
      const { rows } = await pool.query(
        `INSERT INTO "Upload" ("userId", kind, bucket, key, "originalName", mime, size, "parentId") VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [req.creator.id, kind, bucket, key, fileName, mime, size, parentId],
      );
      res.json({
        uploadId: rows[0].id,
        putUrl: presign({ method: 'PUT', bucket, key, expires: 3600 }),
        proxyUrl: `/api/uploads/${rows[0].id}/data`,
        contentType: mime,
      });
    } catch (e) {
      console.error('Erreur préparation envoi:', e.message);
      res.status(500).json({ error: "Impossible de préparer l'envoi" });
    }
  });

  // Envoi de secours via le serveur (si l'envoi direct est bloqué par le navigateur).
  app.put('/api/uploads/:id/data', authenticateToken, requireStorage, async (req, res) => {
    try {
      const id = toInt(req.params.id);
      const { rows } = await pool.query('SELECT * FROM "Upload" WHERE id = $1 AND "userId" = $2', [id, req.user.id]);
      const up = rows[0];
      if (!up || up.status !== 'PENDING') return res.status(404).json({ error: 'Envoi introuvable' });
      const len = Number(req.headers['content-length']);
      const rule = UPLOAD_RULES[up.kind];
      if (!Number.isFinite(len) || len <= 0 || len > rule.max) return res.status(413).json({ error: 'Fichier trop lourd' });
      await putStream(up.bucket, up.key, req, { contentType: up.mime, contentLength: len });
      res.json({ success: true });
    } catch (e) {
      console.error('Erreur envoi via serveur:', e.message);
      if (!res.headersSent) res.status(502).json({ error: "L'envoi a échoué" });
    }
  });

  // ------------------------------------------------------------
  // Empreintes fines des titres (voir fingerprint.js) : chargées en mémoire au premier besoin.
  // Elles ne servent qu'à repérer un passage déjà présent sur DANBE MUSIC ; aucun refus automatique.
  // ------------------------------------------------------------
  const printIndex = new PrintIndex();
  let printsLoading = null;
  const loadPrints = () => {
    if (!printsLoading) {
      printsLoading = pool.query(
        `SELECT p."uploadId", p.prints FROM "AudioPrint" p JOIN "Upload" u ON u.id = p."uploadId"
          WHERE u.status IN ('READY','ATTACHED') ORDER BY p."uploadId" LIMIT $1`, [PRINT_MAX],
      ).then(({ rows }) => {
        rows.forEach((r) => {
          const d = decodePacked(Buffer.from(r.prints).toString('base64'));
          if (d) printIndex.add(r.uploadId, d);
        });
      }).catch((e) => { printsLoading = null; console.error('Chargement des empreintes:', e.message); });
    }
    return printsLoading;
  };
  const findPassages = async (printData, upload) => {
    await loadPrints();
    const found = printIndex.match(printData, { excludeId: upload.id });
    if (!found.length) return [];
    const ids = found.map((f) => f.uploadId);
    const { rows } = await pool.query(
      `SELECT rt."audioUploadId" AS "uploadId", rt."songId", rt.title, r.status, r."artistId"
         FROM "ReleaseTrack" rt JOIN "Release" r ON r.id = rt."releaseId"
        WHERE rt."audioUploadId" = ANY($1::int[]) AND r.status IN ('PUBLISHED','PREORDER','PENDING_REVIEW')`, [ids],
    );
    const info = new Map(rows.map((r) => [r.uploadId, r]));
    return found.filter((f) => info.has(f.uploadId)).map((f) => {
      const r = info.get(f.uploadId);
      return {
        uploadId: f.uploadId, songId: r.songId, title: r.title, sameOwner: r.artistId === upload.userId, published: r.status === 'PUBLISHED',
        aligned: f.aligned, dense: f.dense, atNew: f.atNew, atOld: f.atOld, span: f.span,
      };
    });
  };
  const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

  // ------------------------------------------------------------
  // 2. Fin d'envoi : vérification réelle du fichier côté serveur.
  // ------------------------------------------------------------
  app.post('/api/uploads/:id/complete', authenticateToken, requireStorage, async (req, res) => {
    try {
      const id = toInt(req.params.id);
      const { rows } = await pool.query('SELECT * FROM "Upload" WHERE id = $1 AND "userId" = $2', [id, req.user.id]);
      const up = rows[0];
      if (!up || !['PENDING', 'READY'].includes(up.status)) return res.status(404).json({ error: 'Envoi introuvable' });

      const head = await headObject(up.bucket, up.key);
      if (!head) return res.status(400).json({ error: "Le fichier n'a pas été reçu. Réessaie l'envoi." });
      const rule = UPLOAD_RULES[up.kind];
      const errors = [];
      const warnings = [];
      let meta = null;

      if (head.size > rule.max) errors.push('Fichier trop lourd.');
      const header = await readRange(up.bucket, up.key, 65536);

      if (up.kind === 'stems') {
        if (header.slice(0, 2).toString('latin1') !== 'PK') errors.push('Les stems doivent être un fichier ZIP valide.');
      } else if (up.kind === 'audio' || up.kind === 'preview' || up.kind === 'beat' || up.kind === 'beatpreview') {
        meta = parseAudioHeader(header, head.size);
        if (up.kind === 'beat' || up.kind === 'beatpreview') {
          if (!meta) errors.push('Ce fichier n’est pas un audio valide.');
        } else
        if (up.kind === 'audio') {
          const a = auditAudio(meta, head.size);
          errors.push(...a.errors); warnings.push(...a.warnings);
          // Contrôles fins réalisés par le navigateur (silence, saturation, volume) : à titre indicatif.
          const c = req.body?.clientChecks || {};
          if (Number(c.silenceStart) > 5) warnings.push(`Silence de ${Math.round(c.silenceStart)} s au début.`);
          if (Number(c.silenceEnd) > 10) warnings.push(`Silence de ${Math.round(c.silenceEnd)} s à la fin.`);
          if (Number(c.clippingRatio) > 0.001) warnings.push('Saturation détectée (le son « grésille » par endroits).');
          if (Number.isFinite(Number(c.loudness)) && Number(c.loudness) < -30) warnings.push('Volume très faible.');
          if (c.silent === true) errors.push('Le fichier ne contient que du silence.');
        } else if (!meta) {
          errors.push("L'extrait n'est pas un fichier audio valide.");
        } else if (meta.duration && (meta.duration < 8 || meta.duration > 65)) {
          errors.push("L'extrait doit durer entre 10 et 60 secondes.");
        }
      } else if (up.kind === 'cover') {
        meta = parseImageHeader(header);
        const c = auditCover(meta, head.size);
        errors.push(...c.errors); warnings.push(...c.warnings);
        if (req.body?.clientChecks?.blurry === true) warnings.push('La pochette semble floue ou pixelisée.');
      } else if (up.kind === 'covthumb') {
        meta = parseImageHeader(header);
        if (!meta || meta.format !== 'jpeg') errors.push('Version légère invalide.');
      } else if (up.kind === 'proof') {
        meta = parseImageHeader(header);
        if (!meta || !['jpeg', 'png', 'webp', 'pdf'].includes(meta.format)) errors.push('Justificatif invalide : image ou PDF uniquement.');
      }

      // Détection de doublons (même fichier ou même enregistrement déjà au catalogue).
      const duplicates = [];
      const sha256 = /^[a-f0-9]{64}$/.test(req.body?.sha256 || '') ? req.body.sha256 : null;
      const fingerprint = up.kind === 'audio' ? sanitizeFingerprint(req.body?.fingerprint) : null;
      if (up.kind === 'audio') {
        if (sha256) {
          const same = await pool.query(
            `SELECT u."userId", rt."songId", s.title FROM "Upload" u
               JOIN "ReleaseTrack" rt ON rt."audioUploadId" = u.id
               LEFT JOIN "Song" s ON s.id = rt."songId"
             WHERE u.sha256 = $1 AND u.id <> $2 AND u.status = 'ATTACHED' LIMIT 3`, [sha256, up.id],
          );
          same.rows.forEach((r) => duplicates.push({ songId: r.songId, title: r.title, sameOwner: r.userId === up.userId, exact: true }));
        }
        if (fingerprint && meta?.duration) {
          const cands = await pool.query(
            `SELECT u."userId", u.fingerprint, rt."songId", s.title, rt.duration FROM "Upload" u
               JOIN "ReleaseTrack" rt ON rt."audioUploadId" = u.id
               LEFT JOIN "Song" s ON s.id = rt."songId"
             WHERE u.status = 'ATTACHED' AND u.fingerprint IS NOT NULL AND u.id <> $1
               AND rt.duration BETWEEN $2 AND $3 LIMIT 500`,
            [up.id, Math.floor(meta.duration) - 3, Math.ceil(meta.duration) + 3],
          );
          cands.rows.forEach((r) => {
            if (duplicates.some((d) => d.songId === r.songId)) return;
            if (correlation(fingerprint, r.fingerprint) > 0.96) {
              duplicates.push({ songId: r.songId, title: r.title, sameOwner: r.userId === up.userId, exact: false });
            }
          });
        }
        // Passage commun avec un autre titre du site (même un petit extrait, même mélangé à autre chose).
        const printData = decodePacked(req.body?.landmarks);
        if (printData && !errors.length) {
          try {
            const passages = await findPassages(printData, up);
            passages.forEach((p) => {
              const known = duplicates.find((d) => (p.songId && d.songId === p.songId));
              const detail = { uploadId: p.uploadId, aligned: p.aligned, dense: p.dense, atNew: p.atNew, atOld: p.atOld, span: p.span };
              if (known) Object.assign(known, detail);
              else duplicates.push({ songId: p.songId, title: p.title, sameOwner: p.sameOwner, exact: false, fingerprint: true, published: p.published, ...detail });
            });
          } catch (e) { console.error('Recherche de passages communs:', e.message); }
        }
        duplicates.forEach((d) => {
          if (d.fingerprint) {
            if (d.sameOwner) return; // titre du même compte : l'équipe le voit, l'artiste n'a rien à faire
            const where = `à ${clock(d.atNew)} dans ton son`;
            warnings.push(d.published && d.title
              ? `Un passage de ${Math.max(1, Math.round(d.span))} s (${where}) est identique à « ${d.title} », déjà publié sur DANBE MUSIC. Tu peux continuer : l’équipe vérifiera.`
              : `Un passage (${where}) est identique à un autre titre du site. Tu peux continuer : l’équipe vérifiera.`);
            return;
          }
          if (d.sameOwner) warnings.push(`Ce son ressemble à un de tes titres déjà publiés${d.title ? ` (« ${d.title} »)` : ''}.`);
          else warnings.push('Ce son correspond à un titre déjà publié par un autre compte : il sera vérifié par l’équipe.');
        });
      }

      // La version légère d'une pochette suit sa pochette : pas de nettoyage « inutilisé » (voir plus bas).
      const status = errors.length ? 'REJECTED' : up.kind === 'covthumb' ? 'ATTACHED' : 'READY';
      await pool.query(
        `UPDATE "Upload" SET status = $1, size = $2, meta = $3, checks = $4, sha256 = $5, fingerprint = $6 WHERE id = $7`,
        [status, head.size, meta ? JSON.stringify(meta) : null, JSON.stringify({ errors, warnings, duplicates }),
          sha256, fingerprint ? JSON.stringify(fingerprint) : null, up.id],
      );
      if (errors.length) deleteObject(up.bucket, up.key).catch(() => {});
      else if (up.kind === 'audio') {
        const mine = decodePacked(req.body?.landmarks);
        if (mine) {
          pool.query(
            `INSERT INTO "AudioPrint" ("uploadId", prints, n) VALUES ($1,$2,$3) ON CONFLICT ("uploadId") DO UPDATE SET prints = EXCLUDED.prints, n = EXCLUDED.n`,
            [up.id, mine.raw, mine.hashes.length],
          ).then(() => { if (printsLoading) printIndex.add(up.id, mine); }).catch((e) => console.error('Enregistrement empreinte:', e.message));
        }
      }
      res.json({
        uploadId: up.id, ok: !errors.length, meta, errors, warnings, duplicates: duplicates.length,
        url: up.kind === 'cover' && !errors.length ? `${publicApiUrl}/api/media/${up.id}` : undefined,
      });
    } catch (e) {
      console.error('Erreur vérification fichier:', e.message);
      res.status(500).json({ error: 'Vérification impossible pour le moment. Réessaie.' });
    }
  });

  // Pochettes (bucket public) : redirection vers l'adresse publique.
  const coverRedirects = new Map();
  // Télécharge une image du stockage et la renvoie. Le type est reconnu avec les premiers octets (le stockage ne renvoie pas toujours un bon Content-Type).
  const relayImage = async (res, url) => {
    const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return res.status(502).end();
    if (Number(r.headers.get('content-length') || 0) > 8_000_000) return res.status(502).end();
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 8_000_000) return res.status(502).end();
    const type = buf[0] === 0xff && buf[1] === 0xd8 ? 'image/jpeg'
      : buf.slice(0, 4).toString('hex') === '89504e47' ? 'image/png'
        : buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP' ? 'image/webp' : null;
    if (!type) return res.status(502).end();
    res.set({ 'Content-Type': type, 'Cache-Control': 'public, max-age=86400' });
    return res.end(buf);
  };

  // Photo ou pochette du stockage public DANBE MUSIC, relayée avec les droits CORS pour dessiner l'image de partage.
  // Seules les adresses de notre propre stockage sont acceptées (aucun autre site).
  const imgProxyLimiter = rateLimit({ name: 'img-proxy', windowMs: 60 * 60 * 1000, max: 120 });
  app.get('/api/img-proxy', imgProxyLimiter, async (req, res) => {
    try {
      const u = String(req.query.u || '');
      const base = publicUrl('');
      if (!base || u.length > 600 || !u.startsWith(base) || u.includes('..')) return res.status(400).end();
      return await relayImage(res, u);
    } catch {
      res.status(500).end();
    }
  });

  // Pochette servie par l'API (avec les droits CORS) pour dessiner l'image de partage dans le navigateur.
  const coverDataLimiter = rateLimit({ name: 'cover-data', windowMs: 60 * 60 * 1000, max: 120 });
  app.get('/api/media/:id/data', coverDataLimiter, async (req, res) => {
    const id = toInt(req.params.id);
    if (!id) return res.status(404).end();
    try {
      const { rows } = await pool.query(
        `SELECT u.key, u.kind, u.status,
                (SELECT t.key FROM "Upload" t WHERE t."parentId" = u.id AND t.kind = 'covthumb' AND t.status = 'ATTACHED' ORDER BY t.id DESC LIMIT 1) AS "thumbKey"
           FROM "Upload" u WHERE u.id = $1`, [id],
      );
      const up = rows[0];
      if (!up || up.kind !== 'cover' || up.status === 'DELETED') return res.status(404).end();
      return await relayImage(res, publicUrl(up.thumbKey || up.key));
    } catch {
      res.status(500).end();
    }
  });

  app.get('/api/media/:id', async (req, res) => {
    const id = toInt(req.params.id);
    if (!id) return res.status(404).end();
    try {
      res.set('Cache-Control', 'public, max-age=86400');
      // Mémoire : une page d'accueil affiche des dizaines de pochettes, inutile d'interroger la base pour chacune.
      const known = coverRedirects.get(id);
      if (known && known.exp > Date.now()) return res.redirect(302, req.query.full === '1' ? known.full : known.url);
      const { rows } = await pool.query(
        `SELECT u.bucket, u.key, u.kind, u.status,
                (SELECT t.key FROM "Upload" t WHERE t."parentId" = u.id AND t.kind = 'covthumb' AND t.status = 'ATTACHED' ORDER BY t.id DESC LIMIT 1) AS "thumbKey"
           FROM "Upload" u WHERE u.id = $1`, [id],
      );
      const up = rows[0];
      if (!up || up.kind !== 'cover' || up.status === 'DELETED') return res.status(404).end();
      const url = publicUrl(up.thumbKey || up.key);
      const full = publicUrl(up.key);
      if (coverRedirects.size >= 2000) coverRedirects.delete(coverRedirects.keys().next().value);
      coverRedirects.set(id, { url, full, exp: Date.now() + (up.thumbKey ? 3_600_000 : 60_000) });
      res.redirect(302, req.query.full === '1' ? full : url);
    } catch {
      res.status(500).end();
    }
  });

  // ------------------------------------------------------------
  // 3. Soumission d'une sortie (single, EP, album ; gratuit ou à vendre).
  // ------------------------------------------------------------
  app.post('/api/releases', authenticateToken, submitLimiter, requireStorage, requireCreator, async (req, res) => {
    const b = req.body || {};
    const userId = req.creator.id;
    try {
      const strikes = await activeStrikes(userId);
      if (strikes >= MAX_ACTIVE_STRIKES) {
        return res.status(403).json({ error: `Ton compte a ${strikes} avertissements actifs : la publication est suspendue. Contacte le service client.` });
      }

      const mode = b.mode === 'SALE' ? 'SALE' : b.mode === 'FREE' ? 'FREE' : null;
      const kind = ['SINGLE', 'EP', 'MIXTAPE', 'ALBUM'].includes(b.kind) ? b.kind : null;
      if (!mode || !kind) return res.status(400).json({ error: 'Choisis le type de sortie (gratuit ou à vendre ; single, EP, mixtape ou album).' });
      const title = str(b.title, 120);
      if (title.length < 1) return res.status(400).json({ error: 'Le titre est obligatoire.' });
      const primaryArtist = str(b.primaryArtist, 100) || req.creator.artistName || req.creator.name;
      const genre = str(b.genre, 50);
      if (!genre) return res.status(400).json({ error: 'Choisis un genre.' });
      const language = str(b.language, 40);
      const description = str(b.description, 2000);
      const feat = await parseFeaturing(pool, b.featuring, userId);
      if (feat.error) return res.status(400).json({ error: feat.error });
      const featuring = feat.text;
      const lab = await parseLabel(pool, b.labelId, b.labelAccess);
      if (lab.error) return res.status(400).json({ error: lab.error });
      const dl = parseDownloadAt(mode === 'SALE' ? b.downloadAt : null);
      if (dl.error) return res.status(400).json({ error: dl.error });
      const explicit = b.explicit === true;
      let releaseDate = null;
      if (b.releaseDate) {
        const d = new Date(b.releaseDate);
        if (Number.isNaN(d.getTime())) return res.status(400).json({ error: 'Date de sortie invalide.' });
        releaseDate = d.toISOString().slice(0, 10);
      }
      // Précommande : projet payant avec une date de sortie dans le futur (60 jours maximum).
      let preorder = false;
      if (b.preorder === true) {
        if (mode !== 'SALE') return res.status(400).json({ error: 'La précommande est réservée aux projets payants.' });
        const todayStr = new Date().toISOString().slice(0, 10);
        const days = releaseDate ? (new Date(`${releaseDate}T00:00:00Z`) - new Date(`${todayStr}T00:00:00Z`)) / 86400000 : 0;
        if (!(days > 0 && days <= 60)) return res.status(400).json({ error: 'Pour une précommande, choisis une date de sortie dans le futur (60 jours maximum).' });
        preorder = true;
      }
      const upc = str(b.upc, 13).replace(/\s/g, '');
      if (upc && !isValidGtin(upc)) return res.status(400).json({ error: 'Code UPC/EAN invalide (vérifie les chiffres).' });

      // Déclarations obligatoires.
      const decl = b.declarations || {};
      const missing = REQUIRED_DECLARATIONS[mode].filter((k) => decl[k] !== true);
      if (missing.length) return res.status(400).json({ error: 'Coche toutes les déclarations obligatoires avant de publier.' });

      // Champs propres à la vente.
      // Extrait gratuit avant achat : 0 (aucune écoute), 10, 20, 30, 45 ou 60 secondes. Absent = 45 s (anciennes versions du site).
      const previewSeconds = mode === 'SALE' ? (b.previewSeconds === undefined ? 45 : Number(b.previewSeconds)) : null;
      if (mode === 'SALE' && ![0, 10, 20, 30, 45, 60].includes(previewSeconds)) return res.status(400).json({ error: "Durée de l'extrait invalide." });
      let price = null; let beatSource = null; let beatProducer = ''; let beatLicense = '';
      if (mode === 'SALE') {
        price = Number(b.price);
        if (!Number.isInteger(price) || price < 10 || price > 100000) return res.status(400).json({ error: 'Prix invalide (nombre entier entre 10 et 100 000 MRU).' });
        beatSource = BEAT_SOURCES.includes(b.beatSource) ? b.beatSource : null;
        if (!beatSource) return res.status(400).json({ error: "Indique l'origine de la production (beat)." });
        beatProducer = str(b.beatProducer, 120);
        beatLicense = str(b.beatLicense, 500);
        if (beatSource !== 'own' && !beatProducer) return res.status(400).json({ error: 'Indique le nom du beatmaker ou producteur.' });
      }

      // Pistes.
      const tracksIn = Array.isArray(b.tracks) ? b.tracks : [];
      const [minT, maxT] = KIND_TRACKS[kind];
      if (tracksIn.length < minT || tracksIn.length > maxT) {
        return res.status(400).json({ error: `Un ${kind === 'SINGLE' ? 'single' : kind === 'EP' ? 'EP' : 'album'} contient entre ${minT} et ${maxT} titres.` });
      }

      // Vérifie que chaque fichier appartient à l'artiste et a passé les contrôles.
      const ids = new Set();
      const uploadIds = [toInt(b.coverUploadId), ...tracksIn.flatMap((t) => [toInt(t.audioUploadId), toInt(t.previewUploadId)]),
        ...(Array.isArray(b.proofUploadIds) ? b.proofUploadIds.slice(0, 8).map(toInt) : [])].filter(Boolean);
      uploadIds.forEach((i) => ids.add(i));
      const ups = ids.size ? (await pool.query('SELECT * FROM "Upload" WHERE id = ANY($1::int[]) AND "userId" = $2', [[...ids], userId])).rows : [];
      const byId = new Map(ups.map((u) => [u.id, u]));
      const usable = (id, kindWanted) => {
        const u = byId.get(id);
        return u && u.kind === kindWanted && u.status === 'READY' ? u : null;
      };

      const cover = usable(toInt(b.coverUploadId), 'cover');
      if (!cover) return res.status(400).json({ error: 'Ajoute une pochette conforme.' });

      const reviewReasons = [];
      if (mode === 'SALE') reviewReasons.push('Projet à vendre : vérification complète obligatoire.');
      if (cover.checks?.warnings?.length) reviewReasons.push(...cover.checks.warnings.map((w) => (/^Pochette/i.test(w) ? w : `Pochette : ${w}`)));

      const tracks = [];
      const seenAudio = new Set();
      for (let i = 0; i < tracksIn.length; i += 1) {
        const t = tracksIn[i] || {};
        const audio = usable(toInt(t.audioUploadId), 'audio');
        if (!audio || seenAudio.has(audio.id)) return res.status(400).json({ error: `Titre ${i + 1} : fichier audio manquant ou non conforme.` });
        seenAudio.add(audio.id);
        const tTitle = str(t.title, 120);
        if (!tTitle) return res.status(400).json({ error: `Titre ${i + 1} : indique le nom du morceau.` });
        const isrc = t.isrc ? normalizeIsrc(t.isrc) : '';
        if (isrc && !isValidIsrc(isrc)) return res.status(400).json({ error: `Titre ${i + 1} : code ISRC invalide (format CC-XXX-AA-NNNNN).` });
        let preview = null;
        if (mode === 'SALE' && previewSeconds > 0) {
          preview = usable(toInt(t.previewUploadId), 'preview');
          if (!preview) return res.status(400).json({ error: `Titre ${i + 1} : l'extrait d'écoute n'a pas été préparé.` });
        }
        const credits = {
          composer: str(t.credits?.composer, 400), lyricist: str(t.credits?.lyricist, 400),
          producer: str(t.credits?.producer, 400), performers: str(t.credits?.performers, 300),
        };
        if (!credits.composer || !credits.producer) return res.status(400).json({ error: `Titre ${i + 1} : indique au moins le compositeur et le producteur.` });
        const dup = audio.checks?.duplicates || [];
        if (dup.some((d) => !d.sameOwner)) reviewReasons.push(`Titre ${i + 1} : correspond à un titre d'un autre compte.`);
        if (audio.checks?.warnings?.length) reviewReasons.push(`Titre ${i + 1} : point(s) à contrôler (${audio.checks.warnings.join(' ; ')}).`);
        const tFeat = await parseFeaturing(pool, t.featuring, userId);
        if (tFeat.error) return res.status(400).json({ error: `Titre ${i + 1} : ${tFeat.error}` });
        tracks.push({
          position: i + 1, title: tTitle, featuring: tFeat.text, featuringIds: tFeat.ids, isrc, explicit: t.explicit === true || explicit,
          audio, preview, credits, duration: Math.round(Number(audio.meta?.duration) || 0),
        });
      }

      const proofs = (Array.isArray(b.proofUploadIds) ? b.proofUploadIds.slice(0, 8) : [])
        .map((i) => usable(toInt(i), 'proof')).filter(Boolean);
      if (mode === 'SALE' && beatSource !== 'own' && proofs.length === 0) {
        return res.status(400).json({ error: 'Ajoute une preuve de licence du beat (contrat, reçu ou capture).' });
      }
      // Un label qui publie au nom d'un artiste non rattaché à lui doit prouver son droit de distribuer.
      if (req.creator.role === 'LABEL') {
        const norm = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        const target = norm(primaryArtist);
        const known = (await pool.query(
          `SELECT COALESCE(u."artistName", u.name) AS n, u.name AS n2 FROM "LabelArtist" la JOIN "User" u ON u.id = la."artistId"
            WHERE la."labelId" = $1 AND la.status = 'ACCEPTED'`, [req.creator.id])).rows;
        const own = [req.creator.artistName, req.creator.name, ...known.flatMap((k) => [k.n, k.n2])].map(norm).filter(Boolean);
        if (target && !own.includes(target)) {
          if (proofs.length === 0) {
            return res.status(400).json({ error: `L’artiste « ${primaryArtist} » n’est pas rattaché à ton label. Ajoute un justificatif de ton droit de le distribuer (contrat signé, accord écrit ou message de l’artiste), ou invite-le depuis ton espace label.` });
          }
          reviewReasons.push(`Label : l’artiste « ${primaryArtist} » n’est pas rattaché au label sur DANBE MUSIC : justificatif à vérifier.`);
        }
      }
      const noteToTeam = str(b.noteToTeam, 3000);

      // Publication directe réservée aux comptes de confiance : au moins 3 sorties validées,
      // compte de plus de 14 jours, aucun avertissement reçu. Sinon, vérification par l'équipe.
      if (req.creator.role !== 'ADMIN') {
        const trust = (await pool.query(
          `SELECT (SELECT COUNT(*)::int FROM "Release" WHERE "artistId" = $1 AND status = 'PUBLISHED') AS published,
                  (SELECT COUNT(*)::int FROM "Strike" WHERE "userId" = $1) AS strikes,
                  (SELECT "createdAt" < NOW() - INTERVAL '14 days' FROM "User" WHERE id = $1) AS old`, [req.creator.id],
        )).rows[0];
        if (trust.published < 3 || trust.strikes > 0 || !trust.old) reviewReasons.push('Compte récent ou en période d’essai : vérification par l’équipe.');
      }
      const publishNow = mode === 'FREE' && reviewReasons.length === 0;
      const status = publishNow ? 'PUBLISHED' : 'PENDING_REVIEW';
      const songStatus = publishNow ? 'ACCEPTED' : 'PENDING';
      const coverUrl = `${publicApiUrl}/api/media/${cover.id}`;

      const client = await pool.connect();
      let release;
      try {
        await client.query('BEGIN');
        // Verrouille les fichiers pour empêcher une double utilisation.
        const lock = await client.query(
          `UPDATE "Upload" SET status = 'ATTACHED' WHERE id = ANY($1::int[]) AND status = 'READY' AND "userId" = $2 RETURNING id`,
          [[cover.id, ...tracks.flatMap((t) => [t.audio.id, t.preview?.id].filter(Boolean)), ...proofs.map((p) => p.id)], userId],
        );
        const expected = 1 + tracks.reduce((n, t) => n + (t.preview ? 2 : 1), 0) + proofs.length;
        if (lock.rowCount !== expected) throw Object.assign(new Error('conflict'), { http: 409 });

        const r = await client.query(
          `INSERT INTO "Release" ("artistId", mode, kind, title, "primaryArtist", featuring, genre, language, "releaseDate", description,
             explicit, "coverUploadId", "coverUrl", upc, price, "beatSource", "beatProducer", "beatLicense", "noteToTeam", proofs,
             declarations, status, "reviewReasons", "submittedIp", "reviewedAt")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25) RETURNING *`,
          [userId, mode, kind, title, primaryArtist, featuring, genre, language, releaseDate, description, explicit, cover.id, coverUrl,
            upc || null, price, beatSource, beatProducer, beatLicense, noteToTeam, JSON.stringify(proofs.map((p) => p.id)),
            JSON.stringify({ ...Object.fromEntries(REQUIRED_DECLARATIONS[mode].map((k) => [k, true])), acceptedAt: new Date().toISOString() }),
            status, JSON.stringify(reviewReasons), req.ip, publishNow ? new Date() : null],
        );
        release = r.rows[0];
        if (previewSeconds !== null) await client.query('UPDATE "Release" SET "previewSeconds" = $1 WHERE id = $2', [previewSeconds, release.id]);
        const themes = cleanThemes(b.themes);
        if (themes.length) { await client.query('UPDATE "Release" SET themes = $1 WHERE id = $2', [themes, release.id]); release.themes = themes; }
        const ref = `SM-${new Date().getFullYear()}-${String(release.id).padStart(6, '0')}`;
        await client.query(
          'UPDATE "Release" SET ref = $1, "featuringIds" = $2, "labelId" = $3, "labelAccess" = $4, "labelStatus" = $5, "downloadAt" = $6, preorder = $8 WHERE id = $7',
          [ref, feat.ids, lab.labelId, lab.labelAccess, lab.labelStatus, dl.downloadAt, release.id, preorder],
        );
        release.ref = ref;

        for (const t of tracks) {
          const credits = { ...t.credits, featuring: t.featuring, isrc: t.isrc || undefined };
          const s = await client.query(
            `INSERT INTO "Song" (title, genre, description, credits, "coverArt", duration, "artistId", status, "releaseId", "isForSale", price, explicit, "audioFile")
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'') RETURNING id`,
            [t.title, genre, description, JSON.stringify(credits), coverUrl, t.duration, userId, songStatus, release.id,
              mode === 'SALE', mode === 'SALE' ? price : null, t.explicit],
          );
          const songId = s.rows[0].id;
          await client.query('UPDATE "Song" SET "audioFile" = $1 WHERE id = $2', [`${publicApiUrl}/api/stream/${songId}`, songId]);
          await client.query(
            `INSERT INTO "ReleaseTrack" ("releaseId", position, title, featuring, isrc, explicit, "audioUploadId", "previewUploadId", duration, credits, "songId", "featuringIds")
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
            [release.id, t.position, t.title, t.featuring, t.isrc || null, t.explicit, t.audio.id, t.preview?.id || null, t.duration, JSON.stringify(t.credits), songId, t.featuringIds],
          );
        }
        // Le brouillon a servi : on garde une copie (pour pouvoir rouvrir la sortie en cas de refus), puis on le supprime.
        if (toInt(b.draftId)) {
          const dr = (await client.query('SELECT data FROM "ReleaseDraft" WHERE id = $1 AND "userId" = $2', [toInt(b.draftId), userId])).rows[0];
          if (dr?.data) {
            const { rejection, ...snapshot } = dr.data;
            await client.query('UPDATE "Release" SET "draftData" = $1 WHERE id = $2', [JSON.stringify(snapshot), release.id]);
            // Correction d'une sortie refusée : l'ancienne version est remplacée par la nouvelle.
            const prev = toInt(rejection?.releaseId);
            if (prev) await client.query(`UPDATE "Release" SET status = 'SUPERSEDED', "draftData" = NULL, "updatedAt" = NOW() WHERE id = $1 AND "artistId" = $2 AND status = 'REJECTED'`, [prev, userId]);
          }
          await client.query('DELETE FROM "ReleaseDraft" WHERE id = $1 AND "userId" = $2', [toInt(b.draftId), userId]);
        }
        await client.query('COMMIT');
        if (publishNow) rewardReferrer(pool, userId).catch(() => {});
      } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        if (e.http === 409) return res.status(409).json({ error: 'Un des fichiers est déjà utilisé dans une autre sortie.' });
        throw e;
      } finally {
        client.release();
      }

      const who = escapeHtml(req.creator.artistName || req.creator.name || '');
      if (publishNow) {
        notify(userId, 'Ta sortie est en ligne', `« ${title} » a passé les contrôles automatiques et est maintenant disponible.`);
        notifyFollowers(pool, userId, { title: 'Nouvelle sortie', message: `${req.creator.artistName || req.creator.name} a publié « ${title} ».`, link: `/release/${release.id}`, dedupeKey: `release:${release.id}` });
        sendEmail({
          to: req.creator.email, subject: `« ${title} » est en ligne sur DANBE MUSIC`,
          html: emailLayout('Ta musique est en ligne', `<p>Bonjour ${who},</p><p>« <b>${escapeHtml(title)}</b> » (réf. ${release.ref}) a passé les contrôles automatiques et est maintenant disponible.</p><p>L'équipe peut encore la retirer si un problème de droits est signalé.</p><p><a href="${frontendUrl}/artist-dashboard">Voir mes statistiques</a></p>`),
        }).catch(() => {});
      } else {
        notify(userId, 'Sortie en cours de vérification', `« ${title} » est en cours de vérification par l'équipe (réf. ${release.ref}).`);
        notifyAdmins(pool, { title: 'Sortie à vérifier', message: `« ${title} » de ${req.creator.artistName || req.creator.name} (réf. ${release.ref}).`, link: `/admin/releases/${release.id}`, dedupeKey: `review:${release.id}` });
        sendEmail({
          to: req.creator.email, subject: `Sortie reçue : « ${title} » (${release.ref})`,
          html: emailLayout('Sortie reçue', `<p>Bonjour ${who},</p><p>Nous avons bien reçu « <b>${escapeHtml(title)}</b> » (réf. ${release.ref}). Notre équipe la vérifie (droits, crédits, qualité). Tu recevras un e-mail dès qu'une décision est prise, en général sous 72 heures.</p>`),
        }).catch(() => {});
        sendEmail({
          to: supportEmail, subject: `[À vérifier] ${release.ref} — ${title} (${mode === 'SALE' ? 'vente' : 'gratuit'})`,
          html: emailLayout('Nouvelle sortie à vérifier', `<p>${who} a soumis « <b>${escapeHtml(title)}</b> » (${kind}, ${mode === 'SALE' ? `à vendre ${price} MRU` : 'gratuit'}).</p><ul>${reviewReasons.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul><p><a href="${frontendUrl}/admin/releases/${release.id}">Ouvrir dans l'administration</a></p>`),
        }).catch(() => {});
      }

      announceCredits(pool, release.id, { sendEmail, frontendUrl, published: publishNow }).catch((e) => console.error('Crédits:', e.message));
      res.status(201).json({ success: true, id: release.id, ref: release.ref, status });
    } catch (e) {
      console.error('Erreur soumission sortie:', e.message);
      res.status(500).json({ error: "La publication a échoué. Tes fichiers sont conservés : réessaie dans un instant." });
    }
  });

  // Sorties de l'artiste connecté.
  // Choix de l'artiste : ses titres gratuits passent-ils à la radio ?
  app.put('/api/releases/:id/radio', authenticateToken, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || typeof req.body?.on !== 'boolean') return res.status(400).json({ error: 'Demande invalide' });
    const r = await pool.query('UPDATE "Song" SET "radioOptOut" = $3 WHERE "releaseId" = $1 AND "artistId" = $2 RETURNING id', [id, req.user.id, !req.body.on]);
    if (!r.rows.length) return res.status(404).json({ error: 'Sortie introuvable' });
    res.json({ ok: true, on: req.body.on });
  });

  app.get('/api/releases/mine', authenticateToken, async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT r.id, r.ref, r.mode, r.kind, r.title, r.status, r."coverUrl", r.price, r."rejectionReason", r."ownerHidden", r."createdAt", r."reviewedAt",
                r.genre, r.themes, r.featuring, r."downloadAt", r."labelId", r."labelAccess", r."labelStatus", r."rejectionParts",
                (r.status = 'REJECTED' AND r."draftData" IS NOT NULL) AS "canFix",
                (SELECT COALESCE("artistName", name) FROM "User" WHERE id = r."labelId") AS "labelName",
                (SELECT COUNT(*)::int FROM "ReleaseTrack" t WHERE t."releaseId" = r.id) AS tracks,
                NOT COALESCE((SELECT bool_or("radioOptOut") FROM "Song" s WHERE s."releaseId" = r.id), false) AS radio
           FROM "Release" r WHERE r."artistId" = $1 AND r.status <> 'SUPERSEDED' ORDER BY r."createdAt" DESC LIMIT 100`, [req.user.id],
      );
      const strikes = (await pool.query(
        `SELECT reason, "createdAt", "expiresAt" FROM "Strike" WHERE "userId" = $1 AND "expiresAt" > NOW() ORDER BY "createdAt" DESC`, [req.user.id],
      )).rows;
      res.json({ releases: rows, strikes, maxStrikes: MAX_ACTIVE_STRIKES });
    } catch (e) {
      console.error('Erreur sorties artiste:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // ------------------------------------------------------------
  // 4. Diffusion protégée : lien signé de courte durée, extrait seulement pour les titres à vendre.
  // ------------------------------------------------------------
  app.get('/api/stream/:songId', streamLimiter, async (req, res) => {
    try {
      const songId = toInt(req.params.songId);
      if (!songId) return res.status(404).end();
      const { rows } = await pool.query(
        `SELECT s.status, s."isForSale", rt."audioUploadId", rt."previewUploadId"
           FROM "Song" s JOIN "ReleaseTrack" rt ON rt."songId" = s.id WHERE s.id = $1`, [songId],
      );
      const row = rows[0];
      if (!row || row.status !== 'ACCEPTED') return res.status(404).end();
      const upId = row.isForSale ? row.previewUploadId : row.audioUploadId;
      const up = (await pool.query('SELECT bucket, key, mime FROM "Upload" WHERE id = $1', [upId])).rows[0];
      if (!up) return res.status(404).end();
      res.set('Cache-Control', 'private, no-store');
      res.redirect(302, presign({
        method: 'GET', bucket: up.bucket, key: up.key, expires: 4 * 3600,
        query: { 'response-content-type': up.mime || 'audio/mpeg' },
      }));
    } catch (e) {
      console.error('Erreur diffusion:', e.message);
      res.status(500).end();
    }
  });

  // ------------------------------------------------------------
  // 4b. Paroles (texte seul, ajouté par l'artiste du titre) et copie hors connexion (titres gratuits seulement).
  // ------------------------------------------------------------
  const lyricsLimiter = rateLimit({ name: 'lyrics-save', windowMs: 60 * 60 * 1000, max: 60 });
  const offlineLimiter = rateLimit({ name: 'offline-get', windowMs: 60 * 60 * 1000, max: 40 });

  // Lignes synchronisées : [{ t: secondes, text }] triées par temps.
  const cleanText = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\r\n?/g, '\n').trim().slice(0, max);
  const cleanLines = (raw) => {
    if (!Array.isArray(raw)) return null;
    const out = [];
    for (const l of raw.slice(0, 500)) {
      const t = Number(l?.t);
      const text = cleanText(l?.text, 200).replace(/\n/g, ' ');
      if (!Number.isFinite(t) || t < 0 || t > 36000 || !text) continue;
      out.push({ t: Math.round(t * 100) / 100, text });
    }
    out.sort((x, y) => x.t - y.t);
    return out.length ? out : null;
  };

  const lyricsSong = async (req, res) => {
    const id = toInt(req.params.id);
    const song = id ? (await pool.query('SELECT id, title, "artistId" FROM "Song" WHERE id = $1', [id])).rows[0] : null;
    if (!song) { res.status(404).json({ error: 'Titre introuvable' }); return null; }
    const me = await getUser(req.user.id);
    if (!me || (song.artistId !== me.id && me.role !== 'ADMIN')) { res.status(403).json({ error: 'Seul l’artiste du titre peut modifier les paroles.' }); return null; }
    return { song, me };
  };

  // Public : paroles validées seulement (texte + lignes synchronisées s'il y en a).
  app.get('/api/songs/:id/lyrics', async (req, res) => {
    try {
      const id = toInt(req.params.id);
      if (!id) return res.status(404).end();
      const r = (await pool.query(
        `SELECT l.body, l.synced FROM "SongLyrics" l JOIN "Song" s ON s.id = l."songId" WHERE l."songId" = $1 AND s.status = 'ACCEPTED'`, [id],
      )).rows[0];
      res.set('Cache-Control', 'public, max-age=30');
      res.json({ lyrics: r?.body || '', lines: r?.body ? (r.synced || null) : null });
    } catch { res.status(500).json({ error: 'Erreur serveur' }); }
  });

  // Artiste du titre : état de sa proposition (validées, en attente, refusées).
  app.get('/api/songs/:id/lyrics/mine', authenticateToken, async (req, res) => {
    try {
      const ctx = await lyricsSong(req, res); if (!ctx) return;
      const r = (await pool.query('SELECT body, synced, status, reason, "pendingBody", "pendingSynced" FROM "SongLyrics" WHERE "songId" = $1', [ctx.song.id])).rows[0];
      res.set('Cache-Control', 'no-store');
      res.json(r ? {
        status: r.status, reason: r.reason || '', lyrics: r.body || '', lines: r.synced || null,
        pending: r.status === 'PENDING' ? { lyrics: r.pendingBody || '', lines: r.pendingSynced || null } : null,
      } : { status: 'NONE', reason: '', lyrics: '', lines: null, pending: null });
    } catch { res.status(500).json({ error: 'Erreur serveur' }); }
  });

  // Artiste : propose des paroles (texte et/ou lignes synchronisées) → validation par l'équipe. Admin : publie directement.
  app.put('/api/songs/:id/lyrics', authenticateToken, lyricsLimiter, async (req, res) => {
    try {
      const ctx = await lyricsSong(req, res); if (!ctx) return;
      const { song, me } = ctx;
      const lines = cleanLines(req.body?.lines);
      let body = cleanText(req.body?.lyrics, 8001);
      if (!body && lines) body = lines.map((l) => l.text).join('\n');
      if (body.length > 8000) return res.status(400).json({ error: 'Paroles trop longues (8 000 caractères maximum).' });
      if (!body) {
        await pool.query('DELETE FROM "SongLyrics" WHERE "songId" = $1', [song.id]);
        return res.json({ success: true, status: 'NONE', lyrics: '', lines: null });
      }
      if (req.body?.rights !== true) return res.status(400).json({ error: 'Confirme que tu es l’auteur des paroles ou que tu as le droit de les publier.' });
      if (me.role === 'ADMIN') {
        await pool.query(
          `INSERT INTO "SongLyrics" ("songId", body, synced, status, reason, "pendingBody", "pendingSynced", "submittedAt")
           VALUES ($1, $2, $3, 'APPROVED', NULL, NULL, NULL, NULL)
           ON CONFLICT ("songId") DO UPDATE SET body = EXCLUDED.body, synced = EXCLUDED.synced, status = 'APPROVED', reason = NULL,
             "pendingBody" = NULL, "pendingSynced" = NULL, "submittedAt" = NULL, "updatedAt" = NOW()`,
          [song.id, body, lines ? JSON.stringify(lines) : null],
        );
        return res.json({ success: true, status: 'APPROVED', lyrics: body, lines });
      }
      await pool.query(
        `INSERT INTO "SongLyrics" ("songId", body, status, "pendingBody", "pendingSynced", "submittedAt")
         VALUES ($1, '', 'PENDING', $2, $3, NOW())
         ON CONFLICT ("songId") DO UPDATE SET status = 'PENDING', reason = NULL, "pendingBody" = EXCLUDED."pendingBody",
           "pendingSynced" = EXCLUDED."pendingSynced", "submittedAt" = NOW()`,
        [song.id, body, lines ? JSON.stringify(lines) : null],
      );
      notifyAdmins(pool, { title: 'Paroles à vérifier', message: `« ${song.title} » : nouvelles paroles proposées.`, link: '/admin/paroles', dedupeKey: `lyrics:${song.id}` }).catch(() => {});
      res.json({ success: true, status: 'PENDING', lyrics: body, lines });
    } catch (e) {
      console.error('Erreur paroles:', e.message);
      res.status(500).json({ error: 'Enregistrement impossible' });
    }
  });

  // Administration : file des paroles à valider.
  app.get('/api/admin/lyrics', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const status = ['PENDING', 'REJECTED', 'APPROVED'].includes(req.query.status) ? req.query.status : 'PENDING';
      const approved = status === 'APPROVED';
      const { rows } = await pool.query(
        `SELECT l."songId", l.status, l.reason, COALESCE(l."submittedAt", l."updatedAt") AS "submittedAt",
                ${approved ? 'l.body' : 'l."pendingBody"'} AS lyrics, ${approved ? 'l.synced' : 'l."pendingSynced"'} AS lines,
                (l.body <> '') AS "hasCurrent", s.title, COALESCE(u."artistName", u.name) AS "artistName", u.id AS "artistId"
           FROM "SongLyrics" l JOIN "Song" s ON s.id = l."songId" JOIN "User" u ON u.id = s."artistId"
          WHERE l.status = $1 ${approved ? `AND l.body <> ''` : ''} ORDER BY COALESCE(l."submittedAt", l."updatedAt") ${approved ? 'DESC' : 'ASC'} LIMIT 100`, [status],
      );
      const n = (await pool.query(`SELECT COUNT(*)::int AS n FROM "SongLyrics" WHERE status = 'PENDING'`)).rows[0].n;
      res.json({ items: rows, pending: n });
    } catch (e) {
      console.error('Erreur liste paroles:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Supprimer les paroles d'un titre : l'artiste du titre ou l'administration (l'artiste est prévenu).
  app.delete('/api/songs/:id/lyrics', authenticateToken, lyricsLimiter, async (req, res) => {
    try {
      const ctx = await lyricsSong(req, res); if (!ctx) return;
      await pool.query('DELETE FROM "SongLyrics" WHERE "songId" = $1', [ctx.song.id]);
      if (ctx.me.role === 'ADMIN' && ctx.song.artistId !== ctx.me.id) {
        notify(ctx.song.artistId, 'Paroles retirées', `Les paroles de « ${ctx.song.title} » ont été retirées. Tu peux en proposer de nouvelles.`, `/song/${ctx.song.id}`).catch(() => {});
      }
      res.json({ success: true });
    } catch (e) {
      console.error('Erreur suppression paroles:', e.message);
      res.status(500).json({ error: 'Suppression impossible' });
    }
  });

  const decideLyrics = async (req, res, approve) => {
    try {
      const id = toInt(req.params.id);
      const r = id ? (await pool.query(
        `SELECT l.*, s.title, s."artistId" FROM "SongLyrics" l JOIN "Song" s ON s.id = l."songId" WHERE l."songId" = $1`, [id],
      )).rows[0] : null;
      if (!r || r.status !== 'PENDING') return res.status(404).json({ error: 'Aucune proposition en attente.' });
      if (approve) {
        await pool.query(
          `UPDATE "SongLyrics" SET body = COALESCE("pendingBody", body), synced = "pendingSynced", status = 'APPROVED', reason = NULL,
             "pendingBody" = NULL, "pendingSynced" = NULL, "submittedAt" = NULL, "updatedAt" = NOW() WHERE "songId" = $1`, [id],
        );
        notify(r.artistId, 'Paroles publiées', `Les paroles de « ${r.title} » sont en ligne.`, `/song/${id}`).catch(() => {});
        return res.json({ success: true });
      }
      const reason = cleanText(req.body?.reason, 300);
      if (!reason) return res.status(400).json({ error: 'Indique une raison pour l’artiste.' });
      // Si rien n'était publié avant, on supprime la ligne vide ; sinon on garde la version publiée.
      await pool.query(
        `UPDATE "SongLyrics" SET status = 'REJECTED', reason = $2, "pendingBody" = NULL, "pendingSynced" = NULL WHERE "songId" = $1`, [id, reason],
      );
      notify(r.artistId, 'Paroles refusées', `« ${r.title} » : ${reason}`, `/song/${id}`).catch(() => {});
      res.json({ success: true });
    } catch (e) {
      console.error('Erreur décision paroles:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  };
  app.post('/api/admin/lyrics/:id/approve', authenticateToken, requireAdmin, (req, res) => decideLyrics(req, res, true));
  app.post('/api/admin/lyrics/:id/reject', authenticateToken, requireAdmin, (req, res) => decideLyrics(req, res, false));

  // Le fichier passe par le serveur pour que le téléphone puisse le garder (le stockage n'autorise pas la lecture depuis le navigateur).
  app.get('/api/songs/:id/offline', offlineLimiter, requireStorage, async (req, res) => {
    try {
      const id = toInt(req.params.id);
      if (!id) return res.status(404).end();
      const row = (await pool.query(
        `SELECT s.status, s."isForSale", rt."audioUploadId" FROM "Song" s JOIN "ReleaseTrack" rt ON rt."songId" = s.id WHERE s.id = $1`, [id],
      )).rows[0];
      if (!row || row.status !== 'ACCEPTED' || row.isForSale) return res.status(404).json({ error: 'Ce titre ne peut pas être enregistré hors connexion.' });
      const up = (await pool.query('SELECT bucket, key, mime, size FROM "Upload" WHERE id = $1', [row.audioUploadId])).rows[0];
      if (!up || Number(up.size) > 40 * 1024 * 1024) return res.status(404).json({ error: 'Fichier trop lourd pour le mode hors connexion.' });
      const r = await fetch(presign({ method: 'GET', bucket: up.bucket, key: up.key, expires: 600 }));
      if (!r.ok || !r.body) return res.status(502).end();
      res.set({ 'Content-Type': up.mime || 'audio/mpeg', 'Cache-Control': 'private, no-store' });
      const len = r.headers.get('content-length');
      if (len) res.set('Content-Length', len);
      Readable.fromWeb(r.body).on('error', () => res.destroy()).pipe(res);
    } catch (e) {
      console.error('Erreur copie hors connexion:', e.message);
      if (!res.headersSent) res.status(500).end();
    }
  });

  // ------------------------------------------------------------
  // 5. Administration : file de validation.
  // ------------------------------------------------------------
  app.get('/api/admin/releases', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const status = ['PENDING_REVIEW', 'PREORDER', 'PUBLISHED', 'REJECTED', 'TAKEN_DOWN'].includes(req.query.status) ? req.query.status : 'PENDING_REVIEW';
      const { rows } = await pool.query(
        `SELECT r.id, r.ref, r.mode, r.kind, r.title, r.status, r."coverUrl", r.price, r."reviewReasons", r."createdAt",
                u.id AS "artistId", COALESCE(u."artistName", u.name) AS "artistName", u.email AS "artistEmail",
                (SELECT COUNT(*)::int FROM "ReleaseTrack" t WHERE t."releaseId" = r.id) AS tracks
           FROM "Release" r JOIN "User" u ON u.id = r."artistId"
          WHERE r.status = $1 ORDER BY r."createdAt" ${status === 'PENDING_REVIEW' ? 'ASC' : 'DESC'} LIMIT 200`, [status],
      );
      const counts = (await pool.query(`SELECT status, COUNT(*)::int AS n FROM "Release" GROUP BY status`)).rows;
      res.json({ releases: rows, counts: Object.fromEntries(counts.map((c) => [c.status, c.n])) });
    } catch (e) {
      console.error('Erreur liste admin sorties:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  app.get('/api/admin/releases/:id', authenticateToken, requireAdmin, requireStorage, async (req, res) => {
    try {
      const id = toInt(req.params.id);
      const r = (await pool.query(
        `SELECT r.*, COALESCE(u."artistName", u.name) AS "artistName", u.email AS "artistEmail", u."createdAt" AS "artistSince"
           FROM "Release" r JOIN "User" u ON u.id = r."artistId" WHERE r.id = $1`, [id],
      )).rows[0];
      if (!r) return res.status(404).json({ error: 'Sortie introuvable' });
      delete r.draftData;
      const tracks = (await pool.query(
        `SELECT t.*, a.meta AS "audioMeta", a.checks AS "audioChecks", a.bucket AS "aBucket", a.key AS "aKey", a."originalName" AS "audioName",
                p.bucket AS "pBucket", p.key AS "pKey"
           FROM "ReleaseTrack" t LEFT JOIN "Upload" a ON a.id = t."audioUploadId" LEFT JOIN "Upload" p ON p.id = t."previewUploadId"
          WHERE t."releaseId" = $1 ORDER BY t.position`, [id],
      )).rows.map(({ aBucket, aKey, pBucket, pKey, ...t }) => ({
        ...t,
        audioUrl: aKey ? presign({ method: 'GET', bucket: aBucket, key: aKey, expires: 3600 }) : null,
        previewUrl: pKey ? presign({ method: 'GET', bucket: pBucket, key: pKey, expires: 3600 }) : null,
      }));
      // Pour comparer à l'oreille : lien d'écoute du titre avec lequel un son a un passage commun.
      const matchIds = [...new Set(tracks.flatMap((t) => (t.audioChecks?.duplicates || []).map((d) => d.uploadId).filter(Boolean)))];
      if (matchIds.length) {
        const found = (await pool.query(
          `SELECT u.id, u.bucket, u.key, rt.title, rt."releaseId", r.status, COALESCE(a."artistName", a.name) AS who
             FROM "Upload" u LEFT JOIN "ReleaseTrack" rt ON rt."audioUploadId" = u.id
             LEFT JOIN "Release" r ON r.id = rt."releaseId" LEFT JOIN "User" a ON a.id = r."artistId"
            WHERE u.id = ANY($1::int[]) AND u.status <> 'DELETED' ORDER BY rt.id`, [matchIds],
        )).rows;
        const byId = new Map(found.map((x) => [x.id, x]));
        tracks.forEach((t) => {
          if (!t.audioChecks?.duplicates) return;
          t.audioChecks = {
            ...t.audioChecks,
            duplicates: t.audioChecks.duplicates.map((d) => {
              const x = d.uploadId && byId.get(d.uploadId);
              return x ? {
                ...d, otherUrl: presign({ method: 'GET', bucket: x.bucket, key: x.key, expires: 3600 }),
                otherTitle: x.title, otherWho: x.who, otherReleaseId: x.releaseId, otherStatus: x.status,
              } : d;
            }),
          };
        });
      }
      const proofIds = Array.isArray(r.proofs) ? r.proofs : [];
      const proofs = proofIds.length ? (await pool.query('SELECT id, bucket, key, "originalName", meta FROM "Upload" WHERE id = ANY($1::int[])', [proofIds])).rows
        .map((p) => ({ id: p.id, name: p.originalName, format: p.meta?.format, url: presign({ method: 'GET', bucket: p.bucket, key: p.key, expires: 3600 }) })) : [];
      const cover = r.coverUploadId ? (await pool.query('SELECT meta, checks FROM "Upload" WHERE id = $1', [r.coverUploadId])).rows[0] : null;
      const strikes = await activeStrikes(r.artistId);
      const history = (await pool.query(
        `SELECT status, COUNT(*)::int AS n FROM "Release" WHERE "artistId" = $1 GROUP BY status`, [r.artistId],
      )).rows;
      res.json({ release: r, tracks, proofs, cover, strikes, history });
    } catch (e) {
      console.error('Erreur détail admin sortie:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Parties à corriger choisies par l'administrateur : { cover, info, proofs, tracks: [positions] }.
  const cleanParts = (p) => ({
    cover: p?.cover === true, info: p?.info === true, proofs: p?.proofs === true,
    tracks: Array.isArray(p?.tracks) ? [...new Set(p.tracks.map(toInt).filter((n) => n > 0 && n <= 100))] : [],
  });
  const partsText = (p) => [
    p?.cover && 'la pochette', ...(p?.tracks || []).map((n) => `le titre ${n}`), p?.info && 'les informations', p?.proofs && 'les preuves de licence',
  ].filter(Boolean).join(', ');

  const draftUploadIds = (data) => {
    const ids = new Set();
    const add = (v) => { const n = Number(v); if (Number.isInteger(n) && n > 0) ids.add(n); };
    (data?.tracks || []).forEach((t) => { add(t.uploadId); add(t.previewId); });
    add(data?.cover?.uploadId);
    (data?.proofs || []).forEach((x) => add(x.uploadId));
    return [...ids].slice(0, 80);
  };

  // Sortie refusée : le projet est rouvert comme brouillon, déjà rempli. L'artiste corrige seulement ce qui est demandé.
  const openFixDraft = async (r, reason, parts) => {
    const have = (await pool.query(
      `SELECT id FROM "ReleaseDraft" WHERE "userId" = $1 AND data->'rejection'->>'releaseId' = $2 LIMIT 1`, [r.artistId, String(r.id)],
    )).rows[0];
    if (have) return have.id;
    const data = { ...(r.draftData || {}), rejection: { releaseId: r.id, ref: r.ref, reason, at: new Date().toISOString(), parts } };
    const step = parts.tracks.length ? 1 : parts.cover ? 2 : (parts.info || parts.proofs) ? 3 : 4;
    const row = (await pool.query(
      `INSERT INTO "ReleaseDraft" ("userId", number, data, step, title, "uploadIds")
       VALUES ($1, COALESCE((SELECT MAX(number) FROM "ReleaseDraft" WHERE "userId" = $1), 0) + 1, $2, $3, $4, $5) RETURNING id`,
      [r.artistId, JSON.stringify(data), step, str(data.info?.title, 120) || r.title, draftUploadIds(data)],
    )).rows[0];
    return row.id;
  };

  // L'artiste rouvre lui-même une sortie refusée (si le brouillon a été supprimé entre-temps).
  app.post('/api/releases/:id/reopen', authenticateToken, async (req, res) => {
    try {
      const r = (await pool.query(`SELECT * FROM "Release" WHERE id = $1 AND "artistId" = $2 AND status = 'REJECTED'`, [toInt(req.params.id), req.user.id])).rows[0];
      if (!r || !r.draftData) return res.status(404).json({ error: 'Cette sortie ne peut pas être rouverte. Crée une nouvelle publication.' });
      const draftId = await openFixDraft(r, r.rejectionReason || '', cleanParts(r.rejectionParts));
      res.json({ draftId });
    } catch (e) {
      console.error('Erreur réouverture sortie:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  const decide = async (req, res, action) => {
    const id = toInt(req.params.id);
    const reason = str(req.body?.reason, 2000);
    const parts = cleanParts(req.body?.parts);
    const giveStrike = req.body?.strike === true;
    if (action !== 'approve' && reason.length < 10) return res.status(400).json({ error: 'Explique la raison (10 caractères minimum) : elle sera envoyée à l’artiste.' });
    try {
      const r = (await pool.query(
        `SELECT r.*, u.email, COALESCE(u."artistName", u.name) AS who FROM "Release" r JOIN "User" u ON u.id = r."artistId" WHERE r.id = $1`, [id],
      )).rows[0];
      if (!r) return res.status(404).json({ error: 'Sortie introuvable' });
      const allowed = { approve: ['PENDING_REVIEW', 'TAKEN_DOWN'], reject: ['PENDING_REVIEW'], takedown: ['PUBLISHED', 'PREORDER'] };
      if (!allowed[action].includes(r.status)) return res.status(409).json({ error: 'Cette sortie a déjà été traitée.' });

      // Précommande validée : visible et achetable, mais les titres restent cachés jusqu'à la date de sortie.
      const toPreorder = action === 'approve' && r.preorder && r.releaseDate && new Date(r.releaseDate).toISOString().slice(0, 10) > new Date().toISOString().slice(0, 10);
      const newStatus = toPreorder ? 'PREORDER' : { approve: 'PUBLISHED', reject: 'REJECTED', takedown: 'TAKEN_DOWN' }[action];
      const songStatus = toPreorder ? 'PENDING' : action === 'approve' ? 'ACCEPTED' : 'REJECTED';
      await pool.query(
        `UPDATE "Release" SET status = $1, "rejectionReason" = $2, "reviewedBy" = $3, "reviewedAt" = NOW(), "updatedAt" = NOW() WHERE id = $4`,
        [newStatus, action === 'approve' ? null : reason, req.admin.id, id],
      );
      if (action === 'reject') await pool.query('UPDATE "Release" SET "rejectionParts" = $1 WHERE id = $2', [JSON.stringify(parts), id]);
      await pool.query(
        `UPDATE "Song" SET status = $1, "isVerified" = $2, "rejectionReason" = $3, "updatedAt" = NOW() WHERE "releaseId" = $4`,
        [songStatus, action === 'approve' && !toPreorder, action === 'approve' ? null : reason, id],
      );
      if (action === 'approve') await rewardReferrer(pool, r.artistId);
      let fixDraftId = null;
      if (action === 'reject' && r.draftData) {
        // Les fichiers repassent à « prêts » : l'artiste les réutilise dans son brouillon corrigé.
        await pool.query(
          `UPDATE "Upload" SET status = 'READY'
            WHERE status = 'ATTACHED' AND "userId" = $2 AND id IN (SELECT "audioUploadId" FROM "ReleaseTrack" WHERE "releaseId" = $1
                         UNION SELECT "previewUploadId" FROM "ReleaseTrack" WHERE "releaseId" = $1
                         UNION SELECT "coverUploadId" FROM "Release" WHERE id = $1
                         UNION SELECT (jsonb_array_elements_text(proofs))::int FROM "Release" WHERE id = $1)`, [id, r.artistId],
        );
        fixDraftId = await openFixDraft(r, reason, parts);
      } else if (action === 'reject') {
        // Fichiers d'une sortie refusée : conservés 14 jours (litige éventuel), puis supprimés.
        await pool.query(
          `UPDATE "Upload" SET status = 'ORPHAN', "expiresAt" = NOW() + INTERVAL '14 days'
            WHERE id IN (SELECT "audioUploadId" FROM "ReleaseTrack" WHERE "releaseId" = $1
                         UNION SELECT "previewUploadId" FROM "ReleaseTrack" WHERE "releaseId" = $1
                         UNION SELECT "coverUploadId" FROM "Release" WHERE id = $1
                         UNION SELECT (jsonb_array_elements_text(proofs))::int FROM "Release" WHERE id = $1)`, [id],
        );
      }
      if (giveStrike && action !== 'approve') {
        await pool.query('INSERT INTO "Strike" ("userId", "releaseId", reason, "createdBy") VALUES ($1,$2,$3,$4)', [r.artistId, id, reason, req.admin.id]);
      }
      const strikes = await activeStrikes(r.artistId);
      const t = escapeHtml(r.title);
      const strikeHtml = giveStrike && action !== 'approve'
        ? `<p style="background:#fef2f2;padding:12px;border-radius:8px"><b>Avertissement ${strikes}/${MAX_ACTIVE_STRIKES}</b> ajouté à ton compte (valable 90 jours). À ${MAX_ACTIVE_STRIKES} avertissements, la publication est suspendue.</p>` : '';
      const mail = {
        approve: { subject: `« ${r.title} » est validée et en ligne`, title: 'Sortie validée', body: `<p>Bonjour ${escapeHtml(r.who)},</p><p>Bonne nouvelle : « <b>${t}</b> » (réf. ${r.ref}) a été validée par l'équipe et est maintenant en ligne.</p>` },
        reject: { subject: `« ${r.title} » n'a pas été validée`, title: 'Sortie non validée', body: `<p>Bonjour ${escapeHtml(r.who)},</p><p>« <b>${t}</b> » (réf. ${r.ref}) n'a pas pu être validée pour la raison suivante :</p><blockquote style="border-left:3px solid #b45309;padding-left:12px;color:#333">${escapeHtml(reason).replace(/\n/g, '<br>')}</blockquote>${strikeHtml}${fixDraftId ? `${partsText(parts) ? `<p><b>À corriger :</b> ${escapeHtml(partsText(parts))}.</p>` : ''}<p>Tout ce que tu avais envoyé est conservé : tu ne recommences pas à zéro. <a href="${frontendUrl}/studio/publish?draft=${fixDraftId}"><b>Corriger et renvoyer</b></a>.</p>` : '<p>Tu peux corriger et soumettre à nouveau.</p>'}<p>Une question ? <a href="${frontendUrl}/contact">Service client</a>.</p>` },
        takedown: { subject: `« ${r.title} » a été retirée`, title: 'Sortie retirée', body: `<p>Bonjour ${escapeHtml(r.who)},</p><p>« <b>${t}</b> » (réf. ${r.ref}) a été retirée de DANBE MUSIC pour la raison suivante :</p><blockquote style="border-left:3px solid #b45309;padding-left:12px;color:#333">${escapeHtml(reason).replace(/\n/g, '<br>')}</blockquote>${strikeHtml}<p>Si tu penses qu'il s'agit d'une erreur, réponds via le <a href="${frontendUrl}/contact?type=droits">service client</a> avec tes preuves.</p>` },
      }[action];
      if (toPreorder) {
        const when = frenchDate(r.releaseDate);
        mail.subject = `La précommande de « ${r.title} » est ouverte`;
        mail.title = 'Précommande ouverte';
        mail.body = `<p>Bonjour ${escapeHtml(r.who)},</p><p>« <b>${t}</b> » (réf. ${r.ref}) est validée : la <b>précommande est ouverte</b>. Les fans peuvent l'acheter dès maintenant. Les titres seront publiés automatiquement le <b>${when}</b>, et tes ventes seront ajoutées à ton solde à cette date.</p>`;
      }
      if (action === 'takedown' && r.status === 'PREORDER') await cancelPreorder(id, r);
      let revoked = null;
      if (action === 'takedown' && r.status === 'PUBLISHED' && req.body?.revokeBuyers === true) revoked = await revokeBuyers(id, r);
      sendEmail({ to: r.email, subject: mail.subject, html: emailLayout(mail.title, mail.body) }).catch(() => {});
      notify(r.artistId, mail.title, toPreorder ? `Précommande ouverte : « ${r.title} » sort le ${frenchDate(r.releaseDate)}.` : action === 'approve' ? `« ${r.title} » est en ligne.` : `« ${r.title} » : ${reason.slice(0, 180)}`);
      if (action === 'approve' && !toPreorder) announceCredits(pool, id, { sendEmail, frontendUrl, published: true }).catch(() => {});
      if (action === 'approve') notifyFollowers(pool, r.artistId, { title: toPreorder ? 'Précommande ouverte' : 'Nouvelle sortie', message: toPreorder ? `${r.who} ouvre la précommande de « ${r.title} » (sortie le ${frenchDate(r.releaseDate)}).` : `${r.who} a publié « ${r.title} ».`, link: `/release/${id}`, dedupeKey: `release:${id}` });
      res.json({ success: true, status: newStatus, strikes, revoked });
    } catch (e) {
      console.error('Erreur décision sortie:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  };

  const frenchDate = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

  // Précommande retirée : les acheteurs sont prévenus et perdent l'accès ; le remboursement est fait par l'équipe (service client).
  const cancelPreorder = async (releaseId, r) => {
    const buyers = (await pool.query(
      `SELECT DISTINCT o."buyerId", o.ref FROM "Order" o WHERE o."releaseId" = $1 AND o.status = 'PAID' AND o."buyerId" IS NOT NULL`, [releaseId],
    )).rows;
    await pool.query('DELETE FROM "Entitlement" WHERE "releaseId" = $1', [releaseId]);
    for (const b of buyers) {
      pushNotify(pool, b.buyerId, { type: 'purchase', title: 'Précommande annulée', message: `« ${r.title} » ne sortira pas. Tu seras remboursé(e) : écris au service client avec la référence ${b.ref}.`, link: '/contact?type=paiement', dedupeKey: `preorder-cancel:${releaseId}:${b.buyerId}` }).catch(() => {});
    }
  };

  // Sortie retirée pour un problème de droits : les acheteurs perdent l'accès, sont prévenus, et les gains de ces ventes sont annulés.
  // Le remboursement lui-même est fait par l'équipe (service client), avec la référence de la commande.
  const revokeBuyers = async (releaseId, r) => {
    const buyers = (await pool.query(
      `SELECT DISTINCT o."buyerId", o.ref FROM "Order" o WHERE o."releaseId" = $1 AND o.status = 'PAID' AND o."buyerId" IS NOT NULL`, [releaseId],
    )).rows;
    await pool.query('DELETE FROM "Entitlement" WHERE "releaseId" = $1', [releaseId]);
    const rev = await pool.query(
      `INSERT INTO "LedgerEntry" ("artistId", "orderId", type, amount, note)
       SELECT l."artistId", l."orderId", 'REVERSAL', -l.amount, 'Vente annulée (sortie retirée) : ' || o.title
         FROM "LedgerEntry" l JOIN "Order" o ON o.id = l."orderId"
        WHERE o."releaseId" = $1 AND l.type = 'SALE'
       ON CONFLICT DO NOTHING`, [releaseId],
    );
    for (const b of buyers) {
      pushNotify(pool, b.buyerId, { type: 'purchase', title: 'Achat annulé', message: `« ${r.title} » a été retirée de DANBE MUSIC (problème de droits). Tu n'y as plus accès et tu seras remboursé(e) : écris au service client avec la référence ${b.ref}.`, link: '/contact?type=paiement' }).catch(() => {});
    }
    return { buyers: buyers.length, reversed: rev.rowCount || 0 };
  };

  // Anciens titres sans empreinte fine : le navigateur de l'admin les lit un par un et envoie l'empreinte.
  app.get('/api/admin/prints/missing', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT DISTINCT ON (u.id) u.id, rt.title FROM "Upload" u
           JOIN "ReleaseTrack" rt ON rt."audioUploadId" = u.id JOIN "Release" r ON r.id = rt."releaseId"
          WHERE u.kind = 'audio' AND u.status = 'ATTACHED' AND r.status IN ('PUBLISHED','PREORDER','PENDING_REVIEW')
            AND NOT EXISTS (SELECT 1 FROM "AudioPrint" p WHERE p."uploadId" = u.id)
          ORDER BY u.id LIMIT 300`,
      );
      res.json({ tracks: rows });
    } catch (e) { res.status(500).json({ error: 'Erreur serveur' }); }
  });

  app.get('/api/admin/prints/:id/file', authenticateToken, requireAdmin, requireStorage, async (req, res) => {
    try {
      const up = (await pool.query(`SELECT bucket, key, mime, size FROM "Upload" WHERE id = $1 AND kind = 'audio' AND status = 'ATTACHED'`, [toInt(req.params.id)])).rows[0];
      if (!up || Number(up.size) > 160 * 1024 * 1024) return res.status(404).end();
      const r = await fetch(presign({ method: 'GET', bucket: up.bucket, key: up.key, expires: 600 }));
      if (!r.ok || !r.body) return res.status(502).end();
      res.set({ 'Content-Type': up.mime || 'audio/mpeg', 'Cache-Control': 'private, no-store' });
      const len = r.headers.get('content-length');
      if (len) res.set('Content-Length', len);
      Readable.fromWeb(r.body).on('error', () => res.destroy()).pipe(res);
    } catch (e) { if (!res.headersSent) res.status(500).end(); }
  });

  app.post('/api/admin/prints/:id', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const up = (await pool.query(`SELECT id, "userId" FROM "Upload" WHERE id = $1 AND kind = 'audio' AND status = 'ATTACHED'`, [toInt(req.params.id)])).rows[0];
      const mine = decodePacked(req.body?.landmarks);
      if (!up || !mine) return res.status(400).json({ error: 'Empreinte invalide' });
      await pool.query(
        `INSERT INTO "AudioPrint" ("uploadId", prints, n) VALUES ($1,$2,$3) ON CONFLICT ("uploadId") DO UPDATE SET prints = EXCLUDED.prints, n = EXCLUDED.n`,
        [up.id, mine.raw, mine.hashes.length],
      );
      await loadPrints();
      const passages = await findPassages(mine, up);
      printIndex.add(up.id, mine);
      res.json({ ok: true, passages: passages.map((p) => ({ title: p.title, sameOwner: p.sameOwner, span: p.span, atNew: p.atNew, atOld: p.atOld })) });
    } catch (e) {
      console.error('Erreur empreinte ancien titre:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Recherche gratuite par nom dans deux catalogues publics (Deezer, Apple Music). Ce n'est PAS une écoute du son :
  // elle montre seulement si un titre de même nom existe ailleurs, avec un extrait de 30 s à comparer à l'oreille.
  app.get('/api/admin/releases/:id/external-check', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const tracks = (await pool.query(
        `SELECT t.position, t.title, r."primaryArtist" FROM "ReleaseTrack" t JOIN "Release" r ON r.id = t."releaseId" WHERE t."releaseId" = $1 ORDER BY t.position`, [toInt(req.params.id)],
      )).rows;
      const get = async (url) => {
        try {
          const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
          return r.ok ? await r.json() : null;
        } catch { return null; }
      };
      const out = [];
      for (const t of tracks.slice(0, 20)) {
        const name = String(t.title).replace(/\s*[\(\[].*?[\)\]]/g, '').trim().slice(0, 80);
        // eslint-disable-next-line no-await-in-loop
        const [dz, it] = await Promise.all([
          get(`https://api.deezer.com/search/track?q=${encodeURIComponent(`track:"${name}"`)}&limit=5`),
          get(`https://itunes.apple.com/search?term=${encodeURIComponent(name)}&media=music&entity=song&limit=5`),
        ]);
        const items = [
          ...(dz?.data || []).map((x) => ({ source: 'Deezer', title: x.title, artist: x.artist?.name, link: x.link, preview: x.preview })),
          ...(it?.results || []).map((x) => ({ source: 'Apple Music', title: x.trackName, artist: x.artistName, link: x.trackViewUrl, preview: x.previewUrl })),
        ].filter((x) => x.title && /^https:\/\//.test(x.link || ''));
        out.push({ position: t.position, title: t.title, ok: Boolean(dz || it), items });
      }
      res.json({ tracks: out });
    } catch (e) {
      console.error('Erreur recherche externe:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Anciennes pochettes sans version légère : le navigateur de l'admin les réduit une par une.
  app.get('/api/admin/covers/missing-thumb', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT u.id, u.size FROM "Upload" u
          WHERE u.kind = 'cover' AND u.status IN ('READY','ATTACHED') AND u.size > 150000
            AND NOT EXISTS (SELECT 1 FROM "Upload" t WHERE t."parentId" = u.id AND t.kind = 'covthumb' AND t.status = 'ATTACHED')
          ORDER BY u.size DESC LIMIT 100`,
      );
      res.json({ covers: rows.map((r) => ({ id: r.id, size: Number(r.size), url: `${publicApiUrl}/api/media/${r.id}?full=1` })) });
    } catch (e) { res.status(500).json({ error: 'Erreur serveur' }); }
  });

  app.get('/api/admin/covers/:id/original', authenticateToken, requireAdmin, requireStorage, async (req, res) => {
    try {
      const up = (await pool.query(`SELECT key FROM "Upload" WHERE id = $1 AND kind = 'cover' AND status IN ('READY','ATTACHED')`, [toInt(req.params.id)])).rows[0];
      if (!up) return res.status(404).end();
      const r = await fetch(publicUrl(up.key));
      if (!r.ok) return res.status(502).end();
      res.set('Content-Type', r.headers.get('content-type') || 'image/jpeg');
      res.send(Buffer.from(await r.arrayBuffer()));
    } catch (e) { res.status(500).end(); }
  });

  app.put('/api/admin/covers/:id/thumb', authenticateToken, requireAdmin, requireStorage,
    express.raw({ type: ['image/jpeg'], limit: 1024 * 1024 }),
    async (req, res) => {
      try {
        const id = toInt(req.params.id);
        const buf = req.body;
        if (!id || !Buffer.isBuffer(buf) || buf.length < 1000 || parseImageHeader(buf)?.format !== 'jpeg') return res.status(400).json({ error: 'Image invalide' });
        const par = (await pool.query(`SELECT id, "userId", key FROM "Upload" WHERE id = $1 AND kind = 'cover' AND status IN ('READY','ATTACHED')`, [id])).rows[0];
        if (!par) return res.status(404).json({ error: 'Pochette introuvable' });
        const key = par.key.replace(/\.[a-z]+$/i, '') + '-t900.jpg';
        const bucket = buckets().public;
        await putStream(bucket, key, Readable.from(buf), { contentType: 'image/jpeg', contentLength: buf.length });
        await pool.query(
          `INSERT INTO "Upload" ("userId", kind, bucket, key, "originalName", mime, size, status, "parentId") VALUES ($1,'covthumb',$2,$3,'thumb.jpg','image/jpeg',$4,'ATTACHED',$5)
           ON CONFLICT (key) DO NOTHING`,
          [par.userId, bucket, key, buf.length, par.id],
        );
        coverRedirects.delete(id);
        res.json({ success: true });
      } catch (e) {
        console.error('Erreur miniature:', e.message);
        res.status(500).json({ error: 'Envoi impossible' });
      }
    });

  app.post('/api/admin/releases/:id/approve', authenticateToken, requireAdmin, (req, res) => decide(req, res, 'approve'));
  app.post('/api/admin/releases/:id/reject', authenticateToken, requireAdmin, (req, res) => decide(req, res, 'reject'));
  // L'artiste masque dans sa liste une sortie refusée ou retirée. Rien n'est supprimé : l'équipe la voit toujours et elle peut être réaffichée.
  app.put('/api/releases/:id/hidden', authenticateToken, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const hidden = req.body?.hidden === true;
      const r = (await pool.query('SELECT status FROM "Release" WHERE id = $1 AND "artistId" = $2', [id, req.user.id])).rows[0];
      if (!r) return res.status(404).json({ error: 'Sortie introuvable' });
      if (hidden && !['REJECTED', 'TAKEN_DOWN'].includes(r.status)) return res.status(409).json({ error: 'Seule une sortie refusée ou retirée peut être masquée.' });
      await pool.query('UPDATE "Release" SET "ownerHidden" = $1 WHERE id = $2', [hidden, id]);
      res.json({ success: true, hidden });
    } catch (e) { res.status(500).json({ error: 'Erreur serveur' }); }
  });
  app.post('/api/admin/releases/:id/takedown', authenticateToken, requireAdmin, (req, res) => decide(req, res, 'takedown'));
  app.post('/api/admin/releases/:id/revoke-buyers', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const r = (await pool.query('SELECT id, title, status FROM "Release" WHERE id = $1', [id])).rows[0];
      if (!r) return res.status(404).json({ error: 'Sortie introuvable' });
      if (r.status !== 'TAKEN_DOWN') return res.status(409).json({ error: 'Seule une sortie déjà retirée peut être traitée ainsi.' });
      const out = await revokeBuyers(id, r);
      await pool.query(
        `INSERT INTO "AuditLog" ("adminId", action, "targetType", "targetId", details, ip) VALUES ($1,$2,$3,$4,$5,$6)`,
        [req.admin?.id || req.user?.id || null, 'release.revoke_buyers', 'Release', String(id), JSON.stringify(out), req.ip || null],
      ).catch(() => {});
      res.json({ success: true, ...out });
    } catch (e) { console.error('revoke-buyers:', e.message); res.status(500).json({ error: 'Erreur serveur' }); }
  });


  // ------------------------------------------------------------
  // 6. Nettoyage : fichiers envoyés mais jamais utilisés (plus de 24 h).
  // ------------------------------------------------------------
  const cleanup = async () => {
    if (!storageConfigured()) return;
    try {
      const { rows } = await pool.query(
        `SELECT id, bucket, key FROM "Upload" WHERE ((status IN ('PENDING','READY','REJECTED') AND "createdAt" < NOW() - INTERVAL '24 hours')
            OR (status = 'ORPHAN' AND "expiresAt" < NOW())) AND ${DRAFT_KEEP_SQL} LIMIT 200`,
      );
      for (const u of rows) {
        // eslint-disable-next-line no-await-in-loop
        if (await deleteObject(u.bucket, u.key).catch(() => false)) {
          // eslint-disable-next-line no-await-in-loop
          await pool.query(`UPDATE "Upload" SET status = 'DELETED' WHERE id = $1`, [u.id]);
        }
      }
      await pool.query(`DELETE FROM "AudioPrint" WHERE "uploadId" IN (SELECT id FROM "Upload" WHERE status IN ('DELETED','REJECTED'))`).catch(() => {});
      // Versions légères dont la pochette a été supprimée.
      const th = await pool.query(
        `SELECT t.id, t.bucket, t.key FROM "Upload" t JOIN "Upload" p ON p.id = t."parentId"
          WHERE t.kind = 'covthumb' AND t.status = 'ATTACHED' AND p.status IN ('DELETED','REJECTED') LIMIT 100`,
      );
      for (const u of th.rows) {
        // eslint-disable-next-line no-await-in-loop
        if (await deleteObject(u.bucket, u.key).catch(() => false)) await pool.query(`UPDATE "Upload" SET status = 'DELETED' WHERE id = $1`, [u.id]); // eslint-disable-line no-await-in-loop
      }
      if (rows.length) console.log(`🧹 ${rows.length} fichier(s) inutilisé(s) supprimé(s)`);
    } catch (e) {
      console.error('Erreur nettoyage:', e.message);
    }
  };
  setTimeout(cleanup, 60 * 1000);
  everyAligned(cleanup);

  // Jour J : les précommandes dont la date est arrivée deviennent publiques ; les ventes sont ajoutées au solde de l'artiste.
  const publishDuePreorders = async () => {
    try {
      const due = (await pool.query(
        `SELECT r.id, r.title, r."artistId", COALESCE(u."artistName", u.name) AS who FROM "Release" r JOIN "User" u ON u.id = r."artistId"
          WHERE r.status = 'PREORDER' AND r."releaseDate" <= (NOW() AT TIME ZONE 'UTC')::date`,
      )).rows;
      for (const r of due) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const up = await client.query(`UPDATE "Release" SET status = 'PUBLISHED', "reviewedAt" = NOW(), "updatedAt" = NOW() WHERE id = $1 AND status = 'PREORDER' RETURNING id`, [r.id]);
          if (!up.rows.length) { await client.query('ROLLBACK'); continue; }
          await client.query(`UPDATE "Song" SET status = 'ACCEPTED', "isVerified" = true, "updatedAt" = NOW() WHERE "releaseId" = $1`, [r.id]);
          await client.query(
            `INSERT INTO "LedgerEntry" ("artistId", "orderId", type, amount, note)
             SELECT o."artistId", o.id, 'SALE', o."artistShare", 'Précommande ' || o.ref || ' : ' || o.title || ' (sortie du projet)'
               FROM "Order" o WHERE o."releaseId" = $1 AND o.status = 'PAID' AND o."artistId" IS NOT NULL AND COALESCE(o."artistShare", 0) > 0
             ON CONFLICT DO NOTHING`, [r.id],
          );
          await client.query('COMMIT');
        } catch (e) {
          await client.query('ROLLBACK').catch(() => {});
          console.error('Sortie précommande:', e.message);
          continue;
        } finally { client.release(); }
        const buyers = (await pool.query('SELECT "userId" FROM "Entitlement" WHERE "releaseId" = $1', [r.id])).rows;
        for (const b of buyers) pushNotify(pool, b.userId, { type: 'purchase', title: 'Ta précommande est disponible', message: `« ${r.title} » vient de sortir : écoute-la dans Mes achats.`, link: '/achats', dedupeKey: `preorder-live:${r.id}` }).catch(() => {});
        notify(r.artistId, 'Ta précommande est sortie', `« ${r.title} » est publiée. Tes ventes ont été ajoutées à ton solde.`, '/revenus');
        notifyFollowers(pool, r.artistId, { title: 'Nouvelle sortie', message: `${r.who} a publié « ${r.title} ».`, link: `/release/${r.id}`, dedupeKey: `release:${r.id}` });
        announceCredits(pool, r.id, { sendEmail, frontendUrl, published: true }).catch(() => {});
        console.log(`🎵 Précommande publiée : ${r.title}`);
      }
    } catch (e) {
      console.error('Précommandes du jour:', e.message);
    }
  };
  setTimeout(publishDuePreorders, 45 * 1000);
  everyAligned(publishDuePreorders);
}
