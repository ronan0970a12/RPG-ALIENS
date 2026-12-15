import { useEffect, useState } from 'react';
import { getShared } from '../lib/api.js';
import { effectiveAttrs, effectiveBars, normalizeSheet, catInfo, BARS, ATTRS, LISTS } from '../lib/sheet.js';
import { AttrIcon, BarMeter, EffectChips, attrPct } from './sections.jsx';
import { AdjustedPhoto } from './PhotoBox.jsx';
import CardCanvas from './CardCanvas.jsx';
import { Empty } from './ui.jsx';

/** Ficha em modo leitura, aberta por link (sem login). Atualiza sozinha a cada 20 s. */
export default function ReadView({ token, onTheme }) {
  const [res, setRes] = useState({ loading: true });
  useEffect(() => {
    let off = false;
    const run = async () => {
      try {
        const r = await getShared(token);
        if (off) return;
        if (!r) setRes({ missing: true });
        else { const data = normalizeSheet(r.data, r.category); setRes({ ok: true, id: r.id, category: r.category, data }); onTheme?.(r.category); }
      } catch { if (!off) setRes((s) => (s.ok ? s : { error: true })); }
    };
    run();
    const t = setInterval(run, 20000);
    return () => { off = true; clearInterval(t); };
  }, [token]); // eslint-disable-line

  if (res.loading) return <main className="page"><p className="muted pad">Carregando…</p></main>;
  if (res.missing || res.error) return <main className="page"><div className="card pad"><h2>Link indisponível</h2><p>{res.error ? 'Não foi possível carregar agora.' : 'Este link foi desativado ou não existe.'}</p></div></main>;
  const d = res.data;
  const eff = effectiveAttrs(d);
  const ebars = effectiveBars(d);
  const cat = catInfo(res.category);
  return (
    <main className="page stack">
      <div className="notice">Modo leitura — esta ficha não pode ser editada por aqui.</div>
      <div className="hero card">
        <div className="hero-photos">{[0, 1].map((i) => <AdjustedPhoto key={i} src={d.photos[i]} adj={d.photoAdjust[i]} label={`Foto ${i + 1}`} />)}</div>
        <div className="hero-info">
          <span className="badge">{cat.icon} {cat.label}</span>
          <h1 className="display">{d.info.name || 'Sem nome'}</h1>
          <p className="muted">{[d.info.race, d.info.rank, d.info.professions].filter(Boolean).join(' · ')}</p>
          <div className="chips"><span className="chip coin">🪙 {d.coins} moedas</span><EffectChips effects={d.effects} empty="Sem estados" /></div>
        </div>
      </div>
      <div className="grid2">
        <div className="card stack-s"><h3>Barras</h3>{BARS.map((b) => <BarMeter key={b.key} def={b} bar={ebars[b.key]} compact pctOnly effects={d.effects} />)}
          <h3>Atributos</h3><div className="attr-compact">{ATTRS.map((a) => <div key={a.key} className="attr-pill"><AttrIcon k={a.key} size={44} /><span>{a.label}</span><strong>{eff[a.key]}</strong></div>)}</div></div>
        <div className="card stack-s"><h3>Cartão</h3><CardCanvas sheet={d} id={res.id} className="card-prev" /></div>
      </div>
      {LISTS.filter((l) => d.lists[l.key].length).map((l) => (
        <div key={l.key} className="card stack-s">
          <h3>{l.label}</h3>
          <ul className="plain-list">{d.lists[l.key].map((it) => <li key={it.id}>{it.photo ? <img className="item-thumb inline" src={it.photo} alt="" loading="lazy" /> : null}<strong>{it.name || '—'}</strong>{it.extra ? <small className="muted"> · {it.extra}</small> : null}{it.desc ? <p>{it.desc}</p> : null}</li>)}</ul>
        </div>
      ))}
      {!LISTS.some((l) => d.lists[l.key].length) ? <Empty>Sem itens nas listas.</Empty> : null}
    </main>
  );
}
