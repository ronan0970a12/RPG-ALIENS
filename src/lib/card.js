// Cartão universal (modelo único): faixa no topo com título, foto com moldura, nome, nome no idioma escolhido,
// Rank/Hierarquia, dados e código de barras. Desenhado em <canvas> para servir de prévia, PNG e impressão.
import { drawCover } from './image.js';
import { langInfo } from './translit.js';

export const CARD_W = 1556;
export const CARD_H = 1011;

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function seeded(seed) {
  let a = seed || 1;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function fitText(ctx, text, font, maxW, startPx, minPx = 24) {
  let px = startPx;
  do {
    ctx.font = font.replace('{px}', px);
    if (ctx.measureText(text).width <= maxW || px <= minPx) break;
    px -= 2;
  } while (px > minPx);
  return px;
}

/**
 * state: { title, altName, lang, name, rank, player, birth, birthPlace, color, frame, rim, seed }
 * photo: HTMLImageElement | null ; photoAdj: {x,y,z}
 */
export function drawCard(canvas, state, photo = null, photoAdj = {}) {
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, CARD_W, CARD_H);

  // borda prateada + fundo preto
  rrect(ctx, 0, 0, CARD_W, CARD_H, 46);
  ctx.fillStyle = state.rim || '#c9c9d3';
  ctx.fill();
  rrect(ctx, 10, 10, CARD_W - 20, CARD_H - 20, 38);
  ctx.fillStyle = '#000';
  ctx.fill();

  // faixa do topo + título
  ctx.save();
  rrect(ctx, 10, 10, CARD_W - 20, CARD_H - 20, 38);
  ctx.clip();
  ctx.fillStyle = state.color || '#4a0a40';
  ctx.fillRect(10, 10, CARD_W - 20, 100);
  ctx.restore();
  if (state.title) {
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    fitText(ctx, state.title, '700 {px}px Orbitron, Inter, sans-serif', CARD_W - 160, 48, 22);
    ctx.fillText(state.title, CARD_W / 2, 62);
  }

  // foto + moldura
  const fx = 46, fy = 146, fw = 430, fh = 614;
  ctx.fillStyle = '#0b0b0b';
  ctx.fillRect(fx, fy, fw, fh);
  if (photo) drawCover(ctx, photo, fx, fy, fw, fh, photoAdj);
  ctx.strokeStyle = state.frame || '#e00000';
  ctx.lineWidth = 7;
  ctx.strokeRect(fx - 3, fy - 3, fw + 6, fh + 6);

  // textos
  const tx = 528;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fff';
  const name = state.name || 'Nome';
  const npx = fitText(ctx, name, '700 {px}px Georgia, "Times New Roman", serif', 960, 78, 36);
  ctx.font = `700 ${npx}px Georgia, "Times New Roman", serif`;
  ctx.fillText(name, tx, 196);

  if (state.lang && state.lang !== 'none' && state.altName) {
    const li = langInfo(state.lang);
    ctx.direction = 'ltr';
    const apx = fitText(ctx, state.altName, `700 {px}px ${li.font}`, 960, 50, 28);
    ctx.font = `700 ${apx}px ${li.font}`;
    ctx.fillText(state.altName, tx, 278);
  }

  // [ Rank / Hierarquia ]
  const rankText = state.rank ? `[ ${state.rank} ]` : '[ Rank / Hierarquia ]';
  ctx.font = '500 42px Inter, Arial, sans-serif';
  const rw = Math.max(578, Math.min(960, ctx.measureText(rankText).width + 56));
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 5;
  ctx.strokeRect(tx, 312, rw, 70);
  ctx.fillStyle = state.rank ? '#fff' : '#9a9aa6';
  ctx.fillText(rankText, tx + 26, 362, rw - 40);

  // linhas de dados
  ctx.fillStyle = '#fff';
  ctx.font = '400 38px Inter, Arial, sans-serif';
  const lines = [
    `Player: ${state.player || 'nome do player'}`,
    `Data de nascimento: ${state.birth || '00/00/0000'}`,
    `Local: ${state.birthPlace || 'Local de nascimento'}`,
  ];
  lines.forEach((l, i) => ctx.fillText(l, tx, 456 + i * 58, 960));

  // moedas (pontos de dinheiro) concedidas pelo mestre
  const cx = tx + 22, cy = 640;
  const g = ctx.createRadialGradient(cx - 6, cy - 6, 3, cx, cy, 24);
  g.addColorStop(0, '#fff3b0'); g.addColorStop(1, '#d99a00');
  ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#7a5200'; ctx.stroke();
  ctx.fillStyle = '#7a5200'; ctx.font = '700 24px Inter, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('$', cx, cy + 1);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#ffd35a';
  ctx.font = '700 40px Inter, Arial, sans-serif';
  ctx.fillText(`${state.coins ?? 0} moedas`, tx + 58, 653, 700);

  // código de barras (determinístico pelo id)
  const rnd = seeded(hash(String(state.seed || state.name || 'ficha')));
  let x = 46;
  const maxX = CARD_W - 56;
  ctx.fillStyle = '#fff';
  while (x < maxX) {
    const w = 4 + Math.floor(rnd() * 5) * 5 + (rnd() > 0.85 ? 18 : 0);
    if (x + w > maxX) break;
    ctx.fillRect(x, 803, w, 110);
    x += w + 7 + Math.floor(rnd() * 3) * 9;
  }
  return canvas;
}

/** Garante que as fontes necessárias estejam carregadas antes de desenhar. */
export async function ensureFonts(state) {
  if (!document.fonts?.load) return;
  const li = langInfo(state.lang);
  const jobs = [
    document.fonts.load('700 40px Orbitron', state.title || 'A'),
    document.fonts.load('500 40px Inter', state.rank || 'A'),
  ];
  if (state.lang && state.lang !== 'none' && state.altName) jobs.push(document.fonts.load(`700 40px ${li.font}`, state.altName));
  try { await Promise.all(jobs); } catch { /* segue com a fonte reserva */ }
}

export function canvasToBlob(canvas) {
  return new Promise((res) => canvas.toBlob(res, 'image/png'));
}

export function downloadCanvas(canvas, filename) {
  canvas.toBlob((blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png');
}

/** Imprime / salva em PDF usando um iframe invisível (sem pop-up). */
export function printCanvas(canvas) {
  const url = canvas.toDataURL('image/png');
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(f);
  const doc = f.contentWindow.document;
  doc.open();
  doc.write(`<!doctype html><title>Cartão</title><style>@page{size:landscape;margin:12mm}html,body{margin:0;background:#fff}img{width:100%;height:auto;display:block}</style><img src="${url}">`);
  doc.close();
  const img = doc.querySelector('img');
  const go = () => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 2000); };
  if (img.complete) go(); else img.onload = go;
}
