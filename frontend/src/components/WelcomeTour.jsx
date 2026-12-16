import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Building2, Check, ChevronRight, Headphones, Mic2, Smartphone, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

// Guide de bienvenue : le visiteur choisit « Auditeur / Artiste / Label », puis suit 4 étapes
// avec un téléphone qui montre le site (écrans dessinés, légers, sans image).
const KEY = 'sm_tour_seen';
export const openTour = () => window.dispatchEvent(new Event('sm:open-tour'));

const Cover = ({ c = 'from-amber-400 to-orange-700', className = 'h-9 w-9' }) => <div className={`${className} flex-shrink-0 rounded-md bg-gradient-to-br ${c}`} />;
const Line = ({ w = 'w-3/4', dark = false }) => <div className={`h-1.5 rounded-full ${w} ${dark ? 'bg-black/40' : 'bg-white/25'}`} />;
const Tap = () => <span className="pointer-events-none absolute -right-1 -top-1 flex h-5 w-5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-300/70" /><span className="relative m-auto h-2.5 w-2.5 rounded-full bg-amber-300" /></span>;
const Btn = ({ children, tap, className = '' }) => <div className={`relative rounded-full bg-amber-500 px-3 py-1.5 text-center text-[9px] font-black text-black ${className}`}>{children}{tap && <Tap />}</div>;
const Songs = () => ['Tiré du terroir', 'Nuit à Nouakchott', 'Soninké Flow', 'Dunes'].map((t, i) => (
  <div key={t} className="flex items-center gap-2"><Cover c={['from-amber-400 to-orange-700', 'from-sky-400 to-indigo-700', 'from-emerald-400 to-teal-700', 'from-rose-400 to-red-700'][i]} /><div className="flex-1"><p className="text-[9px] font-bold text-white">{t}</p><Line w="w-1/2" /></div><span className="text-[8px] text-gray-500">{(i + 2) * 312}</span></div>
));
const Top = ({ title }) => <div className="flex items-center gap-1.5 pb-2"><img src="/images/logo-mark-96.png" alt="" className="h-4 w-auto" /><span className="text-[10px] font-black text-white">DANBE <span className="text-amber-400">MUSIC</span></span>{title && <span className="ml-auto text-[8px] text-gray-400">{title}</span>}</div>;

