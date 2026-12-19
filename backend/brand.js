// Comptes officiels de DANBE MUSIC sur les réseaux sociaux : modifiables depuis l'administration,
// sans toucher au code. Un réseau sans lien n'est pas affiché sur le site.
export const BRAND_NETWORKS = {
  facebook: { label: 'Facebook', hosts: ['facebook.com', 'fb.com', 'fb.me'], build: (h) => `https://www.facebook.com/${h}` },
  instagram: { label: 'Instagram', hosts: ['instagram.com'], build: (h) => `https://www.instagram.com/${h}` },
  tiktok: { label: 'TikTok', hosts: ['tiktok.com'], build: (h) => `https://www.tiktok.com/@${h}` },
  youtube: { label: 'YouTube', hosts: ['youtube.com', 'youtu.be'], build: (h) => `https://www.youtube.com/@${h}` },
  x: { label: 'X (Twitter)', hosts: ['x.com', 'twitter.com'], build: (h) => `https://x.com/${h}` },
};

// Accepte un lien complet (https, du bon site) ou un simple identifiant (@DanbeMusic). Renvoie '' si vide, null si invalide.
export function cleanSocial(key, raw) {
  const net = BRAND_NETWORKS[key];
  const s = String(raw ?? '').trim().slice(0, 200);
  if (!net || !s) return '';
  if (/^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      const host = u.hostname.replace(/^(www|m|mobile)\./, '').toLowerCase();
      if (u.protocol !== 'https:' || !net.hosts.some((h) => host === h || host.endsWith(`.${h}`))) return null;
      return u.toString();
    } catch { return null; }
  }
  const handle = s.replace(/^@/, '');
  return /^[A-Za-z0-9._-]{2,60}$/.test(handle) ? net.build(handle) : null;
}

