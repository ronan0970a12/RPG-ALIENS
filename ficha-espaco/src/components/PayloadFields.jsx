import { Btn, Field } from './ui.jsx';
import ModsEditor from './ModsEditor.jsx';
import { RANKS } from '../lib/sheet.js';
import { MAX_PARTS, PART_KINDS, PAYLOAD_FIELDS } from '../lib/tarot.js';

/** Campos de um tipo de recompensa (moedas, item, estado com status afetados, habilidade, evolução). */
export function PayloadFields({ kind, payload, onChange }) {
  const fields = PAYLOAD_FIELDS[kind] || [];
  const pl = payload || {};
  const set = (k, v) => onChange({ ...pl, [k]: v });
  return (
    <>
      {fields.length ? (
        <div className="grid-form">
          {fields.map((p) => (
            <Field key={p.key} label={p.label}>
              {p.type === 'rank' ? (
                <select className="input" value={pl[p.key] || (p.key === 'to' ? 'E' : 'F')} onChange={(e) => set(p.key, e.target.value)}>{RANKS.map((r) => <option key={r} value={r}>Rank {r}</option>)}</select>
              ) : p.type === 'select' ? (
                <select className="input" value={pl[p.key] || p.options[0][0]} onChange={(e) => set(p.key, e.target.value)}>{p.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              ) : <input className="input" type={p.type} value={pl[p.key] ?? ''} onChange={(e) => set(p.key, e.target.value)} />}
            </Field>
          ))}
        </div>
      ) : null}
      {kind === 'buff' ? (
        <Field label="Status afetados (opcional)" hint="Ex.: +10% Físico e −5 pts Mana. Use − para diminuir.">
          <ModsEditor value={pl.mods || []} onChange={(mods) => set('mods', mods)} />
        </Field>
      ) : null}
    </>
  );
}

/** Lista de recompensas que vêm juntas na mesma carta (Combinação). */
export function PartsEditor({ value, onChange }) {
  const parts = value || [];
  const set = (i, patch) => onChange(parts.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="stack-s">
      {parts.map((x, i) => (
        <div key={i} className="card stack-s part-box">
          <div className="row wrap">
            <strong className="grow">Parte {i + 1}</strong>
            <Btn size="sm" variant="danger" onClick={() => onChange(parts.filter((_, j) => j !== i))} aria-label="Remover parte">✕</Btn>
          </div>
          <div className="grid-form">
            <Field label="Tipo">
              <select className="input" value={x.kind} onChange={(e) => set(i, { kind: e.target.value, payload: {} })}>{PART_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select>
            </Field>
            <Field label="Nome" hint="Em branco = usa o nome da recompensa"><input className="input" value={x.name || ''} onChange={(e) => set(i, { name: e.target.value })} /></Field>
          </div>
          <Field label="Descrição (opcional)"><input className="input" value={x.description || ''} onChange={(e) => set(i, { description: e.target.value })} /></Field>
          <PayloadFields kind={x.kind} payload={x.payload} onChange={(payload) => set(i, { payload })} />
        </div>
      ))}
      {parts.length < MAX_PARTS ? <div className="row"><Btn size="sm" onClick={() => onChange([...parts, { kind: 'buff', name: '', description: '', payload: {} }])}>+ Adicionar parte (buff, habilidade, evolução…)</Btn></div> : null}
    </div>
  );
}
