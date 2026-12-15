import { useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { effectiveAttrs, effectiveBars, ATTRS, BAR_SPECIALS, BARS, CATEGORIES, LISTS, RANKS, adjustBar, barHidden, barBuffWinner, barImageIndex, barSpecial, catInfo, filterItems, infoFieldsFor, listCounts, makeId, moveItem, newItem, normalizeSheet, pct, pctSigned, BAR_MIN, setBarMax } from '../lib/sheet.js';
import { QUICK_DICE, attrExpr, quickExpr } from '../lib/dice.js';
import { LANGS } from '../lib/translit.js';
import { canvasToBlob, downloadCanvas, printCanvas } from '../lib/card.js';
import { Btn, Empty, Field, fmtDate } from './ui.jsx';
import { useToast } from './Toast.jsx';
import PhotoBox from './PhotoBox.jsx';
import CardCanvas, { cardState } from './CardCanvas.jsx';
import { uploadPhoto } from '../lib/image.js';
import { cardArt, roman } from '../lib/tarot.js';
import { effectIcon, fxPath } from '../lib/effects.js';

const BASE = import.meta.env.BASE_URL || '/';

// ---------- barras ----------
export const STEPS = [-10, -5, -1, 1, 5, 10];

export function BarMeter({ def, bar, compact, pctOnly, effects }) {
  const p = pctSigned(bar.cur, bar.max);
  const special = barSpecial(def.key, effects);
  const buffWin = barBuffWinner(def.key, effects);
  if (pctOnly && barHidden(def.key, effects)) {
    return (
      <div className={`bar bar-img bar-veiled tone-${def.tone}${compact ? ' bar-compact' : ''}`}>
        <div className="bar-ico bar-veil" aria-hidden="true">?</div>
        <div className="bar-body">
          <div className="bar-top"><span>{def.label}</span><strong title="Você não consegue perceber isto agora">??%</strong></div>
          <div className="meter" aria-hidden="true" />
        </div>
      </div>
    );
  }
  return (
    <div className={`bar bar-img tone-${def.tone}${compact ? ' bar-compact' : ''}`}>
      <img className={`bar-ico${buffWin ? ' bar-ico-buff' : ''}`} src={buffWin ? `${BASE}${fxPath(buffWin.icon)}` : `${BASE}Bar/${def.key}/${barImageIndex({ ...bar, state: special }, def.inverted)}.webp`} alt="" aria-hidden="true" draggable="false" />
      <div className="bar-body">
        <div className="bar-top"><span>{def.label}{special ? <em className="bar-state"> · {BAR_SPECIALS[def.key][special]}</em> : buffWin ? <em className="bar-state bar-state-buff"> · {buffWin.name}</em> : null}</span><strong>{pctOnly ? `${p}%` : `${bar.cur}/${bar.max}`}</strong></div>
        <div className="meter" role="meter" aria-label={def.label} aria-valuemin={0} aria-valuemax={pctOnly ? 100 : bar.max} aria-valuenow={pctOnly ? p : bar.cur}><i style={{ width: `${Math.max(0, p)}%` }} /></div>
      </div>
    </div>
  );
}

export function BarControl({ def, bar, canEdit, onChange, effects }) {
  const num = (v) => (v === '' ? 0 : Math.floor(Number(v)) || 0);
  return (
    <div className="card bar-card">
      <BarMeter def={def} bar={bar} effects={effects} />
      {canEdit ? (
        <>
          <div className="steps">
            {STEPS.map((s) => (
              <Btn key={s} size="sm" onClick={() => onChange(adjustBar(bar, s))} aria-label={`${def.label} ${s > 0 ? '+' : ''}${s}`}>{s > 0 ? `+${s}` : s}</Btn>
            ))}
          </div>
          <div className="row">
            <label className="mini"><span>Atual</span>
              <input className="input" type="number" value={bar.cur} onChange={(e) => onChange({ ...bar, cur: Math.min(Math.max(BAR_MIN, num(e.target.value)), bar.max) })} /></label>
            <label className="mini"><span>Máximo</span>
              <input className="input" type="number" min="0" value={bar.max} onChange={(e) => onChange(setBarMax(bar, num(e.target.value)))} /></label>
          </div>
        </>
      ) : null}
    </div>
  );
}

// ---------- atributos (Físico / Foco / Mental) ----------
export function AttrIcon({ k, size = 36 }) {
  return <img className="attr-ico" src={`${BASE}attrs/${k}.webp`} width={size} height={size} alt="" aria-hidden="true" draggable="false" />;
}

// ---------- estados (BUFF/DEBUFF) ----------
/** Selo "veio de uma carta": miniatura da arte (se houver) + número romano */
export function CardBadge({ n, size = 34, label = true }) {
  const art = cardArt(n);
  return (
    <span className="card-badge" title={n ? `Ganho no sorteio da carta ${roman(n)}` : 'Ganho no sorteio de uma carta'}>
      {art ? <img src={`${BASE}${art}`} height={size} alt="" draggable="false" /> : <span aria-hidden="true">🎴</span>}
      {label ? <small>{n ? `Carta ${roman(n)}` : 'Sorteio de carta'}</small> : null}
    </span>
  );
}

export function FxIcon({ name, fallback, size = 20 }) {
  const id = effectIcon(name);
  return id ? <img className="fx-ico" src={`${BASE}${fxPath(id)}`} width={size} height={size} alt="" aria-hidden="true" draggable="false" /> : <span aria-hidden="true">{fallback}</span>;
}

export function EffectChips({ effects, empty = 'Sem estados ativos' }) {
  if (!effects?.length) return <span className="chip">{empty}</span>;
  return effects.map((e) => (
    <span key={e.id} className={`chip fx fx-${e.type === 'buff' ? 'buff' : 'debuff'}`} title={e.desc || ''}>
      {e.card || e.source === 'carta' ? <CardBadge n={e.card} size={26} label={false} /> : <FxIcon name={e.name} fallback={e.type === 'buff' ? '▲' : '▼'} />} {e.name}{e.duration ? ` · ${e.duration}` : ''}
    </span>
  ));
}

export const attrPct = (d, key) => pct(d.attrs[key], d.attrMax[key]);

// ---------- visão geral ----------
export function Overview({ ctx }) {
  const { draft, canEdit, isMaster, userId, updateData, goto, doRoll, id } = ctx;
  const d = draft.data;
  const eff = effectiveAttrs(d);
  const ebars = effectiveBars(d);
  const counts = listCounts(d);
  const cat = catInfo(draft.category);
  const setPhoto = (i) => ({ src, adj }) => updateData((s) => {
    const photos = s.photos.slice(); photos[i] = src;
    const photoAdjust = s.photoAdjust.slice(); photoAdjust[i] = adj;
    return { ...s, photos, photoAdjust };
  });
  return (
    <div className="stack">
      <div className="hero card">
        <div className="hero-photos">
          {[0, 1].map((i) => (
            <PhotoBox key={i} src={d.photos[i]} adj={d.photoAdjust[i]} canEdit={canEdit} userId={userId} label={`Foto ${i + 1}`} onChange={setPhoto(i)} />
          ))}
        </div>
        <div className="hero-info">
          <span className="badge">{cat.icon} {cat.label}</span>
          <h2 className="display">{d.info.name || 'Sem nome'}</h2>
          <p className="muted">{[d.info.race || cat.race, d.info.rank, d.info.professions].filter(Boolean).join(' · ') || 'Preencha as informações pessoais'}</p>
          <div className="chips"><span className="chip coin">🪙 {d.coins} moedas</span></div>
          <div className="chips"><EffectChips effects={d.effects} /></div>
        </div>
      </div>

      <div className="counters">
        {LISTS.filter((l) => l.key !== 'historico').map((l) => (
          <button type="button" key={l.key} className="counter" onClick={() => goto(l.key)}>
            <Icon kind="m" name={l.key} size={64} /><strong>{counts[l.key]}</strong><span>{l.label}</span>
          </button>
        ))}
        <button type="button" className="counter" onClick={() => goto('sistema')}>
          <Icon kind="m" name="inventario" size={64} /><strong>{d.inventory.length}</strong><span>Inventário</span>
        </button>
      </div>

      <div className="grid2">
        <div className="card stack-s">
          <h3>Sistema {isMaster ? '' : <small className="muted">(barras em %)</small>}</h3>
          {BARS.map((b) => <BarMeter key={b.key} def={b} bar={ebars[b.key]} compact pctOnly={!isMaster} effects={d.effects} />)}
          <div className="attr-compact">
            {ATTRS.map((a) => (
              <button type="button" key={a.key} className="attr-pill" disabled={!canEdit} onClick={() => doRoll(attrExpr(a.key))} title={`Rolar 1d20 + ${a.label}`}>
                <AttrIcon k={a.key} size={44} /><span>{a.label}</span><strong>{eff[a.key]}</strong><em>🎲</em>
              </button>
            ))}
          </div>
        </div>
        <div className="card stack-s">
          <h3>Cartão</h3>
          <CardCanvas sheet={d} id={id} className="card-prev" />
        </div>
      </div>
    </div>
  );
}

// ---------- informações pessoais ----------
export function InfoSection({ ctx }) {
  const { draft, canEdit, updateData, update } = ctx;
  const d = draft.data;
  const fields = infoFieldsFor(draft.category);
  const setInfo = (k, v) => updateData((s) => ({ ...s, info: { ...s.info, [k]: v } }));
  const changeCategory = (cat) => update((x) => {
    const wasAuto = x.data.info.race === catInfo(x.category).race;
    const info = { ...x.data.info, race: cat === 'outros' && wasAuto ? '' : x.data.info.race };
    return { ...x, category: cat, data: normalizeSheet({ ...x.data, info }, cat) };
  });
  return (
    <div className="card stack">
      <h3>Informações pessoais</h3>
      <div className="field">
        <span className="label">Categoria</span>
        <div className="pills pills-wrap" role="group" aria-label="Categoria da ficha">
          {CATEGORIES.map((c) => (
            <button type="button" key={c.id} disabled={!canEdit} className={`pill${draft.category === c.id ? ' on' : ''}`} onClick={() => changeCategory(c.id)}>{c.icon} {c.label}</button>
          ))}
        </div>
        {draft.category === 'outros' ? <span className="hint">Em “Outros”, escreva a sua raça no campo abaixo.</span> : null}
      </div>
      <div className="grid-form">
        {fields.map((f) => (
          <Field key={f.key} label={f.label + (f.required ? ' *' : '')}>
            <input className="input" value={f.key === 'race' && f.readOnly ? catInfo(draft.category).race : d.info[f.key] || ''} readOnly={!canEdit || f.readOnly}
              placeholder={f.placeholder || ''} onChange={(e) => setInfo(f.key, e.target.value)} />
          </Field>
        ))}
      </div>
    </div>
  );
}

// ---------- dados ----------
export function RollResult({ r, onClose }) {
  if (!r) return null;
  return (
    <div className={`roll-banner ${r.crit || ''}`} role="status">
      <div>
        <small>{r.expression}</small>
        <div className="roll-total">{r.total}{r.crit === 'crit' ? ' · CRÍTICO!' : r.crit === 'fail' ? ' · FALHA CRÍTICA' : ''}</div>
        <small>{r.text}</small>
      </div>
      {onClose ? <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fechar resultado">✕</button> : null}
    </div>
  );
}

export function DiceSection({ ctx }) {
  const { draft, canEdit, isMaster, updateData, doRoll, last, history } = ctx;
  const d = draft.data;
  const eff = effectiveAttrs(d);
  const [expr, setExpr] = useState('1d20+Físico');
  const [label, setLabel] = useState('');
  const saveShortcut = () => {
    const e = expr.trim();
    if (!e) return;
    updateData((s) => ({ ...s, shortcuts: [...s.shortcuts, { id: makeId(), label: label.trim() || e, expr: e }] }));
    setLabel('');
  };
  return (
    <div className="stack">
      <div className="card stack-s">
        <h3>Rolar dados</h3>
        <form className="row" onSubmit={(e) => { e.preventDefault(); doRoll(expr); }}>
          <input className="input" value={expr} onChange={(e) => setExpr(e.target.value)} aria-label="Expressão de dados" placeholder="1d20+Físico+2" spellCheck={false} />
          <Btn variant="primary" type="submit" disabled={!canEdit}>Rolar</Btn>
        </form>
        <p className="hint">Exemplos: <code>1d20+Físico+2</code> · <code>2d6+1d4</code> · <code>2d20kh1</code> (vantagem) · <code>2d20kl1</code> (desvantagem)</p>
        <div className="chips">
          {QUICK_DICE.map((n) => <Btn key={n} size="sm" disabled={!canEdit} onClick={() => doRoll(quickExpr(n))}>d{n}</Btn>)}
          <Btn size="sm" disabled={!canEdit} onClick={() => doRoll('2d20kh1')}>Vantagem</Btn>
          <Btn size="sm" disabled={!canEdit} onClick={() => doRoll('2d20kl1')}>Desvantagem</Btn>
        </div>
        <div className="chips">
          {ATTRS.map((a) => <Btn key={a.key} size="sm" disabled={!canEdit} onClick={() => doRoll(attrExpr(a.key))}><AttrIcon k={a.key} size={22} /> {a.label} ({eff[a.key]})</Btn>)}
        </div>
        <RollResult r={last} />
      </div>

      <div className="card stack-s">
        <h3>Atalhos salvos</h3>
        {d.shortcuts.length ? (
          <div className="chips">
            {d.shortcuts.map((s) => (
              <span key={s.id} className="chip btn-chip split">
                <button type="button" disabled={!canEdit} onClick={() => doRoll(s.expr)} title={s.expr}>{s.label}</button>
                {canEdit ? <button type="button" aria-label={`Remover atalho ${s.label}`} onClick={() => updateData((x) => ({ ...x, shortcuts: x.shortcuts.filter((y) => y.id !== s.id) }))}>✕</button> : null}
              </span>
            ))}
          </div>
        ) : <Empty>Nenhum atalho ainda.</Empty>}
        {canEdit ? (
          <div className="row">
            <input className="input" placeholder="Nome do atalho (opcional)" value={label} onChange={(e) => setLabel(e.target.value)} />
            <Btn onClick={saveShortcut}>Salvar “{expr.trim() || '…'}”</Btn>
          </div>
        ) : null}
      </div>

      <div className="card stack-s">
        <h3>Histórico</h3>
        {history.length ? (
          <ul className="history">
            {history.map((h) => (
              <li key={h.id} className={h.detail?.crit || ''}>
                <span className="when">{fmtDate(h.created_at)}</span>
                <code>{h.expression}</code>
                <strong>{h.total}</strong>
                {h.detail?.crit ? <em>{h.detail.crit === 'crit' ? 'crítico' : 'falha crítica'}</em> : null}
              </li>
            ))}
          </ul>
        ) : <Empty>Nenhuma rolagem ainda.</Empty>}
      </div>
    </div>
  );
}

// ---------- listas ----------
function ItemPhoto({ item, canEdit, userId, onPatch }) {
  const toast = useToast();
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [big, setBig] = useState(false);
  async function pick(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setBusy(true);
    try { onPatch({ photo: await uploadPhoto(f, userId) }); } catch (er) { toast(er.message, { tone: 'err' }); } finally { setBusy(false); }
  }
  if (!item.photo && !canEdit) return null;
  return (
    <div className="item-photo row">
      {item.photo ? <button type="button" className="item-thumb" onClick={() => setBig(true)} aria-label="Ampliar foto"><img src={item.photo} alt="" loading="lazy" /></button> : <span className="item-thumb ph" aria-hidden="true">📷</span>}
      {canEdit ? (
        <>
          <input ref={ref} type="file" accept="image/*" hidden onChange={pick} />
          <Btn size="sm" disabled={busy} onClick={() => ref.current?.click()}>{busy ? 'Enviando…' : item.photo ? 'Trocar foto' : 'Adicionar foto'}</Btn>
          {item.photo ? <Btn size="sm" onClick={() => onPatch({ photo: '' })}>Remover foto</Btn> : null}
        </>
      ) : null}
      {big ? <div className="lightbox" role="dialog" aria-label="Foto ampliada" onClick={() => setBig(false)}><img src={item.photo} alt="" /></div> : null}
    </div>
  );
}

function ItemRow({ def, item, index, total, canEdit, userId, onPatch, onMove, onRemove }) {
  return (
    <li className="item card">
      <div className="item-head">
        <input className="input item-name" placeholder={`${def.one} — nome`} value={item.name} readOnly={!canEdit} onChange={(e) => onPatch({ name: e.target.value })} aria-label="Nome" />
        {def.rank ? (
          <select className="input item-rank" value={item.rank || 'F'} disabled={!canEdit} onChange={(e) => onPatch({ rank: e.target.value })} aria-label="Rank">
            {RANKS.map((r) => <option key={r} value={r}>Rank {r}</option>)}
          </select>
        ) : null}
        {def.extra ? <input className="input item-extra" placeholder={def.extra} value={item.extra} readOnly={!canEdit} onChange={(e) => onPatch({ extra: e.target.value })} aria-label={def.extra} /> : null}
        {canEdit ? (
          <div className="item-tools">
            <Btn size="sm" disabled={index === 0} onClick={() => onMove(-1)} aria-label="Subir">▲</Btn>
            <Btn size="sm" disabled={index === total - 1} onClick={() => onMove(1)} aria-label="Descer">▼</Btn>
            <Btn size="sm" variant="danger" onClick={onRemove} aria-label="Remover">✕</Btn>
          </div>
        ) : null}
      </div>
      {def.photo || item.photo ? <ItemPhoto item={item} canEdit={canEdit} userId={userId} onPatch={onPatch} /> : null}
      <textarea className="input" rows={2} placeholder="Descrição" value={item.desc} readOnly={!canEdit} onChange={(e) => onPatch({ desc: e.target.value })} aria-label="Descrição" />
      {item.card ? <CardBadge n={item.card} /> : null}
    </li>
  );
}

export function ListSection({ ctx, listKey }) {
  const { draft, canEdit, updateData, userId } = ctx;
  const toast = useToast();
  const def = LISTS.find((l) => l.key === listKey);
  const items = draft.data.lists[listKey] || [];
  const [q, setQ] = useState('');
  const shown = filterItems(items, q);
  const setList = (fn) => updateData((s) => ({ ...s, lists: { ...s.lists, [listKey]: fn(s.lists[listKey] || []) } }));
  const remove = (index) => {
    const removed = items[index];
    setList((a) => a.filter((_, i) => i !== index));
    toast(`${def.one} removido`, { action: () => setList((a) => { const c = a.slice(); c.splice(Math.min(index, c.length), 0, removed); return c; }) });
  };
  return (
    <div className="stack">
      <div className="card row wrap">
        <h3 className="grow">{def.label} <span className="muted">({items.length})</span></h3>
        <input className="input search" type="search" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} aria-label={`Buscar em ${def.label}`} />
        {canEdit ? <Btn variant="primary" onClick={() => { setQ(''); setList((a) => [...a, newItem(listKey)]); }}>+ {def.one}</Btn> : null}
      </div>
      {shown.length ? (
        <ul className="list">
          {shown.map(({ it, i }) => (
            <ItemRow key={it.id} def={def} item={it} index={i} total={items.length} canEdit={canEdit} userId={userId}
              onPatch={(p) => setList((a) => a.map((x, k) => (k === i ? { ...x, ...p } : x)))}
              onMove={(dir) => setList((a) => moveItem(a, i, dir))}
              onRemove={() => remove(i)} />
          ))}
        </ul>
      ) : <Empty>{items.length ? 'Nada encontrado.' : `Nenhum item em ${def.label} ainda.`}</Empty>}
    </div>
  );
}

// ---------- cartão ----------
export function CardSection({ ctx }) {
  const { draft, canEdit, updateData, id } = ctx;
  const d = draft.data;
  const cvRef = useRef(null);
  const toast = useToast();
  const c = d.card;
  const set = (p) => updateData((s) => ({ ...s, card: { ...s.card, ...p } }));
  const st = cardState(d, id);
  const fname = `cartao-${(d.info.name || 'ficha').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
  const need = () => { if (!cvRef.current) { toast('O cartão ainda está carregando.'); return false; } return true; };
  return (
    <div className="stack">
      <div className="card stack">
        <h3>Personalizar cartão</h3>
        <div className="grid-form">
          <Field label="Título no topo do cartão"><input className="input" value={c.title} readOnly={!canEdit} placeholder="Ex.: Tripulação Nostromo" onChange={(e) => set({ title: e.target.value })} /></Field>
          <Field label="Idioma do nome abaixo do título">
            <select className="input" value={c.lang} disabled={!canEdit} onChange={(e) => set({ lang: e.target.value, altCustom: false })}>
              {LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </Field>
          {c.lang !== 'none' ? (
            <Field label="Nome no idioma" hint={c.altCustom ? 'Texto editado à mão.' : 'Gerado automaticamente a partir do nome.'}>
              <div className="row">
                <input className="input" value={st.altName} readOnly={!canEdit || !c.altCustom} onChange={(e) => set({ altName: e.target.value })} dir={c.lang === 'ar' ? 'rtl' : 'ltr'} />
                {canEdit ? <Btn size="sm" onClick={() => set(c.altCustom ? { altCustom: false } : { altCustom: true, altName: st.altName })}>{c.altCustom ? 'Automático' : 'Editar'}</Btn> : null}
              </div>
            </Field>
          ) : null}
          <Field label="Cor da faixa"><input type="color" className="input color" value={c.color} disabled={!canEdit} onChange={(e) => set({ color: e.target.value })} /></Field>
          <Field label="Cor da moldura da foto"><input type="color" className="input color" value={c.frame} disabled={!canEdit} onChange={(e) => set({ frame: e.target.value })} /></Field>
          <Field label="Cor da borda"><input type="color" className="input color" value={c.rim} disabled={!canEdit} onChange={(e) => set({ rim: e.target.value })} /></Field>
        </div>
        <p className="hint">O cartão usa a Foto 1, o Rank/Hierarquia e os dados das informações pessoais.</p>
      </div>
      <div className="card stack-s">
        <CardCanvas ref={cvRef} sheet={d} id={id} />
        <div className="row end">
          <Btn onClick={() => need() && downloadCanvas(cvRef.current, fname)}>Baixar PNG</Btn>
          <Btn variant="primary" onClick={() => need() && printCanvas(cvRef.current)}>Imprimir / PDF</Btn>
        </div>
      </div>
    </div>
  );
}
