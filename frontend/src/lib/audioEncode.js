// Écrit un fichier WAV (16 bits) à partir de canaux audio. Fonction pure : aucun accès au navigateur.
// channels : tableau de Float32Array (1 ou 2 canaux), valeurs entre -1 et 1.
export const encodeWav = (channels, sampleRate) => {
  const nCh = channels.length;
  const len = channels[0].length;
  const dataBytes = len * nCh * 2;
  const view = new DataView(new ArrayBuffer(44 + dataBytes));
  const text = (o, s) => { for (let i = 0; i < s.length; i += 1) view.setUint8(o + i, s.charCodeAt(i)); };
  text(0, 'RIFF'); view.setUint32(4, 36 + dataBytes, true); text(8, 'WAVE'); text(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, nCh, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * nCh * 2, true);
  view.setUint16(32, nCh * 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, dataBytes, true);
  let o = 44;
  for (let i = 0; i < len; i += 1) {
    for (let c = 0; c < nCh; c += 1) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return view.buffer;
};
