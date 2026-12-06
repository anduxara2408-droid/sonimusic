// Recadre une image au centre en carré et la compresse en JPEG (pour les photos de profil).
export const cropToSquare = (file, size = 512) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new window.Image();
  img.onload = () => {
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (side < 96) { URL.revokeObjectURL(url); reject(new Error('Image trop petite (96 × 96 pixels minimum).')); return; }
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    URL.revokeObjectURL(url);
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Conversion impossible'))), 'image/jpeg', 0.88);
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Ce fichier n’est pas une image lisible.')); };
  img.src = url;
});

// Réduit une photo (max 1600 px) et la compresse en JPEG, sans la recadrer (pièces d'identité).
export const shrinkImage = (file, max = 1600) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new window.Image();
  img.onload = () => {
    const ratio = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * ratio); const h = Math.round(img.naturalHeight * ratio);
    if (Math.min(w, h) < 400) { URL.revokeObjectURL(url); reject(new Error('Photo trop petite ou floue : 400 pixels minimum de côté.')); return; }
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
    URL.revokeObjectURL(url);
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Conversion impossible'))), 'image/jpeg', 0.9);
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Ce fichier n’est pas une image lisible.')); };
  img.src = url;
});

// Version légère d'une pochette (900 px, JPEG) pour l'affichage sur téléphone. L'original n'est jamais modifié.
export const makeThumb = (source, max = 900) => new Promise((resolve, reject) => {
  const url = source instanceof Blob ? URL.createObjectURL(source) : source;
  const img = new window.Image();
  img.onload = () => {
    const ratio = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * ratio); canvas.height = Math.round(img.naturalHeight * ratio);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#111'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    if (source instanceof Blob) URL.revokeObjectURL(url);
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Conversion impossible'))), 'image/jpeg', 0.82);
  };
  img.onerror = () => { if (source instanceof Blob) URL.revokeObjectURL(url); reject(new Error('Image illisible')); };
  img.src = url;
});
