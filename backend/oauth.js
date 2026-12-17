// Connexion avec Google et Facebook (protocole OAuth 2, « code d'autorisation »).
// Aucune bibliothèque externe. Un bouton n'est actif que si ses clés sont renseignées sur Render.
//  Google   : GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
//  Facebook : FACEBOOK_APP_ID, FACEBOOK_APP_SECRET
// Adresse publique du serveur : PUBLIC_API_URL (par défaut https://api.sonimusic.online).
import { cleanCommunity } from './community.js';
import { saveDraft } from './roleRequests.js';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';

const PROVIDERS = {
  google: {
    id: () => process.env.GOOGLE_CLIENT_ID, secret: () => process.env.GOOGLE_CLIENT_SECRET,
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    extra: { scope: 'openid email profile', prompt: 'select_account' },
  },
  facebook: {
    id: () => process.env.FACEBOOK_APP_ID, secret: () => process.env.FACEBOOK_APP_SECRET,
    authUrl: 'https://www.facebook.com/v19.0/dialog/oauth',
    extra: { scope: 'email,public_profile' },
  },
};
const enabled = (p) => Boolean(PROVIDERS[p]?.id() && PROVIDERS[p]?.secret());
const apiBase = () => (process.env.PUBLIC_API_URL || 'https://api.sonimusic.online').replace(/\/+$/, '');
const redirectUri = (p) => `${apiBase()}/api/auth/oauth/${p}/callback`;

const CREATOR_ROLES = ['ARTIST', 'BEATMAKER', 'LABEL'];
const COOKIE = 'sm_oauth';
const readCookie = (req, name) => {
  const m = String(req.headers.cookie || '').split(';').map((s) => s.trim()).find((s) => s.startsWith(`${name}=`));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : '';
};
const safeEq = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

const fetchJson = async (url, opts) => {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(url, { ...opts, signal: ctl.signal });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error_description || j.error?.message || j.error || `HTTP ${r.status}`);
    return j;
  } finally { clearTimeout(t); }
};

// Profil vérifié {email, name} chez le fournisseur, à partir du code reçu.
async function fetchProfile(provider, code) {
  const id = PROVIDERS[provider].id(); const secret = PROVIDERS[provider].secret();
  if (provider === 'google') {
    const tok = await fetchJson('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: id, client_secret: secret, redirect_uri: redirectUri('google'), grant_type: 'authorization_code' }),
    });
    const me = await fetchJson('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${tok.access_token}` } });
    if (!me.email || me.email_verified !== true) throw Object.assign(new Error('email'), { code: 'email' });
    return { email: me.email, name: me.name || me.given_name || me.email.split('@')[0] };
  }
  const q = new URLSearchParams({ client_id: id, client_secret: secret, redirect_uri: redirectUri('facebook'), code });
  const tok = await fetchJson(`https://graph.facebook.com/v19.0/oauth/access_token?${q}`);
  const me = await fetchJson(`https://graph.facebook.com/me?${new URLSearchParams({ fields: 'id,name,email', access_token: tok.access_token })}`);
  if (!me.email) throw Object.assign(new Error('email'), { code: 'email' });
  return { email: me.email, name: me.name || me.email.split('@')[0] };
}

