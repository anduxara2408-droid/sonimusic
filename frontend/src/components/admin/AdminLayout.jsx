import React, { Suspense } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, ShieldCheck, Users, Music, Headset, Building2, List, LogOut, CreditCard, Settings, TrendingUp, Share2, MessageCircle, Mic2, Bell, Mail, Store, UserCheck
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Avatar from '../Avatar';
import NotificationsDropdown from '../NotificationsDropdown';

// Administration unique de DANBE MUSIC : toutes les fonctions au même endroit.
export const ADMIN_NAV = [
  { to: '/admin', icon: LayoutDashboard, label: "Vue d'ensemble", end: true },
  { to: '/admin/releases', icon: ShieldCheck, label: 'Sorties à vérifier' },
  { to: '/admin/demandes', icon: UserCheck, label: 'Demandes de compte' },
  { to: '/admin/users', icon: Users, label: 'Comptes' },
  { to: '/admin/songs', icon: Music, label: 'Titres' },
  { to: '/admin/publications', icon: Bell, label: 'Publications officielles' },
  { to: '/admin/vitrine', icon: Store, label: 'Vitrine officielle' },
  { to: '/admin/mailing', icon: Mail, label: 'E-mails' },
  { to: '/admin/paroles', icon: Mic2, label: 'Paroles' },
  { to: '/admin/tickets', icon: Headset, label: 'Service client' },
  { to: '/admin/payments', icon: CreditCard, label: 'Paiements' },
  { to: '/admin/argent', icon: TrendingUp, label: 'Argent' },
  { to: '/admin/labels', icon: Building2, label: 'Labels et devises' },
  { to: '/admin/beats', icon: Music, label: 'Beats' },
  { to: '/admin/monetisation', icon: TrendingUp, label: 'Pubs, annonces et revenus' },
  { to: '/admin/reseaux', icon: Share2, label: 'Réseaux sociaux' },
  { to: '/admin/assistant', icon: MessageCircle, label: 'Assistant IA' },
  { to: '/admin/sauvegarde', icon: ShieldCheck, label: 'Sauvegarde' },
  { to: '/admin/audit', icon: List, label: 'Archives et journal' },
];

const AdminLayout = ({ children }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const linkCls = ({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
    isActive ? 'bg-amber-500/10 text-amber-400' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`;

  return (
    <div className="flex min-h-screen bg-[#0a0a0a] text-white">
      <aside className="sticky top-0 hidden h-screen w-64 flex-shrink-0 flex-col border-r border-white/10 lg:flex">
        <Link to="/admin" className="flex items-center gap-3 p-6">
          <img src="/images/logo-mark-96.png" alt="" width="54" height="42" className="h-10 w-auto" />
          <span>
            <span className="block bg-gradient-to-r from-orange-500 to-yellow-500 bg-clip-text text-xl font-black text-transparent">DANBE MUSIC</span>
            <span className="block text-xs text-gray-500">Administration</span>
          </span>
        </Link>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3">
          {ADMIN_NAV.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.end} className={linkCls}><i.icon className="h-5 w-5" />{i.label}</NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 p-4">
          <Link to="/settings" className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-white/5">
            <Avatar src={user?.profilePic} name={user?.name} size={32} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{user?.name || 'Administrateur'}</p>
              <p className="text-xs text-gray-500">Administrateur</p>
            </div>
          </Link>
          <button onClick={() => { logout(); navigate('/login'); }} className="mt-2 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-gray-400 hover:bg-white/5 hover:text-white">
            <LogOut className="h-5 w-5" /> Déconnexion
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1 bg-[#121212]">
        {/* Navigation mobile : bandeau défilant */}
        <div className="sticky top-0 z-20 border-b border-white/10 bg-[#0a0a0a]/95 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <Link to="/admin" className="flex items-center gap-2 font-black text-amber-400">
              <img src="/images/logo-mark-96.png" alt="" width="41" height="32" className="h-8 w-auto" />
              <span>DANBE MUSIC <span className="text-xs font-normal text-gray-500">Admin</span></span>
            </Link>
            <div className="flex items-center gap-3">
              <NotificationsDropdown />
              <Link to="/settings" aria-label="Paramètres et sécurité" className="text-gray-400 hover:text-white"><Settings className="h-5 w-5" /></Link>
              <button onClick={() => { logout(); navigate('/login'); }} aria-label="Déconnexion" className="text-gray-400 hover:text-white"><LogOut className="h-5 w-5" /></button>
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-2 pb-2">
            {ADMIN_NAV.map((i) => (
              <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => `flex flex-shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${isActive ? 'bg-amber-500 text-black' : 'bg-white/5 text-gray-300'}`}>
                <i.icon className="h-3.5 w-3.5" />{i.label}
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="sticky top-0 z-20 hidden items-center justify-end gap-3 border-b border-white/10 bg-[#121212]/95 px-8 py-3 backdrop-blur lg:flex">
          <NotificationsDropdown />
          <Link to="/settings" aria-label="Paramètres" className="rounded-full p-1.5 text-gray-300 hover:bg-white/10 hover:text-white"><Settings className="h-5 w-5" /></Link>
        </div>
        <main className="mx-auto max-w-7xl p-4 sm:p-8"><Suspense fallback={<div className="flex min-h-[40vh] items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" /></div>}>{children}</Suspense></main>
      </div>
    </div>
  );
};

export default AdminLayout;
