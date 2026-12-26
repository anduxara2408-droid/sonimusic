import { lazy, Suspense } from 'react';
import ErrorBoundary from './components/ErrorBoundary';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { isOfficialAccount } from './lib/official';
import { NotificationProvider } from './context/NotificationContext';
import Layout from './components/Layout';
import AdminLayout from './components/admin/AdminLayout';
import Home from './pages/Home';
import { PlayerProvider } from './context/PlayerContext';
import { CallProvider } from './context/CallContext';
import { LikesProvider } from './context/LikesContext';

import { WelcomeGate } from './components/Welcome';
import LaunchGate, { NeedPassword } from './components/LaunchGate';
import MaintenanceGate from './components/MaintenanceGate';

// Chaque page est chargée seulement quand on la visite : le premier affichage du site est beaucoup plus léger.
const Register = lazy(() => import('./pages/Register'));
const ChooseType = lazy(() => import('./pages/ChooseType'));
const Login = lazy(() => import('./pages/Login'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const VerifyEmail = lazy(() => import('./pages/VerifyEmail'));
const ConfirmEmailChange = lazy(() => import('./pages/ConfirmEmailChange'));
const Publish = lazy(() => import('./pages/studio/Publish'));
const MySongs = lazy(() => import('./pages/MySongs'));
const Collabs = lazy(() => import('./pages/studio/Collabs'));
const ArtistDashboard = lazy(() => import('./pages/ArtistDashboard'));
const AdminSongs = lazy(() => import('./pages/admin/AdminSongs'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'));
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview'));
const AdminRoleRequests = lazy(() => import('./pages/admin/AdminRoleRequests'));
const AdminTickets = lazy(() => import('./pages/admin/AdminTickets'));
const AdminAudit = lazy(() => import('./pages/admin/AdminAudit'));
const AdminLyrics = lazy(() => import('./pages/admin/AdminLyrics'));
const AdminPosts = lazy(() => import('./pages/admin/AdminPosts'));
const AdminMailing = lazy(() => import('./pages/admin/AdminMailing'));
const AdminOfficial = lazy(() => import('./pages/admin/AdminOfficial'));
const Discover = lazy(() => import('./pages/Discover'));
const ArtistProfile = lazy(() => import('./pages/ArtistProfile'));
const About = lazy(() => import('./pages/About'));
const Tools = lazy(() => import('./pages/Tools'));
const ToolPoster = lazy(() => import('./pages/tools/Poster'));
const ToolWriter = lazy(() => import('./pages/tools/Writer'));
const SongPage = lazy(() => import('./pages/SongPage'));
const Feed = lazy(() => import('./pages/Feed'));
const Library = lazy(() => import('./pages/Library'));
const LikedSongs = lazy(() => import('./pages/LikedSongs'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Playlists = lazy(() => import('./pages/Playlists'));
const Radio = lazy(() => import('./pages/Radio'));
const Search = lazy(() => import('./pages/Search'));
const Top = lazy(() => import('./pages/Top'));
const Cgu = lazy(() => import('./pages/Cgu'));
const Mentions = lazy(() => import('./pages/Mentions'));
const Artists = lazy(() => import('./pages/Artists'));
const Atlas = lazy(() => import('./pages/Atlas'));
const Contact = lazy(() => import('./pages/Contact'));
const XaraMotionLabel = lazy(() => import('./pages/XaraMotionLabel'));
const Beats = lazy(() => import('./pages/beats/Beats'));
const BeatPage = lazy(() => import('./pages/beats/BeatPage'));
const InvitePage = lazy(() => import('./pages/beats/InvitePage'));
const BeatmakerDashboard = lazy(() => import('./pages/beats/BeatmakerDashboard'));
const BeatEditor = lazy(() => import('./pages/beats/BeatEditor'));
const LicensePage = lazy(() => import('./pages/beats/LicensePage'));
const UserProfile = lazy(() => import('./pages/UserProfile'));
const ReleasePage = lazy(() => import('./pages/store/ReleasePage'));
const Store = lazy(() => import('./pages/store/Store'));
const LabelDashboard = lazy(() => import('./pages/label/LabelDashboard'));
const LabelPage = lazy(() => import('./pages/label/LabelPage'));
const AdminLabels = lazy(() => import('./pages/admin/AdminLabels'));
const AdminBeats = lazy(() => import('./pages/admin/AdminBeats'));
const AdminMonetize = lazy(() => import('./pages/admin/AdminMonetize'));
const AdminFinance = lazy(() => import('./pages/admin/AdminFinance'));
const AdminSocial = lazy(() => import('./pages/admin/AdminSocial'));
const News = lazy(() => import('./pages/News'));
const Support = lazy(() => import('./pages/Support'));
const SecurityAlert = lazy(() => import('./pages/SecurityAlert'));
const Settings = lazy(() => import('./pages/Settings'));
const Checkout = lazy(() => import('./pages/store/Checkout'));
import SeoManager from './components/SeoManager';
const Referral = lazy(() => import('./pages/Referral'));
const OAuthCallback = lazy(() => import('./pages/OAuthCallback'));
const AdminBackup = lazy(() => import('./pages/admin/AdminBackup'));
const AdminAssistant = lazy(() => import('./pages/admin/AdminAssistant'));
const Certification = lazy(() => import('./pages/Certification'));
const Join = lazy(() => import('./pages/Join'));
const Purchases = lazy(() => import('./pages/store/Purchases'));
const Earnings = lazy(() => import('./pages/studio/Earnings'));
const VerifyStatement = lazy(() => import('./pages/store/VerifyStatement'));
const AdminPayments = lazy(() => import('./pages/admin/AdminPayments'));
const Messages = lazy(() => import('./pages/Messages'));
const PlaylistDetail = lazy(() => import('./pages/PlaylistDetail'));
const AdminReleases = lazy(() => import('./pages/admin/AdminReleases').then((m) => ({ default: m.AdminReleases })));
const AdminReleaseDetail = lazy(() => import('./pages/admin/AdminReleases').then((m) => ({ default: m.AdminReleaseDetail })));
const Confidentialite = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.Confidentialite })));
const Cookies = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.Cookies })));
const ArtistesLabels = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.ArtistesLabels })));
const Cgv = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.Cgv })));

const PrivateRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center">
        <div className="text-white">Chargement...</div>
      </div>
    );
  }
  
  return isAuthenticated ? children : <Navigate to="/login" />;
};

// Chaque espace est réservé à son type de compte ; les autres sont renvoyés vers le leur.
const HOME_BY_ROLE = { ARTIST: '/artist-dashboard', LABEL: '/label-dashboard', BEATMAKER: '/beatmaker', ADMIN: '/admin', LISTENER: '/dashboard' };
const RoleRoute = ({ roles, children }) => {
  const { isAuthenticated, loading, user } = useAuth();
  if (loading) return <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center"><div className="text-white">Chargement...</div></div>;
  if (!isAuthenticated) return <Navigate to="/login" />;
  if (!roles.includes(user?.role)) return <Navigate to={HOME_BY_ROLE[user?.role] || '/'} replace />;
  return children;
};

// Le compte officiel n'a pas accès à la publication, aux ventes, à la certification, au parrainage ni aux achats.
const NoOfficial = ({ children }) => {
  const { user } = useAuth();
  return isOfficialAccount(user) ? <Navigate to="/label-dashboard" replace /> : children;
};

const AdminRoute = ({ children }) => {
  const { isAuthenticated, loading, user } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center">
        <div className="text-white">Chargement...</div>
      </div>
    );
  }
  
  if (!isAuthenticated) {
    return <Navigate to="/login" />;
  }
  
  if (user?.role !== 'ADMIN') {
    return <Navigate to="/" />;
  }
  
  return children;
};

