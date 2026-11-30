import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, PlayCircle, Sparkles } from 'lucide-react';

// Section « Ils nous font confiance » : affiche mise en avant (animée), puis les trois partenaires.
const DURATION = 8000;

const PARTNERS = [
  {
    id: 'andu-xara',
    name: 'ANDU-XARA',
    kind: 'Marque partenaire · depuis 2020',
    slogan: 'Connais-toi toi-même.',
    text: 'Depuis 2020, Andu-Xara habille celles et ceux qui portent fièrement leur culture. Des pièces fortes, pensées comme un manifeste : savoir d’où l’on vient pour savoir où l’on va. Plus qu’une marque, un état d’esprit.',
    chips: ['Mode', 'Culture', 'Identité', 'Depuis 2020'],
    href: 'https://andu-xara.com',
    accent: 'from-orange-500 to-amber-400',
    ring: 'ring-orange-500/40',
    actions: [
      { label: 'Acheter sur andu-xara.com', href: 'https://andu-xara.com', primary: true },
      { label: 'Découvrir la marque', href: 'https://andu-xara.com' },
    ],
  },
  {
    id: 'micro100filtre',
    name: 'MICRO100FILTRE',
    kind: 'Média partenaire · émission « Sans Filtre »',
    slogan: 'On parle, on échange, on partage… sans filtre !',
    text: 'L’émission qui reçoit artistes, entrepreneurs, personnalités et acteurs du changement pour des conversations vraies, sans détour. Culture, musique, entrepreneuriat et société : les voix qui font bouger l’Afrique de l’Ouest.',
    chips: ['Culture', 'Musique', 'Entrepreneuriat', 'Société'],
    href: 'https://www.youtube.com/@micro100filtre',
    accent: 'from-red-500 to-violet-500',
    ring: 'ring-red-500/40',
    actions: [
      { label: 'S’abonner sur YouTube', href: 'https://www.youtube.com/@micro100filtre?sub_confirmation=1', primary: true, youtube: true },
      { label: 'Regarder les émissions', href: 'https://www.youtube.com/@micro100filtre/videos' },
    ],
  },
  {
    id: 'xara-motion-label',
    name: 'XARA-MOTION-LABEL',
    kind: 'Label partenaire · depuis le 20 juillet 2026',
    slogan: 'Votre musique, notre engagement.',
    text: 'Distribution, monétisation et accompagnement : Xara-Motion-Label fait rayonner plus de 10 artistes soninkés, pular et wolof. Communication, sorties sur Spotify, Apple Music, YouTube Music, Deezer, Boomplay, Audiomack, TikTok et bien d’autres.',
    stats: [['10+', 'artistes soninké, pular et wolof'], ['10+', 'chaînes monétisées en 2026'], ['10+', 'chaînes certifiées sur YouTube']],
    chips: ['Distribution', 'Monétisation', 'Accompagnement'],
    href: '/contact?type=question&sujet=Adh%C3%A9sion%20Xara-Motion-Label',
    internal: true,
    accent: 'from-rose-700 to-amber-200',
    ring: 'ring-rose-600/40',
    actions: [
      { label: 'Adhérer au label', to: '/contact?type=question&sujet=Adh%C3%A9sion%20Xara-Motion-Label', primary: true },
      { label: 'Distribuer ma musique', to: '/contact?type=question&sujet=Distribution%20avec%20Xara-Motion-Label' },
    ],
  },
];

const poster = (id) => ({
  srcSet: `/partners/${id}-800.webp 800w, /partners/${id}-1600.webp 1600w`,
  fallback: `/partners/${id}-1200.jpg`,
});

const Action = ({ a }) => {
  const cls = a.primary
    ? 'inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black shadow-lg shadow-black/30 transition hover:scale-[1.03] hover:bg-amber-300'
    : 'inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-2.5 text-sm font-semibold text-white transition hover:border-white/50 hover:bg-white/5';
  const inner = <>{a.youtube && <PlayCircle className="h-4 w-4 text-red-600" />}{a.label}<ChevronRight className="h-4 w-4" /></>;
  return a.to
    ? <Link to={a.to} className={cls}>{inner}</Link>
    : <a href={a.href} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>;
};

const Poster = ({ p, active, className = '' }) => {
  const img = poster(p.id);
  return (
    <picture>
      <source type="image/webp" srcSet={img.srcSet} sizes="(min-width: 1024px) 60vw, 100vw" />
      <img src={img.fallback} alt={`Affiche ${p.name}`} loading="lazy" decoding="async"
        className={`h-full w-full object-cover ${active ? 'partner-kenburns' : ''} ${className}`} />
    </picture>
  );
};

