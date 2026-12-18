// Thèmes des sorties (choisis par l'artiste), langues et mots reconnus par l'assistant pour recommander des titres.
import { cleanTagList } from './themesClean.js';

export const THEMES = ['Amour', 'Nostalgie', 'Famille', 'Mariage', 'Migration et exil', 'Foi et spiritualité', 'Fierté et culture', 'Amitié', 'Courage et réussite', 'Fête et danse', 'Société et conscience', 'Tristesse'];

export const THEMES_SCHEMA_SQL = `
ALTER TABLE "Release" ADD COLUMN IF NOT EXISTS themes TEXT[] NOT NULL DEFAULT '{}';
`;

export const cleanThemes = (input) => cleanTagList(input, THEMES, 3);

// Mots qui, dans une question, désignent un thème, une langue ou un genre.
export const THEME_WORDS = {
  Amour: ['amour', 'amoureux', 'amoureuse', 'love', 'romantique', 'romance', 'coeur', 'cœur', 'sentiments'],
  Nostalgie: ['nostalgie', 'nostalgique', 'souvenir', 'souvenirs', 'manque', 'pays natal', 'mal du pays', 'enfance'],
  Famille: ['famille', 'mere', 'mère', 'maman', 'pere', 'père', 'papa', 'parents', 'frere', 'frère', 'soeur', 'sœur', 'enfants'],
  Mariage: ['mariage', 'marier', 'noces', 'epoux', 'épouse', 'fiancailles', 'fiançailles'],
  'Migration et exil': ['migration', 'migrant', 'exil', 'diaspora', 'immigration', 'voyage', 'étranger', 'etranger', 'aventure'],
  'Foi et spiritualité': ['foi', 'religion', 'dieu', 'allah', 'priere', 'prière', 'spirituel', 'spiritualité', 'spiritualite', 'islam', 'gospel', 'louange'],
  'Fierté et culture': ['fierte', 'fierté', 'culture', 'tradition', 'traditions', 'identité', 'identite', 'racines', 'heritage', 'héritage', 'ancêtres', 'ancetres'],
  Amitié: ['amitié', 'amitie', 'amis', 'ami', 'fraternité', 'fraternite', 'solidarité', 'solidarite'],
  'Courage et réussite': ['courage', 'reussite', 'réussite', 'motivation', 'travail', 'ambition', 'lutte', 'battre', 'succès', 'succes', 'persévérance', 'perseverance'],
  'Fête et danse': ['fete', 'fête', 'danse', 'danser', 'ambiance', 'soiree', 'soirée', 'club', 'festif', 'faire la fete'],
  'Société et conscience': ['societe', 'société', 'conscient', 'conscience', 'politique', 'engage', 'engagé', 'jeunesse', 'injustice'],
  Tristesse: ['tristesse', 'triste', 'chagrin', 'peine', 'deuil', 'larmes', 'melancolie', 'mélancolie'],
};
export const LANGUAGE_WORDS = {
  Soninké: ['soninke', 'soninké', 'sarakole', 'sarakolé', 'soninkara'],
  Pulaar: ['pulaar', 'peul', 'peulh', 'fulfulde', 'poular', 'halpulaar'],
  Wolof: ['wolof'],
  Hassaniya: ['hassaniya', 'hassanya', 'hassaniyya'],
  Bambara: ['bambara', 'bamanankan', 'mandingue', 'malinké', 'malinke'],
  Français: ['francais', 'français', 'french'],
  Anglais: ['anglais', 'english'],
  Arabe: ['arabe', 'arabic'],
};
export const GENRE_WORDS = {
  'Rap / Hip-hop': ['rap', 'hip-hop', 'hip hop', 'hiphop', 'drill', 'trap'],
  'R&B / Soul': ['r&b', 'rnb', 'soul'],
  Afrobeat: ['afrobeat', 'afrobeats', 'afro'],
  Mbalax: ['mbalax'],
  Reggae: ['reggae'],
  Dancehall: ['dancehall'],
  Gospel: ['gospel'],
  'Musique traditionnelle': ['traditionnel', 'traditionnelle', 'traditionnelles', 'folklore', 'griot'],
  Pop: ['pop'],
  Jazz: ['jazz'],
  Rock: ['rock'],
  'Zouk / Kompa': ['zouk', 'kompa'],
  'Coupé-décalé': ['coupe-decale', 'coupé-décalé', 'coupe decale'],
  'Électro': ['electro', 'électro'],
  'Instrumental / Beat': ['instrumental', 'instrumentaux'],
};

// Un artiste peut changer les thèmes d'une de ses sorties à tout moment (liste fermée : pas besoin de validation).
export function registerThemeRoutes(app, { pool, authenticateToken }) {
  app.put('/api/releases/:id/themes', authenticateToken, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'Sortie invalide.' });
      const themes = cleanThemes(req.body?.themes);
      const r = await pool.query(`UPDATE "Release" SET themes = $1 WHERE id = $2 AND "artistId" = $3 RETURNING id, themes`, [themes, id, req.user.id]);
      if (!r.rows[0]) return res.status(404).json({ error: 'Sortie introuvable.' });
      res.json({ success: true, themes: r.rows[0].themes });
    } catch (e) {
      console.error('Thèmes de sortie:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });
}
