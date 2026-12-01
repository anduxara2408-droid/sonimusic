// Lien vers la page publique d'un compte selon son rôle.
export const profilePath = (role, id) => (role === 'ARTIST' ? `/artist/${id}` : role === 'LABEL' ? `/label/${id}` : `/user/${id}`);

export const ROLE_LABEL = { ARTIST: 'Artiste', LABEL: 'Label', BEATMAKER: 'Beatmaker', LISTENER: 'Auditeur', ADMIN: 'Administration' };
export const ROLE_BADGE = {
  ARTIST: 'bg-amber-500/15 text-amber-300',
  LABEL: 'bg-sky-500/15 text-sky-300',
  BEATMAKER: 'bg-fuchsia-500/15 text-fuchsia-300',
  LISTENER: 'bg-white/10 text-gray-300',
};
