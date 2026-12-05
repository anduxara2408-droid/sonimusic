import axios from 'axios';
import api, { API_URL } from './api';
import { deviceHeaders } from './device';

const toBuf = (s) => {
  const b64 = String(s).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0)).buffer;
};
const toB64 = (buf) => {
  let s = '';
  new Uint8Array(buf).forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export const passkeysSupported = () => typeof window !== 'undefined' && Boolean(window.PublicKeyCredential && navigator.credentials);

const friendly = (e) => {
  if (e?.name === 'NotAllowedError') return 'Opération annulée ou expirée.';
  if (e?.name === 'InvalidStateError') return 'Cette clé est déjà enregistrée sur cet appareil.';
  if (e?.name === 'NotSupportedError') return 'Cet appareil ne prend pas en charge cette fonction.';
  return e?.response?.data?.error || e?.message || 'Une erreur est survenue.';
};

// Enregistrer l'empreinte, le visage ou une clé de sécurité de cet appareil.
export async function registerPasskey(label) {
  try {
    const { data: o } = await api.post('/api/passkeys/register/options');
    const cred = await navigator.credentials.create({
      publicKey: {
        ...o,
        challenge: toBuf(o.challenge),
        user: { ...o.user, id: toBuf(o.user.id) },
        excludeCredentials: (o.excludeCredentials || []).map((c) => ({ ...c, id: toBuf(c.id) })),
      },
    });
    await api.post('/api/passkeys/register/verify', {
      label,
      credential: {
        id: cred.id,
        transports: cred.response.getTransports ? cred.response.getTransports() : [],
        response: { clientDataJSON: toB64(cred.response.clientDataJSON), attestationObject: toB64(cred.response.attestationObject) },
      },
    });
    return { success: true };
  } catch (e) {
    return { success: false, error: friendly(e) };
  }
}

// Connexion sans mot de passe : renvoie la réponse du serveur (token + user) ou une erreur.
export async function loginWithPasskey(email) {
  try {
    const { data: o } = await axios.post(`${API_URL}/api/auth/passkey/options`, { email }, { headers: deviceHeaders() });
    const cred = await navigator.credentials.get({
      publicKey: { ...o, challenge: toBuf(o.challenge), allowCredentials: (o.allowCredentials || []).map((c) => ({ ...c, id: toBuf(c.id) })) },
    });
    const { data } = await axios.post(`${API_URL}/api/auth/passkey/verify`, {
      credential: {
        id: cred.id,
        response: {
          authenticatorData: toB64(cred.response.authenticatorData),
          clientDataJSON: toB64(cred.response.clientDataJSON),
          signature: toB64(cred.response.signature),
        },
      },
    }, { headers: deviceHeaders() });
    return { success: true, data };
  } catch (e) {
    return { success: false, error: friendly(e) };
  }
}
