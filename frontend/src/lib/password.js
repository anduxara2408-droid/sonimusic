// Même règle que backend/password.js : mot de passe solide obligatoire.
const COMMON = ['password', 'motdepasse', 'azerty', 'qwerty', 'sonimusic', 'soninke', 'mauritanie', 'nouakchott', 'bismillah', 'iloveyou', 'admin', 'welcome', '123456789', '0123456789'];

export function passwordProblem(password) {
  if (typeof password !== 'string') return 'Mot de passe invalide.';
  if (password.length < 10) return 'Le mot de passe doit contenir au moins 10 caractères.';
  if (password.length > 72) return 'Le mot de passe ne doit pas dépasser 72 caractères.';
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password)) return 'Le mot de passe doit contenir une majuscule et une minuscule.';
  if (!/\d/.test(password)) return 'Le mot de passe doit contenir au moins un chiffre.';
  const low = password.toLowerCase();
  if (COMMON.some((w) => low.includes(w)) || /^(.)\1+$/.test(password)) return 'Ce mot de passe est trop facile à deviner. Choisis-en un autre.';
  return null;
}

export const PASSWORD_HINT = '10 caractères minimum, avec une majuscule, une minuscule et un chiffre.';
