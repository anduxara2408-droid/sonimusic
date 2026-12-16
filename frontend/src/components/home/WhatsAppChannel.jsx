import React, { useEffect, useRef, useState } from 'react';
import { WHATSAPP_CHANNEL } from '../../lib/brand';
import { trackTool } from '../../lib/api';
import SocialIcon from '../social/SocialIcon';

const KEY = 'sonimusic.wa.hideUntil';
const SHOW_MS = 5000;   // visible 5 secondes
const PAUSE_MS = 20000; // puis absente 20 secondes
const HIDE_MS = 3600000; // croix : masquée 1 heure
const SLIDE_MS = 500;

const hiddenUntil = () => { try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; } };

// Invitation à s'abonner à la chaîne WhatsApp.
// cycle = true (accueil) : la carte reste 5 s, sort par la gauche, revient par la droite après 20 s d'absence.
// Une croix la masque pendant 1 heure.
const WhatsAppChannel = ({ space = '', cycle = true }) => {
  // pos : 0 = en place, -1 = sortie à gauche, 1 = prête à entrer par la droite ; gone = repliée (hauteur 0) ; tf = glissement animé
  const [st, setSt] = useState({ pos: 0, gone: false, tf: true });
  const timers = useRef([]);
  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };

  // Prépare l'entrée par la droite : l'espace s'ouvre, la carte attend hors de l'écran, puis glisse en place.
  const enterFromRight = (afterMs) => {
    setSt({ pos: 1, gone: true, tf: false });
    later(() => setSt({ pos: 1, gone: false, tf: false }), afterMs);
    later(() => { setSt({ pos: 0, gone: false, tf: true }); later(leave, SHOW_MS); }, afterMs + SLIDE_MS);
  };
  // Sortie par la gauche, puis absence de 20 secondes, puis retour par la droite.
  function leave() {
    setSt({ pos: -1, gone: false, tf: true });
    later(() => setSt({ pos: -1, gone: true, tf: true }), SLIDE_MS);
    later(() => enterFromRight(0), SLIDE_MS + PAUSE_MS - SLIDE_MS);
  }

  const start = () => {
    clear();
    const wait = hiddenUntil() - Date.now();
    if (wait > 0) { setSt({ pos: -1, gone: true, tf: false }); later(start, wait + 50); return; }
    if (!cycle) { setSt({ pos: 0, gone: false, tf: false }); return; }
    setSt({ pos: 0, gone: false, tf: true });
    later(leave, SHOW_MS);
  };

  useEffect(() => { start(); return clear; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    try { localStorage.setItem(KEY, String(Date.now() + HIDE_MS)); } catch { /* ignoré */ }
    clear();
    setSt({ pos: -1, gone: false, tf: true });
    later(() => setSt({ pos: -1, gone: true, tf: true }), SLIDE_MS);
    later(() => enterFromRight(0), HIDE_MS);
  };

  return (
    <div
      className={`grid transition-[grid-template-rows] duration-500 ${st.gone ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'}`}
      aria-hidden={st.gone}
    >
      <div className={`overflow-hidden ${space}`}>
        <div
          className={`relative flex items-center gap-2.5 rounded-xl border border-[#25d366]/40 bg-[#25d366]/10 py-2 pl-2.5 ${cycle ? 'pr-7' : 'pr-2.5'} ${st.tf ? 'transition-transform duration-500 ease-out' : ''}`}
          style={{ transform: `translateX(${st.pos * 110}%)` }}
        >
          <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[#25d366] text-white"><SocialIcon name="whatsapp" className="h-[18px] w-[18px]" /></span>
          <span className="min-w-0 flex-1 leading-tight">
            <b className="block truncate text-[13px] text-white">Chaîne WhatsApp DANBE MUSIC</b>
            <span className="block truncate text-[11px] text-gray-300">Nouveautés et annonces</span>
          </span>
          <a href={WHATSAPP_CHANNEL} target="_blank" rel="noopener noreferrer" onClick={() => trackTool('wa_channel')} tabIndex={st.gone ? -1 : 0}
            className="flex-shrink-0 rounded-full bg-[#25d366] px-3 py-1.5 text-xs font-bold text-black hover:brightness-110">S’abonner</a>
          {cycle && (
            <button type="button" onClick={close} aria-label="Masquer pendant une heure" tabIndex={st.gone ? -1 : 0}
              className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full text-gray-400 hover:bg-white/10 hover:text-white">
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default WhatsAppChannel;