export function registerOAuthRoutes(app, deps) {
  const { pool, rateLimit, signToken, securityApi, accountDeps, assignHandle, recordSignup, linkReferral, normalizeEmail, frontendUrl, jwtSecret } = deps;
  const sign = (s) => crypto.createHmac('sha256', jwtSecret).update(`oauth:${s}`).digest('base64url');
  const toLogin = (res, err) => res.redirect(302, `${frontendUrl}/login?oauth_error=${encodeURIComponent(err)}`);

  // Codes à usage unique (60 s) échangés par la page du site contre la vraie session : le jeton ne passe jamais dans l'adresse.
  const handoff = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, v] of handoff) if (v.exp < now) handoff.delete(k); }, 60_000).unref();

  app.get('/api/auth/oauth/providers', (req, res) => {
    res.json({ google: enabled('google'), facebook: enabled('facebook') });
  });

  const startLimiter = rateLimit({ name: 'oauth-start', windowMs: 15 * 60 * 1000, max: 40 });
  app.get('/api/auth/oauth/:provider/start', startLimiter, (req, res) => {
    const p = req.params.provider;
    if (!PROVIDERS[p]) return res.status(404).end();
    if (!enabled(p)) return toLogin(res, 'indisponible');
    // Le cookie anti-falsification doit être posé sur la même adresse que celle où Google nous ramène.
    const want = new URL(apiBase()).host;
    if (String(req.headers.host || '').toLowerCase() !== want.toLowerCase()) return res.redirect(302, `${apiBase()}${req.originalUrl}`);
    const nonce = crypto.randomBytes(16).toString('hex');
    const ref = /^[A-Za-z0-9_-]{3,40}$/.test(String(req.query.ref || '')) ? String(req.query.ref) : '';
    // Type de compte choisi sur la page d'inscription (sans effet pour un compte déjà existant).
    const role = ['LISTENER', ...CREATOR_ROLES].includes(String(req.query.role)) ? String(req.query.role) : '';
    const an = String(req.query.artistName || '').trim().slice(0, 100);
    const ct = String(req.query.country || '').trim().slice(0, 100);
    const cm = cleanCommunity(req.query.community) || '';
    const payload = Buffer.from(JSON.stringify({ p, n: nonce, r: ref, ro: role, an, ct, cm, e: Date.now() + 10 * 60 * 1000 })).toString('base64url');
    const state = `${payload}.${sign(payload)}`;
    res.setHeader('Set-Cookie', `${COOKIE}=${nonce}; Max-Age=600; Path=/api/auth/oauth; HttpOnly; Secure; SameSite=Lax`);
    const q = new URLSearchParams({ client_id: PROVIDERS[p].id(), redirect_uri: redirectUri(p), response_type: 'code', state, ...PROVIDERS[p].extra });
    res.redirect(302, `${PROVIDERS[p].authUrl}?${q}`);
  });

  app.get('/api/auth/oauth/:provider/callback', startLimiter, async (req, res) => {
    const p = req.params.provider;
    if (!PROVIDERS[p] || !enabled(p)) return res.status(404).end();
    res.setHeader('Set-Cookie', `${COOKIE}=; Max-Age=0; Path=/api/auth/oauth; HttpOnly; Secure; SameSite=Lax`);
    try {
      if (req.query.error) return toLogin(res, 'annule');
      const [payload, sig] = String(req.query.state || '').split('.');
      if (!payload || !sig || !safeEq(sig, sign(payload))) return toLogin(res, 'etat');
      const st = JSON.parse(Buffer.from(payload, 'base64url').toString());
      if (st.p !== p || st.e < Date.now() || !safeEq(st.n, readCookie(req, COOKIE))) return toLogin(res, 'etat');
      const code = String(req.query.code || '');
      if (!code || code.length > 2000) return toLogin(res, 'echec');

      let prof;
      try { prof = await fetchProfile(p, code); } catch (e) { return toLogin(res, e.code === 'email' ? 'email' : 'echec'); }
      const email = normalizeEmail(prof.email);
      if (!email) return toLogin(res, 'email');

      let user = (await pool.query('SELECT * FROM "User" WHERE LOWER(email) = $1', [email])).rows[0];
      let askType = false;
      if (!user) {
        const name = String(prof.name || '').trim().slice(0, 100);
        const hash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
        // Même règles que le formulaire : un nom est obligatoire pour artiste, beatmaker et label (et le pays pour un label).
        const an = String(st.an || '').trim(); const ct = String(st.ct || '').trim();
        const wantedCreator = CREATOR_ROLES.includes(st.ro) && an.length >= 2 && (st.ro !== 'LABEL' || ct) ? st.ro : null;
        const wanted = 'LISTENER'; // un compte créateur s'ouvre sur demande, avec une preuve (voir roleRequests.js)
        user = (await pool.query(
          `INSERT INTO "User" (email, password, name, role, "artistName", country, "emailVerified", "passwordSet", community, "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, $5, $6, true, false, $7, NOW(), NOW()) RETURNING *`,
          [email, hash, name.length >= 2 ? name : email.split('@')[0], wanted, null, ct || null, null],
        )).rows[0];
        if (wantedCreator) await saveDraft(pool, user.id, { role: wantedCreator, artistName: an, community: st.cm, country: ct }).catch(() => {});
        askType = !wantedCreator && st.ro !== 'LISTENER'; // type non choisi ou incomplet : on le demande juste après
        await assignHandle(pool, { id: user.id, name: user.name, artistName: wantedCreator ? an : null }).catch(() => {});
        recordSignup(pool, user.id, req).catch(() => {});
        if (st.r) await linkReferral(pool, user.id, st.r).catch(() => {});
      } else if (user.emailVerified === false) {
        // L'adresse vient d'être confirmée par Google / Facebook.
        await pool.query('UPDATE "User" SET "emailVerified" = true WHERE id = $1', [user.id]);
      }

      const step = await securityApi.afterPassword(user, req);
      if (step.block) return toLogin(res, 'bloque');
      if (step.challenge) return toLogin(res, 'deuxetapes');
      const lifecycle = accountDeps?.onLogin ? await accountDeps.onLogin(user) : { restored: false };
      const key = crypto.randomBytes(24).toString('hex');
      handoff.set(key, {
        exp: Date.now() + 60_000,
        data: {
          success: true, token: signToken(user, step.deviceId), restored: lifecycle.restored, chooseType: user.passwordSet === false ? (askType ? 'all' : 'password') : false,
          user: { id: user.id, email: user.email, name: user.name, role: user.role, artistName: user.artistName || null, profilePic: user.profilePic || null },
        },
      });
      res.redirect(302, `${frontendUrl}/auth/callback?k=${key}`);
    } catch (e) {
      console.error('Connexion sociale:', e.message);
      toLogin(res, 'echec');
    }
  });

  app.post('/api/auth/oauth/exchange', rateLimit({ name: 'oauth-exchange', windowMs: 15 * 60 * 1000, max: 40 }), (req, res) => {
    const key = String(req.body?.key || '');
    const h = handoff.get(key);
    handoff.delete(key);
    if (!h || h.exp < Date.now()) return res.status(400).json({ error: 'Lien expiré. Recommence la connexion.' });
    res.json(h.data);
  });
}
