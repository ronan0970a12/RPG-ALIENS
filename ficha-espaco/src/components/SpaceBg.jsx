import { useEffect, useRef, useState } from 'react';

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Fundo galáctico: vídeo em loop, mudo e escurecido, sempre atrás do conteúdo. */
export default function SpaceBg({ on }) {
  const ref = useRef(null);
  const [failed, setFailed] = useState(false);
  const show = on && !reduced() && !failed;
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (show) { const p = v.play(); if (p?.catch) p.catch(() => setFailed(true)); } else v.pause();
  }, [show]);
  return (
    <div className="space-bg" aria-hidden="true">
      <div className="stars" />
      {on ? (
        <video ref={ref} className="space-video" src="/space.mp4" poster="/space-poster.jpg" muted loop playsInline preload="metadata" autoPlay={!reduced()} style={{ opacity: show ? 1 : 0.55 }} />
      ) : null}
      <div className="space-veil" />
    </div>
  );
}
