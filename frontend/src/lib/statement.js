import api from './api';

// Télécharge un relevé PDF produit par le serveur (avec le fuseau horaire de l'appareil pour la mention du lieu).
export async function downloadStatement(path, params = {}) {
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* rien */ }
  let res;
  try {
    res = await api.get(path, { params: { ...params, tz }, responseType: 'blob', timeout: 60000 });
  } catch (e) {
    // Le serveur répond en JSON quand il refuse : on lit le message dans le blob.
    let msg = 'Le relevé est indisponible pour le moment. Réessaie dans un instant.';
    try { const t = await e.response?.data?.text?.(); const j = t ? JSON.parse(t) : null; if (j?.error) msg = j.error; } catch { /* rien */ }
    if (!e.response) msg = 'Le serveur se réveille. Réessaie dans quelques secondes.';
    throw new Error(msg);
  }
  const cd = String(res.headers?.['content-disposition'] || '');
  const name = (cd.match(/filename="?([^";]+)"?/) || [])[1] || 'releve-danbe-music.pdf';
  const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return name;
}
