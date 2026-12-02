import React, { useEffect, useRef, useState } from 'react';
import api from '../../lib/api';
import { hasConsent } from '../CookieConsent';

const loadAdsense = (client) => {
  if (document.querySelector('script[data-adsense]')) return;
  const s = document.createElement('script');
  s.async = true; s.crossOrigin = 'anonymous'; s.dataset.adsense = '1';
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  document.head.appendChild(s);
};

// Pub Google AdSense : chargée seulement si le visiteur a accepté les cookies publicitaires.
function AdSenseUnit({ client, slot }) {
  const [ok, setOk] = useState(hasConsent('advertising'));
  useEffect(() => {
    const fn = () => setOk(hasConsent('advertising'));
    window.addEventListener('sonimusic:consent-changed', fn);
    return () => window.removeEventListener('sonimusic:consent-changed', fn);
  }, []);
  useEffect(() => {
    if (!ok) return;
    loadAdsense(client);
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* bloqué */ }
  }, [ok, client, slot]);
  if (!ok) return null;
  return <ins className="adsbygoogle block min-h-[90px]" style={{ display: 'block' }} data-ad-client={client} data-ad-slot={slot} data-ad-format="auto" data-full-width-responsive="true" />;
}

// Emplacement sponsorisé : toujours étiqueté « Sponsorisé », sans pop-up ni son, sans suivi personnel.
export default function AdSlot({ placement, className = '' }) {
  const [ad, setAd] = useState(null);
  const [g, setG] = useState(null);
  const [imgOk, setImgOk] = useState(true);
  const seen = useRef(false);
  useEffect(() => {
    let alive = true;
    api.get('/api/ads', { params: { placement } }).then(({ data }) => {
      if (!alive) return;
      if (!data.ad) { setG(data.adsense || null); return; }
      setAd(data.ad);
      if (!seen.current) { seen.current = true; api.post(`/api/ads/${data.ad.id}/view`).catch(() => {}); }
    }).catch(() => {});
    return () => { alive = false; };
  }, [placement]);
  if (!ad && g) {
    return (
      <aside className={`rounded-2xl border border-white/10 bg-white/[0.03] p-2 ${className}`} aria-label="Publicité">
        <AdSenseUnit client={g.client} slot={g.slot} />
      </aside>
    );
  }
  if (!ad) return null;
  const showImg = ad.imageUrl && imgOk;
  return (
    <aside className={`rounded-2xl border border-white/10 bg-white/[0.03] p-2 ${className}`} aria-label="Publicité">
      <a href={ad.linkUrl} target="_blank" rel="noopener noreferrer sponsored" onClick={() => api.post(`/api/ads/${ad.id}/click`).catch(() => {})}
        className="flex flex-col items-stretch gap-3 overflow-hidden rounded-xl hover:bg-white/5 sm:flex-row sm:items-center">
        {showImg && <img src={ad.imageUrl} alt={ad.title || ad.advertiser} loading="lazy" referrerPolicy="no-referrer" onError={() => setImgOk(false)} className="max-h-40 w-full rounded-xl object-cover sm:h-24 sm:w-auto sm:max-w-[60%]" />}
        {(ad.title || ad.text || !showImg) && (
          <div className="min-w-0 flex-1 px-2 py-1">
            <p className="truncate text-sm font-bold text-white">{ad.title || ad.advertiser}</p>
            {ad.text && <p className="mt-0.5 line-clamp-2 text-xs text-gray-400">{ad.text}</p>}
          </div>
        )}
      </a>
      <p className="px-2 pb-0.5 pt-1 text-[10px] font-bold uppercase tracking-wider text-gray-500">Sponsorisé · {ad.advertiser}</p>
    </aside>
  );
}
