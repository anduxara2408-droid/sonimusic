import React from 'react';
import { setDataSaver } from '../lib/dataSaver';
import { useDataSaver } from '../lib/useDataSaver';
import { SignalIcon } from './Glyphs';

// Interrupteur « Économie de data » : pas de téléchargement d'avance, carrousel et présentation d'accueil désactivés.
const DataSaverToggle = () => {
  const on = useDataSaver();
  return (
    <button type="button" onClick={() => setDataSaver(!on)} aria-pressed={on} title="Moins de data : pas de chargement d’avance, pas d’animation d’accueil"
      className={`flex items-center gap-2 rounded-full border px-4 py-2 transition ${on ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : 'border-white/15 text-gray-300 hover:bg-white/10'}`}>
      <SignalIcon className="h-4 w-4" /> {on ? 'Économie de data : activée' : 'Économie de data'}
    </button>
  );
};

export default DataSaverToggle;
