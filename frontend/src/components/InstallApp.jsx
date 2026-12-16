import React, { useEffect, useState } from 'react';
import { Smartphone, X } from 'lucide-react';

const isStandalone = () => {
  try { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; } catch { return false; }
};
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent || '');

// Bouton « Installer l'application ». Toujours visible (sauf si l'application est déjà installée) :
// si le navigateur propose l'installation, un clic l'ouvre ; sinon on affiche les étapes à suivre.
// variant « menu » : ligne de menu ; « button » : bouton doré.
export default function InstallApp({ className = '', variant = 'button', onOpen }) {
  const [evt, setEvt] = useState(null);
  const [done, setDone] = useState(isStandalone());
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const on = (e) => { e.preventDefault(); setEvt(e); };
    const installed = () => { setEvt(null); setDone(true); };
    window.addEventListener('beforeinstallprompt', on);
    window.addEventListener('appinstalled', installed);
    return () => { window.removeEventListener('beforeinstallprompt', on); window.removeEventListener('appinstalled', installed); };
  }, []);
  if (done) return null;

  const click = async () => {
    onOpen?.();
    if (evt) { try { await evt.prompt(); await evt.userChoice; } catch { /* annulé */ } setEvt(null); return; }
    setHelp(true);
  };
  const base = variant === 'menu'
    ? 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-amber-300 transition-colors hover:bg-white/5'
    : 'inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400';
  return (
    <>
      <button type="button" onClick={click} className={`${base} ${className}`}>
        <Smartphone className={variant === 'menu' ? 'h-5 w-5 flex-shrink-0' : 'h-4 w-4'} /> Installer l’application
      </button>
      {help && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-4 sm:items-center" onClick={() => setHelp(false)}>
          <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#141414] p-6 text-white" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Installer DANBE MUSIC">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-black">Installer DANBE MUSIC</h2>
              <button type="button" onClick={() => setHelp(false)} aria-label="Fermer"><X className="h-5 w-5 text-gray-400" /></button>
            </div>
            <p className="mt-1 text-sm text-gray-400">L’application s’ouvre comme les autres, sans barre de navigateur.</p>
            {isIOS() ? (
              <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-gray-200">
                <li>Ouvre ce site dans <b>Safari</b>.</li>
                <li>Touche le bouton <b>Partager</b> (carré avec une flèche).</li>
                <li>Touche <b>Sur l’écran d’accueil</b>, puis <b>Ajouter</b>.</li>
              </ol>
            ) : (
              <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-gray-200">
                <li>Ouvre ce site dans <b>Chrome</b>.</li>
                <li>Touche les <b>trois points ⋮</b> en haut à droite.</li>
                <li>Touche <b>Installer l’application</b> (ou <b>Ajouter à l’écran d’accueil</b>), puis confirme.</li>
              </ol>
            )}
            <p className="mt-4 text-xs text-gray-500">Si tu ne vois pas l’option, utilise la version mobile du site (pas le mode ordinateur) et recharge la page.</p>
            <button type="button" onClick={() => setHelp(false)} className="mt-5 w-full rounded-full bg-amber-500 py-2.5 text-sm font-bold text-black">J’ai compris</button>
          </div>
        </div>
      )}
    </>
  );
}
