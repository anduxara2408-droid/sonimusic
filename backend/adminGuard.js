// Règles de sécurité communes à toutes les routes d'administration.
//  1) Session admin courte : au-delà de ADMIN_SESSION_HOURS (24 h par défaut) depuis la connexion, il faut se reconnecter.
//  2) Double vérification obligatoire si ADMIN_REQUIRE_2FA=1 (à activer APRÈS avoir réglé la double vérification sur le compte admin).
// Renvoie null si tout est bon, sinon { status, body } à renvoyer tel quel.
export async function adminPolicyError(pool, req) {
  const hours = Number(process.env.ADMIN_SESSION_HOURS) > 0 ? Number(process.env.ADMIN_SESSION_HOURS) : 24;
  const iat = Number(req.user?.iat);
  if (iat && Date.now() / 1000 - iat > hours * 3600) {
    return { status: 401, body: { error: 'Session administrateur expirée, reconnecte-toi.', code: 'ADMIN_SESSION_EXPIRED' } };
  }
  if (process.env.ADMIN_REQUIRE_2FA === '1') {
    const r = await pool.query('SELECT "twoFactorMethod" FROM "User" WHERE id = $1', [req.user?.id]);
    if (!r.rows[0]?.twoFactorMethod) {
      return { status: 403, body: { error: 'Active la double vérification sur ton compte (Paramètres, Sécurité) pour utiliser l’administration.', code: 'ADMIN_2FA_REQUIRED' } };
    }
  }
  return null;
}
