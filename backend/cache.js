// Vitesse et tenue en charge : compression des réponses et petit cache mémoire pour les pages publiques
// (accueil, classements, boutique...). Sans ces deux éléments, chaque visiteur relance les mêmes calculs en base.
import zlib from 'zlib';

// Compresse (gzip) les réponses JSON/texte de plus de 1 Ko pour les navigateurs qui l'acceptent : 5 à 10 fois moins de données.
export function gzipResponses({ threshold = 1024 } = {}) {
  return (req, res, next) => {
    if (!/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return next();
    res.vary('Accept-Encoding');
    const send = res.send.bind(res);
    res.send = (body) => {
      const type = String(res.get('Content-Type') || '');
      const text = typeof body === 'string';
      if (res.headersSent || res.get('Content-Encoding') || !text || !/json|xml|text\/(plain|html)/.test(type) || body.length < threshold) return send(body);
      zlib.gzip(Buffer.from(body), (err, buf) => {
        if (err) return send(body);
        res.set('Content-Encoding', 'gzip');
        return send(buf);
      });
      return res;
    };
    next();
  };
}

// Cache mémoire de quelques secondes pour des pages publiques identiques pour tout le monde.
// rules : { '/api/charts/': 60 } — chemin exact, ou préfixe s'il se termine par « / ». Durée en secondes.
export function publicCache(rules, { maxEntries = 300, maxBytes = 200_000 } = {}) {
  const exact = new Map(); const prefixes = [];
  for (const [p, ttl] of Object.entries(rules)) (p.endsWith('/') ? prefixes.push([p, ttl]) : exact.set(p, ttl));
  const ttlFor = (path) => exact.get(path) ?? prefixes.find(([p]) => path.startsWith(p))?.[1] ?? 0;
  const store = new Map();
  return (req, res, next) => {
    if (req.method !== 'GET') return next();
    const ttl = ttlFor(req.path);
    const key = req.originalUrl;
    if (!ttl || key.length > 200) return next();
    const hit = store.get(key);
    if (hit && hit.exp > Date.now()) {
      res.set({ 'Cache-Control': 'public, max-age=15', 'X-Cache': 'HIT' });
      return res.type('application/json').send(hit.body);
    }
    const json = res.json.bind(res);
    res.json = (payload) => {
      if (res.statusCode === 200) {
        const body = JSON.stringify(payload);
        if (body.length <= maxBytes) {
          if (store.size >= maxEntries) store.delete(store.keys().next().value);
          store.set(key, { body, exp: Date.now() + ttl * 1000 });
        }
        res.set('Cache-Control', 'public, max-age=15');
      }
      return json(payload);
    };
    next();
  };
}
