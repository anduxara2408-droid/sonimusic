import React from 'react';
import { PHONE_COUNTRIES } from '../lib/phoneCountries';

// Numéro de téléphone facultatif : pays (drapeau + indicatif), numéro, et case de consentement séparée.
// value = { phoneCountry, phone, phoneContactOk } ; le numéro est saisi sans l'indicatif (sauf « Autre pays »).
const PhoneField = ({ value, onChange, inputClass }) => {
  const c = PHONE_COUNTRIES.find((x) => x.code === value.phoneCountry) || PHONE_COUNTRIES[0];
  return (
    <div>
      <div className="flex gap-2">
        <select value={c.code} onChange={(e) => onChange({ ...value, phoneCountry: e.target.value })} aria-label="Pays du numéro" className={`${inputClass} w-[9.5rem] shrink-0`}>
          {PHONE_COUNTRIES.map((x) => <option key={x.code} value={x.code}>{x.flag} {x.dial || x.name}</option>)}
        </select>
        <input type="tel" inputMode="tel" autoComplete="tel-national" maxLength={20} value={value.phone} onChange={(e) => onChange({ ...value, phone: e.target.value })} className={`${inputClass} min-w-0 flex-1`} placeholder={c.hint} aria-label="Numéro de téléphone" />
      </div>
      {value.phone.trim() && (
        <label className="mt-2 flex items-start gap-2 text-xs text-gray-300">
          <input type="checkbox" checked={value.phoneContactOk} onChange={(e) => onChange({ ...value, phoneContactOk: e.target.checked })} className="mt-0.5 accent-amber-500" />
          <span>J’accepte d’être contacté par WhatsApp, SMS ou appel au sujet de DANBE MUSIC (nouveautés, groupes). Sans cette case, personne ne t’écrira.</span>
        </label>
      )}
      <p className="mt-1 text-xs text-gray-500">Facultatif. Jamais affiché sur ton profil, jamais vendu. Tu peux le modifier ou le supprimer à tout moment dans les paramètres.</p>
    </div>
  );
};

export default PhoneField;
