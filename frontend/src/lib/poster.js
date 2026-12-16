// Affiche de sortie dessinée dans le navigateur (aucun service externe, rien n'est envoyé).
export const FORMATS = {
  square: { label: 'Carré (publication)', w: 1080, h: 1080 },
  portrait: { label: 'Portrait (Facebook, Instagram)', w: 1080, h: 1350 },
  story: { label: 'Story (WhatsApp, TikTok)', w: 1080, h: 1920 },
};

export const THEMES = {
  or: { label: 'Or et noir', bg: ['#17110a', '#050505'], accent: '#f5a623', text: '#ffffff', sub: '#d8c9a8' },
  nuit: { label: 'Nuit violette', bg: ['#2a1148', '#07030f'], accent: '#c084fc', text: '#ffffff', sub: '#d6c4f0' },
  vert: { label: 'Vert profond', bg: ['#0c3b2a', '#03120c'], accent: '#34d399', text: '#ffffff', sub: '#bfe8d6' },
  rouge: { label: 'Rouge flamme', bg: ['#4a0f12', '#0c0303'], accent: '#fb7185', text: '#ffffff', sub: '#f3c6c9' },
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

// Remplit la zone avec l'image, recadrée au centre (comme « object-fit: cover »).
const drawCover = (ctx, img, x, y, w, h) => {
  const s = Math.max(w / img.width, h / img.height);
  const sw = w / s; const sh = h / s;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
};

// Coupe le texte en lignes qui tiennent dans la largeur ; réduit la taille si besoin (3 lignes maximum).
const fitLines = (ctx, text, maxW, size, weight, maxLines = 3, minSize = 40) => {
  let s = size;
  for (;;) {
    ctx.font = `${weight} ${s}px system-ui, "Segoe UI", Roboto, Arial, sans-serif`;
    const words = String(text).split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    const widest = Math.max(0, ...lines.map((l) => ctx.measureText(l).width));
    if ((lines.length <= maxLines && widest <= maxW) || s <= minSize) return { lines: lines.slice(0, maxLines), size: s };
    s -= 4;
  }
};

export function drawPoster(canvas, o, images = {}) {
  const f = FORMATS[o.format] || FORMATS.square;
  const t = THEMES[o.theme] || THEMES.or;
  const W = f.w; const H = f.h;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const font = (px, weight = 700) => { ctx.font = `${weight} ${px}px system-ui, "Segoe UI", Roboto, Arial, sans-serif`; };

  // Fond : dégradé + pochette très floue
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, t.bg[0]); g.addColorStop(1, t.bg[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (images.cover) {
    ctx.save();
    ctx.globalAlpha = 0.42;
    try { ctx.filter = 'blur(48px)'; } catch { /* pas pris en charge : le voile suffit */ }
    drawCover(ctx, images.cover, -80, -80, W + 160, H + 160);
    ctx.restore();
    const v = ctx.createLinearGradient(0, 0, 0, H);
    v.addColorStop(0, 'rgba(0,0,0,0.25)'); v.addColorStop(0.55, 'rgba(0,0,0,0.55)'); v.addColorStop(1, 'rgba(0,0,0,0.92)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }
  // Cercle de lumière
  const glow = ctx.createRadialGradient(W / 2, H * 0.32, 20, W / 2, H * 0.32, W * 0.75);
  glow.addColorStop(0, `${t.accent}33`); glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

  const pad = 80;
  const story = o.format === 'story';
  // Étiquette du haut
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const tag = String(o.tag || '').toUpperCase().slice(0, 28);
  let y = pad + 20;
  if (tag) {
    font(34, 800);
    const tw = ctx.measureText(tag).width + 70;
    ctx.fillStyle = t.accent; roundRect(ctx, (W - tw) / 2, y - 30, tw, 60, 30); ctx.fill();
    ctx.fillStyle = '#0b0b0b'; ctx.fillText(tag, W / 2, y + 2);
    y += 60;
  }

  // Mise en page : on mesure d'abord le texte, la pochette prend la place qui reste.
  const maxTitleLines = o.format === 'square' ? 2 : 3;
  const title = fitLines(ctx, o.title || 'Titre', W - pad * 2, story ? 120 : o.format === 'square' ? 92 : 104, 900, maxTitleLines, 48);
  const artist = o.artist ? fitLines(ctx, o.artist, W - pad * 2, 54, 700, 1, 34) : null;
  const line = o.line ? fitLines(ctx, o.line, W - pad * 2, 44, 600, 2, 30) : null;
  const titleH = title.lines.length * (title.size + 8);
  const textH = titleH + (artist ? artist.size + 30 : 0) + (line ? line.lines.length * (line.size + 6) : 0) + 24;
  const footerH = story ? 230 : 170;
  const gap = story ? 70 : 40;
  const topY = y + (story ? 60 : 30);
  const avail = H - footerH - textH - gap * 2 - topY;
  const base = story ? 780 : o.format === 'portrait' ? 640 : 560;
  const coverSize = Math.max(260, Math.min(base, avail));
  const cx = (W - coverSize) / 2; const cy = topY;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24;
  roundRect(ctx, cx, cy, coverSize, coverSize, 36);
  ctx.fillStyle = '#111'; ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, cx, cy, coverSize, coverSize, 36); ctx.clip();
  if (images.cover) drawCover(ctx, images.cover, cx, cy, coverSize, coverSize);
  else {
    const cg = ctx.createLinearGradient(cx, cy, cx + coverSize, cy + coverSize);
    cg.addColorStop(0, t.accent); cg.addColorStop(1, t.bg[0]);
    ctx.fillStyle = cg; ctx.fillRect(cx, cy, coverSize, coverSize);
    if (images.logo) { const lw = coverSize * 0.42; const lh2 = lw * (images.logo.height / images.logo.width); ctx.globalAlpha = 0.9; ctx.drawImage(images.logo, cx + (coverSize - lw) / 2, cy + (coverSize - lh2) / 2, lw, lh2); ctx.globalAlpha = 1; }
  }
  ctx.restore();
  ctx.save(); roundRect(ctx, cx, cy, coverSize, coverSize, 36); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.stroke(); ctx.restore();

  // Titre, artiste, date
  y = cy + coverSize + gap;
  ctx.fillStyle = t.text; ctx.textBaseline = 'alphabetic';
  font(title.size, 900);
  title.lines.forEach((l, i) => ctx.fillText(l, W / 2, y + title.size * (i + 0.85) + i * 8));
  y += titleH + 24;
  if (artist) {
    ctx.fillStyle = t.accent; font(artist.size, 700);
    ctx.fillText(artist.lines[0] || '', W / 2, y + artist.size * 0.85);
    y += artist.size + 30;
  }
  if (line) {
    ctx.fillStyle = t.sub; font(line.size, 600);
    line.lines.forEach((ln, i) => ctx.fillText(ln, W / 2, y + line.size * (i + 0.85) + i * 6));
  }

  // Pied : logo + adresse
  const fy = H - (story ? 140 : 95);
  ctx.textBaseline = 'middle';
  const url = 'sonimusic.online';
  font(40, 800);
  const uw = ctx.measureText(url).width;
  const lh = 56; const lw = images.logo ? lh * (images.logo.width / images.logo.height) : 0;
  const total = lw + (lw ? 18 : 0) + uw;
  let x = (W - total) / 2;
  if (images.logo) { ctx.drawImage(images.logo, x, fy - lh / 2, lw, lh); x += lw + 18; }
  ctx.textAlign = 'left'; ctx.fillStyle = t.text; ctx.fillText(url, x, fy + 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = t.sub; font(28, 600); ctx.fillText('Écoute sur DANBE MUSIC', W / 2, fy + 52);
}
