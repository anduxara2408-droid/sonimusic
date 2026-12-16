import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Sparkles } from 'lucide-react';
import { mediaUrl } from '../../lib/api';
import { PARTNERS, poster, Action } from './Partners';
import { useDataSaver } from '../../lib/useDataSaver';

// Bannière d'accueil : les messages DANBE MUSIC alternent avec les affiches des partenaires
// (Andu-Xara, Micro100filtre, Xara-Motion-Label). Fondu, zoom lent, reflet, barre de progression,
// pause au survol, glisser au doigt.
const DURATION = 7000;

const SiteSlide = ({ s, heroImages }) => (
  <div className="relative h-full bg-gradient-to-br from-amber-600/30 via-orange-700/10 to-fuchsia-800/30">
    <div className="partner-in relative z-10 flex h-full flex-col justify-center px-6 pb-12 pt-8 sm:px-10 md:w-3/5">
      <h1 className="text-3xl font-black leading-tight text-white sm:text-4xl lg:text-5xl">{s.title}</h1>
      <p className="mt-3 max-w-md text-sm text-gray-200 sm:text-base">{s.text}</p>
      <div>
        <Link to={s.cta.to} className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-black hover:bg-amber-400">
          {s.cta.label} <ChevronRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
    {heroImages.length > 0 && (
      <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-2/5 overflow-hidden md:block">
        <div className="hero-columns flex h-full gap-3 p-3 opacity-80">
          {[0, 1].map((col) => (
            <div key={col} className={`flex flex-1 flex-col gap-3 ${col ? 'animate-scroll-down' : 'animate-scroll-up'}`}>
              {[...heroImages, ...heroImages].filter((_, i) => i % 2 === col).map((a, i) => (
                <img key={`${a.id}-${i}`} src={mediaUrl(a.profilePic)} alt="" className="aspect-[3/4] w-full rounded-2xl object-cover" />
              ))}
            </div>
          ))}
        </div>
        <div className="absolute inset-0 bg-gradient-to-r from-[#1a1208] via-transparent to-transparent" />
      </div>
    )}
  </div>
);