const SCENES = {
  home: () => (<><Top /><div className="mb-2 flex gap-1">{['Tout', 'Rap', 'Soninké', 'Nouveau'].map((x, i) => <span key={x} className={`rounded-full px-2 py-0.5 text-[8px] font-bold ${i === 0 ? 'bg-amber-500 text-black' : 'bg-white/10 text-gray-300'}`}>{x}</span>)}</div><div className="space-y-2.5"><Songs /></div></>),
  player: () => (<><Top /><Cover c="from-amber-400 to-orange-800" className="mx-auto mt-2 h-28 w-28 rounded-xl" /><p className="mt-3 text-center text-[11px] font-black text-white">Nuit à Nouakchott</p><p className="text-center text-[8px] text-gray-400">Artiste · 1 240 écoutes</p><div className="mx-3 mt-3 h-1 rounded-full bg-white/15"><div className="h-1 w-1/3 rounded-full bg-amber-500" /></div><div className="mt-3 flex items-center justify-center gap-4"><span className="text-xs text-gray-400">♡</span><div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-amber-500 text-black">▶<Tap /></div><span className="text-xs text-gray-400">↗</span></div></>),
  follow: () => (<><Top /><div className="flex items-center gap-2"><Cover c="from-violet-400 to-fuchsia-700" className="h-12 w-12 rounded-full" /><div><p className="text-[10px] font-black text-white">Nom de l’artiste</p><p className="text-[8px] text-gray-400">3 400 auditeurs</p></div></div><div className="mt-3 flex gap-1.5"><Btn tap className="flex-1">Suivre</Btn><div className="flex-1 rounded-full border border-amber-500/60 px-3 py-1.5 text-center text-[9px] font-bold text-amber-300">♥ Soutenir</div></div><div className="mt-3 space-y-2.5"><Songs /></div></>),
  buy: () => (<><Top /><Cover c="from-emerald-400 to-teal-800" className="mx-auto mt-1 h-24 w-24 rounded-xl" /><p className="mt-2 text-center text-[11px] font-black text-white">Album « Racines »</p><p className="text-center text-[8px] text-gray-400">Écoute l’extrait, puis achète</p><p className="mt-2 text-center text-base font-black text-white">2 500 MRU</p><Btn tap className="mx-3 mt-2">Acheter</Btn><p className="mt-2 text-center text-[8px] text-gray-500">Bankily · Masrvi · Wave</p></>),
  tip: () => (<><Top /><p className="text-[10px] font-black text-white">Soutenir l’artiste</p><p className="mb-2 text-[8px] text-gray-400">Presque tout lui revient</p><div className="grid grid-cols-4 gap-1">{[100, 200, 500, 1000].map((a, i) => <div key={a} className={`rounded-lg py-2 text-center text-[9px] font-bold ${i === 1 ? 'bg-amber-500 text-black' : 'bg-white/10 text-white'}`}>{a}</div>)}</div><div className="mt-2 rounded-lg border border-white/10 px-2 py-1.5 text-[8px] text-gray-500">Autre montant (MRU)</div><Btn tap className="mt-3">Envoyer 200 MRU</Btn></>),
  install: () => (<><div className="pt-6 text-center text-[8px] text-gray-400">Écran d’accueil du téléphone</div><div className="mx-auto mt-4 grid w-32 grid-cols-3 gap-3">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-8 w-8 rounded-lg bg-white/10" />)}<div className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-black ring-1 ring-amber-500/50"><img src="/images/logo-mark-96.png" alt="" className="h-6 w-auto" /><Tap /></div></div><p className="mt-5 text-center text-[9px] font-bold text-amber-300">Menu ⋮ puis « Installer l’application »</p></>),
  signup: () => (<><Top title="Créer mon compte" /><div className="mb-2 grid grid-cols-2 gap-1">{['Auditeur', 'Artiste', 'Beatmaker', 'Label'].map((x, i) => <div key={x} className={`rounded-lg border px-1.5 py-1.5 text-center text-[8px] font-bold ${i === 1 ? 'border-amber-500 bg-amber-500/10 text-white' : 'border-white/10 text-gray-400'}`}>{x}</div>)}</div>{['Nom d’artiste', 'E-mail', 'Mot de passe'].map((x) => <div key={x} className="mb-1.5 rounded-lg border border-white/10 px-2 py-1.5 text-[8px] text-gray-500">{x}</div>)}<Btn tap className="mt-2">Créer mon compte</Btn><div className="mt-2 rounded-full border border-white/15 py-1.5 text-center text-[8px] text-gray-300">Continuer avec Google</div></>),
  upload: () => (<><Top title="Publier" /><div className="relative rounded-xl border border-dashed border-amber-500/60 bg-amber-500/5 py-5 text-center"><p className="text-lg">⬆</p><p className="text-[9px] font-bold text-white">Dépose ton titre ici</p><Tap /></div><div className="mt-2 space-y-1.5">{['Titre', 'Genre · Langue', 'Pochette'].map((x) => <div key={x} className="rounded-lg border border-white/10 px-2 py-1.5 text-[8px] text-gray-500">{x}</div>)}</div><Btn className="mt-2">Publier</Btn></>),
  sell: () => (<><Top title="Vendre" /><div className="grid grid-cols-2 gap-1.5"><div className="rounded-xl border border-white/10 p-2 text-center"><p className="text-[9px] font-black text-white">Gratuit</p><p className="text-[7px] text-gray-400">Écoute libre</p></div><div className="relative rounded-xl border border-amber-500 bg-amber-500/10 p-2 text-center"><p className="text-[9px] font-black text-white">À vendre</p><p className="text-[7px] text-gray-400">Extrait + achat</p><Tap /></div></div><div className="mt-2 rounded-lg border border-white/10 px-2 py-1.5 text-[8px] text-gray-300">Prix : 2 500 MRU</div><div className="mt-2 flex items-center gap-1.5 rounded-lg bg-white/5 p-2"><div className="h-3 w-3 rounded border border-amber-400 bg-amber-500 text-center text-[7px] leading-3 text-black">✓</div><p className="text-[8px] text-gray-300">Précommande (sortie dans 14 jours)</p></div></>),
  money: () => (<><Top title="Mes revenus" /><div className="rounded-xl bg-white/5 p-3 text-center"><p className="text-[8px] text-gray-400">Solde disponible</p><p className="text-xl font-black text-emerald-300">4 320 MRU</p></div><div className="mt-2 space-y-1.5 text-[8px] text-gray-300"><div className="flex justify-between"><span>Vente « Racines »</span><b className="text-white">+1 500</b></div><div className="flex justify-between"><span>♥ Pourboire</span><b className="text-white">+180</b></div><div className="flex justify-between"><span>Vente « Racines »</span><b className="text-white">+1 500</b></div></div><Btn tap className="mt-3">Demander un versement</Btn></>),
  stats: () => (<><Top title="Mes résultats" /><div className="grid grid-cols-2 gap-1.5">{[['Écoutes', '12 480'], ['Abonnés', '860']].map(([a, b]) => <div key={a} className="rounded-xl bg-white/5 p-2 text-center"><p className="text-[7px] text-gray-400">{a}</p><p className="text-sm font-black text-white">{b}</p></div>)}</div><div className="relative mt-3 flex h-20 items-end gap-1">{[30, 45, 35, 60, 55, 80, 70, 95].map((h, i) => <div key={i} className="flex-1 rounded-t bg-amber-500" style={{ height: `${h}%` }} />)}<Tap /></div><p className="mt-2 text-center text-[8px] text-gray-400">Écoutes des 30 derniers jours</p></>),
  label: () => (<><Top title="Mon label" /><div className="mb-2 flex items-center gap-1.5"><Cover c="from-sky-400 to-blue-800" className="h-10 w-10 rounded-lg" /><div><p className="text-[10px] font-black text-white">Mon Label ✓</p><p className="text-[8px] text-gray-400">3 artistes</p></div></div>{['Artiste 1', 'Artiste 2', 'Artiste 3'].map((x, i) => <div key={x} className="mb-1.5 flex items-center gap-2 rounded-lg bg-white/5 p-1.5"><Cover c="from-violet-400 to-fuchsia-700" className="h-6 w-6 rounded-full" /><p className="flex-1 text-[9px] font-bold text-white">{x}</p><span className="rounded-full bg-emerald-500/20 px-1.5 text-[7px] text-emerald-300">{i === 2 ? 'en attente' : 'accepté'}</span></div>)}<Btn tap className="mt-2">+ Inviter un artiste</Btn></>),
  verify: () => (<><Top title="Vérification" /><div className="rounded-xl bg-sky-500/10 p-3 text-center"><p className="text-2xl text-sky-300">✓</p><p className="text-[10px] font-black text-white">Label vérifié</p><p className="text-[8px] text-gray-400">Badge visible sur ton profil</p></div><div className="mt-2 space-y-1.5">{['Nom du label', 'Pays', 'Preuve (lien, document)'].map((x) => <div key={x} className="rounded-lg border border-white/10 px-2 py-1.5 text-[8px] text-gray-500">{x}</div>)}</div><Btn tap className="mt-2">Envoyer la demande</Btn></>),
};

const PATHS = {
  LISTENER: {
    label: 'Auditeur', icon: Headphones, text: 'Écouter, aimer et soutenir',
    steps: [
      ['home', 'Découvre', 'Les nouveautés, les classements et la radio sont sur l’accueil. Choisis un genre ou une langue pour trouver ton style.'],
      ['player', 'Écoute et garde', 'Touche un titre pour l’écouter. Le cœur l’ajoute à tes favoris, tu peux aussi créer tes playlists.'],
      ['buy', 'Achète ou précommande', 'Sur les projets en vente, tu écoutes un extrait, puis tu paies avec Bankily, Masrvi ou Wave. Tu retrouves tout dans « Mes achats ».'],
      ['install', 'Installe l’application', 'Depuis le menu, « Installer l’application » met DANBE MUSIC sur ton écran d’accueil, comme une vraie application.'],
    ],
  },
  ARTIST: {
    label: 'Artiste', icon: Mic2, text: 'Publier, vendre, être payé',
    steps: [
      ['signup', 'Crée ton compte artiste', 'Gratuit et rapide, avec ton e-mail ou ton compte Google. Choisis « Artiste » et ton nom de scène.'],
      ['upload', 'Publie ta musique', 'Dépose ton titre, ajoute la pochette, le genre et la langue. Les auditeurs peuvent le trouver tout de suite.'],
      ['sell', 'Vends tes projets', 'Mets un prix sur un single ou un album, et propose une précommande pour créer l’attente avant la sortie.'],
      ['money', 'Reçois ton argent', 'Tu gardes la plus grande part de chaque vente et jusqu’à 90 % des pourboires. Retire ton solde dès 500 MRU.'],
    ],
  },
  LABEL: {
    label: 'Label', icon: Building2, text: 'Gérer mes artistes',
    steps: [
      ['verify', 'Fais vérifier ton label', 'Crée ton compte Label et envoie ta demande. Une fois validé, un badge apparaît sur ton profil.'],
      ['label', 'Réunis tes artistes', 'Invite tes artistes : ils acceptent depuis leur compte et rejoignent ton label.'],
      ['upload', 'Publie et vends', 'Ajoute les sorties de tes artistes, fixe les prix et programme les précommandes.'],
      ['stats', 'Suis les résultats', 'Écoutes, ventes et revenus de tout ton label au même endroit, jour après jour.'],
    ],
  },
};

const Phone = ({ scene }) => {
  const S = SCENES[scene] || SCENES.home;
  return (
    <div className="mx-auto w-[190px] rounded-[2rem] border-[5px] border-[#2a2622] bg-[#0b0b0b] p-1 shadow-2xl shadow-black/60">
      <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-[#2a2622]" />
      <div key={scene} className="h-[330px] animate-fadeInUp overflow-hidden rounded-[1.5rem] bg-[#0e0e0e] p-2.5"><S /></div>
    </div>
  );
};

const WelcomeTour = () => {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState(null);
  const [i, setI] = useState(0);

  useEffect(() => {
    const show = () => { setPath(null); setI(0); setOpen(true); };
    window.addEventListener('sm:open-tour', show);
    return () => window.removeEventListener('sm:open-tour', show);
  }, []);
  // Première visite : seulement sur l'accueil, pour un visiteur non connecté.
  useEffect(() => {
    if (isAuthenticated || location.pathname !== '/') return undefined;
    if (/bot|crawl|spider|lighthouse|headless/i.test(navigator.userAgent)) return undefined; // jamais devant les robots de recherche
    try { if (localStorage.getItem(KEY)) return undefined; } catch { return undefined; }
    const t = setTimeout(() => { setPath(null); setI(0); setOpen(true); }, 1500);
    return () => clearTimeout(t);
  }, [isAuthenticated, location.pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  if (!open) return null;

  function close() { setOpen(false); try { localStorage.setItem(KEY, '1'); } catch { /* ignoré */ } }
  const P = path && PATHS[path];
  const step = P?.steps[i];
  const last = P && i === P.steps.length - 1;

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/80 p-3 sm:items-center" onClick={close}>
      <div role="dialog" aria-modal="true" aria-label="Guide DANBE MUSIC" onClick={(e) => e.stopPropagation()}
        className="max-h-[94vh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/10 bg-[#141210] p-5 text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2"><img src="/images/logo-mark-96.png" alt="" className="h-7 w-auto" /><span className="font-black">DANBE <span className="text-amber-400">MUSIC</span></span></div>
          <button onClick={close} aria-label="Fermer" className="rounded-full p-1 text-gray-400 hover:bg-white/10"><X className="h-5 w-5" /></button>
        </div>

        {!P ? (
          <>
            <h2 className="mt-5 text-2xl font-black">Bienvenue !</h2>
            <p className="mt-1 text-sm text-gray-400">Dis-nous qui tu es : on te montre en 4 étapes comment ça marche.</p>
            <div className="mt-5 space-y-3">
              {Object.entries(PATHS).map(([id, p]) => (
                <button key={id} onClick={() => { setPath(id); setI(0); }} className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-left hover:border-amber-500/60">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400"><p.icon className="h-6 w-6" /></span>
                  <span className="flex-1"><b className="block text-base">{p.label}</b><span className="text-xs text-gray-400">{p.text}</span></span>
                  <ChevronRight className="h-5 w-5 text-gray-500" />
                </button>
              ))}
            </div>
            <button onClick={close} className="mt-4 w-full text-center text-sm text-gray-500 hover:text-gray-300">Passer, je découvre seul</button>
          </>
        ) : (
          <>
            <div className="mt-4"><Phone scene={step[0]} /></div>
            <div className="mt-4 flex justify-center gap-1.5">{P.steps.map((_, k) => <span key={k} className={`h-1.5 rounded-full transition-all ${k === i ? 'w-6 bg-amber-500' : 'w-1.5 bg-white/20'}`} />)}</div>
            <h2 className="mt-3 text-center text-xl font-black">{step[1]}</h2>
            <p className="mt-1 text-center text-sm leading-relaxed text-gray-300">{step[2]}</p>
            <div className="mt-5 flex items-center gap-2">
              <button onClick={() => (i === 0 ? setPath(null) : setI(i - 1))} className="rounded-full bg-white/10 px-5 py-3 text-sm font-bold hover:bg-white/15">Retour</button>
              {!last ? (
                <button onClick={() => setI(i + 1)} className="flex flex-1 items-center justify-center gap-1 rounded-full bg-amber-500 py-3 text-sm font-black text-black hover:bg-amber-400">Suivant <ChevronRight className="h-4 w-4" /></button>
              ) : isAuthenticated ? (
                <button onClick={close} className="flex flex-1 items-center justify-center gap-1 rounded-full bg-amber-500 py-3 text-sm font-black text-black hover:bg-amber-400"><Check className="h-4 w-4" /> Terminé</button>
              ) : (
                <Link to={`/register?role=${path}`} onClick={close} className="flex flex-1 items-center justify-center gap-1 rounded-full bg-amber-500 py-3 text-sm font-black text-black hover:bg-amber-400">Créer mon compte</Link>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export const TourMenuButton = ({ onOpen }) => (
  <button type="button" onClick={() => { onOpen?.(); openTour(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-gray-300 transition-colors hover:bg-white/5">
    <Smartphone className="h-5 w-5 flex-shrink-0" /> Comment ça marche ?
  </button>
);

export default WelcomeTour;