function App() {
  return (
      <AuthProvider>
      <NotificationProvider>
       <LikesProvider>
       <PlayerProvider>
       <CallProvider>
        <BrowserRouter>
          <SeoManager />
          <WelcomeGate />
          <ErrorBoundary>
          <Suspense fallback={<div className="min-h-screen bg-[#0d0d0e]" />}>
          <MaintenanceGate>
          <LaunchGate>
          <NeedPassword>
          <Routes>
            <Route path="/bienvenue" element={<Layout><Home /></Layout>} />
            <Route path="/" element={<Layout><Home /></Layout>} />
            <Route path="/register" element={<Layout><Register /></Layout>} />
            <Route path="/choisir-type" element={<PrivateRoute><Layout><ChooseType /></Layout></PrivateRoute>} />
            <Route path="/login" element={<Layout><Login /></Layout>} />
            <Route path="/forgot-password" element={<Layout><ForgotPassword /></Layout>} />
            <Route path="/reset-password" element={<Layout><ResetPassword /></Layout>} />
            <Route path="/discover" element={<Layout><Discover /></Layout>} />
            <Route path="/artist/:id" element={<Layout><ArtistProfile /></Layout>} />
            <Route path="/verify" element={<Layout><VerifyEmail /></Layout>} />
            <Route path="/confirm-email-change" element={<Layout><ConfirmEmailChange /></Layout>} />
            <Route path="/rejoindre" element={<Layout><Join /></Layout>} />
            <Route path="/outils" element={<Layout><Tools /></Layout>} />
            <Route path="/outils/affiche" element={<RoleRoute roles={['ARTIST', 'LABEL', 'BEATMAKER']}><Layout><ToolPoster /></Layout></RoleRoute>} />
            <Route path="/outils/redacteur" element={<RoleRoute roles={['ARTIST', 'LABEL', 'BEATMAKER']}><Layout><ToolWriter /></Layout></RoleRoute>} />
            <Route path="/about" element={<Layout><About /></Layout>} />
            <Route path="/actualites" element={<Layout><News /></Layout>} />
            <Route path="/albums" element={<Navigate to="/boutique" replace />} />
            <Route path="/feed" element={<Layout><Feed /></Layout>} />
            <Route path="/song/:id" element={<Layout><SongPage /></Layout>} />
            <Route path="/confidentialite" element={<Layout><Confidentialite /></Layout>} />
            <Route path="/cookies" element={<Layout><Cookies /></Layout>} />
            <Route path="/conditions-de-vente" element={<Layout><Cgv /></Layout>} />
            <Route path="/artistes-labels" element={<Layout><ArtistesLabels /></Layout>} />
            <Route path="/notifications" element={<PrivateRoute><Layout><Notifications /></Layout></PrivateRoute>} />
            <Route path="/radio" element={<Layout><Radio /></Layout>} />
            <Route path="/search" element={<Layout><Search /></Layout>} />
            <Route path="/top" element={<Layout><Top /></Layout>} />
            <Route path="/verifier" element={<Layout><VerifyStatement /></Layout>} />
            <Route path="/cgu" element={<Layout><Cgu /></Layout>} />
            <Route path="/mentions" element={<Layout><Mentions /></Layout>} />
            <Route path="/artists" element={<Layout><Artists /></Layout>} />
            <Route path="/carte" element={<Layout><Atlas /></Layout>} />
            <Route path="/auth/callback" element={<Layout><OAuthCallback /></Layout>} />
            <Route path="/securite/alerte" element={<Layout><SecurityAlert /></Layout>} />
            <Route path="/soutenir" element={<Layout><Support /></Layout>} />
            <Route path="/contact" element={<Layout><Contact /></Layout>} />
            <Route path="/beats" element={<Layout><Beats /></Layout>} />
            <Route path="/beat/:id" element={<Layout><BeatPage /></Layout>} />
            <Route path="/invitation/:id" element={<PrivateRoute><Layout><InvitePage /></Layout></PrivateRoute>} />
            <Route path="/licence/:number" element={<PrivateRoute><Layout><LicensePage /></Layout></PrivateRoute>} />
            <Route path="/beatmaker" element={<RoleRoute roles={['BEATMAKER']}><Layout><BeatmakerDashboard /></Layout></RoleRoute>} />
            <Route path="/beatmaker/new" element={<RoleRoute roles={['BEATMAKER']}><Layout><BeatEditor /></Layout></RoleRoute>} />
            <Route path="/beatmaker/edit/:id" element={<RoleRoute roles={['BEATMAKER']}><Layout><BeatEditor /></Layout></RoleRoute>} />
            <Route path="/xara-motion-label" element={<Layout><XaraMotionLabel /></Layout>} />
            <Route path="/user/:id" element={<Layout><UserProfile /></Layout>} />
            <Route path="/boutique" element={<Layout><Store /></Layout>} />
            <Route path="/release/:id" element={<Layout><ReleasePage /></Layout>} />
            <Route path="/label/:id" element={<Layout><LabelPage /></Layout>} />
            <Route path="/label-dashboard" element={<RoleRoute roles={['LABEL']}><Layout><LabelDashboard /></Layout></RoleRoute>} />
            
            <Route path="/dashboard" element={<RoleRoute roles={['LISTENER']}><Layout><Dashboard /></Layout></RoleRoute>} />
            <Route path="/parrainage" element={<PrivateRoute><NoOfficial><Layout><Referral /></Layout></NoOfficial></PrivateRoute>} />
            <Route path="/certification" element={<PrivateRoute><NoOfficial><Layout><Certification /></Layout></NoOfficial></PrivateRoute>} />
            <Route path="/paiement/:ref" element={<PrivateRoute><Layout><Checkout /></Layout></PrivateRoute>} />
            <Route path="/messages" element={<PrivateRoute><Layout><Messages /></Layout></PrivateRoute>} />
            <Route path="/messages/:id" element={<PrivateRoute><Layout><Messages /></Layout></PrivateRoute>} />
            <Route path="/achats" element={<PrivateRoute><NoOfficial><Layout><Purchases /></Layout></NoOfficial></PrivateRoute>} />
            <Route path="/revenus" element={<RoleRoute roles={['ARTIST', 'LABEL', 'BEATMAKER']}><NoOfficial><Layout><Earnings /></Layout></NoOfficial></RoleRoute>} />
            <Route path="/settings" element={<PrivateRoute><Layout><Settings /></Layout></PrivateRoute>} />
            <Route path="/edit-profile" element={<Navigate to="/settings" replace />} />
            <Route path="/studio/publish" element={<RoleRoute roles={['ARTIST', 'LABEL']}><NoOfficial><Layout><Publish /></Layout></NoOfficial></RoleRoute>} />
            <Route path="/add-song" element={<Navigate to="/studio/publish" replace />} />
            <Route path="/my-songs" element={<RoleRoute roles={['ARTIST', 'LABEL']}><Layout><MySongs /></Layout></RoleRoute>} />
            <Route path="/favorites" element={<PrivateRoute><Layout><LikedSongs /></Layout></PrivateRoute>} />
            <Route path="/playlist/:id" element={<Layout><PlaylistDetail /></Layout>} />
            <Route path="/playlists" element={<PrivateRoute><Layout><Playlists /></Layout></PrivateRoute>} />
            <Route path="/library" element={<PrivateRoute><Layout><Library /></Layout></PrivateRoute>} />
            <Route path="/collaborations" element={<RoleRoute roles={['ARTIST', 'BEATMAKER']}><Layout><Collabs /></Layout></RoleRoute>} />
            <Route path="/artist-dashboard" element={<RoleRoute roles={['ARTIST']}><Layout><ArtistDashboard /></Layout></RoleRoute>} />
            
            <Route path="/admin" element={<AdminRoute><AdminLayout><AdminOverview /></AdminLayout></AdminRoute>} />
            <Route path="/admin/releases" element={<AdminRoute><AdminLayout><AdminReleases /></AdminLayout></AdminRoute>} />
            <Route path="/admin/releases/:id" element={<AdminRoute><AdminLayout><AdminReleaseDetail /></AdminLayout></AdminRoute>} />
            <Route path="/admin/users" element={<AdminRoute><AdminLayout><AdminUsers /></AdminLayout></AdminRoute>} />
            <Route path="/admin/songs" element={<AdminRoute><AdminLayout><AdminSongs /></AdminLayout></AdminRoute>} />
            <Route path="/admin/demandes" element={<AdminRoute><AdminLayout><AdminRoleRequests /></AdminLayout></AdminRoute>} />
            <Route path="/admin/tickets" element={<AdminRoute><AdminLayout><AdminTickets /></AdminLayout></AdminRoute>} />
            <Route path="/admin/beats" element={<AdminRoute><AdminLayout><AdminBeats /></AdminLayout></AdminRoute>} />
            <Route path="/admin/labels" element={<AdminRoute><AdminLayout><AdminLabels /></AdminLayout></AdminRoute>} />
            <Route path="/admin/payments" element={<AdminRoute><AdminLayout><AdminPayments /></AdminLayout></AdminRoute>} />
            <Route path="/admin/reseaux" element={<AdminRoute><AdminLayout><AdminSocial /></AdminLayout></AdminRoute>} />
            <Route path="/admin/argent" element={<AdminRoute><AdminLayout><AdminFinance /></AdminLayout></AdminRoute>} />
            <Route path="/admin/monetisation" element={<AdminRoute><AdminLayout><AdminMonetize /></AdminLayout></AdminRoute>} />
            <Route path="/admin/sauvegarde" element={<AdminRoute><AdminLayout><AdminBackup /></AdminLayout></AdminRoute>} />
            <Route path="/admin/assistant" element={<AdminRoute><AdminLayout><AdminAssistant /></AdminLayout></AdminRoute>} />
            <Route path="/admin/publications" element={<AdminRoute><AdminLayout><AdminPosts /></AdminLayout></AdminRoute>} />
            <Route path="/admin/mailing" element={<AdminRoute><AdminLayout><AdminMailing /></AdminLayout></AdminRoute>} />
            <Route path="/admin/vitrine" element={<AdminRoute><AdminLayout><AdminOfficial /></AdminLayout></AdminRoute>} />
            <Route path="/admin/paroles" element={<AdminRoute><AdminLayout><AdminLyrics /></AdminLayout></AdminRoute>} />
            <Route path="/admin/audit" element={<AdminRoute><AdminLayout><AdminAudit /></AdminLayout></AdminRoute>} />
            {/* Anciennes adresses de l'administration : redirigées vers les nouvelles pages */}
            <Route path="/admin/artists" element={<Navigate to="/admin/users?role=ARTIST" replace />} />
            <Route path="/admin/upload" element={<Navigate to="/admin/releases" replace />} />
            <Route path="/admin/add-song" element={<Navigate to="/admin/releases" replace />} />
            <Route path="/admin/add-artist" element={<Navigate to="/admin/users" replace />} />
            <Route path="/admin/albums" element={<Navigate to="/admin/releases" replace />} />
            
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
          </NeedPassword>
          </LaunchGate>
          </MaintenanceGate>
          </Suspense>
          </ErrorBoundary>
        </BrowserRouter>
       </CallProvider>
       </PlayerProvider>
       </LikesProvider>
      </NotificationProvider>
      </AuthProvider>
  );
}

export default App;
