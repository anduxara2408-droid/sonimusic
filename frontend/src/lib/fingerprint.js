// Empreinte audio « à repères » (même principe que Shazam), calculée dans le navigateur de l'artiste.
// On garde les points forts du spectre, puis on relie chaque point à ses voisins proches dans le temps :
// chaque lien donne un code. Deux sons qui partagent des centaines de codes, au même décalage, partagent un passage
// (même beat, même enregistrement, extrait). Fonction pure : aucun accès au navigateur, testable sous Node.

export const FP = {
  RATE: 8000, // fréquence d'analyse (Hz) : identique quel que soit le son d'origine
  FFT: 1024,
  HOP: 512,
  BANDS: [4, 8, 16, 32, 64, 128, 256, 400], // bornes des bandes (numéros de bins, soit ~31 Hz à ~3 kHz)
  PER_FRAME: 3, // points gardés par image
  FAN: 2, // liens par point
  ZONE_MAX: 48, // portée d'un lien (images, ~3 s)
  MAX_HASHES: 20000,
};
export const FRAME_SECONDS = FP.HOP / FP.RATE;

// Ramène le son à 8 kHz mono en faisant la moyenne des échantillons (filtre simple, indépendant du taux d'origine).
const toMono8k = (channels, sampleRate) => {
  const len = channels[0].length;
  const outLen = Math.floor((len * FP.RATE) / sampleRate);
  const acc = new Float64Array(outLen);
  const cnt = new Uint32Array(outLen);
  const k = FP.RATE / sampleRate;
  for (let i = 0; i < len; i += 1) {
    const j = Math.floor(i * k);
    if (j >= outLen) break;
    let v = 0;
    for (let c = 0; c < channels.length; c += 1) v += channels[c][i];
    acc[j] += v / channels.length;
    cnt[j] += 1;
  }
  const out = new Float32Array(outLen);
  for (let j = 0; j < outLen; j += 1) out[j] = cnt[j] ? acc[j] / cnt[j] : 0;
  return out;
};

const makeFft = (n) => {
  const levels = Math.log2(n);
  const rev = new Uint16Array(n);
  for (let i = 0; i < n; i += 1) {
    let r = 0;
    for (let b = 0; b < levels; b += 1) r |= ((i >> b) & 1) << (levels - 1 - b);
    rev[i] = r;
  }
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i += 1) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = Math.sin((2 * Math.PI * i) / n); }
  return (re, im) => {
    for (let i = 0; i < n; i += 1) {
      const j = rev[i];
      if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2;
      const step = n / size;
      for (let start = 0; start < n; start += size) {
        for (let k = 0, t = 0; k < half; k += 1, t += step) {
          const a = start + k;
          const b = a + half;
          const tr = re[b] * cos[t] + im[b] * sin[t];
          const ti = -re[b] * sin[t] + im[b] * cos[t];
          re[b] = re[a] - tr; im[b] = im[a] - ti;
          re[a] += tr; im[a] += ti;
        }
      }
    }
  };
};

/**
 * Calcule les codes d'un son.
 * @param {Float32Array[]} channels un ou deux canaux
 * @param {number} sampleRate fréquence d'origine
 * @returns {{ hashes: Int32Array, times: Int32Array }} codes (24 bits) et image où chacun commence
 */
export const computeLandmarks = (channels, sampleRate) => {
  const empty = { hashes: new Int32Array(0), times: new Int32Array(0) };
  if (!channels?.length || !channels[0].length || !sampleRate) return empty;
  const x = toMono8k(channels, sampleRate);
  const n = FP.FFT;
  if (x.length < n * 4) return empty;
  const fft = makeFft(n);
  const win = new Float64Array(n);
  for (let i = 0; i < n; i += 1) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  const mag = new Float64Array(n / 2);
  const frames = Math.floor((x.length - n) / FP.HOP) + 1;

  const cand = []; // { t, f, m, r }
  let globalMax = 0;
  for (let t = 0; t < frames; t += 1) {
    const off = t * FP.HOP;
    for (let i = 0; i < n; i += 1) { re[i] = x[off + i] * win[i]; im[i] = 0; }
    fft(re, im);
    for (let i = 0; i < n / 2; i += 1) mag[i] = Math.hypot(re[i], im[i]);
    const found = [];
    for (let b = 0; b < FP.BANDS.length - 1; b += 1) {
      let best = -1; let bm = 0; let sum = 0;
      for (let i = FP.BANDS[b]; i < FP.BANDS[b + 1]; i += 1) {
        sum += mag[i];
        if (mag[i] > bm) { bm = mag[i]; best = i; }
      }
      const mean = sum / (FP.BANDS[b + 1] - FP.BANDS[b]);
      if (best >= 0 && bm > mean * 1.4) found.push({ t, f: best, m: bm, r: bm / (mean || 1e-9) });
    }
    found.sort((p, q) => q.r - p.r);
    for (const p of found.slice(0, FP.PER_FRAME)) { cand.push(p); if (p.m > globalMax) globalMax = p.m; }
  }
  const floor = globalMax * 0.02;
  const pts = cand.filter((p) => p.m >= floor).sort((p, q) => p.t - q.t || p.f - q.f);

  const hashes = [];
  const times = [];
  for (let i = 0; i < pts.length && hashes.length < FP.MAX_HASHES; i += 1) {
    const a = pts[i];
    let fan = 0;
    for (let j = i + 1; j < pts.length && fan < FP.FAN; j += 1) {
      const b = pts[j];
      const dt = b.t - a.t;
      if (dt < 1) continue;
      if (dt > FP.ZONE_MAX) break;
      if (Math.abs(b.f - a.f) > 128) continue;
      hashes.push(((a.f & 0x1ff) << 15) | ((b.f & 0x1ff) << 6) | (dt & 0x3f));
      times.push(a.t);
      fan += 1;
    }
  }
  return { hashes: Int32Array.from(hashes), times: Int32Array.from(times) };
};

// ----- Transport : 5 octets par code (3 pour le code, 2 pour le temps), en base64 -----

export const packLandmarks = ({ hashes, times }) => {
  const n = Math.min(hashes.length, FP.MAX_HASHES);
  const bytes = new Uint8Array(n * 5);
  for (let i = 0; i < n; i += 1) {
    const h = hashes[i]; const t = Math.min(times[i], 65535);
    bytes.set([h & 255, (h >> 8) & 255, (h >> 16) & 255, t & 255, (t >> 8) & 255], i * 5);
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
