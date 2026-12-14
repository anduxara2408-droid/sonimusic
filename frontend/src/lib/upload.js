import api, { API_URL } from './api';
import { makeThumb } from './image';
import { prepareAudio, prepareCover, AUDIO_FIXABLE, COVER_FIXABLE } from './autoFix';

const put = (url, file, { contentType, onProgress, auth }) => new Promise((resolve, reject) => {
  const xhr = new XMLHttpRequest();
  xhr.open('PUT', url);
  if (contentType) xhr.setRequestHeader('Content-Type', contentType);
  if (auth) {
    try {
      const token = localStorage.getItem('token');
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    } catch { /* ignore */ }
  }
  xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
  xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(Object.assign(new Error('upload'), { status: xhr.status })));
  xhr.onerror = () => reject(Object.assign(new Error('network'), { status: 0 }));
  xhr.send(file);
});

/**
 * Envoie un fichier puis demande sa vérification au serveur.
 * Essaie l'envoi direct vers le stockage ; en cas de blocage, passe par le serveur.
 * Les sons et les pochettes non conformes sont convertis automatiquement, sans rien demander à l'utilisateur :
 * avant l'envoi si le format est inhabituel, ou après un refus du serveur (un seul nouvel essai).
 */
export const uploadFile = async (original, kind, {
  onProgress, onNotice, sha256, fingerprint, landmarks, clientChecks, parentId, buffer, prepared = false, retried = false,
} = {}) => {
  let file = original;
  if (!prepared) {
    if (kind === 'audio' || kind === 'beat') file = await prepareAudio(original, { buffer, onFix: onNotice });
    else if (kind === 'cover') file = await prepareCover(original, { onFix: onNotice });
  }
  const { data: sign } = await api.post('/api/uploads/sign', {
    kind, fileName: file.name, size: file.size, mime: file.type, ...(parentId ? { parentId } : {}),
  });
  try {
    await put(sign.putUrl, file, { contentType: sign.contentType, onProgress });
  } catch (err) {
    if (err.status && err.status !== 0 && err.status !== 403) throw err;
    onProgress?.(0);
    await put(`${API_URL}${sign.proxyUrl}`, file, { contentType: sign.contentType, onProgress, auth: true });
  }
  const { data } = await api.post(`/api/uploads/${sign.uploadId}/complete`, { sha256, fingerprint, landmarks, clientChecks }, { timeout: 60000 });
  // Refus corrigeable : on convertit le fichier d'origine et on le renvoie une seule fois.
  if (!data?.ok && !retried) {
    const errors = data?.errors || [];
    const audio = (kind === 'audio' || kind === 'beat') && errors.some((e) => AUDIO_FIXABLE.test(e));
    const cover = kind === 'cover' && errors.some((e) => COVER_FIXABLE.test(e));
    if (audio || cover) {
      const fixed = audio ? await prepareAudio(original, { buffer, force: true, onFix: onNotice }) : await prepareCover(original, { force: true, onFix: onNotice });
      onProgress?.(0);
      const res = await uploadFile(fixed, kind, { onProgress, onNotice, sha256, fingerprint, landmarks, clientChecks, parentId, prepared: true, retried: true });
      const weak = errors.some((e) => /qualité insuffisante/.test(e));
      // Un son de faible qualité passe après conversion, mais la conversion ne l'améliore pas : on le dit.
      if (res?.ok && weak) res.warnings = [...(res.warnings || []), "La qualité du son d'origine est faible. La conversion le met aux normes du site mais ne l'améliore pas : pour un meilleur rendu, envoie la version d'origine (WAV, ou MP3 en 320 kbit/s)."];
      return res ? { ...res, converted: true } : res;
    }
  }
  // Pochette : on envoie aussi une version légère (affichage rapide sur téléphone). Sans effet sur l'original ; si ça échoue, la pochette reste utilisable.
  if (kind === 'cover' && data?.ok) {
    try {
      const blob = await makeThumb(file);
      const t = new File([blob], 'thumb.jpg', { type: 'image/jpeg' });
      await uploadFile(t, 'covthumb', { parentId: data.uploadId });
    } catch { /* version légère facultative */ }
  }
  return data ? { ...data, converted: file !== original } : data;
};

export const errorMessage = (err, fallback = 'Une erreur est survenue.') =>
  err?.response?.data?.error || err?.userMessage || (err?.message === 'network' ? 'Connexion interrompue. Vérifie ton réseau et réessaie.' : fallback);
