// Mode économie de data : réglage mémorisé sur le téléphone. S'active tout seul si le téléphone demande déjà d'économiser la data.
const KEY = 'sonimusic:datasaver';
export const isDataSaver = () => {
  try {
    const v = localStorage.getItem(KEY);
    if (v === '1') return true;
    if (v === '0') return false;
    return Boolean(navigator.connection?.saveData);
  } catch { return false; }
};
export const setDataSaver = (on) => {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* stockage indisponible */ }
  window.dispatchEvent(new Event('sonimusic:datasaver'));
};
