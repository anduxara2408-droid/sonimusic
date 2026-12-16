// Pages de partage : donnent aux aperçus WhatsApp, Facebook, Telegram… le titre, la pochette et la description,
// puis renvoient le visiteur vers la vraie page du site. (Le site est une application sans rendu serveur :
// les robots d'aperçu ne lisent pas le JavaScript, donc cette page leur fournit les informations.)
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toId = (v) => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : null; };
const cut = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const KIND = { SINGLE: 'Single', EP: 'EP', MIXTAPE: 'Mixtape', ALBUM: 'Album' };

export function registerShareRoutes(app, { pool, rateLimit, frontendUrl, publicApiUrl }) {
  const limiter = rateLimit({ name: 'share-page', windowMs: 60_000, max: 120 });
  const absolute = (p) => {
    if (!p) return `${frontendUrl}/images/logo-danbe.jpg`;
    if (/^https?:\/\//i.test(p)) return p;
    return `${p.startsWith('/api/') ? publicApiUrl : frontendUrl}${p.startsWith('/') ? '' : '/'}${p}`;
  };

  const find = {
    song: async (id) => {
      const s = (await pool.query(
        `SELECT s.title, s."coverArt", s.description, COALESCE(u."artistName", u.name) AS who, u."profilePic"
           FROM "Song" s JOIN "User" u ON u.id = s."artistId" WHERE s.id = $1 AND s.status = 'ACCEPTED'`, [id],
      )).rows[0];
      return s && { path: `/song/${id}`, title: `${s.title} · ${s.who}`, desc: cut(s.description, 160) || `Écoute « ${s.title} » de ${s.who} sur DANBE MUSIC.`, image: s.coverArt || s.profilePic };
    },
    release: async (id) => {
      const r = (await pool.query(
        `SELECT r.title, r.kind, r."coverUrl", r.description, COALESCE(r."primaryArtist", u."artistName", u.name) AS who
           FROM "Release" r JOIN "User" u ON u.id = r."artistId" WHERE r.id = $1 AND r.status = 'PUBLISHED'`, [id],
      )).rows[0];
      return r && { path: `/release/${id}`, title: `${r.title} · ${r.who}`, desc: cut(r.description, 160) || `${KIND[r.kind] || 'Projet'} de ${r.who} sur DANBE MUSIC.`, image: r.coverUrl };
    },
    beat: async (id) => {
      const b = (await pool.query(
        `SELECT b.title, b.genre, b.bpm, b."coverUploadId", COALESCE(u."artistName", u.name) AS who
           FROM "Beat" b JOIN "User" u ON u.id = b."beatmakerId" WHERE b.id = $1 AND b.status IN ('PUBLISHED','SOLD')`, [id],
      )).rows[0];
      return b && { path: `/beat/${id}`, title: `${b.title} · Beat de ${b.who}`, desc: `Beat ${[b.genre, b.bpm && `${b.bpm} BPM`].filter(Boolean).join(' · ')} à écouter et acheter sur DANBE MUSIC.`, image: b.coverUploadId ? `/api/media/${b.coverUploadId}` : null };
    },
    account: async (id) => {
      const u = (await pool.query(
        `SELECT role, COALESCE("artistName", name) AS who, "profilePic", bio FROM "User" WHERE id = $1 AND "accountStatus" = 'ACTIVE' AND role <> 'ADMIN'`, [id],
      )).rows[0];
      if (!u) return null;
      const path = u.role === 'ARTIST' ? `/artist/${id}` : u.role === 'LABEL' ? `/label/${id}` : `/user/${id}`;
      return { path, title: `${u.who} sur DANBE MUSIC`, desc: cut(u.bio, 160) || `Découvre ${u.who} sur DANBE MUSIC.`, image: u.profilePic };
    },
  };

  app.get('/share/:kind/:id', limiter, async (req, res) => {
    const fn = find[req.params.kind];
    const id = toId(req.params.id);
    let item = null;
    try { item = fn && id ? await fn(id) : null; } catch (e) { console.error('Erreur page de partage:', e.message); }
    if (!item) return res.redirect(302, frontendUrl);
    const url = `${frontendUrl}${item.path}`;
    const image = absolute(item.image);
    res.set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' });
    res.send(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(item.title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="${esc(item.desc)}">
<meta property="og:site_name" content="DANBE MUSIC"><meta property="og:type" content="website">
<meta property="og:title" content="${esc(item.title)}"><meta property="og:description" content="${esc(item.desc)}">
<meta property="og:image" content="${esc(image)}"><meta property="og:url" content="${esc(url)}"><meta property="og:locale" content="fr_FR">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(item.title)}"><meta name="twitter:description" content="${esc(item.desc)}"><meta name="twitter:image" content="${esc(image)}">
<link rel="canonical" href="${esc(url)}">
<meta http-equiv="refresh" content="0;url=${esc(url)}">
</head><body style="background:#0c0b0a;color:#fff;font-family:sans-serif;text-align:center;padding:3rem 1rem">
<p>Ouverture de DANBE MUSIC…</p><p><a style="color:#f59e0b" href="${esc(url)}">Continuer</a></p>
<script>location.replace(${JSON.stringify(url).replace(/</g, '\\u003c')});</script></body></html>`);
  });

  // Plan du site pour Google : pages fixes + titres, projets, beats et profils publics (mis en cache 1 h).
  let sitemapCache = { at: 0, xml: '' };
  const STATIC = [['', 'daily', '1.0'], ['/discover', 'daily', '0.9'], ['/top', 'daily', '0.8'], ['/radio', 'daily', '0.8'], ['/beats', 'daily', '0.8'], ['/boutique', 'daily', '0.8'], ['/albums', 'weekly', '0.7'], ['/artists', 'weekly', '0.7'], ['/actualites', 'weekly', '0.6'], ['/about', 'monthly', '0.5'], ['/artistes-labels', 'monthly', '0.5'], ['/rejoindre', 'monthly', '0.6'], ['/contact', 'monthly', '0.4'], ['/cgu', 'yearly', '0.3'], ['/conditions-de-vente', 'yearly', '0.3'], ['/confidentialite', 'yearly', '0.3']];
  app.get('/sitemap.xml', rateLimit({ name: 'sitemap', windowMs: 60_000, max: 30 }), async (req, res) => {
    try {
      if (!sitemapCache.xml || Date.now() - sitemapCache.at > 3_600_000) {
        const q = (sql) => pool.query(sql).then((r) => r.rows).catch(() => []);
        const [songs, releases, beats, accounts] = await Promise.all([
          q(`SELECT id FROM "Song" WHERE status = 'ACCEPTED' ORDER BY id DESC LIMIT 20000`),
          q(`SELECT id FROM "Release" WHERE status = 'PUBLISHED' ORDER BY id DESC LIMIT 10000`),
          q(`SELECT id FROM "Beat" WHERE status IN ('PUBLISHED','SOLD') ORDER BY id DESC LIMIT 10000`),
          q(`SELECT id, role FROM "User" WHERE "accountStatus" = 'ACTIVE' AND role IN ('ARTIST','LABEL','BEATMAKER') ORDER BY id DESC LIMIT 10000`),
        ]);
        const urls = STATIC.map(([p, f, pr]) => [p, f, pr]);
        songs.forEach((r) => urls.push([`/song/${r.id}`, 'weekly', '0.7']));
        releases.forEach((r) => urls.push([`/release/${r.id}`, 'weekly', '0.7']));
        beats.forEach((r) => urls.push([`/beat/${r.id}`, 'weekly', '0.6']));
        accounts.forEach((r) => urls.push([r.role === 'LABEL' ? `/label/${r.id}` : r.role === 'ARTIST' ? `/artist/${r.id}` : `/user/${r.id}`, 'weekly', '0.6']));
        sitemapCache = {
          at: Date.now(),
          xml: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([p, f, pr]) => `<url><loc>${esc(frontendUrl + p)}</loc><changefreq>${f}</changefreq><priority>${pr}</priority></url>`).join('\n')}\n</urlset>`,
        };
      }
      res.set({ 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' }).send(sitemapCache.xml);
    } catch (e) { console.error('Erreur sitemap:', e.message); res.status(500).end(); }
  });
}
