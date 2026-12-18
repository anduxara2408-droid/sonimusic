import { useEffect, useState } from 'react';
import api from './api';
import { ASSISTANT_NAME } from './assistant';

// Nom et avatar de l'assistant : définis dans l'administration, chargés une seule fois puis gardés en mémoire.
let cache = { name: ASSISTANT_NAME, custom: false, avatar: null, loaded: false };
let pending = null;
const listeners = new Set();

const load = () => {
  if (!pending) {
    pending = api.get('/api/assistant/profile')
      .then(({ data }) => { cache = { name: data.name || ASSISTANT_NAME, custom: Boolean(data.custom), avatar: data.avatar || null, loaded: true }; listeners.forEach((f) => f(cache)); })
      .catch(() => { pending = null; });
  }
  return pending;
};

// Après un changement dans l'administration, on met à jour tout de suite l'affichage.
export const setAssistantProfile = (p) => { cache = { ...cache, ...p, loaded: true }; listeners.forEach((f) => f(cache)); };

export const useAssistantProfile = () => {
  const [p, setP] = useState(cache);
  useEffect(() => {
    listeners.add(setP);
    if (!cache.loaded) load();
    else setP(cache);
    return () => { listeners.delete(setP); };
  }, []);
  return p;
};
