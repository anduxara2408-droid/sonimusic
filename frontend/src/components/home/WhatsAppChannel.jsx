import React from 'react';
import { WHATSAPP_CHANNEL } from '../../lib/brand';
import { trackTool } from '../../lib/api';
import SocialIcon from '../social/SocialIcon';

// Invitation à s'abonner à la chaîne WhatsApp de SONIMUSIC (visible sur l'accueil et sur la page Actualités).
const WhatsAppChannel = ({ className = '' }) => (
  <a href={WHATSAPP_CHANNEL} target="_blank" rel="noopener noreferrer" onClick={() => trackTool('wa_channel')}
    className={`flex items-center gap-3 rounded-2xl border border-[#25d366]/40 bg-[#25d366]/10 p-3 transition hover:bg-[#25d366]/15 ${className}`}>
    <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-[#25d366] text-white"><SocialIcon name="whatsapp" className="h-6 w-6" /></span>
    <span className="min-w-0 flex-1">
      <b className="block text-sm text-white">Chaîne WhatsApp SONIMUSIC</b>
      <span className="block text-xs text-gray-300">Reçois les nouveautés et les annonces directement sur WhatsApp.</span>
    </span>
    <span className="flex-shrink-0 rounded-full bg-[#25d366] px-4 py-2 text-sm font-bold text-black">S’abonner</span>
  </a>
);

export default WhatsAppChannel;
