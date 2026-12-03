import React, { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';

// Bouton « Installer l'application » : visible seulement quand le navigateur propose l'installation.
export default function InstallApp({ className = '' }) {
  const [evt, setEvt] = useState(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const on = (e) => { e.preventDefault(); setEvt(e); };
    const installed = () => { setEvt(null); setDone(true); };
    window.addEventListener('beforeinstallprompt', on);
    window.addEventListener('appinstalled', installed);
    return () => { window.removeEventListener('beforeinstallprompt', on); window.removeEventListener('appinstalled', installed); };
  }, []);
  if (!evt || done) return null;
  return (
    <button type="button" onClick={async () => { try { await evt.prompt(); await evt.userChoice; } catch { /* annulé */ } setEvt(null); }}
      className={`inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400 ${className}`}>
      <Smartphone className="h-4 w-4" /> Installer l’application
    </button>
  );
}
