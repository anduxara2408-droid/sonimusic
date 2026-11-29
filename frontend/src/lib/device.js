// Identifiant aléatoire de cet appareil (aucune donnée personnelle) : sert à reconnaître
// un appareil déjà utilisé et à prévenir le propriétaire d'une connexion inhabituelle.
const KEY = 'sm_device';
let memory = null;

export const deviceId = () => {
  try {
    let id = localStorage.getItem(KEY);
    if (!id || !/^[a-f0-9]{32,64}$/.test(id)) {
      const bytes = new Uint8Array(20);
      crypto.getRandomValues(bytes);
      id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    if (!memory) {
      const bytes = new Uint8Array(20);
      crypto.getRandomValues(bytes);
      memory = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
    return memory;
  }
};

export const deviceHeaders = () => ({ 'X-Device-Id': deviceId() });
