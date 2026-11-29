// Réseaux sociaux pris en charge (libellés et couleurs, sans logos de marque).
export const SOCIAL_NETWORKS = [
  { key: 'facebook', label: 'Facebook', short: 'f', color: 'bg-[#1877f2]', placeholder: 'facebook.com/tapage ou identifiant' },
  { key: 'instagram', label: 'Instagram', short: 'IG', color: 'bg-gradient-to-br from-[#f58529] via-[#dd2a7b] to-[#8134af]', placeholder: '@identifiant' },
  { key: 'youtube', label: 'YouTube', short: 'YT', color: 'bg-[#ff0000]', placeholder: '@chaine ou lien' },
  { key: 'tiktok', label: 'TikTok', short: 'TT', color: 'bg-black ring-1 ring-white/30', placeholder: '@identifiant' },
  { key: 'snapchat', label: 'Snapchat', short: 'SC', color: 'bg-[#fffc00] text-black', placeholder: 'identifiant' },
  { key: 'x', label: 'X (Twitter)', short: 'X', color: 'bg-black ring-1 ring-white/30', placeholder: '@identifiant' },
  { key: 'spotify', label: 'Spotify', short: 'SP', color: 'bg-[#1db954]', placeholder: 'Lien de ta page artiste' },
  { key: 'audiomack', label: 'Audiomack', short: 'AM', color: 'bg-[#ffa200] text-black', placeholder: 'identifiant ou lien' },
  { key: 'boomplay', label: 'Boomplay', short: 'BP', color: 'bg-[#1e8cff]', placeholder: 'Lien de ta page' },
  { key: 'soundcloud', label: 'SoundCloud', short: 'SC', color: 'bg-[#ff5500]', placeholder: 'identifiant ou lien' },
];

export const whatsappLink = (num, text = '') => {
  const digits = String(num || '').replace(/\D/g, '');
  return digits ? `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}` : null;
};
