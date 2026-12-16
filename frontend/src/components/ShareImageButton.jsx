import React, { useState } from 'react';
import { Loader } from 'lucide-react';
import { makeShareImage } from '../lib/shareImage';

const ImageIcon = ({ className }) => <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="1.8" /><path d="m21 15-4.5-4.5L8 19" /></svg>;

// Crée une image à poster sur WhatsApp, Facebook ou Instagram : menu de partage du téléphone, sinon téléchargement.
export default function ShareImageButton({ title, subtitle, cover, link, className = '' }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const click = async () => {
    setBusy(true); setMsg('');
    try {
      const { blob, coverFailed } = await makeShareImage({ title, subtitle, cover, link });
      if (coverFailed) { setMsg('Image créée sans la photo (elle n’a pas pu se charger).'); setTimeout(() => setMsg(''), 6000); }
      const name = `${String(title).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'sonimusic'}.png`;
      const file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], text: `${title} sur DANBE MUSIC ${link}` }); } catch { /* annulé */ }
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        setMsg('Image enregistrée. Poste-la avec le lien.');
        setTimeout(() => setMsg(''), 4000);
      }
    } catch {
      setMsg('Impossible de créer l’image.');
      setTimeout(() => setMsg(''), 4000);
    }
    setBusy(false);
  };
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <button type="button" onClick={click} disabled={busy} className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-60">
        {busy ? <Loader className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />} Image à partager
      </button>
      {msg && <span className="text-xs text-gray-400">{msg}</span>}
    </span>
  );
}
