import React, { Suspense, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Home, Rss, Search, Library, Radio, Trophy, Users, Disc3, Heart, ListMusic, Upload,
  LayoutDashboard, Shield, LogOut, LogIn, UserPlus, Menu, X, Headset, User, Building2, CreditCard, Settings, Sparkles, Album, TrendingUp, MessageCircle, Music, BadgeCheck, Share2, Globe2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isOfficialAccount } from '../lib/official';
import PlayerBar from './PlayerBar';
import AssistantWidget from './assistant/AssistantWidget';
import LockedSongNotice from './LockedSongNotice';
import AssistantButton from './assistant/AssistantButton';
import Footer from './Footer';
import CookieConsent from './CookieConsent';
import AnnouncementBar from './AnnouncementBar';
import NotificationsDropdown from './NotificationsDropdown';
import ChatIcon from './chat/ChatIcon';
import Avatar from './Avatar';
import AdminLayout from './admin/AdminLayout';
import InstallApp from './InstallApp';
import WelcomeTour, { TourMenuButton } from './WelcomeTour';
import { Wrench as WrenchIcon } from 'lucide-react';

const ToolsMenuLink = ({ onOpen }) => (
  <Link to="/outils" onClick={onOpen} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-gray-300 transition-colors hover:bg-white/5">
    <WrenchIcon className="h-5 w-5 flex-shrink-0" /> Outils et intégrations
  </Link>
);

