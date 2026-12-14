// Mise aux normes automatique des fichiers, sans rien demander à l'artiste.
// Un son WhatsApp (M4A, OPUS…) ou une affiche rectangulaire sont convertis dans le navigateur
// avant l'envoi, puis le site les traite comme n'importe quel autre fichier.
import { decodeFile } from './mediaChecks';
import { encodeWav } from './audioEncode';

const userError = (message) => Object.assign(new Error(message), { userMessage: message });

const ext = (name = '') => (name.split('.').pop() || '').toLowerCase();
const baseName = (name = '') => (name.replace(/\.[^.]+$/, '').trim() || 'fichier');

// ---------- SONS ----------

export const AUDIO_EXTENSIONS = ['mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'amr', 'wma', 'mp4', '3gp', '3gpp', 'webm', 'caf', 'aif', 'aiff', 'mka'];
export const AUDIO_ACCEPT = `audio/*,${AUDIO_EXTENSIONS.map((e) => `.${e}`).join(',')}`;
export const isAudioFile = (file) => /^audio\//.test(file?.type || '') || AUDIO_EXTENSIONS.includes(ext(file?.name));

const NATIVE_AUDIO = ['mp3', 'wav', 'flac'];

const toWavFile = async (audio, name) => {
  let src = audio;
  if (audio.sampleRate < 44100 || audio.numberOfChannels > 2) {
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const channels = Math.min(2, audio.numberOfChannels);
    const off = new Offline(channels, Math.ceil(audio.duration * 44100), 44100);
    const source = off.createBufferSource();
    source.buffer = audio;
    source.connect(off.destination);
    source.start(0);
    src = await off.startRendering();
  }
  const chans = [];
  for (let c = 0; c < Math.min(2, src.numberOfChannels); c += 1) chans.push(src.getChannelData(c));
  return new File([encodeWav(chans, src.sampleRate)], `${baseName(name)}.wav`, { type: 'audio/wav' });
};

/**
 * Renvoie un fichier audio conforme (MP3, WAV ou FLAC).
 * Un fichier déjà dans ces formats est gardé tel quel, sauf si `force` est demandé
 * (le serveur l'a refusé : on le convertit en WAV stéréo 16 bits).
 */
export const prepareAudio = async (file, { buffer, force, onFix } = {}) => {
  if (!force && NATIVE_AUDIO.includes(ext(file.name))) return file;
  onFix?.();
  let audio = buffer;
  if (!audio) {
    try { audio = await decodeFile(file); } catch {
      throw userError("Ce son n'a pas pu être lu par ton téléphone. Enregistre-le en MP3 ou en WAV, puis renvoie-le.");
    }
  }
  return toWavFile(audio, file.name);
};

// ---------- POCHETTES ----------

const MAX_COVER_BYTES = 9.5 * 1024 * 1024;

const loadImage = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new window.Image();
  img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable')); };
  img.src = url;
});

const toJpeg = (canvas) => new Promise((resolve, reject) => {
  const attempt = (q) => canvas.toBlob((b) => {
    if (!b) { reject(new Error('Conversion impossible')); return; }
    if (b.size > MAX_COVER_BYTES && q > 0.6) attempt(q - 0.1); else resolve(b);
  }, 'image/jpeg', q);
  attempt(0.92);
});

/**
 * Renvoie une pochette conforme : JPG ou PNG, carrée, 1400 px minimum, 10 Mo maximum.
 * Une image rectangulaire n'est jamais coupée : elle est placée sur un fond flou de la même image.
 * Une image presque carrée est simplement recadrée au centre.
 */
export const prepareCover = async (file, { force, onFix } = {}) => {
  let img;
  try { img = await loadImage(file); } catch {
    throw userError("Cette image n'a pas pu être lue. Enregistre-la en JPG ou PNG, puis réessaie.");
  }
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const type = file.type || ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' })[ext(file.name)] || '';
  if (!force && ['image/jpeg', 'image/png'].includes(type) && w === h && w >= 1400 && file.size <= MAX_COVER_BYTES) return file;

  onFix?.();
  const side = Math.min(3000, Math.max(1400, w === h ? w : Math.max(w, h)));
  const canvas = document.createElement('canvas');
  canvas.width = side; canvas.height = side;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, side, side);

  if (Math.abs(w / h - 1) <= 0.06) {
    const scale = side / Math.min(w, h);
    ctx.drawImage(img, (side - w * scale) / 2, (side - h * scale) / 2, w * scale, h * scale);
  } else {
    // Fond flou : la même image en miniature, agrandie, puis assombrie.
    const tiny = document.createElement('canvas');
    tiny.width = 48; tiny.height = 48;
    const tctx = tiny.getContext('2d');
    const cover = 48 / Math.min(w, h);
    tctx.drawImage(img, (48 - w * cover) / 2, (48 - h * cover) / 2, w * cover, h * cover);
    ctx.drawImage(tiny, 0, 0, side, side);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, side, side);
    const scale = side / Math.max(w, h);
    ctx.drawImage(img, (side - w * scale) / 2, (side - h * scale) / 2, w * scale, h * scale);
  }
  const blob = await toJpeg(canvas);
  return new File([blob], `${baseName(file.name)}.jpg`, { type: 'image/jpeg' });
};

// Refus du serveur que la conversion peut corriger (le fichier est alors converti puis renvoyé une fois).
export const AUDIO_FIXABLE = /Fréquence trop basse|Plus de 2 canaux|Format audio non reconnu|n’est pas un audio valide|qualité insuffisante/;
export const COVER_FIXABLE = /CMJN|carrée|trop petite|JPG ou PNG|trop lourde/;
