// Garde seulement les valeurs autorisées d'une liste (sans doublon), au plus `max`.
export function cleanTagList(input, allowed, max = 3) {
  const list = Array.isArray(input) ? input : [];
  const out = [];
  for (const v of list) {
    const t = String(v ?? '').trim();
    if (allowed.includes(t) && !out.includes(t)) out.push(t);
    if (out.length >= max) break;
  }
  return out;
}
