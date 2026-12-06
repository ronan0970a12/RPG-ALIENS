import { useCallback, useEffect, useMemo, useState } from 'react';
import { buyItem, cardOdds, cardGrimoire, drawCard, drawCards, listCards, listDraws, shopOverview, subscribe, useEvolution } from '../lib/api.js';
import { EFFECT_CATALOG, fxPath } from '../lib/effects.js';
import ModsEditor from './ModsEditor.jsx';
import { ATTRS, BARS, EFFECT_PRESETS, RANKS, effectiveAttrs, effectiveBars, modLabel, newEffect, pct } from '../lib/sheet.js';
import { attrExpr } from '../lib/dice.js';
import { SHOP_KINDS, shopKind, MAX_SPINS, HIDDEN_ODDS, RARITIES, allNotes, guaranteedText, revealOrder, rewardScore, fmtChance, oddsRows, cardArt, clampSpins, maxSpins, rarityRank, HIGH_RARITIES, PART_KINDS, isEvolutionCard, rarityInfo, roman } from '../lib/tarot.js';
import { Btn, Empty, Field, Modal, fmtDate } from './ui.jsx';
import { useToast } from './Toast.jsx';
import { AttrIcon, BarControl, BarMeter, CardBadge, EffectChips, FxIcon, attrPct } from './sections.jsx';

const TABS = [['status', 'Status'], ['inventario', 'Inventário'], ['loja', 'Loja'], ['cartas', 'Cartas']];

