// Le compte officiel DANBE MUSIC (identifiant @sonimusic, type label) a une interface réduite :
// pas de publication de sortie, de ventes, de certification, de parrainage ni d'achats.
export const isOfficialAccount = (user) => user?.role === 'LABEL' && user?.handle === 'sonimusic';
