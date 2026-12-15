// E-mails envoyés depuis l'administration : bienvenue personnalisée et message libre,
// à une personne, à un type de compte ou à tout le monde. Respecte la limite gratuite d'envoi.
import { welcomeAdminTpl, customAdminTpl } from './emails.js';
import { limits } from './health.js';

export const MAILING_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "MailingLog" (
  id           SERIAL PRIMARY KEY,
  "adminId"    INTEGER,
  template     TEXT NOT NULL,
  audience     TEXT NOT NULL,
  subject      TEXT NOT NULL DEFAULT '',
  total        INTEGER NOT NULL DEFAULT 0,
  sent         INTEGER NOT NULL DEFAULT 0,
  failed       INTEGER NOT NULL DEFAULT 0,
  status       TEXT NOT NULL DEFAULT 'RUNNING',
  "createdAt"  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "finishedAt" TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS "MailingSent" (
  "userId"   INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  template   TEXT NOT NULL,
  "logId"    INTEGER,
  "sentAt"   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("userId", template, "sentAt")
);
CREATE INDEX IF NOT EXISTS "MailingSent_user_idx" ON "MailingSent" ("userId", template);
`;

const ROLES = ['ARTIST', 'LABEL', 'LISTENER', 'BEATMAKER'];
const ROLE_FR = { ARTIST: 'Artistes', LABEL: 'Labels', LISTENER: 'Auditeurs', BEATMAKER: 'Beatmakers' };
const RESERVE = 30; // e-mails gardés pour les messages du système (confirmation, mot de passe)
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\r\n?/g, '\n').trim().slice(0, max);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function registerMailingRoutes(app, { pool, authenticateToken, requireAdmin, rateLimit, sendEmail, unsubUrl, publicApi }) {
  const guard = [authenticateToken, requireAdmin];
  const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => {
    console.error('Envois admin:', e.message);
    if (!res.headersSent) res.status(500).json({ error: 'Erreur serveur' });
  });
  let running = false;
  pool.query(`UPDATE "MailingLog" SET status = 'STOPPED', "finishedAt" = NOW() WHERE status = 'RUNNING'`).catch(() => {});

  const sentToday = async () => {
    const { rows } = await pool.query(`SELECT COALESCE((SELECT n FROM "DailyCounter" WHERE day = (NOW() AT TIME ZONE 'UTC')::date AND key = 'email'), 0)::int AS n`);
    return rows[0].n;
  };

  // Lit et vérifie le message demandé.
  const readMessage = (b) => {
    const template = b.template === 'custom' ? 'custom' : 'welcome';
    const m = { template, note: clean(b.note, 1200) };
    if (template === 'custom') {
      m.subject = clean(b.subject, 150);
      m.title = clean(b.title, 120) || m.subject;
      m.message = clean(b.message, 6000);
      m.ctaLabel = clean(b.ctaLabel, 40);
      m.ctaUrl = clean(b.ctaUrl, 400);
      if (m.subject.length < 3) return { error: 'Écris l’objet du message.' };
      if (m.message.length < 10) return { error: 'Écris le message (au moins 10 caractères).' };
      if (m.ctaUrl && !/^https:\/\/\S+$/.test(m.ctaUrl)) return { error: 'Le lien du bouton doit commencer par https://' };
      if (m.ctaUrl && !m.ctaLabel) return { error: 'Donne un texte au bouton.' };
    }
    return { m };
  };

  const build = (m, u, unsubscribeUrl) => {
    const name = u.artistName || u.name;
    return m.template === 'custom'
      ? customAdminTpl({ name, subject: m.subject, title: m.title, message: m.message, ctaLabel: m.ctaLabel, ctaUrl: m.ctaUrl, to: u.email, unsubscribeUrl })
      : welcomeAdminTpl({ name, role: u.role, note: m.note, to: u.email, unsubscribeUrl });
  };

  // Destinataires : une personne, des types de comptes, ou tout le monde.
  const recipients = async (audience, template, again = false) => {
    const a = audience || {};
    if (a.mode === 'user') {
      const id = Number(a.userId);
      if (!Number.isInteger(id)) return { error: 'Choisis un compte.' };
      const { rows } = await pool.query(
        `SELECT id, email, name, "artistName", role FROM "User" WHERE id = $1 AND "accountStatus" = 'ACTIVE' AND "emailVerified" = true`, [id]);
      if (!rows.length) return { error: 'Ce compte n’existe pas, est fermé ou n’a pas confirmé son e-mail.' };
      return { rows, group: false, label: `${rows[0].artistName || rows[0].name} (#${id})` };
    }
    let roles = ROLES;
    if (a.mode === 'roles') {
      roles = (Array.isArray(a.roles) ? a.roles : []).filter((r) => ROLES.includes(r));
      if (!roles.length) return { error: 'Choisis au moins un type de compte.' };
    } else if (a.mode !== 'all') return { error: 'Choisis à qui envoyer.' };
    const { rows: all } = await pool.query(
      `SELECT u.id, u.email, u.name, u."artistName", u.role,
              EXISTS (SELECT 1 FROM "MailingSent" s WHERE s."userId" = u.id AND s.template = 'welcome') AS done
         FROM "User" u
        WHERE u."accountStatus" = 'ACTIVE' AND u."emailVerified" = true AND u."emailNews" = true
          AND u.role = ANY($1::text[]) AND COALESCE(u.handle, '') <> 'sonimusic' AND u.email IS NOT NULL
        ORDER BY u.id`, [roles]);
    // La bienvenue n'est envoyée qu'une fois par personne, sauf si on demande de la renvoyer.
    const skip = template === 'welcome' && !again;
    const rows = skip ? all.filter((u) => !u.done) : all;
    return { rows, already: skip ? all.length - rows.length : 0, group: true, label: a.mode === 'all' ? 'Tout le monde' : roles.map((r) => ROLE_FR[r]).join(', ') };
  };

  app.get('/api/admin/mailing/find', ...guard, wrap(async (req, res) => {
    const q = clean(req.query.q, 80);
    if (q.length < 2) return res.json({ users: [] });
    const { rows } = await pool.query(
      `SELECT id, name, "artistName", handle, email, role, "emailVerified", "accountStatus",
              EXISTS (SELECT 1 FROM "MailingSent" s WHERE s."userId" = "User".id AND s.template = 'welcome') AS "welcomeSent"
         FROM "User"
        WHERE name ILIKE $1 OR "artistName" ILIKE $1 OR handle ILIKE $1 OR email ILIKE $1
        ORDER BY id DESC LIMIT 8`, [`%${q.replace(/[%_]/g, '')}%`]);
    res.json({ users: rows });
  }));

  app.get('/api/admin/mailing/user/:id', ...guard, wrap(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Compte invalide.' });
    const { rows } = await pool.query(
      `SELECT id, name, "artistName", handle, email, role, "emailVerified", "accountStatus",
              EXISTS (SELECT 1 FROM "MailingSent" s WHERE s."userId" = "User".id AND s.template = 'welcome') AS "welcomeSent"
         FROM "User" WHERE id = $1`, [id]);
    if (!rows.length) return res.status(404).json({ error: 'Compte introuvable.' });
    res.json({ user: rows[0] });
  }));

  app.post('/api/admin/mailing/preview', ...guard, wrap(async (req, res) => {
    const { m, error } = readMessage(req.body || {});
    if (error) return res.status(400).json({ error });
    const role = ROLES.includes(req.body?.role) ? req.body.role : 'ARTIST';
    const t = build(m, { name: 'Prénom', artistName: req.body?.sampleName ? clean(req.body.sampleName, 80) : 'Nom du destinataire', role, email: 'exemple@mail.com' }, '');
    res.json({ subject: t.subject, html: t.html });
  }));

  app.post('/api/admin/mailing/count', ...guard, wrap(async (req, res) => {
    const { m, error } = readMessage(req.body || {});
    if (error) return res.status(400).json({ error });
    const r = await recipients(req.body?.audience, m.template, req.body?.again === true);
    if (r.error) return res.status(400).json({ error: r.error });
    const L = limits().emailDay;
    const used = await sentToday();
    const room = Math.max(0, L - used - (r.group ? RESERVE : 0));
    const byRole = {};
    for (const u of r.rows) byRole[u.role] = (byRole[u.role] || 0) + 1;
    res.json({ count: r.rows.length, already: r.already || 0, label: r.label, group: r.group, room, used, limit: L, byRole, running });
  }));

  app.post('/api/admin/mailing/send', ...guard, rateLimit({ name: 'mailing-send', windowMs: 60 * 60 * 1000, max: 30 }), wrap(async (req, res) => {
    const { m, error } = readMessage(req.body || {});
    if (error) return res.status(400).json({ error });

    // Essai : un seul e-mail, à l'adresse de l'administrateur qui clique.
    if (req.body?.test) {
      const { rows } = await pool.query(`SELECT email, name, "artistName" FROM "User" WHERE id = $1`, [req.user.id]);
      if (!rows.length) return res.status(404).json({ error: 'Compte introuvable.' });
      const role = ROLES.includes(req.body?.role) ? req.body.role : 'ARTIST';
      const t = build(m, { ...rows[0], role }, '');
      const ok = await sendEmail({ to: rows[0].email, subject: `[Essai] ${t.subject}`, html: t.html });
      return res.json({ sent: Boolean(ok), to: rows[0].email });
    }

    if (running) return res.status(409).json({ error: 'Un envoi est déjà en cours. Attends qu’il se termine.' });
    const r = await recipients(req.body?.audience, m.template, req.body?.again === true);
    if (r.error) return res.status(400).json({ error: r.error });
    if (!r.rows.length) return res.status(400).json({ error: r.group ? (r.already ? 'Tout le monde a déjà reçu cette bienvenue. Coche « Renvoyer à ceux qui l’ont déjà reçue » pour la renvoyer.' : 'Personne à qui envoyer (désabonné ou compte non confirmé).') : 'Aucun destinataire.' });
    const used = await sentToday();
    const room = Math.max(0, limits().emailDay - used - (r.group ? RESERVE : 0));
    let list = r.rows;
    const max = Number(req.body?.max);
    if (Number.isInteger(max) && max > 0) list = list.slice(0, max);
    if (list.length > room) {
      return res.status(400).json({ error: `Trop d’e-mails pour aujourd’hui : ${list.length} à envoyer, ${room} possibles (limite gratuite). Choisis un seul type de compte, ou réessaie demain.` });
    }
    const subjectLine = m.template === 'custom' ? m.subject : build(m, { name: '', role: 'ARTIST', email: '' }, '').subject;
    const { rows: [log] } = await pool.query(
      `INSERT INTO "MailingLog" ("adminId", template, audience, subject, total) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [req.user.id, m.template, r.label, subjectLine, list.length]);
    running = true;
    res.json({ started: true, logId: log.id, total: list.length });

    (async () => {
      let sent = 0; let failed = 0;
      try {
        for (const u of list) {
          const t = build(m, u, r.group ? unsubUrl(u.id, publicApi) : '');
          let ok = false;
          try { ok = Boolean(await sendEmail({ to: u.email, subject: t.subject, html: t.html })); } catch { ok = false; }
          if (ok) {
            sent += 1;
            await pool.query(`INSERT INTO "MailingSent" ("userId", template, "logId") VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [u.id, m.template, log.id]).catch(() => {});
          } else failed += 1;
          if ((sent + failed) % 5 === 0) await pool.query(`UPDATE "MailingLog" SET sent = $2, failed = $3 WHERE id = $1`, [log.id, sent, failed]).catch(() => {});
          await sleep(600);
        }
      } finally {
        running = false;
        await pool.query(`UPDATE "MailingLog" SET sent = $2, failed = $3, status = 'DONE', "finishedAt" = NOW() WHERE id = $1`, [log.id, sent, failed]).catch(() => {});
      }
    })();
  }));

  app.get('/api/admin/mailing/log', ...guard, wrap(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT l.id, l.template, l.audience, l.subject, l.total, l.sent, l.failed, l.status, l."createdAt", l."finishedAt", COALESCE(u."artistName", u.name) AS "adminName"
         FROM "MailingLog" l LEFT JOIN "User" u ON u.id = l."adminId" ORDER BY l.id DESC LIMIT 30`);
    res.json({ logs: rows, running });
  }));
}
