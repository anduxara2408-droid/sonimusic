// Recherche de sons qui se ressemblent dans le catalogue de DANBE MUSIC, à partir des empreintes à repères
// calculées dans le navigateur (voir frontend/src/lib/fingerprint.js : même format).
// Ce module ne reconnaît QUE les sons déjà présents sur DANBE MUSIC : il ne connaît pas la musique des autres plateformes.

export const FRAME_SECONDS = 512 / 8000;
const SHIFT = 536870912; // 2^29 : place du code dans la clé triée
// Chaque titre occupe environ 120 Ko en mémoire : on garde une marge pour l'hébergement gratuit.
export const MAX_TRACKS = Math.min(8192, Number(process.env.FP_MAX_TRACKS) || 600);
const MAX_HASHES = 20000;
const PRE_MIN = 25; // minimum de codes alignés avant d'examiner un son de plus près
const WINDOW_FRAMES = Math.round(10 / FRAME_SECONDS); // fenêtre de 10 secondes
const GAP_FRAMES = Math.round(2 / FRAME_SECONDS); // deux codes communs à plus de 2 s d'écart : ce n'est plus le même passage
const PER_HASH_CAP = 300; // un code très fréquent est ignoré au-delà (évite les faux liens)

// Décode le texte envoyé par le navigateur (5 octets par code : 3 pour le code, 2 pour l'image).
export const fromBuffer = (buf) => {
  if (!buf || !buf.length || buf.length % 5) return null;
  const n = buf.length / 5;
  if (n > MAX_HASHES) return null;
  const hashes = new Int32Array(n);
  const times = new Int32Array(n);
  for (let i = 0; i < n; i += 1) {
    const o = i * 5;
    hashes[i] = buf[o] | (buf[o + 1] << 8) | (buf[o + 2] << 16);
    times[i] = buf[o + 3] | (buf[o + 4] << 8);
  }
  return { hashes, times };
};

export const decodePacked = (b64) => {
  if (typeof b64 !== 'string' || b64.length < 8 || b64.length > 140000) return null;
  const raw = Buffer.from(b64, 'base64');
  const parsed = fromBuffer(raw);
  return parsed ? { ...parsed, raw } : null;
};

export class PrintIndex {
  constructor() {
    this.ids = [];
    this.byId = new Map();
    this.chunks = [];
    this.sorted = new Float64Array(0);
    this.dirty = false;
  }

  get size() { return this.ids.length; }

  has(uploadId) { return this.byId.has(uploadId); }

  add(uploadId, { hashes, times }) {
    if (this.byId.has(uploadId) || this.ids.length >= MAX_TRACKS) return false;
    const i = this.ids.length;
    this.ids.push(uploadId);
    this.byId.set(uploadId, i);
    const arr = new Float64Array(hashes.length);
    let m = 0;
    for (let k = 0; k < hashes.length; k += 1) {
      if (times[k] < 32768) { arr[m] = hashes[k] * SHIFT + i * 32768 + times[k]; m += 1; }
    }
    this.chunks.push(arr.subarray(0, m));
    this.dirty = true;
    return true;
  }

  build() {
    if (!this.dirty) return;
    const parts = this.sorted.length ? [this.sorted, ...this.chunks] : this.chunks;
    const total = parts.reduce((s, c) => s + c.length, 0);
    const all = new Float64Array(total);
    let o = 0;
    parts.forEach((c) => { all.set(c, o); o += c.length; });
    all.sort();
    this.sorted = all;
    this.chunks = [];
    this.dirty = false;
  }

  lowerBound(key) {
    let lo = 0; let hi = this.sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.sorted[mid] < key) lo = mid + 1; else hi = mid;
    }
    return lo;
  }

  /**
   * Cherche les sons du catalogue qui partagent un passage avec ce son.
   * Un passage commun = beaucoup de codes identiques, tous au même décalage de temps.
   */
  match({ hashes, times }, { excludeId = null, minDense = 120, limit = 5 } = {}) {
    this.build();
    if (!hashes.length || !this.sorted.length) return [];
    const exclude = excludeId != null ? this.byId.get(excludeId) : -1;
    const votes = new Map();
    for (let q = 0; q < hashes.length; q += 1) {
      const base = hashes[q] * SHIFT;
      let p = this.lowerBound(base);
      let seen = 0;
      while (p < this.sorted.length && this.sorted[p] < base + SHIFT && seen < PER_HASH_CAP) {
        const v = this.sorted[p] - base;
        const idx = Math.floor(v / 32768);
        if (idx !== exclude) {
          const delta = (v - idx * 32768) - times[q];
          if (delta > -32768 && delta < 32768) {
            const key = idx * 65536 + delta + 32768;
            votes.set(key, (votes.get(key) || 0) + 1);
          }
        }
        p += 1; seen += 1;
      }
    }
    // Meilleur décalage de chaque son (on additionne les images voisines : le découpage n'est jamais pile au même endroit).
    const best = new Map();
    for (const [key, c] of votes) {
      if (c < 3) continue;
      const score = c + (votes.get(key - 1) || 0) + (votes.get(key + 1) || 0);
      const idx = Math.floor(key / 65536);
      const cur = best.get(idx);
      if (!cur || score > cur.score) best.set(idx, { score, delta: (key % 65536) - 32768 });
    }
    const top = [...best.entries()].filter(([, b]) => b.score >= PRE_MIN).sort((a, b) => b[1].score - a[1].score).slice(0, 12);
    const out = [];
    for (const [idx, b] of top) {
      // Deuxième passage : où est le passage commun, et combien de codes communs il contient sur 10 s.
      const hit = [];
      for (let q = 0; q < hashes.length; q += 1) {
        const base = hashes[q] * SHIFT;
        let p = this.lowerBound(base + idx * 32768);
        while (p < this.sorted.length && this.sorted[p] < base + (idx + 1) * 32768) {
          const tdb = this.sorted[p] - base - idx * 32768;
          if (Math.abs(tdb - times[q] - b.delta) <= 1) hit.push(times[q]);
          p += 1;
        }
      }
      hit.sort((x, y) => x - y);
      // Des codes qui se retrouvent par hasard sont éparpillés sur tout le titre ; un vrai passage commun les groupe.
      let dense = 0; let at = 0;
      for (let i = 0, j = 0; i < hit.length; i += 1) {
        while (hit[i] - hit[j] > WINDOW_FRAMES) j += 1;
        if (i - j + 1 > dense) { dense = i - j + 1; at = j; }
      }
      if (dense < minDense) continue;
      // Début et fin du passage : on part du moment le plus dense et on s'étend tant que les codes communs se suivent.
      let lo = at; let hi = at;
      while (lo > 0 && hit[lo] - hit[lo - 1] <= GAP_FRAMES) lo -= 1;
      while (hi < hit.length - 1 && hit[hi + 1] - hit[hi] <= GAP_FRAMES) hi += 1;
      const first = hit[lo]; const last = hit[hi];
      out.push({
        uploadId: this.ids[idx],
        aligned: b.score,
        matched: hit.length,
        dense,
        atNew: Math.max(0, Math.round(first * FRAME_SECONDS)),
        atOld: Math.max(0, Math.round((first + b.delta) * FRAME_SECONDS)),
        span: Math.max(0, Math.round((last - first) * FRAME_SECONDS)),
        ratio: Math.round((b.score / hashes.length) * 1000) / 1000,
      });
    }
    return out.sort((x, y) => y.dense - x.dense).slice(0, limit);
  }
}
