// Fotos: lê, corrige a orientação (EXIF), reduz, comprime e envia ao Supabase Storage.
import { supabase } from '../supabase.js';

const MAX_SIDE = 1100;

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* tenta o método clássico */ }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error('Não consegui abrir essa imagem.'));
      img.src = url;
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

/** Evita salvar imagem em branco: confere se há pixels visíveis e não todos brancos. */
function looksBlank(canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const { width: w, height: h } = canvas;
  const step = 17;
  let visible = 0, colored = 0;
  for (let y = 0; y < h; y += Math.max(1, Math.floor(h / step))) {
    for (let x = 0; x < w; x += Math.max(1, Math.floor(w / step))) {
      const [r, g, b, a] = ctx.getImageData(x, y, 1, 1).data;
      if (a > 16) {
        visible++;
        if (r < 245 || g < 245 || b < 245) colored++;
      }
    }
  }
  return visible === 0 || colored === 0;
}

const toBlob = (canvas, type, q) => new Promise((res) => canvas.toBlob(res, type, q));

export async function prepareImage(file) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.');
  const bmp = await decode(file);
  const iw = bmp.width, ih = bmp.height;
  if (!iw || !ih) throw new Error('Imagem inválida.');
  const scale = Math.min(1, MAX_SIDE / Math.max(iw, ih));
  const w = Math.max(1, Math.round(iw * scale)), h = Math.max(1, Math.round(ih * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, w, h);
  if (bmp.close) bmp.close();
  if (looksBlank(canvas)) throw new Error('A imagem parece estar em branco. Escolha outra.');
  // WebP mantém transparência (PNG transparente); se o navegador não suportar, cai para PNG/JPEG
  let blob = await toBlob(canvas, 'image/webp', 0.86);
  let ext = 'webp';
  if (!blob || blob.type !== 'image/webp') {
    const hasAlpha = file.type === 'image/png';
    blob = await toBlob(canvas, hasAlpha ? 'image/png' : 'image/jpeg', 0.86);
    ext = hasAlpha ? 'png' : 'jpg';
  }
  if (!blob || blob.size < 200) throw new Error('Falha ao comprimir a imagem.');
  return { blob, ext };
}

export async function uploadPhoto(file, userId) {
  const { blob, ext } = await prepareImage(file);
  const id = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
  const path = `${userId}/${id}.${ext}`;
  const { error } = await supabase.storage.from('fotos').upload(path, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
  if (error) throw new Error(`Não consegui enviar a foto: ${error.message}`);
  const { data } = supabase.storage.from('fotos').getPublicUrl(path);
  return data.publicUrl;
}

/** Carrega uma imagem para uso em <canvas> (com CORS). */
export function loadImage(src) {
  return new Promise((res, rej) => {
    if (!src) return rej(new Error('sem imagem'));
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('falha ao carregar'));
    img.src = src;
  });
}

/** Desenha a imagem preenchendo o retângulo (cover) com zoom e deslocamento (-1..1) — usado na ficha e nos cartões. */
export function drawCover(ctx, img, dx, dy, dw, dh, adj = {}) {
  const z = Math.max(1, Number(adj.z) || 1);
  const s = Math.max(dw / img.width, dh / img.height) * z;
  const w = img.width * s, h = img.height * s;
  const maxX = Math.max(0, (w - dw) / 2), maxY = Math.max(0, (h - dh) / 2);
  const ox = Math.max(-1, Math.min(1, Number(adj.x) || 0)) * maxX;
  const oy = Math.max(-1, Math.min(1, Number(adj.y) || 0)) * maxY;
  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();
  ctx.drawImage(img, dx + (dw - w) / 2 + ox, dy + (dh - h) / 2 + oy, w, h);
  ctx.restore();
}
