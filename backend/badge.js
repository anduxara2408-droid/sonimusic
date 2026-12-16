// Certification DANBE MUSIC (badge bleu) : essai gratuit de 7 jours, puis abonnement mensuel.
// Prix : 250 MRU le premier mois, 500 MRU chaque mois suivant. Paiement Bankily / Masrvi (même circuit que les achats).
// Tout s'active 30 minutes après l'essai ou le paiement confirmé. Le calcul est « paresseux » : le badge est actif
// si activateAt <= maintenant < endsAt, sans tâche de fond à la minute (la base de données gratuite doit pouvoir dormir).
import { notify as pushNotify } from './notify.js';
import { layout, para, box, list, hello, fmtDate, escapeHtmlEmail as esc } from './emails.js';
import { everyAligned } from './jobs.js';

export const BADGE_PRICE_FIRST = 250;
export const BADGE_PRICE_NEXT = 500;
export const TRIAL_DAYS = 7;
export const ACTIVATION_DELAY_MIN = 30;
const MONTH_MS = 30 * 24 * 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;
export const ELIGIBLE_ROLES = ['ARTIST', 'LABEL', 'BEATMAKER'];

export const BADGE_SCHEMA_SQL = `
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS kind TEXT;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "badgeMonths" INTEGER;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "founderNote" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "founderSince" TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS "BadgeSub" (
  id              SERIAL PRIMARY KEY,
  "userId"        INTEGER NOT NULL UNIQUE REFERENCES "User"(id) ON DELETE CASCADE,
  kind            TEXT NOT NULL DEFAULT 'TRIAL',
  "activateAt"    TIMESTAMPTZ NOT NULL,
  "endsAt"        TIMESTAMPTZ NOT NULL,
  "trialUsed"     BOOLEAN NOT NULL DEFAULT false,
  "paidMonths"    INTEGER NOT NULL DEFAULT 0,
  "remindedDays"  INTEGER NOT NULL DEFAULT 999,
  "remindersOff"  BOOLEAN NOT NULL DEFAULT false,
  "activatedMailAt" TIMESTAMPTZ,
  "expiredMailAt" TIMESTAMPTZ,
  "dripStep"      INTEGER NOT NULL DEFAULT 0,
  "createdAt"     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt"     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

// Expression SQL : le compte est-il certifié en ce moment ? (badge donné par l'équipe OU abonnement actif)
// L'abonnement ne suffit pas : l'identité doit aussi avoir été vérifiée par l'équipe (sauf badge donné directement par l'équipe).
export const certSql = (alias = 'u') => `(${alias}.verified OR ((${alias}."identityVerified" OR ${alias}."labelVerified") AND EXISTS (SELECT 1 FROM "BadgeSub" bs WHERE bs."userId" = ${alias}.id AND bs."activateAt" <= NOW() AND bs."endsAt" > NOW())))`;

// Utilisé par les autres modules (appels, vocaux, fichiers…) pour réserver une fonction aux comptes certifiés.
export const isCertified = async (pool, userId) => {
  if (!userId) return false;
  const r = await pool.query(`SELECT ${certSql('u')} AS ok FROM "User" u WHERE u.id = $1 AND u."accountStatus" = 'ACTIVE'`, [userId]).catch(() => ({ rows: [] }));
  return Boolean(r.rows[0]?.ok);
};

export const nextPrice = (paidMonths) => (Number(paidMonths) > 0 ? BADGE_PRICE_NEXT : BADGE_PRICE_FIRST);

// Appelé par le module de paiement, dans la transaction qui valide la commande.
export async function grantBadgeFromOrder(client, order) {
  const months = Math.max(1, Math.min(12, Number(order.badgeMonths) || 1));
  const cur = (await client.query('SELECT * FROM "BadgeSub" WHERE "userId" = $1 FOR UPDATE', [order.buyerId])).rows[0];
  const now = Date.now();
  let activateAt;
  let endsAt;
  if (cur && new Date(cur.endsAt).getTime() > now) {
    // Déjà actif (ou en attente d'activation) : on prolonge à la suite, sans nouveau délai.
    activateAt = new Date(cur.activateAt);
    endsAt = new Date(new Date(cur.endsAt).getTime() + months * MONTH_MS);
  } else {
    activateAt = new Date(now + ACTIVATION_DELAY_MIN * 60000);
    endsAt = new Date(activateAt.getTime() + months * MONTH_MS);
  }
  await client.query(
    `INSERT INTO "BadgeSub" ("userId", kind, "activateAt", "endsAt", "paidMonths")
     VALUES ($1, 'PAID', $2, $3, $4)
     ON CONFLICT ("userId") DO UPDATE SET kind = 'PAID', "activateAt" = $2, "endsAt" = $3, "paidMonths" = "BadgeSub"."paidMonths" + $4,
       "remindedDays" = 999, "expiredMailAt" = NULL, "dripStep" = CASE WHEN $5 THEN "BadgeSub"."dripStep" ELSE 0 END, "updatedAt" = NOW()`,
    [order.buyerId, activateAt, endsAt, months, Boolean(cur && new Date(cur.endsAt).getTime() > now)],
  );
  const idv = (await client.query('SELECT verified, "identityVerified", "labelVerified" FROM "User" WHERE id = $1', [order.buyerId])).rows[0] || {};
  return { identityMissing: !(idv.verified || idv.identityVerified || idv.labelVerified), activateAt, endsAt, months, extended: Boolean(cur && new Date(cur.endsAt).getTime() > now) };
}

export function registerBadgeRoutes(app, deps) {
  const { pool, authenticateToken, rateLimit, sendEmail, frontendUrl } = deps;
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const R = Object.fromEntries(['get', 'post'].map((m) => [m, (path, ...hs) => app[m](path, ...hs.map(wrap))]));
  const limiter = rateLimit({ name: 'badge', windowMs: 60 * 60 * 1000, max: 30 });
  const mail = (to, subject, opts) => sendEmail({ to, subject, html: layout({ preheader: opts.title, to, ...opts }) }).catch(() => {});
  const notify = (userId, title, message) => pushNotify(pool, userId, { type: 'badge', title, message, link: '/certification' });
  const url = `${frontendUrl}/certification`;

  const FEATURES = [
    'Badge bleu « compte certifié » à côté de ton nom, sur ton profil et partout sur le site',
    'Clé de sécurité et connexion par empreinte ou visage du téléphone',
    'Messages vocaux et envoi de fichiers entre comptes certifiés',
    'Appels audio dans le site avec les autres comptes certifiés',
  ];

  const user = async (id) => (await pool.query('SELECT id, email, name, "artistName", role, "emailVerified", "accountStatus", verified, "identityVerified", "labelVerified" FROM "User" WHERE id = $1', [id])).rows[0];
  const idOk = (u) => Boolean(u.identityVerified || u.labelVerified);
  const identityBlock = (u) => (idOk(u) || u.verified ? '' : box('<b>Dernière étape : vérifier ton identité.</b> Envoie ta pièce d’identité et un selfie depuis la page Certification. Ton badge s’affichera dès que l’équipe aura validé (sous 48 h ouvrées), et ta période gratuite ou payée ne commencera qu’à ce moment : tu ne perds aucun jour.', 'gold'));
  const nameOf = (u) => u.artistName || u.name;

  const view = (sub, u, idv) => {
    const now = Date.now();
    const activateAt = sub ? new Date(sub.activateAt).getTime() : 0;
    const endsAt = sub ? new Date(sub.endsAt).getTime() : 0;
    let status = 'NONE';
    if (sub) status = endsAt <= now ? 'EXPIRED' : activateAt > now ? 'PENDING' : 'ACTIVE';
    return {
      eligible: ELIGIBLE_ROLES.includes(u.role) && u.accountStatus === 'ACTIVE',
      role: u.role,
      emailVerified: Boolean(u.emailVerified),
      teamBadge: Boolean(u.verified),
      identity: { ok: idOk(u) || Boolean(u.verified), status: idv?.status || 'NONE', reason: idv?.status === 'REJECTED' ? idv.reason : null },
      status,
      kind: sub?.kind || null,
      activateAt: sub?.activateAt || null,
      endsAt: sub?.endsAt || null,
      daysLeft: status === 'ACTIVE' || status === 'PENDING' ? Math.max(0, Math.ceil((endsAt - Math.max(now, activateAt) - 60000) / DAY_MS)) : 0,
      trialAvailable: !sub?.trialUsed && !u.verified,
      paidMonths: sub?.paidMonths || 0,
      nextPrice: nextPrice(sub?.paidMonths || 0),
      remindersOff: Boolean(sub?.remindersOff),
      pricing: { first: BADGE_PRICE_FIRST, next: BADGE_PRICE_NEXT, trialDays: TRIAL_DAYS, activationMinutes: ACTIVATION_DELAY_MIN },
      features: FEATURES,
    };
  };

  R.get('/api/badge/me', authenticateToken, async (req, res) => {
    const u = await user(req.user.id);
    if (!u) return res.status(404).json({ error: 'Compte introuvable' });
    const sub = (await pool.query('SELECT * FROM "BadgeSub" WHERE "userId" = $1', [u.id])).rows[0];
    const idv = (await pool.query('SELECT status, reason FROM "LabelVerification" WHERE "labelId" = $1 ORDER BY id DESC LIMIT 1', [u.id])).rows[0];
    res.json(view(sub, u, idv));
  });

  // Essai gratuit de 7 jours (une seule fois par compte).
  R.post('/api/badge/trial', authenticateToken, limiter, async (req, res) => {
    const u = await user(req.user.id);
    if (!u || u.accountStatus !== 'ACTIVE') return res.status(403).json({ error: 'Compte indisponible' });
    if (!ELIGIBLE_ROLES.includes(u.role)) return res.status(403).json({ error: 'La certification est réservée aux artistes, labels et beatmakers.' });
    if (!u.emailVerified) return res.status(403).json({ error: 'Confirme d’abord ton adresse e-mail.' });
    if (u.verified) return res.status(400).json({ error: 'Ton compte est déjà certifié par l’équipe DANBE MUSIC.' });
    const activateAt = new Date(Date.now() + ACTIVATION_DELAY_MIN * 60000);
    const endsAt = new Date(activateAt.getTime() + TRIAL_DAYS * DAY_MS);
    const ins = await pool.query(
      `INSERT INTO "BadgeSub" ("userId", kind, "activateAt", "endsAt", "trialUsed") VALUES ($1,'TRIAL',$2,$3,true)
       ON CONFLICT ("userId") DO NOTHING RETURNING id`, [u.id, activateAt, endsAt],
    );
    if (!ins.rows.length) return res.status(409).json({ error: 'Tu as déjà utilisé ton essai gratuit. Tu peux t’abonner pour garder la certification.' });
    mail(u.email, `Ton essai gratuit de ${TRIAL_DAYS} jours est activé`, {
      badge: 'Certification', title: 'Ton essai gratuit est lancé', accent: 'blue',
      bodyHtml: hello(nameOf(u)) + para(`Ton essai gratuit de <b>${TRIAL_DAYS} jours</b> de la certification DANBE MUSIC est bien enregistré.`)
        + box(`Ton badge et toutes les fonctions s’activent dans <b>${ACTIVATION_DELAY_MIN} minutes</b> (vers ${fmtDate(activateAt)}).<br>L’essai se termine le <b>${fmtDate(endsAt)}</b>.`, 'blue')
        + identityBlock(u) + para('Pendant l’essai, tu as accès à :') + list(FEATURES)
        + para(`Nous t’enverrons un rappel 2 jours avant la fin. Pour garder ta certification ensuite : <b>${BADGE_PRICE_FIRST} MRU</b> le premier mois, puis <b>${BADGE_PRICE_NEXT} MRU</b> par mois. Tu peux arrêter quand tu veux, sans frais.`),
      cta: { label: 'Voir ma certification', url },
    });
    notify(u.id, 'Essai gratuit activé', `Ton badge s’active dans ${ACTIVATION_DELAY_MIN} minutes. Fin de l’essai : ${new Date(endsAt).toLocaleDateString('fr-FR')}.`);
    res.status(201).json(view((await pool.query('SELECT * FROM "BadgeSub" WHERE "userId" = $1', [u.id])).rows[0], u, null));
  });

  // Crée la commande d'abonnement (le paiement se fait ensuite sur la page /paiement/:ref, comme un achat).
  R.post('/api/badge/order', authenticateToken, limiter, async (req, res) => {
    const u = await user(req.user.id);
    if (!u || u.accountStatus !== 'ACTIVE') return res.status(403).json({ error: 'Compte indisponible' });
    if (!ELIGIBLE_ROLES.includes(u.role)) return res.status(403).json({ error: 'La certification est réservée aux artistes, labels et beatmakers.' });
    if (!u.emailVerified) return res.status(403).json({ error: 'Confirme d’abord ton adresse e-mail.' });
    const open = (await pool.query(
      `SELECT ref FROM "Order" WHERE "buyerId" = $1 AND kind = 'BADGE' AND (status = 'SUBMITTED' OR (status = 'PENDING' AND "expiresAt" > NOW())) ORDER BY id DESC LIMIT 1`, [u.id],
    )).rows[0];
    if (open) return res.json({ ref: open.ref, existing: true });
    const sub = (await pool.query('SELECT "paidMonths" FROM "BadgeSub" WHERE "userId" = $1', [u.id])).rows[0];
    const price = nextPrice(sub?.paidMonths || 0);
    const setting = (await pool.query(`SELECT value FROM "Setting" WHERE key = 'paymentMethods'`)).rows[0]?.value || {};
    if (!Object.values(setting).some((m) => m?.enabled && m?.number)) return res.status(503).json({ error: 'Le paiement est momentanément indisponible. Réessaie dans un instant ou écris au service client.' });
    const ALPH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let o;
    for (let i = 0; i < 5 && !o; i += 1) {
      const ref = `SMP-${Array.from(globalThis.crypto.getRandomValues(new Uint8Array(6)), (b) => ALPH[b % ALPH.length]).join('')}`;
      o = (await pool.query(
        `INSERT INTO "Order" (ref, "buyerId", title, amount, "expiresAt", kind, "badgeMonths")
         VALUES ($1,$2,$3,$4, NOW() + INTERVAL '30 minutes', 'BADGE', 1) ON CONFLICT (ref) DO NOTHING RETURNING ref`,
        [ref, u.id, 'Certification DANBE MUSIC · 1 mois', price],
      )).rows[0];
    }
    res.status(201).json({ ref: o.ref });
  });

  // Arrêter / reprendre les e-mails de rappel avant l'expiration.
  R.post('/api/badge/reminders', authenticateToken, async (req, res) => {
    await pool.query('UPDATE "BadgeSub" SET "remindersOff" = $1 WHERE "userId" = $2', [req.body?.on === false, req.user.id]);
    res.json({ success: true });
  });

  // ---------- Tâche horaire : e-mails d'activation, rappels, expiration, conseils ----------
  const tick = async () => {
    // 1) Badge activé : e-mail de bienvenue (une fois par période).
    const act = (await pool.query(
      `SELECT b.*, u.email, u.name, u."artistName" FROM "BadgeSub" b JOIN "User" u ON u.id = b."userId"
        WHERE b."activateAt" <= NOW() AND b."endsAt" > NOW() AND b."activatedMailAt" IS NULL AND u."accountStatus" = 'ACTIVE' AND (u."identityVerified" OR u."labelVerified") LIMIT 100`,
    )).rows;
    for (const b of act) {
      await pool.query('UPDATE "BadgeSub" SET "activatedMailAt" = NOW() WHERE id = $1 AND "activatedMailAt" IS NULL', [b.id]);
      mail(b.email, 'Ton badge certifié est activé', {
        badge: 'Certification', title: 'Bienvenue parmi les comptes certifiés', accent: 'blue',
        bodyHtml: hello(b.artistName || b.name) + para('Ton badge bleu est maintenant visible sur ton profil, et toutes les fonctions certifiées sont ouvertes.')
          + box(`Valable jusqu’au <b>${fmtDate(b.endsAt)}</b> (${b.kind === 'TRIAL' ? 'essai gratuit' : 'abonnement'}).`, 'blue')
          + para('Ce que tu peux faire dès maintenant :') + list(FEATURES),
        cta: { label: 'Ouvrir ma certification', url },
      });
      notify(b.userId, 'Ton badge certifié est activé', 'Toutes les fonctions certifiées sont ouvertes.');
    }
    // 2) Rappels avant la fin (essai : 2 jours ; abonnement : 7, 3 et 1 jours).
    const soon = (await pool.query(
      `SELECT b.*, u.email, u.name, u."artistName" FROM "BadgeSub" b JOIN "User" u ON u.id = b."userId"
        WHERE b."activateAt" <= NOW() AND b."endsAt" > NOW() AND b."endsAt" < NOW() + INTERVAL '7 days' AND b."remindersOff" = false AND (u."identityVerified" OR u."labelVerified") LIMIT 200`,
    )).rows;
    for (const b of soon) {
      const left = Math.ceil((new Date(b.endsAt).getTime() - Date.now()) / DAY_MS);
      const steps = b.kind === 'TRIAL' ? [2] : [7, 3, 1];
      const t = steps.filter((s) => left <= s && b.remindedDays > s).sort((x, y) => x - y)[0];
      if (!t) continue;
      await pool.query('UPDATE "BadgeSub" SET "remindedDays" = $1 WHERE id = $2', [t, b.id]);
      const price = nextPrice(b.paidMonths);
      mail(b.email, b.kind === 'TRIAL' ? `Ton essai se termine dans ${left} jour${left > 1 ? 's' : ''}` : `Ta certification expire dans ${left} jour${left > 1 ? 's' : ''}`, {
        badge: 'Certification', title: b.kind === 'TRIAL' ? 'Ton essai gratuit se termine bientôt' : 'Ta certification expire bientôt', accent: 'gold',
        bodyHtml: hello(b.artistName || b.name)
          + para(`${b.kind === 'TRIAL' ? 'Ton essai gratuit' : 'Ta certification'} se termine le <b>${fmtDate(b.endsAt)}</b>. Après cette date, ton badge bleu disparaît et les fonctions certifiées (clé de sécurité, appels, vocaux, fichiers) se ferment.`)
          + box(`Pour la garder : <b>${price} MRU</b> pour 1 mois${b.paidMonths > 0 ? '' : ' (tarif de lancement)'}, par Bankily ou Masrvi. Si tu paies avant la fin, les jours restants sont conservés.<br>Tout reste actif sans coupure : le mois suivant s’ajoute à la suite.`, 'gold'),
        cta: { label: 'Garder ma certification', url },
        afterCtaHtml: '',
      });
      notify(b.userId, 'Ta certification se termine bientôt', `Il reste ${left} jour${left > 1 ? 's' : ''}.`);
    }
    // 3) Expiration.
    const gone = (await pool.query(
      `SELECT b.*, u.email, u.name, u."artistName" FROM "BadgeSub" b JOIN "User" u ON u.id = b."userId"
        WHERE b."endsAt" <= NOW() AND b."expiredMailAt" IS NULL AND b."activatedMailAt" IS NOT NULL LIMIT 100`,
    )).rows;
    for (const b of gone) {
      await pool.query('UPDATE "BadgeSub" SET "expiredMailAt" = NOW(), "activatedMailAt" = NULL WHERE id = $1', [b.id]);
      mail(b.email, 'Ta certification a pris fin', {
        badge: 'Certification', title: 'Ta certification est terminée', accent: 'red',
        bodyHtml: hello(b.artistName || b.name) + para('Ton badge bleu et les fonctions certifiées sont maintenant fermés. Ta musique, tes fans et tes revenus ne changent pas.')
          + para(`Tu peux la réactiver à tout moment : <b>${nextPrice(b.paidMonths)} MRU</b> pour 1 mois. Tout se rouvre environ ${ACTIVATION_DELAY_MIN} minutes après la confirmation du paiement.`),
        cta: { label: 'Réactiver ma certification', url },
      });
      notify(b.userId, 'Certification terminée', 'Tu peux la réactiver à tout moment.');
    }
    // 4) Conseils après l'activation : jour 1 (sécurité), jour 3 (communication).
    const drip = (await pool.query(
      `SELECT b.*, u.email, u.name, u."artistName" FROM "BadgeSub" b JOIN "User" u ON u.id = b."userId"
        WHERE b."activateAt" <= NOW() AND b."endsAt" > NOW() AND b."dripStep" < 2 AND b."remindersOff" = false AND (u."identityVerified" OR u."labelVerified") LIMIT 100`,
    )).rows;
    for (const b of drip) {
      const days = (Date.now() - new Date(b.activateAt).getTime()) / DAY_MS;
      if (b.dripStep === 0 && days >= 1) {
        await pool.query('UPDATE "BadgeSub" SET "dripStep" = 1 WHERE id = $1', [b.id]);
        mail(b.email, 'Protège ton compte en 2 minutes', {
          badge: 'Sécurité', title: 'Active ta clé de sécurité', accent: 'blue',
          bodyHtml: hello(b.artistName || b.name) + para('Avec ta certification, tu peux te connecter avec l’empreinte ou le visage de ton téléphone, ou avec une clé de sécurité. Même si quelqu’un vole ton mot de passe, il ne pourra pas entrer.')
            + para('Ouvre « Paramètres », puis « Sécurité du compte ».'),
          cta: { label: 'Sécuriser mon compte', url: `${frontendUrl}/settings` },
        });
      } else if (b.dripStep <= 1 && days >= 3) {
        await pool.query('UPDATE "BadgeSub" SET "dripStep" = 2 WHERE id = $1', [b.id]);
        mail(b.email, 'Appels, vocaux et fichiers entre comptes certifiés', {
          badge: 'Certification', title: 'Parle avec les autres comptes certifiés', accent: 'blue',
          bodyHtml: hello(b.artistName || b.name) + para('Tu peux appeler un autre compte certifié depuis le site, lui envoyer un message vocal ou un fichier (beat, contrat, maquette). C’est le bon outil pour travailler avec un beatmaker ou un autre artiste.'),
          cta: { label: 'Ouvrir mes messages', url: `${frontendUrl}/messages` },
        });
      }
    }
  };
  if (!deps.disableJobs) everyAligned(() => tick().catch((e) => console.error('Tâche certification:', e.message)));
  return { tick, grantBadgeFromOrder, FEATURES };
}
