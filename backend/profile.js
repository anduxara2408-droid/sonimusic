// Photo de profil envoyée depuis l'appareil (auditeur, artiste, label).
// Le navigateur recadre l'image en carré 512 px ; le serveur vérifie son vrai format
// avant de la déposer dans le stockage public. L'ancienne photo est supprimée.
import crypto from 'crypto';
import express from 'express';
import { Readable } from 'stream';
import { buckets, deleteObject, publicUrl, putStream, storageConfigured } from './s3.js';
import { parseImageHeader } from './media.js';

const MAX_AVATAR = 3 * 1024 * 1024;
const MIME = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

export function registerProfileRoutes(app, { pool, authenticateToken, rateLimit }) {
  const limiter = rateLimit({ name: 'avatar', windowMs: 60 * 60 * 1000, max: 20 });

  app.post('/api/users/avatar', authenticateToken, limiter,
    express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: MAX_AVATAR }),
    async (req, res) => {
      try {
        if (!storageConfigured()) return res.status(503).json({ error: 'Le stockage des photos est momentanément indisponible.' });
        const buf = req.body;
        if (!Buffer.isBuffer(buf) || buf.length < 100) return res.status(400).json({ error: 'Image manquante ou format non accepté (JPG, PNG ou WebP).' });
        const img = parseImageHeader(buf);
        if (!img || !MIME[img.format]) return res.status(400).json({ error: 'Ce fichier n’est pas une image JPG, PNG ou WebP valide.' });
        if (img.width && img.height && (img.width < 96 || img.height < 96)) return res.status(400).json({ error: 'Image trop petite (96 × 96 pixels minimum).' });

        const user = (await pool.query('SELECT id, "profilePic" FROM "User" WHERE id = $1', [req.user.id])).rows[0];
        if (!user) return res.status(404).json({ error: 'Compte introuvable' });

        const ext = img.format === 'jpeg' ? 'jpg' : img.format;
        const key = `avatars/u${user.id}/${crypto.randomBytes(12).toString('hex')}.${ext}`;
        const bucket = buckets().public;
        await putStream(bucket, key, Readable.from(buf), { contentType: MIME[img.format], contentLength: buf.length });
        const url = publicUrl(key);
        await pool.query('UPDATE "User" SET "profilePic" = $1, "updatedAt" = NOW() WHERE id = $2', [url, user.id]);

        // Suppression de l'ancienne photo si elle venait de notre stockage.
        const prefix = publicUrl(`avatars/u${user.id}/`);
        if (user.profilePic && user.profilePic.startsWith(prefix)) {
          const oldKey = decodeURIComponent(user.profilePic.slice(publicUrl('').length));
          deleteObject(bucket, oldKey).catch(() => {});
        }
        res.json({ success: true, profilePic: url });
      } catch (e) {
        console.error('Erreur photo de profil:', e.message);
        res.status(500).json({ error: 'Impossible d’enregistrer la photo. Réessaie.' });
      }
    });

  app.delete('/api/users/avatar', authenticateToken, async (req, res) => {
    try {
      const user = (await pool.query('SELECT id, "profilePic" FROM "User" WHERE id = $1', [req.user.id])).rows[0];
      if (!user) return res.status(404).json({ error: 'Compte introuvable' });
      await pool.query('UPDATE "User" SET "profilePic" = NULL, "updatedAt" = NOW() WHERE id = $1', [user.id]);
      const prefix = storageConfigured() ? publicUrl(`avatars/u${user.id}/`) : null;
      if (prefix && user.profilePic && user.profilePic.startsWith(prefix)) {
        deleteObject(buckets().public, decodeURIComponent(user.profilePic.slice(publicUrl('').length))).catch(() => {});
      }
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });
}