const linkClass = ({ isActive }) =>
  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
    isActive ? 'bg-white/10 text-white' : 'text-gray-400 hover:bg-white/5 hover:text-white'
  }`;

const ROLE_CHIP = {
  LISTENER: ['Espace auditeur', 'bg-emerald-500/15 text-emerald-300', 'bg-emerald-400'],
  ARTIST: ['Espace artiste', 'bg-amber-500/15 text-amber-300', 'bg-amber-400'],
  BEATMAKER: ['Espace beatmaker', 'bg-violet-500/15 text-violet-300', 'bg-violet-400'],
  LABEL: ['Espace label', 'bg-sky-500/15 text-sky-300', 'bg-sky-400'],
};
const RoleChip = ({ role }) => {
  const c = ROLE_CHIP[role];
  if (!c) return null;
  return <p className={`mx-3 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold ${c[1]}`}><span className={`h-2 w-2 rounded-full ${c[2]}`} />{c[0]}</p>;
};

const Section = ({ title, items, onNavigate }) => (
  <div>
    {title && <p className="mb-1 px-3 text-[11px] font-bold uppercase tracking-wider text-gray-600">{title}</p>}
    <div className="space-y-0.5">
      {items.map((item) => (
        <NavLink key={item.to} to={item.to} end={item.to === '/'} className={linkClass} onClick={onNavigate}>
          <item.icon className="h-5 w-5 flex-shrink-0" />
          <span className="truncate">{item.label}</span>
        </NavLink>
      ))}
    </div>
  </div>
);

// Affiché une fraction de seconde pendant le chargement d'une page : le menu et le lecteur restent en place.
export const PageLoading = () => (
  <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-label="Chargement">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
  </div>
);

const SiteLayout = ({ children }) => {
  const { user, logout, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => { setMenuOpen(false); window.scrollTo(0, 0); }, [location.pathname]);

  // Messagerie : écran fixe comme une application (pas de pied de page, la page ne défile pas).
  const chatMode = location.pathname.startsWith('/messages');
  const inConversation = /^\/messages\/.+/.test(location.pathname);
  useEffect(() => {
    if (!chatMode) return undefined;
    const h = document.documentElement; const b = document.body;
    const prev = [h.style.overflow, b.style.overflow, b.style.overscrollBehavior];
    h.style.overflow = 'hidden'; b.style.overflow = 'hidden'; b.style.overscrollBehavior = 'none';
    return () => { [h.style.overflow, b.style.overflow, b.style.overscrollBehavior] = prev; };
  }, [chatMode]);

  const role = user?.role;
  const official = isOfficialAccount(user);
  const main = [
    { to: '/', icon: Home, label: 'Accueil' },
    { to: '/feed', icon: Rss, label: "Fil d'actualités" },
    { to: '/search', icon: Search, label: 'Rechercher' },
    { to: '/top', icon: Trophy, label: 'Classements' },
    { to: '/radio', icon: Radio, label: 'Radio 24h/24' },
    { to: '/artists', icon: Users, label: 'Artistes' },
    { to: '/carte', icon: Globe2, label: 'DanbeMap' },
    { to: '/boutique', icon: Disc3, label: 'Albums & projets' },
    { to: '/boutique', icon: CreditCard, label: 'Boutique' },
    { to: '/beats', icon: Music, label: 'Beats' },
  ];
  const library = [
    { to: '/library', icon: Library, label: 'Bibliothèque' },
    { to: '/favorites', icon: Heart, label: "Titres aimés" },
    { to: '/playlists', icon: ListMusic, label: 'Playlists' },
    { to: '/messages', icon: MessageCircle, label: 'Messages' },
    { to: '/achats', icon: Album, label: 'Mes achats' },
  ];
  const homeOf = { ARTIST: '/artist-dashboard', LABEL: '/label-dashboard', BEATMAKER: '/beatmaker', ADMIN: '/admin' };
  const myHome = homeOf[role] || '/dashboard';
  const listener = [
    { to: '/dashboard', icon: LayoutDashboard, label: 'Mon espace' },
    { to: '/settings', icon: Settings, label: 'Paramètres' },
  ];
  const artist = [
    { to: '/artist-dashboard', icon: LayoutDashboard, label: 'Studio artiste' },
    { to: '/studio/publish', icon: Upload, label: 'Publier une sortie' },
    { to: '/revenus', icon: TrendingUp, label: 'Ventes et revenus' },
    { to: '/certification', icon: BadgeCheck, label: 'Certification' },
    { to: '/parrainage', icon: Share2, label: 'Parrainage' },
    { to: '/settings', icon: Settings, label: 'Profil et paramètres' },
  ];
  const label = [
    { to: '/label-dashboard', icon: Building2, label: 'Espace label' },
    { to: '/studio/publish', icon: Upload, label: 'Publier une sortie' },
    { to: '/revenus', icon: TrendingUp, label: 'Ventes et revenus' },
    { to: '/certification', icon: BadgeCheck, label: 'Certification' },
    { to: '/parrainage', icon: Share2, label: 'Parrainage' },
    { to: '/settings', icon: Settings, label: 'Profil et paramètres' },
  ];
  const beatmaker = [
    { to: '/beatmaker', icon: LayoutDashboard, label: 'Espace beatmaker' },
    { to: '/beatmaker/new', icon: Upload, label: 'Ajouter un beat' },
    { to: '/revenus', icon: TrendingUp, label: 'Ventes et revenus' },
    { to: '/certification', icon: BadgeCheck, label: 'Certification' },
    { to: '/settings', icon: Settings, label: 'Profil et paramètres' },
  ];
  const admin = [
    { to: '/admin', icon: Shield, label: 'Administration' },
    { to: '/settings', icon: Settings, label: 'Paramètres' },
  ];
  const help = [
    { to: '/contact', icon: Headset, label: 'Service client' },
    { to: '/soutenir', icon: Sparkles, label: 'Soutenir DANBE MUSIC' },
  ];

  // Compte officiel : seulement ce qui lui sert (pas de boutique, d'achats, de publication ni de ventes).
  const officialMain = main.filter((i) => !['Albums & projets', 'Boutique', 'Beats'].includes(i.label));
  const officialLibrary = library.filter((i) => i.label === 'Messages');
  const officialMenu = [
    { to: '/label-dashboard', icon: Building2, label: 'Espace officiel' },
    { to: '/settings', icon: Settings, label: 'Profil et paramètres' },
  ];

  // Chaque type de compte a son propre menu : l'auditeur écoute, le créateur gère son espace avant tout.
  const isCreator = ['ARTIST', 'LABEL', 'BEATMAKER'].includes(role);
  const ROLE_SECTION_TITLE = { ARTIST: 'Mon studio', LABEL: 'Mon label', BEATMAKER: 'Mon atelier' };
  const creatorItems = { ARTIST: artist, LABEL: label, BEATMAKER: beatmaker }[role] || [];
  const discover = main.filter((i) => {
    if (!isAuthenticated) return true;
    if (i.label === 'Albums & projets') return false; // doublon de la Boutique
    if (role === 'LISTENER' && i.label === 'Beats') return false; // les beats s'adressent aux créateurs
    return true;
  });
  const creatorLibrary = library.filter((i) => ['Titres aimés', 'Playlists', 'Messages', 'Mes achats'].includes(i.label));

  const navSections = (onNavigate) => official ? (
    <>
      <Section items={officialMain} onNavigate={onNavigate} />
      <Section title="Ma musique" items={officialLibrary} onNavigate={onNavigate} />
      <Section title="Compte officiel" items={officialMenu} onNavigate={onNavigate} />
      <Section title="Aide" items={help.filter((i) => i.label === 'Service client')} onNavigate={onNavigate} />
    </>
  ) : (
    <>
      {isAuthenticated && role !== 'ADMIN' && <RoleChip role={role} />}
      {isCreator && <Section title={ROLE_SECTION_TITLE[role]} items={creatorItems} onNavigate={onNavigate} />}
      <Section title={isCreator ? 'Découvrir' : undefined} items={discover} onNavigate={onNavigate} />
      {isAuthenticated && <Section title="Ma musique" items={isCreator ? creatorLibrary : library} onNavigate={onNavigate} />}
      {role === 'LISTENER' && <Section title="Mon compte" items={listener} onNavigate={onNavigate} />}
      {role === 'ADMIN' && <Section title="Administration" items={admin} onNavigate={onNavigate} />}
      <Section title="Aide" items={help} onNavigate={onNavigate} />
    </>
  );

  const submitSearch = (e) => {
    e.preventDefault();
    if (query.trim()) navigate(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const tabs = isCreator && isAuthenticated ? [
    { to: '/', icon: Home, label: 'Accueil' },
    { to: '/search', icon: Search, label: 'Rechercher' },
    role === 'BEATMAKER'
      ? { to: '/beatmaker/new', icon: Upload, label: 'Beat' }
      : { to: '/studio/publish', icon: Upload, label: 'Publier' },
    { to: '/messages', icon: MessageCircle, label: 'Messages' },
    { to: myHome, icon: LayoutDashboard, label: ROLE_SECTION_TITLE[role].replace('Mon ', '').replace(/^./, (c) => c.toUpperCase()) },
  ] : [
    { to: '/', icon: Home, label: 'Accueil' },
    { to: '/feed', icon: Rss, label: 'Fil' },
    { to: '/search', icon: Search, label: 'Rechercher' },
    { to: '/library', icon: Library, label: 'Bibliothèque' },
    { to: isAuthenticated ? myHome : '/login', icon: User, label: isAuthenticated ? 'Mon espace' : 'Connexion' },
  ];

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#0b0b0b] text-white">
      {/* Barre du haut */}
      <AnnouncementBar />
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0b0b0b]/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-screen-2xl items-center gap-1.5 px-3 sm:gap-2 sm:px-4 md:h-16 md:gap-3 md:px-6">
          <button onClick={() => setMenuOpen(true)} className="text-gray-300 md:hidden" aria-label="Menu"><Menu className="h-6 w-6" /></button>
          <Link to="/" className="flex flex-shrink-0 items-center gap-1.5 sm:gap-2 md:w-56" aria-label="DANBE MUSIC, accueil">
            <img src="/images/logo-mark-96.png" alt="" width="38" height="30" className="h-7 w-auto sm:h-8 md:h-9" />
            <span className="text-[15px] font-black tracking-tighter sm:text-lg sm:tracking-tight md:text-xl">DANBE <span className="text-amber-400">MUSIC</span></span>
          </Link>
          <form onSubmit={submitSearch} className="hidden max-w-xl flex-1 md:block">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un titre, un artiste…" className="w-full rounded-full border border-white/10 bg-white/5 py-2.5 pl-11 pr-4 text-sm text-white placeholder-gray-500 outline-none focus:border-amber-500/60" />
            </div>
          </form>
          <div className="ml-auto flex items-center gap-1 sm:gap-3">
            {isAuthenticated ? (
              <>
                <AssistantButton />
                <ChatIcon />
                <NotificationsDropdown />
                <Link to={myHome} className="flex items-center gap-2 rounded-full bg-white/5 py-1 pl-1 pr-3 hover:bg-white/10">
                  <Avatar src={user?.profilePic} name={user?.artistName || user?.name} size={28} />
                  <span className="hidden max-w-[120px] truncate text-sm font-medium sm:inline">{user?.artistName || user?.name}</span>
                </Link>
              </>
            ) : (
              <>
                <Link to="/login" className="whitespace-nowrap rounded-full px-1.5 py-2 text-[13px] font-semibold text-white hover:text-amber-300 sm:px-3 sm:text-sm">Connexion</Link>
                <Link to="/register" className="whitespace-nowrap rounded-full bg-amber-500 px-2.5 py-2 text-[13px] font-bold text-black hover:bg-amber-400 sm:px-4 sm:text-sm"><span className="sm:hidden">S'inscrire</span><span className="hidden sm:inline">Créer un compte</span></Link>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-screen-2xl">
        {/* Menu latéral (ordinateur) */}
        <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-60 flex-shrink-0 flex-col justify-between overflow-y-auto border-r border-white/10 px-3 py-5 md:flex">
          <nav className="space-y-6">{navSections()}<TourMenuButton /><ToolsMenuLink /><InstallApp variant="menu" /></nav>
          {isAuthenticated && (
            <button onClick={handleLogout} className="mt-6 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-gray-400 hover:bg-white/5 hover:text-red-400">
              <LogOut className="h-5 w-5" /> Déconnexion
            </button>
          )}
        </aside>

        <main className={chatMode ? 'min-w-0 flex-1' : 'min-w-0 flex-1 pb-40 md:pb-28'}>
          <Suspense fallback={<PageLoading />}>{children}</Suspense>
          {!chatMode && <Footer />}
        </main>
      </div>

      {/* Menu plein écran (téléphone) */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setMenuOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[82%] max-w-xs flex-col overflow-y-auto bg-[#111] px-3 py-4">
            <div className="mb-4 flex items-center justify-between px-2">
              <Link to="/" className="flex items-center gap-2"><img src="/images/logo-mark-96.png" alt="" width="43" height="34" className="h-8 w-auto" /><span className="text-lg font-black">DANBE <span className="text-amber-400">MUSIC</span></span></Link>
              <button onClick={() => setMenuOpen(false)} aria-label="Fermer"><X className="h-6 w-6 text-gray-300" /></button>
            </div>
            <nav className="space-y-6">{navSections(() => setMenuOpen(false))}<TourMenuButton onOpen={() => setMenuOpen(false)} /><ToolsMenuLink onOpen={() => setMenuOpen(false)} /><InstallApp variant="menu" onOpen={() => setMenuOpen(false)} /></nav>
            <div className="mt-6 border-t border-white/10 pt-4">
              {isAuthenticated ? (
                <button onClick={handleLogout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-red-400 hover:bg-white/5">
                  <LogOut className="h-5 w-5" /> Déconnexion
                </button>
              ) : (
                <div className="space-y-2 px-1">
                  <Link to="/login" className="flex items-center justify-center gap-2 rounded-full border border-white/15 py-2.5 text-sm font-semibold"><LogIn className="h-4 w-4" /> Connexion</Link>
                  <Link to="/register" className="flex items-center justify-center gap-2 rounded-full bg-amber-500 py-2.5 text-sm font-bold text-black"><UserPlus className="h-4 w-4" /> Créer un compte</Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <AssistantWidget />
      <LockedSongNotice />
      <div className={chatMode ? 'hidden md:block' : ''}><PlayerBar /></div>

      {/* Onglets du bas (téléphone) */}
      <nav className={`fixed inset-x-0 bottom-0 z-40 h-[60px] ${inConversation ? 'hidden' : 'flex'} items-stretch border-t border-white/10 bg-[#0b0b0b]/95 backdrop-blur md:hidden`}>
        {tabs.map((t) => (
          <NavLink key={t.label} to={t.to} end={t.to === '/'} className={({ isActive }) => `flex flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${isActive ? 'text-white' : 'text-gray-500'}`}>
            <t.icon className="h-5 w-5" />
            {t.label}
          </NavLink>
        ))}
      </nav>

      <CookieConsent />
      <WelcomeTour />
    </div>
  );
};

// Le compte administrateur a son propre environnement : il ne voit pas le site public.
// Seules quelques pages utiles au contrôle (fiche d'un titre, d'une sortie, d'un profil, paramètres)
// s'ouvrent, et toujours dans le cadre de l'administration.
const ADMIN_OPEN = [/^\/song\//, /^\/release\//, /^\/artist\//, /^\/user\//, /^\/label\//, /^\/beat\//, /^\/licence\//, /^\/settings/, /^\/notifications/, /^\/securite\//, /^\/verify/, /^\/reset-password/, /^\/confirm-email-change/];

const Layout = ({ children }) => {
  const { user } = useAuth();
  const location = useLocation();
  if (user?.role === 'ADMIN') {
    if (!ADMIN_OPEN.some((r) => r.test(location.pathname))) return <Navigate to="/admin" replace />;
    return <AdminLayout>{children}</AdminLayout>;
  }
  return <SiteLayout>{children}</SiteLayout>;
};

export default Layout;
