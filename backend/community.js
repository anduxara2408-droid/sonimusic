// Communauté d'un artiste ou d'un beatmaker : choisie une seule fois à la création du compte (facultatif).
// Ensuite seul l'administrateur peut la modifier, à la demande de l'artiste (service client).
export const COMMUNITIES = ['Soninké', 'Pulaar', 'Wolof', 'Hassaniya', 'Mandingue', 'Autre'];

// Renvoie la communauté si elle est dans la liste, sinon null (champ laissé vide).
export const cleanCommunity = (v) => {
  const s = String(v || '').trim();
  return COMMUNITIES.includes(s) ? s : null;
};

export const COMMUNITY_SCHEMA_SQL = `
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS community TEXT;
`;
