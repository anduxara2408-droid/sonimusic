import React from 'react';
import { useLocation } from 'react-router-dom';

// Évite l'écran blanc : en cas d'erreur, on affiche un message simple avec un bouton.
// Si une nouvelle version du site vient d'être publiée (fichier introuvable), on recharge une seule fois.
class Boundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) {
    const msg = String(error?.message || '');
    if (/Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|error loading dynamically/i.test(msg)) {
      try {
        if (!sessionStorage.getItem('sonimusic:reloaded')) {
          sessionStorage.setItem('sonimusic:reloaded', '1');
          window.location.reload();
        }
      } catch { /* stockage indisponible */ }
    }
  }
  componentDidUpdate(prev) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0d0d0e] px-6 text-center text-white">
        <h1 className="text-xl font-bold">Oups, un problème est survenu</h1>
        <p className="max-w-sm text-sm text-gray-400">Pas de panique, vos données sont en sécurité. Rechargez la page pour continuer.</p>
        <div className="flex gap-3">
          <button onClick={() => window.location.reload()} className="rounded-full bg-white px-5 py-2 text-sm font-semibold text-black">Recharger</button>
          <a href="/" className="rounded-full border border-white/20 px-5 py-2 text-sm font-semibold">Accueil</a>
        </div>
      </div>
    );
  }
}

export default function ErrorBoundary({ children }) {
  const { pathname } = useLocation();
  return <Boundary resetKey={pathname}>{children}</Boundary>;
}
