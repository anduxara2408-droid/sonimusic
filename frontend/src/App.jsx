import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import Layout from './components/Layout';
import AdminLayout from './components/admin/AdminLayout';
import Home from './pages/Home';
import Register from './pages/Register';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Dashboard from './pages/Dashboard';
import VerifyEmail from './pages/VerifyEmail';
import ConfirmEmailChange from './pages/ConfirmEmailChange';
import Publish from './pages/studio/Publish';
import { AdminReleases, AdminReleaseDetail } from './pages/admin/AdminReleases';
import MySongs from './pages/MySongs';
import ArtistDashboard from './pages/ArtistDashboard';
import AdminSongs from './pages/admin/AdminSongs';
import AdminUsers from './pages/admin/AdminUsers';
import AdminOverview from './pages/admin/AdminOverview';
import AdminTickets from './pages/admin/AdminTickets';
import AdminAudit from './pages/admin/AdminAudit';
import Discover from './pages/Discover';
import ArtistProfile from './pages/ArtistProfile';
import About from './pages/About';
import Albums from './pages/Albums';
import SongPage from './pages/SongPage';
import Feed from './pages/Feed';
import { Confidentialite, Cookies, ArtistesLabels, Cgv } from './pages/LegalPages';
import { PlayerProvider } from './context/PlayerContext';
import { LikesProvider } from './context/LikesContext';
import Library from './pages/Library';
import LikedSongs from './pages/LikedSongs';
import Notifications from './pages/Notifications';
import Playlists from './pages/Playlists';
import Radio from './pages/Radio';
import Search from './pages/Search';
import Top from './pages/Top';
import Cgu from './pages/Cgu';
import Mentions from './pages/Mentions';
import Artists from './pages/Artists';
import Contact from './pages/Contact';
import XaraMotionLabel from './pages/XaraMotionLabel';
import Beats from './pages/beats/Beats';
import BeatPage from './pages/beats/BeatPage';
import BeatmakerDashboard from './pages/beats/BeatmakerDashboard';
import BeatEditor from './pages/beats/BeatEditor';
import LicensePage from './pages/beats/LicensePage';
import UserProfile from './pages/UserProfile';