// ---------- status ----------
function StatusTab({ ctx }) {
  const { draft, isMaster, canEdit, setSystem, doRoll } = ctx;
  const d = draft.data;
  const eff = effectiveAttrs(d);
  const ebars = effectiveBars(d);
  const toast = useToast();
  const [fx, setFx] = useState({ type: 'debuff', name: '', desc: '', duration: '', mods: [] });
  const [coinAmt, setCoinAmt] = useState('10');

  const setBar = (k) => (bar) => setSystem({ bars: { ...d.bars, [k]: bar } });
  const setAttr = (k, v) => setSystem({ attrs: { ...d.attrs, [k]: Math.floor(Number(v)) || 0 } });
  const setAttrMax = (k, v) => setSystem({ attrMax: { ...d.attrMax, [k]: Math.max(1, Math.floor(Number(v)) || 1) } });
  const setCoins = (n) => setSystem({ coins: Math.max(0, Math.floor(n)) });
  const addEffect = (e) => {
    e.preventDefault();
    if (!fx.name.trim()) { toast('Dê um nome ao estado.', { tone: 'err' }); return; }
    setSystem({ effects: [...d.effects, newEffect({ ...fx, name: fx.name.trim() })] });
    setFx({ ...fx, name: '', desc: '', duration: '', mods: [] });
  };
  const removeEffect = (id) => setSystem({ effects: d.effects.filter((x) => x.id !== id) });

  return (
    <div className="stack">
      <div className="card row wrap">
        <span className="chip coin big">🪙 {d.coins} moedas</span>
        {isMaster ? (
          <>
            <Btn size="sm" onClick={() => setCoins(d.coins - (Number(coinAmt) || 0))}>− Tirar</Btn>
            <input className="input w-auto num" type="number" min="0" value={coinAmt} onChange={(e) => setCoinAmt(e.target.value)} aria-label="Quantidade de moedas" />
            <Btn size="sm" variant="primary" onClick={() => setCoins(d.coins + (Number(coinAmt) || 0))}>+ Dar</Btn>
            <Btn size="sm" onClick={() => setCoins(Number(coinAmt) || 0)}>Definir saldo</Btn>
          </>
        ) : <span className="hint">Quem concede moedas é o mestre.</span>}
      </div>

      {isMaster ? (
        <div className="grid2">{BARS.map((b) => <div key={b.key} className="stack-s"><BarControl def={b} bar={d.bars[b.key]} canEdit effects={d.effects} onChange={setBar(b.key)} />{ebars[b.key].max !== d.bars[b.key].max ? <small className="muted">Máximo real com efeitos: <strong>{ebars[b.key].max}</strong> (base {d.bars[b.key].max})</small> : null}</div>)}</div>
      ) : (
        <div className="card stack-s">
          <h3>Status <small className="muted">(em %)</small></h3>
          <div className="grid2">{BARS.map((b) => <BarMeter key={b.key} def={b} bar={ebars[b.key]} pctOnly effects={d.effects} />)}</div>
        </div>
      )}

      <div className="card stack-s">
        <h3>Atributos</h3>
        <div className="attrs">
          {ATTRS.map((a) => (
            <div key={a.key} className="attr">
              <span className="attr-name"><AttrIcon k={a.key} size={34} />{a.label}</span>
              {isMaster ? (
                <div className="attr-ctl">
                  <Btn size="sm" onClick={() => setAttr(a.key, d.attrs[a.key] - 1)} aria-label={`Diminuir ${a.label}`}>−</Btn>
                  <input className="input attr-in" type="number" value={d.attrs[a.key]} onChange={(e) => setAttr(a.key, e.target.value)} aria-label={a.label} />
                  <Btn size="sm" onClick={() => setAttr(a.key, d.attrs[a.key] + 1)} aria-label={`Aumentar ${a.label}`}>+</Btn>
                  <span className="muted">de</span>
                  <input className="input attr-in" type="number" min="1" value={d.attrMax[a.key]} onChange={(e) => setAttrMax(a.key, e.target.value)} aria-label={`Máximo de ${a.label}`} />
                  {eff[a.key] !== d.attrs[a.key] ? <span className={`attr-eff ${eff[a.key] > d.attrs[a.key] ? 'up' : 'down'}`} title="Valor real com buffs/debuffs">= {eff[a.key]} {eff[a.key] > d.attrs[a.key] ? '▲' : '▼'}</span> : null}
                  <Btn variant="primary" size="sm" disabled={!canEdit} onClick={() => doRoll(attrExpr(a.key))}>🎲 d20</Btn>
                </div>
              ) : (
                <div className="attr-ctl grow">
                  <strong className="attr-val grow">{eff[a.key]}{eff[a.key] !== d.attrs[a.key] ? <span className={`attr-eff ${eff[a.key] > d.attrs[a.key] ? 'up' : 'down'}`}> {eff[a.key] > d.attrs[a.key] ? '▲' : '▼'}</span> : null}</strong>
                  <Btn variant="primary" size="sm" disabled={!canEdit} onClick={() => doRoll(attrExpr(a.key))}>🎲 d20</Btn>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="card stack-s">
        <h3>Estado atual</h3>
        <div className="chips">
          {d.effects.length ? d.effects.map((e) => (
            <span key={e.id} className={`chip fx fx-${e.type === 'buff' ? 'buff' : 'debuff'} split`}>
              <span title={e.desc || ''}>{e.card || e.source === 'carta' ? <CardBadge n={e.card} size={26} label={false} /> : <FxIcon name={e.name} fallback={e.type === 'buff' ? '▲' : '▼'} />} {e.type === 'buff' ? 'BUFF' : 'DEBUFF'} · {e.name}{modLabel(e) ? ` · ${modLabel(e)}` : ''}{e.duration ? ` · ${e.duration}` : ''}</span>
              {isMaster ? <button type="button" onClick={() => removeEffect(e.id)} aria-label={`Remover ${e.name}`}>✕</button> : null}
            </span>
          )) : <EffectChips effects={[]} />}
        </div>
        {d.effects.some((e) => e.desc) ? (
          <ul className="plain-list">{d.effects.filter((e) => e.desc).map((e) => <li key={e.id}><strong>{e.name}:</strong> <span className="muted">{e.desc}</span></li>)}</ul>
        ) : null}
        {isMaster ? (
          <form className="stack-s" onSubmit={addEffect}>
            <details className="fx-picker">
              <summary>Escolher por ícone ({EFFECT_CATALOG.length})</summary>
              <div className="fx-grid">
                {EFFECT_CATALOG.map(([id, name, type]) => (
                  <button key={id} type="button" className={`fx-pick fx-${type}${fx.name === name ? ' on' : ''}`} title={`${name} (${type === 'buff' ? 'BUFF' : 'DEBUFF'})`}
                    onClick={() => setFx({ ...fx, name, type })}>
                    <img src={`${import.meta.env.BASE_URL || '/'}${fxPath(id)}`} width="40" height="40" alt={name} draggable="false" />
                  </button>
                ))}
              </div>
            </details>
            <div className="grid-form">
              <Field label="Tipo">
                <select className="input" value={fx.type} onChange={(e) => setFx({ ...fx, type: e.target.value })}>
                  <option value="debuff">DEBUFF (ruim)</option><option value="buff">BUFF (bom)</option>
                </select>
              </Field>
              <Field label="Nome"><input className="input" list="fx-presets" value={fx.name} onChange={(e) => setFx({ ...fx, name: e.target.value })} placeholder="Fraqueza, Veneno…" /></Field>
              <Field label="Duração (opcional)"><input className="input" value={fx.duration} onChange={(e) => setFx({ ...fx, duration: e.target.value })} placeholder="3 turnos" /></Field>
              <Field label="Descrição (opcional)"><input className="input" value={fx.desc} onChange={(e) => setFx({ ...fx, desc: e.target.value })} /></Field>
            </div>
            <Field label="Status afetados (opcional)" hint="Um efeito pode dar bônus em um status e penalidade em outro. Use − para diminuir.">
              <ModsEditor value={fx.mods} onChange={(mods) => setFx({ ...fx, mods })} />
            </Field>
            <datalist id="fx-presets">{EFFECT_PRESETS.map((p) => <option key={p} value={p} />)}</datalist>
            <div className="row end"><Btn variant="primary" type="submit">Adicionar estado</Btn></div>
          </form>
        ) : null}
      </div>
    </div>
  );
}

// ---------- inventário ----------
function EvolveModal({ item, d, onClose, onConfirm }) {
  const skills = [...d.lists.skills.map((s) => ({ ...s, list: 'Skill' })), ...d.lists.talentos.map((s) => ({ ...s, list: 'Talento' }))];
  const valid = skills.filter((s) => (s.rank || 'F') === item.from);
  const [pick, setPick] = useState(valid[0]?.id || '');
  return (
    <Modal title={`Usar ${item.name}`} onClose={onClose}>
      <p>Evolui uma habilidade do <strong>Rank {item.from}</strong> para o <strong>Rank {item.to}</strong>. O item é consumido.</p>
      {valid.length ? (
        <>
          <Field label="Escolha a habilidade">
            <select className="input" value={pick} onChange={(e) => setPick(e.target.value)}>
              {valid.map((s) => <option key={s.id} value={s.id}>{s.list}: {s.name || 'Sem nome'} (Rank {s.rank || 'F'} → {item.to})</option>)}
            </select>
          </Field>
          <div className="row end"><Btn onClick={onClose}>Cancelar</Btn><Btn variant="primary" onClick={() => onConfirm(pick)}>Evoluir</Btn></div>
        </>
      ) : <Empty>Você não tem nenhuma Skill ou Talento no Rank {item.from}.</Empty>}
    </Modal>
  );
}

function InventoryTab({ ctx }) {
  const { draft, isMaster, canEdit, id, setSystem, runSystemRpc } = ctx;
  const d = draft.data;
  const toast = useToast();
  const [evo, setEvo] = useState(null);
  async function evolve(skillId) {
    try {
      await runSystemRpc(() => useEvolution(id, evo.id, skillId));
      toast('Habilidade evoluída!');
      setEvo(null);
    } catch (e) { toast(e.message, { tone: 'err' }); }
  }
  return (
    <div className="stack">
      {d.inventory.length ? (
        <ul className="list">
          {d.inventory.map((it) => (
            <li key={it.id} className="card inv">
              {it.image ? <img className="inv-img" src={it.image} alt="" loading="lazy" /> : <span className="inv-ico">{it.kind === 'evolucao' ? '⬆️' : it.kind === 'equipamento' ? '⚔️' : '🎒'}</span>}
              <div className="grow">
                <strong>{it.name}</strong>{' '}
                <span className="chip">x{it.qty || 1}</span>
                {it.kind === 'equipamento' ? <span className="chip">Equipamento</span> : null}
                {it.kind === 'evolucao' ? <span className="chip fx fx-buff">Rank {it.from} → {it.to}</span> : null}
                {it.desc ? <p className="muted">{it.desc}</p> : null}
                {it.card ? <CardBadge n={it.card} /> : null}
              </div>
              {it.kind === 'evolucao' && canEdit ? <Btn size="sm" variant="primary" onClick={() => setEvo(it)}>Usar</Btn> : null}
              {isMaster ? <Btn size="sm" variant="danger" onClick={() => setSystem({ inventory: d.inventory.filter((x) => x.id !== it.id) })} aria-label="Remover do inventário">✕</Btn> : null}
            </li>
          ))}
        </ul>
      ) : <Empty>Inventário vazio. Compre na Loja ou ganhe nas Cartas.</Empty>}
      {evo ? <EvolveModal item={evo} d={d} onClose={() => setEvo(null)} onConfirm={evolve} /> : null}
    </div>
  );
}

// ---------- loja ----------
function ShopTab({ ctx }) {
  const { draft, canEdit, id, runSystemRpc } = ctx;
  const d = draft.data;
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [qty, setQty] = useState({});
  const [busy, setBusy] = useState('');
  const [cat, setCat] = useState('');
  const load = useCallback(() => shopOverview(id).then((r) => setItems(r)).catch((e) => { toast(e.message, { tone: 'err' }); setItems([]); }), [id, toast]);
  useEffect(() => { load(); return subscribe(`shop-${id}`, [{ table: 'shop_items' }], () => load()); }, [load, id]);

  const cats = useMemo(() => [...new Set((items || []).map((x) => x.category).filter(Boolean))], [items]);
  const shown = (items || []).filter((x) => !cat || x.category === cat);
  async function buy(it) {
    const n = it.kind === 'habilidade' ? 1 : Math.max(1, Math.floor(Number(qty[it.id])) || 1);
    setBusy(it.id);
    try {
      await runSystemRpc(() => buyItem(id, it.id, n));
      toast(`Comprou ${n}x ${it.name}.`);
      load();
    } catch (e) { toast(e.message, { tone: 'err' }); } finally { setBusy(''); }
  }

  return (
    <div className="stack">
      <div className="card row"><span className="chip coin big">🪙 {d.coins} moedas</span><span className="hint">Os preços e o estoque são definidos pelo mestre.</span></div>
      {cats.length ? (
        <div className="row wrap seg" role="group" aria-label="Categorias da loja">
          {['', ...cats].map((c) => <Btn key={c || 'todas'} size="sm" variant={cat === c ? 'primary' : undefined} onClick={() => setCat(c)}>{c || 'Todas'}</Btn>)}
        </div>
      ) : null}
      {items === null ? <p className="muted pad">Carregando…</p> : shown.length ? (
        <div className="shop-grid">
          {shown.map((it) => {
            const skill = it.kind === 'habilidade';
            const owned = skill && d.lists.skills.some((x) => String(x.name || '').trim().toLowerCase() === String(it.name).trim().toLowerCase());
            const n = skill ? 1 : Math.max(1, Math.floor(Number(qty[it.id])) || 1);
            const left = it.stock == null ? null : Math.max(0, it.stock - Number(it.sold));
            const mineLeft = it.max_per_player == null ? null : Math.max(0, it.max_per_player - Number(it.mine));
            const cap = Math.min(left ?? Infinity, mineLeft ?? Infinity);
            const why = !canEdit ? 'Somente leitura' : owned ? 'Já adquirida' : cap === 0 ? (left === 0 ? 'Esgotado' : 'Limite atingido') : d.coins < it.price * n ? 'Moedas insuficientes' : n > cap ? 'Acima do limite' : '';
            return (
              <article key={it.id} className="card shop-item">
                {it.image ? <img src={it.image} alt="" loading="lazy" /> : <div className="shop-ph">{shopKind(it.kind).icon}</div>}
                <h3>{it.name}</h3>
                {it.description ? <p className="muted">{it.description}</p> : null}
                <div className="chips">
                  <span className="chip">{shopKind(it.kind).icon} {shopKind(it.kind).label}{it.kind === 'habilidade' ? ` · Rank ${it.skill_rank || 'F'}` : ''}</span>
                  <span className="chip coin">🪙 {it.price}</span>
                  {left !== null ? <span className="chip">Restam {left}</span> : null}
                  {it.max_per_player != null ? <span className="chip">Você: {it.mine}/{it.max_per_player}</span> : null}
                </div>
                <div className="row">
                  {skill ? null : <input className="input num" type="number" min="1" value={qty[it.id] ?? 1} onChange={(e) => setQty({ ...qty, [it.id]: e.target.value })} aria-label={`Quantidade de ${it.name}`} />}
                  <Btn variant="primary" className="grow" disabled={Boolean(why) || busy === it.id} onClick={() => buy(it)}>{why || `Comprar · ${it.price * n} 🪙`}</Btn>
                </div>
              </article>
            );
          })}
        </div>
      ) : <Empty>A loja está vazia. O mestre ainda não adicionou itens.</Empty>}
    </div>
  );
}

// ---------- cartas de aposta ----------
export function TarotFace({ card, onClick, disabled, label }) {
  return (
    <button type="button" className={`tarot${isEvolutionCard(card.number) ? ' evo' : ''}`} onClick={onClick} disabled={disabled} aria-label={label || card.name}>
      <div className="tarot-art" style={card.image ? { backgroundImage: `url(${card.image})` } : undefined}>
        {!card.image ? <span className="tarot-num">{roman(card.number)}</span> : null}
      </div>
      <div className="tarot-info">
        <small>{roman(card.number)}{isEvolutionCard(card.number) ? ' · Evolução' : ''}</small>
        <strong>{card.name}</strong>
        <span className="chip coin">🪙 {card.price}</span>
      </div>
    </button>
  );
}

function Notices({ notes, guaranteed }) {
  const g = (Array.isArray(guaranteed) ? guaranteed : [guaranteed]).filter(Boolean).map(guaranteedText);
  if (!notes.length && !g.length) return null;
  return (
    <ul className="notices">
      {g.map((t) => <li key={t} className="good">✨ {t}</li>)}
      {notes.map((t) => <li key={t}>ℹ️ {t}</li>)}
    </ul>
  );
}

function useReduced() {
  return typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function DrawResult({ res, onClose }) {
  const rar = rarityInfo(res.reward.rarity);
  const reduced = useReduced();
  const [up, setUp] = useState(reduced);
  useEffect(() => { if (up) return undefined; const t = setTimeout(() => setUp(true), 750); return () => clearTimeout(t); }, [up]);
  return (
    <Modal title={`${roman(res.card.number)} · ${res.card.name}`} onClose={onClose}>
      {!up ? (
        <div className="reveal-back" role="status" aria-label="Revelando…"><span>🎴</span><small>Revelando…</small></div>
      ) : (
      <div className={`reveal rar-${rar.id} pop`}>
        {cardArt(res.card.number) ? <img className="reveal-art" src={`${import.meta.env.BASE_URL || '/'}${cardArt(res.card.number)}`} alt="" /> : null}
        <small className="rar-label">{res.reward.kind === 'nada' ? 'Azar' : rar.label}</small>
        <h2>{res.reward.name}</h2>
        {res.reward.description ? <p>{res.reward.description}</p> : null}
        {res.reward.kind === 'moedas' ? <p className="chip coin big">+{res.reward.payload?.coins || 0} 🪙</p> : null}
        {res.reward.kind === 'combo' ? (
          <ul className="plain-list reveal-parts">
            {(res.reward.payload?.parts || []).map((x, i) => (
              <li key={i}><strong>{x.name || res.reward.name}</strong> <small className="muted">{PART_KINDS.find((k) => k.id === x.kind)?.label || x.kind}{x.kind === 'moedas' ? ` · +${x.payload?.coins || 0} 🪙` : x.kind === 'evolucao' ? ` · Rank ${x.payload?.from || 'F'} → ${x.payload?.to || 'E'}` : x.kind === 'buff' ? ` · ${modLabel({ mods: x.payload?.mods })}` : ''}</small></li>
            ))}
          </ul>
        ) : null}
        {res.reward.kind === 'evolucao' ? <p className="chip fx fx-buff big">Rank {res.reward.payload?.from || 'F'} → {res.reward.payload?.to || 'E'}</p> : null}
        <Notices notes={allNotes([res.reward])} guaranteed={res.reward.guaranteed} />
      </div>
      )}
      <div className="row end">{!up ? <Btn onClick={() => setUp(true)}>Pular</Btn> : <Btn variant="primary" onClick={onClose}>Ok</Btn>}</div>
    </Modal>
  );
}

function PityLine({ pity }) {
  if (!pity || (!pity.limit && !pity.limit_mitico)) return null;
  const line = (nome, pulls, limit) => {
    if (!limit) return null;
    const left = Math.max(0, limit - pulls);
    return <p key={nome} className="hint pity-line">🎯 Garantia de {nome}: <strong>{pulls}/{limit}</strong> giros sem {nome}{left <= 1 ? ' — o próximo giro é garantido!' : ` — faltam ${left}`}.</p>;
  };
  return <>{line('Lendário', pity.pulls, pity.limit)}{line('Mítico', pity.pulls_mitico || 0, pity.limit_mitico)}</>;
}

function SpinModal({ card, coins, charId, onClose, onPlay }) {
  const max = maxSpins(coins, card.price);
  const [n, setN] = useState(1);
  const [info, setInfo] = useState(null);
  useEffect(() => { let off = false; cardOdds(card.id, charId).then((o) => { if (!off) setInfo(o); }).catch(() => { if (!off) setInfo({ odds: [], pity: null }); }); return () => { off = true; }; }, [card.id, charId]);
  const odds = info ? info.odds : null;
  const qty = clampSpins(n, max);
  const ten = max >= MAX_SPINS;
  const hasEpic = (odds || []).some((o) => ['epico', 'lendario', 'mitico'].includes(o.rarity));
  return (
    <Modal title="Apostar nesta carta?" onClose={onClose}>
      <p><strong>{roman(card.number)} · {card.name}</strong> custa <strong>{card.price} 🪙</strong> por giro. O resultado é sorteado e não dá para devolver.</p>
      {card.description ? <p className="muted">{card.description}</p> : null}
      <details className="odds-box">
        <summary>Chances desta carta (por raridade)</summary>
        {odds === null ? <p className="muted">Carregando…</p> : odds.length ? (
          <>
            <ul className="odds-list">
              {oddsRows(odds).map((o) => (
                <li key={o.rarity} className={`rar-${o.rarity}`}>
                  <span className="odds-name">{o.rarity === 'nada' ? 'Azar (nada)' : rarityInfo(o.rarity).label}</span>
                  <span className="odds-bar">{o.chance == null ? null : <i style={{ width: `${Math.min(100, o.chance)}%` }} />}</span>
                  <b>{o.chance == null ? '???' : fmtChance(o.chance)}</b>
                </li>
              ))}
            </ul>
            <p className="hint">Cada giro é independente. Quais recompensas existem em cada raridade — e quantas — é segredo. A chance das raridades ??? é desconhecida.</p>
          </>
        ) : <p className="muted">Sem informação de chances.</p>}
      </details>
      <PityLine pity={info?.pity} />
      <div className="stack-s spin-box">
        <div className="row wrap"><label htmlFor="spin-range" className="grow"><strong>Quantas cartas puxar:</strong> <span className="chip big">{qty}x</span></label><span className="chip coin">Total: {qty * card.price} 🪙</span></div>
        <input id="spin-range" className="spin-range" type="range" min="1" max={MAX_SPINS} step="1" value={qty} onChange={(e) => setN(clampSpins(e.target.value, max))} aria-valuetext={`${qty} cartas`} />
        <div className="spin-scale" aria-hidden="true">{Array.from({ length: MAX_SPINS }, (_, i) => <span key={i} className={i + 1 > max ? 'off' : ''}>{i + 1}</span>)}</div>
        <p className="hint">Máximo de {MAX_SPINS} por vez{max < MAX_SPINS ? ` — com suas moedas dá para ${max}` : ''}.{hasEpic ? ' Girar 10x garante pelo menos 1 Épico (ou melhor).' : ''}</p>
      </div>
      <div className="row end wrap">
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn onClick={() => onPlay(1)}>Girar 1x ({card.price} 🪙)</Btn>
        <Btn disabled={!ten} onClick={() => onPlay(MAX_SPINS)}>Girar 10x ({card.price * MAX_SPINS} 🪙)</Btn>
        <Btn variant="primary" disabled={max < 1} onClick={() => onPlay(qty)}>Apostar {qty}x</Btn>
      </div>
    </Modal>
  );
}

/** Vários giros: as cartas viram uma a uma, da menos rara para a mais rara (a melhor por último). */
function MultiResult({ res, onClose }) {
  const sorted = useMemo(() => revealOrder(res.rewards || []), [res]);
  const reduced = useReduced();
  const [n, setN] = useState(reduced ? sorted.length : 0);
  useEffect(() => {
    if (n >= sorted.length) return undefined;
    const nxt = sorted[n];
    const big = rewardScore(nxt) >= rarityRank('epico');
    const t = setTimeout(() => setN(n + 1), n === 0 ? 600 : big ? 1250 : 520);
    return () => clearTimeout(t);
  }, [n, sorted]);
  const done = n >= sorted.length;
  const best = sorted[sorted.length - 1];
  const bestRar = rarityInfo(best?.rarity);
  return (
    <Modal title={`${roman(res.card.number)} · ${res.card.name} — ${sorted.length} giros`} onClose={onClose} wide>
      {cardArt(res.card.number) ? <img className="reveal-art" src={`${import.meta.env.BASE_URL || '/'}${cardArt(res.card.number)}`} alt="" /> : null}
      <ul className="tiles">
        {sorted.map((r, i) => {
          const up = i < n;
          const big = up && rewardScore(r) >= rarityRank('epico');
          return (
            <li key={i} className={`tile ${up ? `up rar-${r.kind === 'nada' ? 'nada' : r.rarity}` : 'down'}${big ? ' big' : ''}`}>
              {up ? <><small>{r.kind === 'nada' ? 'Azar' : rarityInfo(r.rarity).label}</small><strong>{r.name}</strong>{r.kind === 'combo' ? <em>{(r.payload?.parts || []).length} juntas</em> : r.kind === 'moedas' ? <em>+{r.payload?.coins || 0} 🪙</em> : null}</> : <span aria-hidden="true">🎴</span>}
            </li>
          );
        })}
      </ul>
      {!done ? <div className="row end"><Btn onClick={() => setN(sorted.length)}>Pular</Btn></div> : (
        <>
          {best && best.kind !== 'nada' ? <p className={`reveal rar-${bestRar.id} best-prize pop`}><small className="rar-label">Melhor prêmio · {bestRar.label}</small><br /><strong>{best.name}</strong></p> : null}
          <Notices notes={allNotes(sorted)} guaranteed={[...new Set(sorted.map((r) => r.guaranteed).filter(Boolean))]} />
          <PityLine pity={res.pity} />
          <div className="row end"><Btn variant="primary" onClick={onClose}>Ok</Btn></div>
        </>
      )}
    </Modal>
  );
}

/** Grimório: cada carta com as raridades que o jogador já tirou nela */
function Grimoire({ id, refreshKey }) {
  const [rows, setRows] = useState(null);
  useEffect(() => { cardGrimoire(id).then(setRows).catch(() => setRows([])); }, [id, refreshKey]);
  if (rows === null) return <p className="muted pad">Carregando…</p>;
  if (!rows.length) return <Empty>Nenhuma carta disponível ainda.</Empty>;
  return (
    <ul className="grimoire">
      {rows.map((c) => (
        <li key={c.card_id} className="card grim-card">
          {cardArt(c.number) ? <img className="grim-art" src={`${import.meta.env.BASE_URL || '/'}${cardArt(c.number)}`} alt="" /> : <span className="grim-art ph">{roman(c.number)}</span>}
          <div className="grim-body">
            <strong>{roman(c.number)} · {c.name}</strong>
            <small className="muted">{c.draws} giro{c.draws === 1 ? '' : 's'}</small>
            <div className="grim-rar">
              {RARITIES.map((r) => {
                const n = c.rarities?.[r.id] || 0;
                return <span key={r.id} className={`chip grim-chip ${n ? `rar-${r.id} got` : 'miss'}`} title={n ? `${r.label}: ${n}x` : `${r.label}: ainda não saiu`}>{n ? `${r.label} ×${n}` : (HIDDEN_ODDS.includes(r.id) ? '???' : r.label)}</span>;
              })}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function CardsTab({ ctx }) {
  const { draft, canEdit, id, runSystemRpc } = ctx;
  const d = draft.data;
  const toast = useToast();
  const [cards, setCards] = useState(null);
  const [draws, setDraws] = useState([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [view, setView] = useState('cartas');
  const [spins, setSpins] = useState(0);
  const load = useCallback(() => {
    listCards().then((c) => setCards(c.filter((x) => x.active))).catch((e) => { toast(e.message, { tone: 'err' }); setCards([]); });
    listDraws({ characterId: id, limit: 20 }).then(setDraws).catch(() => {});
  }, [id, toast]);
  useEffect(() => { load(); return subscribe(`cards-${id}`, [{ table: 'tarot_cards' }, { table: 'tarot_card_access' }], () => load()); }, [load, id]);

  async function play(card, count = 1) {
    setConfirm(null);
    setBusy(true);
    try {
      const out = await runSystemRpc(() => (count > 1 ? drawCards(id, card.id, count) : drawCard(id, card.id)));
      setResult(count > 1 ? { ...out, multi: true } : out);
      setSpins((x) => x + 1);
      load();
    } catch (e) { toast(e.message, { tone: 'err' }); } finally { setBusy(false); }
  }

  return (
    <div className="stack">
      <div className="card row wrap"><span className="chip coin big">🪙 {d.coins} moedas</span><span className="hint">Escolha uma carta: cada uma esconde recompensas de raridades diferentes — e pode vir nada.</span></div>
      <div className="row seg" role="tablist" aria-label="Cartas">
        <Btn size="sm" variant={view === 'cartas' ? 'primary' : undefined} onClick={() => setView('cartas')}>Cartas</Btn>
        <Btn size="sm" variant={view === 'grimorio' ? 'primary' : undefined} onClick={() => setView('grimorio')}>Grimório</Btn>
      </div>
      {view === 'grimorio' ? <Grimoire id={id} refreshKey={spins} /> : cards === null ? <p className="muted pad">Carregando…</p> : cards.length ? (
        <div className="tarot-grid">
          {cards.map((c) => <TarotFace key={c.id} card={c} disabled={!canEdit || busy || d.coins < c.price} onClick={() => setConfirm(c)} label={`Apostar na carta ${c.name}`} />)}
        </div>
      ) : <Empty>Nenhuma carta disponível ainda.</Empty>}
      {view === 'cartas' && draws.length ? (
        <div className="card stack-s">
          <h3>Suas últimas apostas</h3>
          <ul className="history">
            {draws.map((x) => (
              <li key={x.id} className={x.kind === 'nada' ? 'fail' : HIGH_RARITIES.includes(x.rarity) ? 'crit' : ''}>
                <span className="when">{fmtDate(x.created_at)}</span><b>{x.card_name}</b><span>{x.reward_name}</span><em>{x.kind === 'nada' ? 'azar' : rarityInfo(x.rarity).label}</em>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {confirm ? <SpinModal card={confirm} coins={d.coins} charId={id} onClose={() => setConfirm(null)} onPlay={(n) => play(confirm, n)} /> : null}
      {result ? (result.multi ? <MultiResult res={result} onClose={() => setResult(null)} /> : <DrawResult res={result} onClose={() => setResult(null)} />) : null}
    </div>
  );
}

// ---------- aba Sistema ----------
export default function SistemaSection({ ctx }) {
  const [tab, setTab] = useState('status');
  const count = ctx.draft.data.inventory.length;
  return (
    <div className="stack">
      <div className="tabs" role="tablist">
        {TABS.map(([k, l]) => (
          <button type="button" role="tab" aria-selected={tab === k} key={k} className={`tab${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}>
            {l}{k === 'inventario' && count ? ` (${count})` : ''}
          </button>
        ))}
      </div>
      {tab === 'status' ? <StatusTab ctx={ctx} /> : null}
      {tab === 'inventario' ? <InventoryTab ctx={ctx} /> : null}
      {tab === 'loja' ? <ShopTab ctx={ctx} /> : null}
      {tab === 'cartas' ? <CardsTab ctx={ctx} /> : null}
    </div>
  );
}