const PartnerSlide = ({ p, active }) => {
  const img = poster(p.id);
  const Wrap = p.internal ? Link : 'a';
  const wrapProps = p.internal ? { to: p.href } : { href: p.href, target: '_blank', rel: 'noopener noreferrer' };
  return (
    <div className="relative flex h-full flex-col bg-[#0d0d0d] md:flex-row">
      <div className={`partner-glow pointer-events-none absolute -inset-24 bg-gradient-to-br ${p.accent} blur-3xl`} />
      {/* Affiche entière, sur un fond flou de la même image */}
      <Wrap {...wrapProps} aria-label={`Ouvrir ${p.name}`} className="group relative block h-[52%] flex-shrink-0 overflow-hidden md:h-full md:w-3/5">
        <img src={`/partners/${p.id}-800.webp`} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl" />
        <picture>
          <source type="image/webp" srcSet={img.srcSet} sizes="(min-width: 768px) 60vw, 100vw" />
          <img src={img.fallback} alt={`Affiche ${p.name}`} decoding="async" className={`relative h-full w-full object-contain ${active ? 'partner-kenburns' : ''}`} />
        </picture>
        <span className="partner-shine pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent" />
        <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur">Partenaire</span>
      </Wrap>
      {/* Texte */}
      <div key={active ? 'on' : 'off'} className="partner-in relative flex min-h-0 flex-1 flex-col justify-center gap-2.5 px-5 pb-10 pt-3 md:gap-3.5 md:px-8 md:pb-12 md:pt-6">
        <div className="flex items-center gap-3">
          <img src={`/partners/${p.id}-logo.webp`} alt="" className={`h-11 w-11 flex-shrink-0 rounded-xl bg-white object-contain p-1 ring-2 md:h-14 md:w-14 md:rounded-2xl ${p.ring}`} />
          <div className="min-w-0">
            <p className="truncate text-[10px] font-bold uppercase tracking-wider text-gray-400 md:text-[11px]">{p.kind}</p>
            <h2 className="truncate text-lg font-black tracking-wide text-white md:text-2xl">{p.name}</h2>
          </div>
        </div>
        <p className={`bg-gradient-to-r ${p.accent} bg-clip-text text-base font-bold italic text-transparent md:text-xl`}>{p.slogan}</p>
        <p className="hidden text-sm leading-relaxed text-gray-300 lg:block">{p.text}</p>
        {p.stats && (
          <div className="hidden gap-2 md:flex">
            {p.stats.map(([n, l]) => (
              <div key={l} className="flex-1 rounded-xl border border-white/10 bg-white/[0.04] p-2 text-center">
                <p className="text-lg font-black text-white">{n}</p>
                <p className="text-[10px] leading-tight text-gray-400">{l}</p>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {p.actions.map((a, k) => <div key={a.label} className={k > 0 ? 'hidden sm:block' : ''}><Action a={a} /></div>)}
        </div>
      </div>
    </div>
  );
};

export default function Hero({ slides, heroImages }) {
  // Alternance : message, partenaire, message, partenaire…
  const items = [];
  const max = Math.max(slides.length, PARTNERS.length);
  for (let k = 0; k < max; k += 1) {
    if (slides[k]) items.push({ type: 'site', key: `s${k}`, s: slides[k] });
    if (PARTNERS[k]) items.push({ type: 'partner', key: PARTNERS[k].id, p: PARTNERS[k] });
  }
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const saver = useDataSaver(); // économie de data : le carrousel ne change plus tout seul (pas d'images chargées pour rien)
  const next = useCallback(() => setI((x) => (x + 1) % items.length), [items.length]);
  useEffect(() => {
    if (paused || saver) return undefined;
    const t = setTimeout(next, DURATION);
    return () => clearTimeout(t);
  }, [i, paused, saver, next]);

  const touch = useRef(null);
  const onTouchStart = (e) => { touch.current = e.touches[0].clientX; };
  const onTouchEnd = (e) => {
    if (touch.current == null) return;
    const dx = e.changedTouches[0].clientX - touch.current;
    if (Math.abs(dx) > 45) setI((x) => (x + (dx < 0 ? 1 : items.length - 1)) % items.length);
    touch.current = null;
  };

  return (
    <section
      className={`relative h-[380px] overflow-hidden rounded-3xl border border-white/10 sm:h-[400px] md:h-[380px] lg:h-[420px] ${paused ? 'partner-paused' : ''}`}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
      aria-roledescription="carrousel"
    >
      {items.map((it, k) => (
        <div key={it.key} aria-hidden={k !== i}
          className={`absolute inset-0 transition-opacity duration-700 ${k === i ? 'z-10 opacity-100' : 'pointer-events-none z-0 opacity-0'}`}>
          {it.type === 'site' ? (k === i || Math.abs(k - i) === 1 ? <SiteSlide s={it.s} heroImages={heroImages} /> : null) : (saver && k !== i ? null : <PartnerSlide p={it.p} active={k === i} />)}
        </div>
      ))}

      {/* Points + barre de progression */}
      <div className="absolute inset-x-0 bottom-0 z-20 flex items-center justify-center md:justify-start md:pl-10">
        {items.map((it, k) => (
          <button key={it.key} type="button" onClick={() => setI(k)} aria-label={it.type === 'partner' ? it.p.name : `Diapositive ${k + 1}`} className="flex items-center px-1.5 py-3.5">
            <span className={`relative block h-1.5 overflow-hidden rounded-full transition-all ${k === i ? 'w-10 bg-white/30' : `w-3 ${it.type === 'partner' ? 'bg-amber-300/60' : 'bg-white/40'}`}`}>
              {k === i && <span key={`${i}-${paused}`} className="partner-progress absolute inset-0 bg-white" style={{ animationDuration: `${DURATION}ms` }} />}
            </span>
          </button>
        ))}
        {items[i]?.type === 'partner' && <span className="ml-2 hidden items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300 sm:inline-flex"><Sparkles className="h-3 w-3" /> Ils nous font confiance</span>}
      </div>
    </section>
  );
}
