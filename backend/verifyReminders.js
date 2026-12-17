// Rappels pour les comptes dont l'adresse e-mail n'est pas confirmée :
//  - 60 secondes après l'inscription : un petit rappel avec le même lien que le premier e-mail (une seule fois) ;
//  - 3 jours après : les nouveautés et une invitation douce à confirmer (une seule fois, tâche horaire alignée).
// Dès la confirmation, l'e-mail de bienvenue part tout de suite (voir /api/auth/verify).
import { everyAligned } from './jobs.js';
import { verifyReminderTpl, verifyNudgeTpl } from './emails.js';

const DAY = 24 * 60 * 60 * 1000;
export const REMIND_DELAY_MS = 60 * 1000;
export const NUDGE_AFTER_DAYS = 3;

export const VERIFY_REMINDERS_SCHEMA_SQL = `
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "verifyRemind1At" TIMESTAMPTZ;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "verifyRemind2At" TIMESTAMPTZ;
`;

export function registerVerifyReminders({ pool, sendEmail, issueVerifyLink, latestNews, unsubUrl, publicApi, emailRoom, disableJobs = false }) {
  // Rappel de 60 secondes : appelé juste après l'envoi du premier e-mail, avec le lien déjà envoyé.
  const scheduleReminder = (user, url) => {
    const t = setTimeout(async () => {
      try {
        const { rows } = await pool.query(
          `UPDATE "User" SET "verifyRemind1At" = NOW()
            WHERE id = $1 AND "emailVerified" = false AND "accountStatus" = 'ACTIVE' AND "verifyRemind1At" IS NULL
        RETURNING email, name, "artistName", role`, [user.id],
        );
        const u = rows[0];
        if (!u) return; // déjà confirmé, ou rappel déjà envoyé
        await sendEmail({ to: u.email, ...verifyReminderTpl({ name: u.artistName || u.name, role: u.role, url }) });
      } catch (e) { console.error('Rappel de confirmation:', e.message); }
    }, REMIND_DELAY_MS);
    t.unref?.();
  };

  // Rappel de 3 jours : comptes non confirmés inscrits depuis 3 à 14 jours, un seul e-mail par compte.
  const nudgeTick = async () => {
    const room = Math.min(20, await emailRoom());
    if (room <= 0) return;
    const { rows } = await pool.query(
      `SELECT id, email, name, "artistName", role FROM "User"
        WHERE "emailVerified" = false AND "accountStatus" = 'ACTIVE' AND "emailNews" = true AND "verifyRemind2At" IS NULL
          AND "createdAt" < NOW() - ($1 || ' days')::interval AND "createdAt" > NOW() - INTERVAL '14 days'
        ORDER BY id LIMIT $2`, [String(NUDGE_AFTER_DAYS), room],
    );
    if (!rows.length) return;
    const items = await latestNews(new Date(Date.now() - 7 * DAY), 4).catch(() => []);
    for (const u of rows) {
      try {
        await pool.query('UPDATE "User" SET "verifyRemind2At" = NOW() WHERE id = $1', [u.id]);
        const url = await issueVerifyLink(u, 7 * DAY);
        await sendEmail({ to: u.email, ...verifyNudgeTpl({ name: u.artistName || u.name, to: u.email, url, items, unsubscribeUrl: unsubUrl(u.id, publicApi) }) });
      } catch (e) { console.error('Relance de confirmation', u.id, e.message); }
      await new Promise((r) => setTimeout(r, 600)); // ménage la limite d'envoi
    }
  };

  if (!disableJobs) everyAligned(() => nudgeTick().catch((e) => console.error('Tâche relance confirmation:', e.message)));
  return { scheduleReminder, nudgeTick };
}
