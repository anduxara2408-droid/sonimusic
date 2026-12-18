import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import Avatar from './Avatar';
import { useAssistantProfile } from '../../lib/assistantProfile';

const USED_KEY = 'dm-assistant-used';
const SHOW_MS = 5200;
const EVERY_MS = 30000;
const read = () => { try { return localStorage.getItem(USED_KEY) === '1'; } catch { return false; } };

// Bouton de l'assistant dans l'en-tête. Toutes les 30 secondes, une bulle s'ouvre de gauche à droite
// (« Assistant IA : pose-moi une question »), reste quelques secondes puis se referme.
// Elle reste dans la barre d'en-tête, à gauche du bouton : elle ne passe jamais par-dessus le contenu de la page.
// Une fois que la personne a utilisé l'assistant, la bulle ne revient plus sur cet appareil.
const AssistantButton = () => {
  const { pathname } = useLocation();
  const { name } = useAssistantProfile();
  const [show, setShow] = useState(false);
  const [used, setUsed] = useState(read);
  const hidden = pathname.startsWith('/messages') || pathname.startsWith('/call');

  useEffect(() => {
    if (used || hidden) return undefined;
    let hideTimer;
    const pop = () => { setShow(true); hideTimer = setTimeout(() => setShow(false), SHOW_MS); };
    const first = setTimeout(pop, 4000);
    const loop = setInterval(pop, EVERY_MS);
    return () => { clearTimeout(first); clearInterval(loop); clearTimeout(hideTimer); setShow(false); };
  }, [used, hidden]);

  if (hidden) return null;
  const open = () => {
    try { localStorage.setItem(USED_KEY, '1'); } catch { /* stockage indisponible */ }
    setUsed(true); setShow(false);
    window.dispatchEvent(new Event('assistant:toggle'));
  };
  return (
    <div className="relative">
      <button type="button" onClick={open} aria-label={`Ouvrir ${name}`} title={name} className={`rounded-full p-0.5 transition hover:scale-105 hover:bg-white/10 ${show ? 'ai-ring' : ''}`}>
        <Avatar size={32} />
      </button>
      {show && (
        <button type="button" onClick={open} className="ai-pill absolute right-full top-1/2 z-50 mr-1.5 flex -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-400 py-1.5 pl-2.5 pr-3 text-left text-xs font-bold text-black shadow-xl">
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span><span className="block leading-tight">Assistant IA</span><span className="block text-[10px] font-semibold leading-tight text-black/70">Pose-moi une question</span></span>
        </button>
      )}
    </div>
  );
};

export default AssistantButton;
