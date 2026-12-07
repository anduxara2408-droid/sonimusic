import crypto from 'crypto';
import { notify } from './notify.js';

// Parrainage : un artiste invite un autre artiste. Quand l'invité publie sa première sortie validée,
// le parrain gagne 7 jours de certification (8 récompenses au maximum).
export const REFERRAL_DAYS = 7;
export const REFERRAL_CAP = 8;
const DAY_MS = 24 * 3600 * 1000;
const CREATOR_ROLES = ['ARTIST', 'LABEL', 'BEATMAKER'];

export const REFERRAL_SCHEMA_SQL = `
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "referralCode" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS user_referralcode_uq ON "User" ("referralCode") WHERE "referralCode" IS NOT NULL;
CREATE TABLE IF NOT EXISTS "Referral" (
  "inviteeId"  INTEGER PRIMARY KEY REFERENCES "User"(id) ON DELETE CASCADE,
  "referrerId" INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "rewardedAt" TIMESTAMPTZ,
  "createdAt"  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS referral_referrer_idx ON "Referral" ("referrerId");
`;

const newCode = () => crypto.randomBytes(5).toString('hex').toUpperCase();

export async function ensureCode(pool, userId) {
  const cur = (await pool.query('SELECT "referralCode" FROM "User" WHERE id = $1', [userId])).rows[0];
  if (!cur) return null;
  if (cur.referralCode) return cur.referralCode;
  for (let i = 0; i < 5; i += 1) {
    const code = newCode();
    const r = await pool.query(
      'UPDATE "User" SET "referralCode" = $2 WHERE id = $1 AND "referralCode" IS NULL AND NOT EXISTS (SELECT 1 FROM "User" WHERE "referralCode" = $2) RETURNING "referralCode"',
      [userId, code],
    ).catch(() => ({ rows: [] }));
    if (r.rows[0]) return r.rows[0].referralCode;
    const again = (await pool.query('SELECT "referralCode" FROM "User" WHERE id = $1', [userId])).rows[0];
    if (again?.referralCode) return again.referralCode;
  }
  return null;
}

// À l'inscription : relie l'invité à son parrain (code inconnu ou invalide = ignoré).
export async function linkReferral(pool, inviteeId, code) {
  const c = String(code || '').trim().toUpperCase();
  if (!/^[A-F0-9]{10}$/.test(c)) return false;
  const r = await pool.query(
    `INSERT INTO "Referral" ("inviteeId", "referrerId")
     SELECT $1, id FROM "User" WHERE "referralCode" = $2 AND id <> $1 AND "accountStatus" = 'ACTIVE'
     ON CONFLICT DO NOTHING RETURNING "inviteeId"`, [inviteeId, c],
  ).catch(() => ({ rows: [] }));
  return r.rows.length > 0;
}

// Appelé quand une sortie de l'invité devient publique. Ne récompense qu'une fois par invité.
export async function rewardReferrer(pool, inviteeId) {
  try {
    const claim = await pool.query(
      `UPDATE "Referral" SET "rewardedAt" = NOW() WHERE "inviteeId" = $1 AND "rewardedAt" IS NULL RETURNING "referrerId"`, [inviteeId],
    );
    const referrerId = claim.rows[0]?.referrerId;
    if (!referrerId) return false;
    const ref = (await pool.query('SELECT role, "accountStatus" FROM "User" WHERE id = $1', [referrerId])).rows[0];
    const count = (await pool.query('SELECT COUNT(*)::int AS n FROM "Referral" WHERE "referrerId" = $1 AND "rewardedAt" IS NOT NULL', [referrerId])).rows[0].n;
    if (!ref || !CREATOR_ROLES.includes(ref.role) || ref.accountStatus !== 'ACTIVE' || count > REFERRAL_CAP) return false;
    const now = Date.now();
    await pool.query(
      `INSERT INTO "BadgeSub" ("userId", kind, "activateAt", "endsAt")
       VALUES ($1, 'REFERRAL', $2, $3)
       ON CONFLICT ("userId") DO UPDATE SET
         "endsAt" = GREATEST("BadgeSub"."endsAt", $2) + ($4 || ' days')::interval,
         "activateAt" = CASE WHEN "BadgeSub"."endsAt" > $2 THEN "BadgeSub"."activateAt" ELSE $2 END,
         "expiredMailAt" = NULL, "updatedAt" = NOW()`,
      [referrerId, new Date(now), new Date(now + REFERRAL_DAYS * DAY_MS), String(REFERRAL_DAYS)],
    );
    await notify(pool, referrerId, {
      type: 'badge', title: `+${REFERRAL_DAYS} jours de certification offerts`,
      message: 'Un artiste que tu as invité vient de publier sa première sortie. Merci !', link: '/parrainage',
      dedupeKey: `referral-${inviteeId}`,
    });
    return true;
  } catch (e) {
    console.error('Parrainage:', e.message);
    return false;
  }
}

export function registerReferralRoutes(app, { pool, authenticateToken, frontendUrl }) {
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  app.get('/api/referral/me', authenticateToken, wrap(async (req, res) => {
    const me = (await pool.query('SELECT role FROM "User" WHERE id = $1', [req.user.id])).rows[0];
    if (!me || !CREATOR_ROLES.includes(me.role)) return res.json({ eligible: false });
    const code = await ensureCode(pool, req.user.id);
    const st = (await pool.query(
      `SELECT COUNT(*)::int AS invited, COUNT("rewardedAt")::int AS rewarded FROM "Referral" WHERE "referrerId" = $1`, [req.user.id],
    )).rows[0];
    const rewarded = Math.min(st.rewarded, REFERRAL_CAP);
    res.json({
      eligible: true, code, link: `${frontendUrl}/register?ref=${code}`,
      invited: st.invited, rewarded, cap: REFERRAL_CAP, daysPerReward: REFERRAL_DAYS, daysEarned: rewarded * REFERRAL_DAYS,
    });
  }));
}
