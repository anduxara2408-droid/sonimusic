import { API_URL } from './api';

const W = 1080;
const H = 1350;

// Charge la pochette via l'API (droits CORS) ; renvoie null si impossible.
const loadCover = (src) => new Promise((resolve) => {
  if (!src) return resolve(null);
  const m = String(src).match(/\/api\/media\/(\d+)/);
  const url = m ? `${API_URL}/api/media/${m[1]}/data` : /^https?:\/\//.test(src) ? `${API_URL}/api/img-proxy?u=${encodeURIComponent(src)}` : src;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = url;
});

const wrap = (ctx, text, maxWidth, maxLines) => {
  const words = String(text).split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width <= maxWidth || !cur) cur = t; else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last}…`;
  }
  return lines;
};

const roundRect = (ctx, x, y, w, h, r) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};

// Dessine une belle image 1080x1350 (pochette, titre, artiste, adresse) à poster sur les réseaux.
export async function makeShareImage({ title, subtitle, cover, link }) {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const img = await loadCover(cover);
  const coverFailed = Boolean(cover) && !img;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#78350f'); bg.addColorStop(0.5, '#1c1917'); bg.addColorStop(1, '#0a0a0a');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  if (img) {
    ctx.save(); ctx.globalAlpha = 0.3;
    try { ctx.filter = 'blur(40px)'; } catch { /* non pris en charge */ }
    const k = Math.max(W / img.width, H / img.height) * 1.1;
    ctx.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k);
    ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, H);
  }

  ctx.fillStyle = '#f59e0b'; ctx.font = '800 44px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('DANBE MUSIC', W / 2, 96);

  const size = 760; const x = (W - size) / 2; const y = 150;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 20;
  roundRect(ctx, x, y, size, size, 36); ctx.fillStyle = '#292524'; ctx.fill();
  ctx.restore();
  ctx.save(); roundRect(ctx, x, y, size, size, 36); ctx.clip();
  if (img) {
    const k = Math.max(size / img.width, size / img.height);
    ctx.drawImage(img, x + (size - img.width * k) / 2, y + (size - img.height * k) / 2, img.width * k, img.height * k);
  } else {
    const g = ctx.createLinearGradient(x, y, x + size, y + size);
    g.addColorStop(0, '#f59e0b'); g.addColorStop(1, '#b45309');
    ctx.fillStyle = g; ctx.fillRect(x, y, size, size);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.font = '800 260px system-ui, sans-serif'; ctx.textBaseline = 'middle';
    ctx.fillText('♪', W / 2, y + size / 2); ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();

  ctx.fillStyle = '#ffffff'; ctx.font = '800 64px system-ui, sans-serif'; ctx.textAlign = 'center';
  const lines = wrap(ctx, title, W - 160, 2);
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 1010 + i * 74));
  const next = 1010 + (lines.length - 1) * 74 + 70;
  if (subtitle) {
    ctx.fillStyle = '#fcd34d'; ctx.font = '600 44px system-ui, sans-serif';
    ctx.fillText(wrap(ctx, subtitle, W - 160, 1)[0], W / 2, next);
  }

  const pillY = 1210;
  roundRect(ctx, W / 2 - 330, pillY, 660, 84, 42); ctx.fillStyle = '#f59e0b'; ctx.fill();
  ctx.fillStyle = '#111827'; ctx.font = '800 38px system-ui, sans-serif';
  ctx.fillText('Écoute sur DANBE MUSIC', W / 2, pillY + 55);
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.font = '500 30px system-ui, sans-serif';
  ctx.fillText(String(link).replace(/^https?:\/\//, ''), W / 2, 1330);

  const blob = await new Promise((resolve, reject) => {
    try { canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image impossible'))), 'image/png'); } catch (e) { reject(e); }
  });
  return { blob, coverFailed };
}
