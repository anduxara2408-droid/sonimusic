import React, { createContext, useState, useContext, useEffect } from 'react';
import axios from 'axios';

const AuthContext = createContext();
import { API_URL } from '../lib/api';
import { deviceHeaders } from '../lib/device';
import { forgetCurrentKey } from '../lib/e2e';

// Le serveur gratuit s'endort sans visite : le premier appel peut échouer pendant son réveil (environ une minute).
const SLEEP_MSG = 'Le serveur se réveille, cela prend environ une minute. Patiente un instant puis réessaie.';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('token') || null);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Une fois par ouverture du site : met à jour l'adresse IP et la ville de cet appareil (sécurité).
  useEffect(() => {
    if (!token) return;
    const k = `seen:${token.slice(-12)}`;
    try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch { /* ignore */ }
    axios.post(`${API_URL}/api/security/seen`, {}, { headers: { Authorization: `Bearer ${token}`, ...deviceHeaders() } }).catch(() => {});
  }, [token]);

  useEffect(() => {
    const loadUser = async () => {
      const storedToken = localStorage.getItem('token');
      const storedUser = localStorage.getItem('user');

      if (storedToken && storedUser) {
        try {
          const userData = JSON.parse(storedUser);
          setUser(userData);
          setIsAuthenticated(true);
          setToken(storedToken);
          setLoading(false);
          return;
        } catch (e) {
          console.error('Erreur parsing user:', e);
        }
      }

      if (storedToken) {
        try {
          const response = await axios.get(`${API_URL}/api/auth/me`, {
            headers: { Authorization: `Bearer ${storedToken}` }
          });
          if (response.data) {
            setUser(response.data);
            setIsAuthenticated(true);
            localStorage.setItem('user', JSON.stringify(response.data));
          }
        } catch (error) {
          console.error('Erreur chargement utilisateur:', error);
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          setToken(null);
          setUser(null);
          setIsAuthenticated(false);
        }
      }
      setLoading(false);
    };

    loadUser();
  }, []);

  // Ouvre la session à partir d'une réponse de connexion (mot de passe seul ou après le code).
  const openSession = (data) => {
    const { token: tk, user: u } = data;
    localStorage.setItem('token', tk);
    localStorage.setItem('user', JSON.stringify(u));
    setToken(tk);
    setUser(u);
    setIsAuthenticated(true);
    axios.get(`${API_URL}/api/auth/me`, { headers: { Authorization: `Bearer ${tk}` } })
      .then((r) => { if (r.data) { setUser(r.data); localStorage.setItem('user', JSON.stringify(r.data)); } })
      .catch(() => {});
    return { success: true, restored: Boolean(data.restored), user: u };
  };

  const login = async (email, password) => {
    try {
      const response = await axios.post(`${API_URL}/api/auth/login`, { email, password }, { headers: deviceHeaders() });
      if (response.data.twoFactorRequired) {
        return { success: false, twoFactor: { token: response.data.token, method: response.data.method, email: response.data.email } };
      }
      if (response.data.success) return openSession(response.data);
      return { success: false, error: 'Erreur de connexion' };
    } catch (error) {
      return { success: false, error: error.response?.data?.error || SLEEP_MSG };
    }
  };

  // Deuxième étape : code reçu par e-mail, code de l'appli ou code de secours.
  const verifyTwoFactor = async (challengeToken, code, trust) => {
    try {
      const response = await axios.post(`${API_URL}/api/auth/2fa/verify`, { token: challengeToken, code, trust }, { headers: deviceHeaders() });
      if (response.data.success) return openSession(response.data);
      return { success: false, error: 'Code incorrect' };
    } catch (error) {
      return { success: false, error: error.response?.data?.error || 'Code incorrect', expired: Boolean(error.response?.data?.expired) };
    }
  };

  const register = async (userData) => {
    try {
      const response = await axios.post(`${API_URL}/api/auth/register`, userData);
      if (response.data.success) {
        const { token, user } = response.data;
        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(user));
        setToken(token);
        setUser(user);
        setIsAuthenticated(true);
        return { success: true };
      }
      return { success: false, error: 'Erreur d\'inscription' };
    } catch (error) {
      return { success: false, error: error.response?.data?.error || SLEEP_MSG };
    }
  };

  const logout = () => {
    forgetCurrentKey();
    // Arrête tout son en cours (lecteur, radio, aperçus) sur cet onglet.
    try { document.querySelectorAll('audio, video').forEach((m) => m.pause()); } catch { /* ignore */ }
    try { window.dispatchEvent(new Event('sonimusic:logout')); } catch { /* ignore */ }
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
    setIsAuthenticated(false);
  };

  // Remplace le jeton (ex. après un changement de mot de passe).
  const setSessionToken = (newToken) => {
    localStorage.setItem('token', newToken);
    setToken(newToken);
  };

  const refreshUser = async () => {
    const storedToken = localStorage.getItem('token');
    if (storedToken) {
      try {
        const response = await axios.get(`${API_URL}/api/auth/me`, {
          headers: { Authorization: `Bearer ${storedToken}` }
        });
        if (response.data) {
          setUser(response.data);
          setIsAuthenticated(true);
          localStorage.setItem('user', JSON.stringify(response.data));
          return response.data;
        }
      } catch (error) {
        console.error('Erreur refresh:', error);
        logout();
        return null;
      }
    }
    return null;
  };

  return (
    <AuthContext.Provider value={{
      user,
      token,
      loading,
      isAuthenticated,
      login,
      verifyTwoFactor,
      register,
      logout,
      refreshUser,
      setSessionToken,
      openSession,
      setUser
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth doit être utilisé dans un AuthProvider');
  }
  return context;
};

export default AuthContext;
