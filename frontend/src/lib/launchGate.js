// Pendant la page d'attente, un visiteur ne voit que la page « ouvre bientôt » (bouton WhatsApp, quelques infos) et peut créer un compte.
// Décide ce que voit une personne pendant la page d'attente : 'open' (le site), 'soon' (« ouvre bientôt ») ou 'wait' (on ne sait pas encore).
const OPEN = [/^\/register/, /^\/login/, /^\/forgot-password/, /^\/reset-password/, /^\/verify/, /^\/confirm-email-change/, /^\/auth\/callback/, /^\/cgu/, /^\/confidentialite/, /^\/mentions/, /^\/cookies/, /^\/conditions-de-vente/, /^\/contact/, /^\/verifier/];
// Un auditeur connecté n'a plus accès qu'aux étapes de son compte et aux pages légales.
const FLOWS = [/^\/choisir-type/, /^\/verify/, /^\/confirm-email-change/, /^\/auth\/callback/, /^\/reset-password/, /^\/cgu/, /^\/confidentialite/, /^\/mentions/, /^\/cookies/, /^\/contact/, /^\/verifier/];
const CREATORS = ['ARTIST', 'BEATMAKER', 'LABEL', 'ADMIN'];

// creators : quand la page d'attente est active, les artistes, beatmakers et labels entrent-ils quand même ? (oui par défaut ; l'admin entre toujours)
// officialId : identifiant du compte officiel, seule page de site qu'un auditeur connecté peut voir.
export function gateView({ gate, loading, isAuthenticated, role, pathname, creators = true, officialId = null }) {
  if (gate === null || loading) return 'wait';
  if (!gate) return 'open';
  if (isAuthenticated && (creators ? CREATORS : ['ADMIN']).includes(role)) return 'open';
  if (isAuthenticated && officialId && pathname === `/label/${officialId}`) return 'open';
  return (isAuthenticated ? FLOWS : OPEN).some((re) => re.test(pathname)) ? 'open' : 'soon';
}
