// Carte à partager (statut WhatsApp, réseaux) : image 1080 x 1350 faite dans le navigateur, aux couleurs de DANBE MUSIC.
const W = 1080;
const H = 1350;

const loadImage = (url) => new Promise((resolve) => {
  if (!url) { resolve(null); return; }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = url;
});

// Rectangle aux coins ronds (la fonction native manque sur les vieux téléphones).
const rr = (ctx, x, y, w, h, r) => {
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
};

const wrap = (ctx, text, maxWidth, maxLines) => {
  const words = String(text || '').replace(/\s*\n\s*/g, ' \n ').split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if (w === '\n') { lines.push(line); line = ''; continue; }
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) { const cut = lines.slice(0, maxLines); cut[maxLines - 1] = `${cut[maxLines - 1].replace(/[\s.,;:]+$/, '')}…`; return cut; }
  return lines;
};

// Dessine la carte et renvoie un Blob PNG.
export async function buildShareCard({ badge = 'DANBE MUSIC', title, text = '', imageUrl = '', footer = 'sonimusic.online' }) {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#1c1308'); g.addColorStop(0.55, '#0b0a09'); g.addColorStop(1, '#0c1a24');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#f59e0b'; ctx.fillRect(0, 0, W, 14);

  ctx.textBaseline = 'alphabetic';
  ctx.font = '900 54px Arial, Helvetica, sans-serif';
  ctx.fillStyle = '#ffffff'; ctx.fillText('DANBE ', 70, 130);
  const soniW = ctx.measureText('DANBE ').width;
  ctx.fillStyle = '#f59e0b'; ctx.fillText('MUSIC', 70 + soniW, 130);

  ctx.font = 'bold 28px Arial, Helvetica, sans-serif';
  const badgeText = String(badge).toUpperCase();
  const bw = ctx.measureText(badgeText).width + 48;
  ctx.fillStyle = 'rgba(245,158,11,0.18)';
  ctx.beginPath(); rr(ctx, W - 70 - bw, 86, bw, 52, 26); ctx.fill();
  ctx.fillStyle = '#fbbf24'; ctx.fillText(badgeText, W - 70 - bw + 24, 122);

  let y = 190;
  const img = await loadImage(imageUrl);
  if (img) {
    const boxW = W - 140; const boxH = 560;
    const scale = Math.max(boxW / img.width, boxH / img.height);
    ctx.save();
    ctx.beginPath(); rr(ctx, 70, y, boxW, boxH, 32); ctx.clip();
    ctx.drawImage(img, 70 + (boxW - img.width * scale) / 2, y + (boxH - img.height * scale) / 2, img.width * scale, img.height * scale);
    ctx.restore();
    y += boxH + 70;
  } else y += 70;

  ctx.fillStyle = '#ffffff'; ctx.font = '900 72px Arial, Helvetica, sans-serif';
  const tLines = wrap(ctx, title, W - 140, img ? 3 : 5);
  for (const l of tLines) { ctx.fillText(l, 70, y); y += 84; }
  if (text) {
    y += 14;
    ctx.fillStyle = '#d4d4d4'; ctx.font = '400 40px Arial, Helvetica, sans-serif';
    const room = Math.max(1, Math.floor((H - 190 - y) / 56));
    for (const l of wrap(ctx, text, W - 140, Math.min(room, img ? 4 : 10))) { ctx.fillText(l, 70, y); y += 56; }
  }

  ctx.fillStyle = '#f59e0b'; ctx.fillRect(70, H - 120, 120, 6);
  ctx.fillStyle = '#a3a3a3'; ctx.font = 'bold 34px Arial, Helvetica, sans-serif';
  ctx.fillText(footer, 70, H - 62);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('image'))), 'image/png'));
}

// Partage l'image (feuille de partage du téléphone) ou la télécharge si le partage de fichier n'existe pas.
export async function shareCard(opts, { fileName = 'sonimusic.png', shareText = '', shareUrl = '' } = {}) {
  const blob = await buildShareCard(opts);
  const file = new File([blob], fileName, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: [shareText, shareUrl].filter(Boolean).join('\n') }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'downloaded';
}
