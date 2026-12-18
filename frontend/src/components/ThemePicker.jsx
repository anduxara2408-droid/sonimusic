import React from 'react';
import { THEMES, MAX_THEMES } from '../lib/themes';

// Choix de 3 thèmes au plus parmi une liste fermée.
export default function ThemePicker({ value = [], onChange, disabled = false }) {
  const toggle = (t) => {
    if (disabled) return;
    if (value.includes(t)) onChange(value.filter((x) => x !== t));
    else if (value.length < MAX_THEMES) onChange([...value, t]);
  };
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Thèmes des paroles">
      {THEMES.map((t) => {
        const on = value.includes(t);
        const full = !on && value.length >= MAX_THEMES;
        return (
          <button key={t} type="button" aria-pressed={on} disabled={disabled || full} onClick={() => toggle(t)}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${on ? 'bg-amber-500 text-black' : 'bg-white/10 text-gray-200 hover:bg-white/15'} disabled:opacity-40`}>
            {t}
          </button>
        );
      })}
    </div>
  );
}
