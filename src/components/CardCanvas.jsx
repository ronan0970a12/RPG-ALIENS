import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { drawCard, ensureFonts } from '../lib/card.js';
import { loadImage } from '../lib/image.js';
import { transliterate } from '../lib/translit.js';

export const cardState = (sheet, id) => {
  const c = sheet.card || {};
  const auto = c.lang && c.lang !== 'none' && !c.altCustom;
  return {
    title: c.title || '',
    lang: c.lang || 'none',
    altName: auto ? transliterate(sheet.info.name, c.lang) : c.altName || '',
    name: sheet.info.name,
    rank: sheet.info.rank,
    player: sheet.info.player,
    birth: sheet.info.birth,
    birthPlace: sheet.info.birthPlace,
    coins: sheet.coins || 0,
    color: c.color, frame: c.frame, rim: c.rim,
    seed: id || sheet.info.name,
  };
};

/** Cartão universal desenhado em canvas (prévia ao vivo). O ref expõe o canvas para baixar/imprimir. */
const CardCanvas = forwardRef(function CardCanvas({ sheet, id, className = '' }, ref) {
  const cv = useRef(null);
  useImperativeHandle(ref, () => cv.current);
  const st = cardState(sheet, id);
  const key = JSON.stringify(st) + (sheet.photos[0] || '') + JSON.stringify(sheet.photoAdjust[0]);
  useEffect(() => {
    let off = false;
    (async () => {
      await ensureFonts(st);
      let img = null;
      if (sheet.photos[0]) { try { img = await loadImage(sheet.photos[0]); } catch { img = null; } }
      if (!off && cv.current) drawCard(cv.current, st, img, sheet.photoAdjust[0]);
    })();
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <canvas ref={cv} className={`card-canvas ${className}`} aria-label="Cartão do personagem" />;
});
export default CardCanvas;
