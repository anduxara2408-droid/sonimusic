import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';

// Liste de noms avec un bouton « + » pour en ajouter autant que nécessaire (auteurs, compositeurs, producteurs).
// La valeur reste un texte « Nom 1, Nom 2 » : rien ne change pour le serveur ni pour les brouillons.
const split = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
const join = (rows) => rows.map((s) => s.trim()).filter(Boolean).join(', ');

export default function NameList({ value, onChange, inputClass, placeholder, max = 8, maxChars = 400, addLabel = 'Ajouter une personne' }) {
  const [rows, setRows] = useState(() => (split(value).length ? split(value) : ['']));

  // Si la valeur change de l'extérieur (brouillon repris), on recharge la liste.
  useEffect(() => {
    if (join(rows) !== split(value).join(', ')) setRows(split(value).length ? split(value) : ['']);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const commit = (next) => {
    setRows(next);
    onChange(join(next));
  };
  const setRow = (i, text) => commit(rows.map((r, j) => (j === i ? text.replace(/,/g, ' ') : r)));
  const removeRow = (i) => commit(rows.length === 1 ? [''] : rows.filter((_, j) => j !== i));
  const canAdd = rows.length < max && rows[rows.length - 1].trim() !== '' && join(rows).length < maxChars - 40;
  const add = () => { if (canAdd) setRows([...rows, '']); };

  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            className={inputClass}
            maxLength={80}
            value={r}
            placeholder={i === 0 ? placeholder : 'Autre personne'}
            onChange={(e) => setRow(i, e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
          />
          {(rows.length > 1 || r.trim()) && (
            <button type="button" onClick={() => removeRow(i)} aria-label="Retirer cette personne" className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl border border-white/10 text-gray-400 hover:text-red-300">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      ))}
      <button type="button" onClick={add} disabled={!canAdd} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40">
        <Plus className="h-3.5 w-3.5" />{addLabel}
      </button>
    </div>
  );
}