export default function Partners() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const ref = useRef(null);
  const p = PARTNERS[i];

  // On ne lance l'animation que quand la section est à l'écran.
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) { setVisible(true); return undefined; }
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const next = useCallback(() => setI((x) => (x + 1) % PARTNERS.length), []);
  useEffect(() => {
    if (paused || !visible) return undefined;
    const t = setTimeout(next, DURATION);
    return () => clearTimeout(t);
  }, [i, paused, visible, next]);

  // Glisser du doigt sur l'affiche pour changer de partenaire.
  const touch = useRef(null);
  const onTouchStart = (e) => { touch.current = e.touches[0].clientX; };
  const onTouchEnd = (e) => {
    if (touch.current == null) return;
    const dx = e.changedTouches[0].clientX - touch.current;
    if (Math.abs(dx) > 45) setI((x) => (x + (dx < 0 ? 1 : PARTNERS.length - 1)) % PARTNERS.length);
    touch.current = null;
  };

  const PosterLink = p.internal ? Link : 'a';
  const posterProps = p.internal ? { to: p.href } : { href: p.href, target: '_blank', rel: 'noopener noreferrer' };

  return (
    <section ref={ref} className="mt-14" aria-labelledby="partners-title">
      <div className="mb-5 text-center sm:text-left">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
          <Sparkles className="h-3.5 w-3.5" /> Nos partenaires
        </p>
        <h2 id="partners-title" className="mt-3 text-2xl font-black text-white sm:text-4xl">Ils nous font confiance</h2>
        <p className="mt-2 max-w-2xl text-sm text-gray-400 sm:text-base">Une marque, un média et un label qui portent avec nous la culture soninké, pular et wolof, de la Mauritanie au reste du monde.</p>
      </div>

      <div
        className={`relative overflow-hidden rounded-3xl border border-white/10 bg-[#0d0d0d] ${paused ? 'partner-paused' : ''}`}
        onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      >
        {/* Halo de couleur du partenaire */}
        <div className={`partner-glow pointer-events-none absolute -inset-24 bg-gradient-to-br ${p.accent} opacity-20 blur-3xl transition-all duration-700`} />

        <div className="relative grid lg:grid-cols-5">
          {/* Affiche */}
          <PosterLink {...posterProps} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
            className="group relative block aspect-video overflow-hidden lg:col-span-3 lg:aspect-auto lg:min-h-[420px]" aria-label={`Ouvrir ${p.name}`}>
            {PARTNERS.map((q, k) => (
              <div key={q.id} className={`absolute inset-0 transition-opacity duration-1000 ${k === i ? 'opacity-100' : 'opacity-0'}`} aria-hidden={k !== i}>
                <Poster p={q} active={k === i && visible} />
              </div>
            ))}
            <span className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent partner-shine" />
            <span className="absolute bottom-3 right-3 rounded-full bg-black/60 px-3 py-1 text-[11px] font-semibold text-white opacity-0 backdrop-blur transition group-hover:opacity-100">
              {p.internal ? 'En savoir plus' : 'Ouvrir le site'} ↗
            </span>
          </PosterLink>

          {/* Texte */}
          <div key={p.id} className="partner-in flex flex-col justify-center gap-4 p-5 sm:p-8 lg:col-span-2">
            <div className="flex items-center gap-3">
              <img src={`/partners/${p.id}-logo.webp`} alt="" className={`h-14 w-14 rounded-2xl bg-white object-contain p-1.5 ring-2 ${p.ring}`} />
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{p.kind}</p>
                <h3 className="truncate text-xl font-black tracking-wide text-white sm:text-2xl">{p.name}</h3>
              </div>
            </div>
            <p className={`bg-gradient-to-r ${p.accent} bg-clip-text text-lg font-bold italic text-transparent sm:text-xl`}>{p.slogan}</p>
            <p className="text-sm leading-relaxed text-gray-300">{p.text}</p>
            {p.stats ? (
              <div className="grid grid-cols-3 gap-2">
                {p.stats.map(([n, l]) => (
                  <div key={l} className="rounded-2xl border border-white/10 bg-white/[0.04] p-2.5 text-center">
                    <p className="text-xl font-black text-white">{n}</p>
                    <p className="text-[10px] leading-tight text-gray-400">{l}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {p.chips.map((c) => <span key={c} className="rounded-full bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-gray-300">{c}</span>)}
              </div>
            )}
            <div className="flex flex-wrap gap-2">{p.actions.map((a) => <Action key={a.label} a={a} />)}</div>
          </div>
        </div>

        {/* Choix du partenaire + barre de progression */}
        <div className="relative grid grid-cols-3 border-t border-white/10">
          {PARTNERS.map((q, k) => (
            <button key={q.id} type="button" onClick={() => setI(k)} aria-label={q.name} aria-current={k === i}
              className={`relative flex items-center justify-center gap-2 px-2 py-3 text-left transition sm:justify-start sm:px-5 ${k === i ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'}`}>
              <img src={`/partners/${q.id}-logo.webp`} alt="" className={`h-8 w-8 flex-shrink-0 rounded-lg bg-white object-contain p-0.5 transition ${k === i ? '' : 'opacity-60 grayscale'}`} />
              <span className={`hidden truncate text-xs font-bold sm:block ${k === i ? 'text-white' : 'text-gray-500'}`}>{q.name}</span>
              <span className="absolute inset-x-0 top-0 h-0.5 bg-white/5">
                {k === i && visible && <span key={`${i}-${paused}`} className={`partner-progress block h-full bg-gradient-to-r ${q.accent}`} style={{ animationDuration: `${DURATION}ms` }} />}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