export function registerBrandRoutes(app, { pool, authenticateToken, requireAdmin }) {
  const A = [authenticateToken, requireAdmin];
  const load = async () => {
    const r = await pool.query(`SELECT value FROM "Setting" WHERE key = 'brandSocials'`).catch(() => ({ rows: [] }));
    const v = r.rows[0]?.value || {};
    return Object.fromEntries(Object.keys(BRAND_NETWORKS).map((k) => [k, typeof v[k] === 'string' ? v[k] : '']));
  };
  const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
    console.error('Erreur réseaux sociaux:', e.message);
    if (!res.headersSent) res.status(500).json({ error: 'Erreur serveur' });
  });

  // Public : seulement les réseaux dont le lien est renseigné.
  app.get('/api/social', wrap(async (req, res) => {
    const v = await load();
    res.set('Cache-Control', 'public, max-age=300');
    res.json(Object.entries(v).filter(([, url]) => url).map(([key, url]) => ({ key, label: BRAND_NETWORKS[key].label, url })));
  }));

  // Page d'attente avant le lancement : interrupteur dans l'administration (désactivé tant que rien n'est réglé).
  // enabled : page d'attente active. creators : les artistes, beatmakers et labels entrent quand même (par défaut oui).
  const gateState = async () => {
    const r = await pool.query(`SELECT value FROM "Setting" WHERE key = 'launchGate'`).catch(() => ({ rows: [] }));
    const v = r.rows[0]?.value || {};
    return { enabled: v.enabled === true, creators: v.creators !== false };
  };
  app.get('/api/site/gate', wrap(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(await gateState());
  }));
  app.get('/api/admin/site/gate', ...A, wrap(async (req, res) => res.json(await gateState())));
  app.put('/api/admin/site/gate', ...A, wrap(async (req, res) => {
    const cur = await gateState();
    const enabled = typeof req.body?.enabled === 'boolean' ? req.body.enabled : cur.enabled;
    const creators = typeof req.body?.creators === 'boolean' ? req.body.creators : cur.creators;
    await pool.query(`INSERT INTO "Setting" (key, value, "updatedAt") VALUES ('launchGate', $1, NOW()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = NOW()`, [JSON.stringify({ enabled, creators })]);
    await pool.query(
      `INSERT INTO "AuditLog" ("adminId", action, "targetType", "targetId", details, ip) VALUES ($1,$2,$3,$4,$5,$6)`,
      [req.user?.id || null, 'site.gate', 'Setting', 'launchGate', JSON.stringify({ enabled, creators }), req.ip || null],
    ).catch(() => {});
    res.json({ enabled, creators });
  }));

  // Mode maintenance : remplace le site par une page « nous revenons bientôt » pour tout le monde sauf l'admin.
  // enabled : actif. message : texte affiché (280 caractères au plus). until : retour prévu (date), facultatif.
  const maintState = async () => {
    const r = await pool.query(`SELECT value FROM "Setting" WHERE key = 'maintenance'`).catch(() => ({ rows: [] }));
    const v = r.rows[0]?.value || {};
    const until = v.until && !Number.isNaN(Date.parse(v.until)) ? new Date(v.until).toISOString() : null;
    return { enabled: v.enabled === true, message: String(v.message || '').slice(0, 280), until };
  };
  app.get('/api/site/maintenance', wrap(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(await maintState());
  }));
  app.get('/api/admin/site/maintenance', ...A, wrap(async (req, res) => res.json(await maintState())));
  app.put('/api/admin/site/maintenance', ...A, wrap(async (req, res) => {
    const cur = await maintState();
    const b = req.body || {};
    const enabled = typeof b.enabled === 'boolean' ? b.enabled : cur.enabled;
    const message = typeof b.message === 'string' ? b.message.trim().slice(0, 280) : cur.message;
    let until = cur.until;
    if ('until' in b) {
      if (!b.until) until = null;
      else if (Number.isNaN(Date.parse(b.until))) return res.status(400).json({ error: 'Date de retour invalide.' });
      else until = new Date(b.until).toISOString();
    }
    await pool.query(`INSERT INTO "Setting" (key, value, "updatedAt") VALUES ('maintenance', $1, NOW()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = NOW()`, [JSON.stringify({ enabled, message, until })]);
    await pool.query(
      `INSERT INTO "AuditLog" ("adminId", action, "targetType", "targetId", details, ip) VALUES ($1,$2,$3,$4,$5,$6)`,
      [req.user?.id || null, 'site.maintenance', 'Setting', 'maintenance', JSON.stringify({ enabled, until }), req.ip || null],
    ).catch(() => {});
    res.json({ enabled, message, until });
  }));

  app.get('/api/admin/social', ...A, wrap(async (req, res) => res.json({ links: await load(), networks: Object.fromEntries(Object.entries(BRAND_NETWORKS).map(([k, n]) => [k, n.label])) })));
  app.put('/api/admin/social', ...A, wrap(async (req, res) => {
    const b = req.body?.links || {};
    const out = {};
    for (const key of Object.keys(BRAND_NETWORKS)) {
      const v = cleanSocial(key, b[key]);
      if (v === null) return res.status(400).json({ error: `Lien ${BRAND_NETWORKS[key].label} invalide : colle l’adresse de la page (https) ou l’identifiant, par exemple @DanbeMusic.` });
      out[key] = v;
    }
    await pool.query(`INSERT INTO "Setting" (key, value, "updatedAt") VALUES ('brandSocials', $1, NOW()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = NOW()`, [JSON.stringify(out)]);
    await pool.query(
      `INSERT INTO "AuditLog" ("adminId", action, "targetType", "targetId", details, ip) VALUES ($1,$2,$3,$4,$5,$6)`,
      [req.user?.id || null, 'social.update', 'Setting', 'brandSocials', JSON.stringify({ filled: Object.keys(out).filter((k) => out[k]) }), req.ip || null],
    ).catch(() => {});
    res.json({ links: out });
  }));
}
