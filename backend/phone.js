// Numéro de téléphone : facultatif, avec indicatif du pays. Stocké au format international (ex. +22236123456).
// Le consentement à être contacté est une case à part ("phoneContactOk"). Visible uniquement par l'administration.
export const PHONE_COUNTRIES = [
  { code: 'MR', dial: '222', len: [8] },
  { code: 'SN', dial: '221', len: [9] },
  { code: 'ML', dial: '223', len: [8] },
  { code: 'FR', dial: '33', len: [9] },
  { code: 'US', dial: '1', len: [10] },
  { code: 'CA', dial: '1', len: [10] },
  { code: 'GM', dial: '220', len: [7] },
  { code: 'GN', dial: '224', len: [9] },
  { code: 'CI', dial: '225', len: [10] },
  { code: 'GA', dial: '241', len: [7, 8] },
  { code: 'ES', dial: '34', len: [9] },
  { code: 'IT', dial: '39', len: [9, 10] },
  { code: 'BE', dial: '32', len: [8, 9] },
  { code: 'GB', dial: '44', len: [10] },
  { code: 'DE', dial: '49', len: [10, 11] },
  { code: 'OTHER', dial: '', len: [6, 14] },
];

export const PHONE_SCHEMA_SQL = `
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "phoneCountry" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "phoneContactOk" BOOLEAN NOT NULL DEFAULT false;
`;

// Renvoie { value: { phone, phoneCountry, phoneContactOk } }, { value: null } (champ vide) ou { error }.
export function cleanPhone(country, national, contactOk) {
  const raw = String(national ?? '').replace(/[\s.\-()]/g, '');
  if (!raw) return { value: null };
  const c = PHONE_COUNTRIES.find((x) => x.code === String(country || '').toUpperCase());
  if (!c) return { error: 'Choisis le pays de ton numéro.' };
  let digits = raw;
  if (c.code === 'OTHER') {
    // « Autre pays » : le numéro est saisi avec son indicatif, par exemple +34612345678.
    if (!/^\+\d{6,14}$/.test(digits)) return { error: 'Pour un autre pays, écris le numéro complet avec l’indicatif, par exemple +34612345678.' };
    return { value: { phone: digits, phoneCountry: 'OTHER', phoneContactOk: Boolean(contactOk) } };
  }
  if (!/^\d+$/.test(digits)) return { error: 'Le numéro ne doit contenir que des chiffres.' };
  if (c.code === 'FR' && digits.startsWith('0')) digits = digits.slice(1); // 06 12 34 56 78 devient 6 12 34 56 78
  if (!c.len.includes(digits.length)) return { error: `Numéro incorrect pour ce pays : ${c.len.join(' ou ')} chiffres attendus (sans l’indicatif).` };
  return { value: { phone: `+${c.dial}${digits}`, phoneCountry: c.code, phoneContactOk: Boolean(contactOk) } };
}
