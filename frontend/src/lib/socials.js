// Réseaux sociaux pris en charge (WhatsApp a son propre champ). Les logos sont dans components/social/SocialIcon.jsx.
export const SOCIAL_NETWORKS = [
  { key: 'facebook', label: 'Facebook', color: 'bg-[#1877f2]', placeholder: 'facebook.com/tapage ou identifiant' },
  { key: 'instagram', label: 'Instagram', color: 'bg-gradient-to-br from-[#f58529] via-[#dd2a7b] to-[#8134af]', placeholder: '@identifiant' },
  { key: 'tiktok', label: 'TikTok', color: 'bg-black ring-1 ring-white/30', placeholder: '@identifiant' },
  { key: 'youtube', label: 'YouTube', color: 'bg-[#ff0000]', placeholder: '@chaine ou lien' },
  { key: 'x', label: 'X (Twitter)', color: 'bg-black ring-1 ring-white/30', placeholder: '@identifiant' },
];

export const whatsappLink = (num, text = '') => {
  const digits = String(num || '').replace(/\D/g, '');
  return digits ? `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}` : null;
};
