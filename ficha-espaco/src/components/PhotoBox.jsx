import { useEffect, useRef, useState } from 'react';
import { drawCover, loadImage, uploadPhoto } from '../lib/image.js';
import { Btn, Modal } from './ui.jsx';
import { useToast } from './Toast.jsx';

const W = 350, H = 500; // moldura 7:10

/** Foto na moldura 7:10, com o mesmo enquadramento (arrastar + zoom) usado nos cartões. */
export function AdjustedPhoto({ src, adj, className = '', label = 'Foto' }) {
  const ref = useRef(null);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    let off = false;
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    cv.width = W; cv.height = H;
    ctx.clearRect(0, 0, W, H);
    setBad(false);
    if (!src) return;
    loadImage(src).then((img) => { if (!off) drawCover(ctx, img, 0, 0, W, H, adj); }).catch(() => { if (!off) setBad(true); });
    return () => { off = true; };
  }, [src, adj?.x, adj?.y, adj?.z]);
  return (
    <div className={`photo ${className}`} role="img" aria-label={label}>
      <canvas ref={ref} />
      {!src || bad ? <span className="photo-empty">{bad ? 'Não deu para carregar a foto' : 'Sem foto'}</span> : null}
    </div>
  );
}

function Cropper({ src, adj, onSave, onClose }) {
  const [a, setA] = useState({ x: adj?.x || 0, y: adj?.y || 0, z: adj?.z || 1 });
  const [dim, setDim] = useState(null);
  const drag = useRef(null);
  const box = useRef(null);
  useEffect(() => { loadImage(src).then((i) => setDim({ w: i.width, h: i.height })).catch(() => {}); }, [src]);

  const maxShift = () => {
    const el = box.current;
    if (!dim || !el) return { x: 0, y: 0 };
    const dw = el.clientWidth, dh = el.clientHeight;
    const s = Math.max(dw / dim.w, dh / dim.h) * a.z;
    return { x: Math.max(0, (dim.w * s - dw) / 2), y: Math.max(0, (dim.h * s - dh) / 2) };
  };
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  const down = (e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, a }; };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const m = maxShift();
    setA({ ...d.a, x: m.x ? clamp(d.a.x + (e.clientX - d.x) / m.x) : 0, y: m.y ? clamp(d.a.y + (e.clientY - d.y) / m.y) : 0 });
  };
  const up = () => { drag.current = null; };
  const wheel = (e) => { e.preventDefault(); setA((p) => ({ ...p, z: Math.min(4, Math.max(1, p.z - e.deltaY * 0.002)) })); };

  return (
    <Modal title="Ajustar foto" onClose={onClose}>
      <p className="hint">Arraste para mover e use o controle para dar zoom. Vale na ficha e nos cartões.</p>
      <div ref={box} className="crop-box" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={wheel} style={{ touchAction: 'none' }}>
        <AdjustedPhoto src={src} adj={a} />
      </div>
      <label className="field">
        <span className="label">Zoom</span>
        <input type="range" min="1" max="4" step="0.01" value={a.z} onChange={(e) => setA((p) => ({ ...p, z: +e.target.value }))} />
      </label>
      <div className="row end">
        <Btn onClick={() => setA({ x: 0, y: 0, z: 1 })}>Centralizar</Btn>
        <Btn variant="primary" onClick={() => onSave(a)}>Salvar</Btn>
      </div>
    </Modal>
  );
}

export default function PhotoBox({ src, adj, canEdit, userId, onChange, label }) {
  const toast = useToast();
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [crop, setCrop] = useState(false);

  async function pick(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setBusy(true);
    try {
      const url = await uploadPhoto(f, userId);
      onChange({ src: url, adj: { x: 0, y: 0, z: 1 } });
    } catch (err) {
      toast(err.message || 'Falha ao enviar a foto', { tone: 'err' });
    } finally { setBusy(false); }
  }

  return (
    <div className="photobox">
      <AdjustedPhoto src={src} adj={adj} label={label} />
      {canEdit ? (
        <div className="photo-actions">
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
          <Btn size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? 'Enviando…' : src ? 'Trocar' : 'Enviar foto'}</Btn>
          {src ? <Btn size="sm" onClick={() => setCrop(true)}>Ajustar</Btn> : null}
          {src ? <Btn size="sm" onClick={() => onChange({ src: '', adj: { x: 0, y: 0, z: 1 } })} aria-label="Remover foto">✕</Btn> : null}
        </div>
      ) : null}
      <small className="photo-res" title="A moldura tem proporção 7:10, a mesma da foto no cartão. Imagens maiores na mesma proporção também servem (são reduzidas a no máximo 1100 px no lado maior).">
        Ideal: <strong>700 × 1000 px</strong> (7:10)
      </small>
      {crop ? <Cropper src={src} adj={adj} onClose={() => setCrop(false)} onSave={(a) => { onChange({ src, adj: a }); setCrop(false); }} /> : null}
    </div>
  );
}
