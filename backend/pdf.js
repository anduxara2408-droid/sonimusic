// Petit générateur de PDF sans dépendance : texte (Helvetica), rectangles, lignes et une image JPEG.
// Sert aux relevés officiels. Les accents français passent par l'encodage WinAnsi (CP1252).
import fs from 'fs';

const W1252 = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f };
export const encode = (str) => {
  const out = [];
  for (const ch of String(str ?? '').replace(/[\u00a0\u202f]/g, ' ').replace(/[\u0000-\u001f\u007f]/g, ' ')) {
    const c = ch.codePointAt(0);
    if (c < 256) out.push(c);
    else if (W1252[ch]) out.push(W1252[ch]);
    else out.push(0x3f);
  }
  return Buffer.from(out);
};
const hex = (buf) => `<${buf.toString('hex')}>`;

// Largeurs Helvetica (1/1000 d'em) des caractères 32 à 126.
const HW = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015,
  667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333,
  556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
export const textWidth = (str, size, bold = false) => {
  let w = 0;
  for (const ch of String(str ?? '')) {
    const c = ch.codePointAt(0);
    let u = HW[c - 32];
    if (u === undefined) {
      const base = ch.normalize('NFD').codePointAt(0);
      u = HW[base - 32] ?? (ch === 'œ' ? 889 : ch === 'Œ' ? 1000 : ch === '…' ? 1000 : 556);
    }
    w += u;
  }
  return (w * size * (bold ? 1.07 : 1)) / 1000;
};

// Coupe un texte en lignes qui tiennent dans maxW (les mots trop longs sont coupés).
export const wrap = (str, maxW, size, bold = false) => {
  const lines = [];
  for (const para of String(str ?? '').split('\n')) {
    let cur = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      let w = word;
      while (textWidth(w, size, bold) > maxW) {
        let k = w.length;
        while (k > 1 && textWidth(w.slice(0, k), size, bold) > maxW) k--;
        if (cur) { lines.push(cur); cur = ''; }
        lines.push(w.slice(0, k));
        w = w.slice(k);
      }
      const t = cur ? `${cur} ${w}` : w;
      if (textWidth(t, size, bold) <= maxW) cur = t; else { lines.push(cur); cur = w; }
    }
    lines.push(cur);
  }
  return lines.length ? lines : [''];
};

const num = (n) => (Math.round(n * 100) / 100).toString();

export class Pdf {
  constructor({ title = '', author = '', jpeg = null, jpegSize = [0, 0] } = {}) {
    this.title = title; this.author = author; this.jpeg = jpeg; this.jpegSize = jpegSize;
    this.pages = [];
    this.W = 595.28; this.H = 841.89;
  }
  addPage() { const p = { ops: [] }; this.pages.push(p); this.cur = p; return p; }
  color(c, stroke = false) { return `${c.map(num).join(' ')} ${stroke ? 'RG' : 'rg'}`; }
  rect(x, y, w, h, fill) { this.cur.ops.push(`${this.color(fill)} ${num(x)} ${num(this.H - y - h)} ${num(w)} ${num(h)} re f`); }
  line(x1, y1, x2, y2, c = [0.8, 0.8, 0.8], lw = 0.5) { this.cur.ops.push(`${this.color(c, true)} ${lw} w ${num(x1)} ${num(this.H - y1)} m ${num(x2)} ${num(this.H - y2)} l S`); }
  // y = ligne de base du texte, mesurée depuis le haut de la page.
  text(x, y, str, { size = 10, bold = false, color = [0.1, 0.1, 0.1], align = 'left', width = 0 } = {}) {
    let px = x;
    const w = textWidth(str, size, bold);
    if (align === 'right') px = x + width - w; else if (align === 'center') px = x + (width - w) / 2;
    this.cur.ops.push(`BT ${this.color(color)} /${bold ? 'F2' : 'F1'} ${size} Tf ${num(px)} ${num(this.H - y)} Td ${hex(encode(str))} Tj ET`);
  }
  image(x, y, w, h) { this.cur.ops.push(`q ${num(w)} 0 0 ${num(h)} ${num(x)} ${num(this.H - y - h)} cm /Im1 Do Q`); }

  build() {
    const objs = [];
    const add = (body) => { objs.push(body); return objs.length; };
    const catalog = add(null); const pagesObj = add(null);
    const f1 = add(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'));
    const f2 = add(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'));
    let im = 0;
    if (this.jpeg) {
      im = add(Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${this.jpegSize[0]} /Height ${this.jpegSize[1]} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${this.jpeg.length} >>\nstream\n`), this.jpeg, Buffer.from('\nendstream')]));
    }
    const pageIds = [];
    for (const p of this.pages) {
      const content = Buffer.from(p.ops.join('\n'), 'latin1');
      const c = add(Buffer.concat([Buffer.from(`<< /Length ${content.length} >>\nstream\n`), content, Buffer.from('\nendstream')]));
      const pg = add(Buffer.from(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${num(this.W)} ${num(this.H)}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >>${im ? ` /XObject << /Im1 ${im} 0 R >>` : ''} >> /Contents ${c} 0 R >>`));
      pageIds.push(pg);
    }
    objs[pagesObj - 1] = Buffer.from(`<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(' ')}] /Count ${pageIds.length} >>`);
    objs[catalog - 1] = Buffer.from(`<< /Type /Catalog /Pages ${pagesObj} 0 R >>`);
    const info = add(Buffer.concat([Buffer.from('<< /Title '), Buffer.from(hex(encode(this.title))), Buffer.from(' /Author '), Buffer.from(hex(encode(this.author))), Buffer.from(' /Producer '), Buffer.from(hex(encode('DANBE MUSIC'))), Buffer.from(' >>')]));
    const parts = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
    const offsets = [];
    let pos = parts[0].length;
    objs.forEach((body, i) => {
      offsets.push(pos);
      const chunk = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), body, Buffer.from('\nendobj\n')]);
      parts.push(chunk); pos += chunk.length;
    });
    const xref = [`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`, ...offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`)].join('');
    parts.push(Buffer.from(`${xref}trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${pos}\n%%EOF\n`));
    return Buffer.concat(parts);
  }
}

export const loadLogo = (file) => {
  try {
    const buf = fs.readFileSync(file);
    // Taille lue dans l'en-tête JPEG (marqueur SOF).
    let i = 2;
    while (i < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1];
      if (m >= 0xc0 && m <= 0xc3) return { jpeg: buf, size: [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)] };
      i += 2 + buf.readUInt16BE(i + 2);
    }
  } catch { /* logo absent : le relevé reste valable sans image */ }
  return { jpeg: null, size: [0, 0] };
};
