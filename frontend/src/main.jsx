import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { ThemeProvider } from './context/ThemeContext'
import { applyDesktopMode } from './lib/desktopMode'
import { API_URL } from './lib/api'

applyDesktopMode()

// Réveille le serveur dès l'ouverture du site, pour qu'il soit prêt quand la personne se connecte.
try { fetch(`${API_URL}/api/health`, { mode: 'no-cors', cache: 'no-store' }).catch(() => {}); } catch { /* ignore */ }

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </React.StrictMode>,
)

// Permet l'installation de l'application (service worker minimal, sans cache).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
