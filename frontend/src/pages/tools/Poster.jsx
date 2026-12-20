import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Share2 } from 'lucide-react';
import useSeo from '../../lib/useSeo';
import { useAuth } from '../../context/AuthContext';
import { drawPoster, FORMATS, THEMES } from '../../lib/poster';

const field = 'w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white placeholder-gray-500 focus:border-amber-500 focus:outline-none';
const lab = 'mb-1 block text-xs font-semibold text-gray-400';

const loadImage = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

// Créateur d'affiches : tout se passe dans le navigateur, la pochette n'est envoyée nulle part.
const Poster = () => {
  useSeo('Créateur d’affiches', 'Crée gratuitement l’affiche de ta sortie : pochette, titre, date, prête à partager.');
  const { user } = useAuth();
  const ref = useRef(null);
  const [o, setO] = useState({ format: 'square', theme: 'or', tag: 'Nouveau son', title: '', artist: user?.artistName || user?.name || '', line: '' });
  const [cover, setCover] = useState(null);
  const [logo, setLogo] = useState(null);
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setO((x) => ({ ...x, [k]: e.target.value }));

  useEffect(() => { loadImage('/images/logo-mark-192.png').then(setLogo).catch(() => {}); }, []);
  useEffect(() => { if (ref.current) drawPoster(ref.current, o, { cover, logo }); }, [o, cover, logo]);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\//.test(file.type) || file.size > 12 * 1024 * 1024) { setMsg('Choisis une image (12 Mo maximum).'); return; }
    const url = URL.createObjectURL(file);
    try { setCover(await loadImage(url)); setMsg(''); } catch { setMsg('Image illisible. Essaie un fichier JPG ou PNG.'); }
    URL.revokeObjectURL(url);
  };

  const blob = useCallback(() => new Promise((res) => ref.current.toBlob(res, 'image/png')), []);
  const name = `affiche-${(o.title || 'sonimusic').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sonimusic'}.png`;
  const download = async () => {
    const b = await blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };
  const share = async () => {
    try {
      const b = await blob();
      const file = new File([b], name, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: o.title || 'DANBE MUSIC' });
      else setMsg('Le partage direct n’est pas disponible ici : utilise « Télécharger ».');
    } catch { /* partage annulé */ }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <Link to="/outils" className="text-sm text-gray-400 hover:text-white">← Outils et intégrations</Link>
      <h1 className="mt-2 text-2xl font-black text-white">Créateur d’affiches</h1>
      <p className="mt-1 text-sm text-gray-400">Crée l’affiche de ta sortie en une minute, puis partage-la sur WhatsApp, Facebook ou TikTok. Gratuit.</p>

      <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-[1fr_340px]">
        <div className="order-2 space-y-3 md:order-1">
          <div>
            <label className={lab} htmlFor="p-cover">Pochette (image de ton téléphone)</label>
            <input id="p-cover" type="file" accept="image/*" onChange={pick} className="block w-full text-sm text-gray-300 file:mr-3 file:rounded-full file:border-0 file:bg-amber-500 file:px-4 file:py-2 file:text-sm file:font-bold file:text-black" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div><label className={lab} htmlFor="p-tag">Étiquette en haut</label><input id="p-tag" className={field} value={o.tag} onChange={set('tag')} maxLength={28} placeholder="Nouveau son" /></div>
            <div><label className={lab} htmlFor="p-title">Titre</label><input id="p-title" className={field} value={o.title} onChange={set('title')} maxLength={80} placeholder="Titre de ta sortie" /></div>
            <div><label className={lab} htmlFor="p-artist">Artiste</label><input id="p-artist" className={field} value={o.artist} onChange={set('artist')} maxLength={60} /></div>
            <div><label className={lab} htmlFor="p-line">Date ou message</label><input id="p-line" className={field} value={o.line} onChange={set('line')} maxLength={80} placeholder="Disponible le 20 décembre" /></div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={lab} htmlFor="p-format">Format</label>
              <select id="p-format" className={field} value={o.format} onChange={set('format')}>{Object.entries(FORMATS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
            </div>
            <div>
              <span className={lab}>Couleurs</span>
              <div className="flex gap-2">
                {Object.entries(THEMES).map(([k, v]) => (
                  <button key={k} type="button" onClick={() => setO((x) => ({ ...x, theme: k }))} aria-label={v.label} title={v.label}
                    className={`h-10 w-10 rounded-full border-2 ${o.theme === k ? 'border-white' : 'border-transparent'}`} style={{ background: `linear-gradient(135deg, ${v.bg[0]}, ${v.accent})` }} />
                ))}
              </div>
            </div>
          </div>
          {msg && <p className="text-sm text-amber-300">{msg}</p>}
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" onClick={download} className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-amber-400"><Download className="h-4 w-4" /> Télécharger</button>
            <button type="button" onClick={share} className="inline-flex items-center gap-2 rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/15"><Share2 className="h-4 w-4" /> Partager</button>
          </div>
          <p className="text-xs text-gray-500">Ton image reste sur ton téléphone : elle n’est pas envoyée à DANBE MUSIC.</p>
        </div>
        <div className="order-1 md:order-2">
          <canvas ref={ref} className="mx-auto w-full max-w-[340px] rounded-2xl border border-white/10 shadow-2xl" aria-label="Aperçu de l’affiche" />
        </div>
      </div>
    </div>
  );
};

export default Poster;