import ReleasePage from './pages/store/ReleasePage';
import Store from './pages/store/Store';
import LabelDashboard from './pages/label/LabelDashboard';
import LabelPage from './pages/label/LabelPage';
import AdminLabels from './pages/admin/AdminLabels';
import AdminBeats from './pages/admin/AdminBeats';
import AdminMonetize from './pages/admin/AdminMonetize';
import AdminFinance from './pages/admin/AdminFinance';
import AdminSocial from './pages/admin/AdminSocial';
import { WelcomeGate, WelcomePage } from './components/Welcome';
import News from './pages/News';
import Support from './pages/Support';
import SecurityAlert from './pages/SecurityAlert';
import Settings from './pages/Settings';
import Checkout from './pages/store/Checkout';
import Purchases from './pages/store/Purchases';
import Earnings from './pages/studio/Earnings';
import AdminPayments from './pages/admin/AdminPayments';
import Messages from './pages/Messages';
import PlaylistDetail from './pages/PlaylistDetail';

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
        <BrowserRouter>
          <WelcomeGate />
          <Routes>
            <Route path="/bienvenue" element={<WelcomePage />} />
            <Route path="/" element={<Layout><Home /></Layout>} />
            <Route path="/register" element={<Layout><Register /></Layout>} />
            <Route path="/login" element={<Layout><Login /></Layout>} />
            <Route path="/forgot-password" element={<Layout><ForgotPassword /></Layout>} />
            <Route path="/reset-password" element={<Layout><ResetPassword /></Layout>} />
            <Route path="/discover" element={<Layout><Discover /></Layout>} />
            <Route path="/artist/:id" element={<Layout><ArtistProfile /></Layout>} />
            <Route path="/verify" element={<Layout><VerifyEmail /></Layout>} />
            <Route path="/confirm-email-change" element={<Layout><ConfirmEmailChange /></Layout>} />
            <Route path="/about" element={<Layout><About /></Layout>} />
            <Route path="/actualites" element={<Layout><News /></Layout>} />
            <Route path="/albums" element={<Layout><Albums /></Layout>} />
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
            <Route path="/cgu" element={<Layout><Cgu /></Layout>} />
            <Route path="/mentions" element={<Layout><Mentions /></Layout>} />
            <Route path="/artists" element={<Layout><Artists /></Layout>} />
            <Route path="/securite/alerte" element={<Layout><SecurityAlert /></Layout>} />
            <Route path="/soutenir" element={<Layout><Support /></Layout>} />
            <Route path="/contact" element={<Layout><Contact /></Layout>} />
            <Route path="/beats" element={<Layout><Beats /></Layout>} />
            <Route path="/beat/:id" element={<Layout><BeatPage /></Layout>} />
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
            <Route path="/paiement/:ref" element={<PrivateRoute><Layout><Checkout /></Layout></PrivateRoute>} />
            <Route path="/messages" element={<PrivateRoute><Layout><Messages /></Layout></PrivateRoute>} />
            <Route path="/messages/:id" element={<PrivateRoute><Layout><Messages /></Layout></PrivateRoute>} />
            <Route path="/achats" element={<PrivateRoute><Layout><Purchases /></Layout></PrivateRoute>} />
            <Route path="/revenus" element={<RoleRoute roles={['ARTIST', 'LABEL', 'BEATMAKER']}><Layout><Earnings /></Layout></RoleRoute>} />
            <Route path="/settings" element={<PrivateRoute><Layout><Settings /></Layout></PrivateRoute>} />
            <Route path="/edit-profile" element={<Navigate to="/settings" replace />} />
            <Route path="/studio/publish" element={<RoleRoute roles={['ARTIST', 'LABEL']}><Layout><Publish /></Layout></RoleRoute>} />
            <Route path="/add-song" element={<Navigate to="/studio/publish" replace />} />
            <Route path="/my-songs" element={<RoleRoute roles={['ARTIST', 'LABEL']}><Layout><MySongs /></Layout></RoleRoute>} />
            <Route path="/favorites" element={<PrivateRoute><Layout><LikedSongs /></Layout></PrivateRoute>} />
            <Route path="/playlist/:id" element={<Layout><PlaylistDetail /></Layout>} />
            <Route path="/playlists" element={<PrivateRoute><Layout><Playlists /></Layout></PrivateRoute>} />
            <Route path="/library" element={<PrivateRoute><Layout><Library /></Layout></PrivateRoute>} />
            <Route path="/artist-dashboard" element={<RoleRoute roles={['ARTIST']}><Layout><ArtistDashboard /></Layout></RoleRoute>} />
            
            <Route path="/admin" element={<AdminRoute><AdminLayout><AdminOverview /></AdminLayout></AdminRoute>} />
            <Route path="/admin/releases" element={<AdminRoute><AdminLayout><AdminReleases /></AdminLayout></AdminRoute>} />
            <Route path="/admin/releases/:id" element={<AdminRoute><AdminLayout><AdminReleaseDetail /></AdminLayout></AdminRoute>} />
            <Route path="/admin/users" element={<AdminRoute><AdminLayout><AdminUsers /></AdminLayout></AdminRoute>} />
            <Route path="/admin/songs" element={<AdminRoute><AdminLayout><AdminSongs /></AdminLayout></AdminRoute>} />
            <Route path="/admin/tickets" element={<AdminRoute><AdminLayout><AdminTickets /></AdminLayout></AdminRoute>} />
            <Route path="/admin/beats" element={<AdminRoute><AdminLayout><AdminBeats /></AdminLayout></AdminRoute>} />
            <Route path="/admin/labels" element={<AdminRoute><AdminLayout><AdminLabels /></AdminLayout></AdminRoute>} />
            <Route path="/admin/payments" element={<AdminRoute><AdminLayout><AdminPayments /></AdminLayout></AdminRoute>} />
            <Route path="/admin/reseaux" element={<AdminRoute><AdminLayout><AdminSocial /></AdminLayout></AdminRoute>} />
            <Route path="/admin/argent" element={<AdminRoute><AdminLayout><AdminFinance /></AdminLayout></AdminRoute>} />
            <Route path="/admin/monetisation" element={<AdminRoute><AdminLayout><AdminMonetize /></AdminLayout></AdminRoute>} />
            <Route path="/admin/audit" element={<AdminRoute><AdminLayout><AdminAudit /></AdminLayout></AdminRoute>} />
            {/* Anciennes adresses de l'administration : redirigées vers les nouvelles pages */}
            <Route path="/admin/artists" element={<Navigate to="/admin/users?role=ARTIST" replace />} />
            <Route path="/admin/upload" element={<Navigate to="/admin/releases" replace />} />
            <Route path="/admin/add-song" element={<Navigate to="/admin/releases" replace />} />
            <Route path="/admin/add-artist" element={<Navigate to="/admin/users" replace />} />
            <Route path="/admin/albums" element={<Navigate to="/admin/releases" replace />} />
            
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </BrowserRouter>
       </PlayerProvider>
       </LikesProvider>
      </NotificationProvider>
      </AuthProvider>
  );
}

export default App;
