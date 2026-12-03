import { Btn } from './ui.jsx';
import { MOD_TARGETS } from '../lib/sheet.js';

/** Editor de "status afetados": cada linha = status + valor (+ ou −) + % ou pontos. */
export default function ModsEditor({ value, onChange }) {
  const rows = value || [];
  const set = (i, patch) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const used = new Set(rows.map((r) => r.target));
  const add = () => {
    const free = MOD_TARGETS.find((t) => !used.has(t.key)) || MOD_TARGETS[0];
    onChange([...rows, { target: free.key, kind: 'pct', value: '' }]);
  };
  return (
    <div className="mods-ed stack-s">
      {rows.map((r, i) => (
        <div key={i} className="mods-row">
          <select className="input" value={r.target} onChange={(e) => set(i, { target: e.target.value })} aria-label="Status afetado">
            <optgroup label="Atributos">{MOD_TARGETS.filter((t) => t.group === 'attr').map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</optgroup>
            <optgroup label="Barras (valor máximo)">{MOD_TARGETS.filter((t) => t.group === 'bar').map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</optgroup>
          </select>
          <input className="input" type="number" step="any" value={r.value} onChange={(e) => set(i, { value: e.target.value })} placeholder="+10 ou -5" aria-label="Valor (use - para diminuir)" />
          <select className="input" value={r.kind} onChange={(e) => set(i, { kind: e.target.value })} aria-label="Unidade">
            <option value="pct">%</option><option value="flat">pontos</option>
          </select>
          <button type="button" className="mods-x" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label="Remover status">✕</button>
        </div>
      ))}
      <div className="row"><Btn size="sm" onClick={add}>+ Adicionar status afetado</Btn></div>
    </div>
  );
}
