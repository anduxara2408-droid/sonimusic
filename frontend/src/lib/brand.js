// Informations publiques de DANBE MUSIC (pied de page, contact, mentions légales).
export const CONTACT_EMAIL = 'contact@sonimusic.online';
export const ADDRESS = { line1: 'Basra, BP 5118', line2: 'Nouakchott, Mauritanie' };
export const ADDRESS_ONE_LINE = `${ADDRESS.line1}, ${ADDRESS.line2}`;
export const WHATSAPP_CHANNEL = 'https://whatsapp.com/channel/0029Vb8ttQY0bIdluuMJU52S';
export const PHONES = [
  { country: 'Mauritanie', numbers: ['+222 49 03 76 97', '+222 31 03 76 97'] },
  { country: 'Sénégal', numbers: ['+221 78 188 35 40'] },
];
export const telHref = (n) => `tel:${n.replace(/[^+\d]/g, '')}`;
