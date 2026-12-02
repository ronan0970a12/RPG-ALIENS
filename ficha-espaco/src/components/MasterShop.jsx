import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deleteCard, deleteReward, deleteShopItem, listCards, listDraws, listRewards, listShopItems, saveCard, saveReward, saveShopItem, setSystem, subscribe } from '../lib/api.js';
import { uploadPhoto } from '../lib/image.js';
import { RANKS, catInfo, normalizeSheet } from '../lib/sheet.js';
import ModsEditor from './ModsEditor.jsx';
import { PAYLOAD_FIELDS, REWARD_KINDS, RARITIES, chances, defaultWeight, isEvolutionCard, kindLabel, rarityInfo, roman } from '../lib/tarot.js';
import { Btn, Empty, Field, Modal, fmtDate } from './ui.jsx';
import { useToast } from './Toast.jsx';

function ImagePick({ value, onChange, userId, label = 'Imagem' }) {
  const toast = useToast();
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  async function pick(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setBusy(true);
    try { onChange(await uploadPhoto(f, userId)); } catch (er) { toast(er.message, { tone: 'err' }); } finally { setBusy(false); }
  }
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="row">
        {value ? <img className="thumb" src={value} alt="" /> : <span className="thumb ph">—</span>}
        <input ref={ref} type="file" accept="image/*" hidden onChange={pick} />
        <Btn size="sm" onClick={() => ref.current?.click()} disabled={busy}>{busy ? 'Enviando…' : value ? 'Trocar' : 'Enviar'}</Btn>
        {value ? <Btn size="sm" onClick={() => onChange('')}>Remover</Btn> : null}
      </div>
    </div>
  );
}

// ---------- moedas dos players ----------
function CoinsAdmin({ data }) {
  const toast = useToast();
  const { all } = data;
  const [amt, setAmt] = useState({});
  const players = useMemo(() => (all || []).filter((c) => !c.is_npc), [all]);
  async function change(c, mode) {
    const d = normalizeSheet(c.data, c.category);
    const n = Math.max(0, Math.floor(Number(amt[c.id])) || 0);
    const coins = mode === 'add' ? d.coins + n : mode === 'sub' ? Math.max(0, d.coins - n) : n;
    try { await setSystem(c.id, { coins }); } catch (e) { toast(e.message, { tone: 'err' }); }
  }
  return (
    <div className="card stack-s">
      <h3>Moedas dos players</h3>
      <p className="hint">Digite um valor e use + / − (ou “=” para definir o saldo). Aparece na hora na ficha e no cartão do player.</p>
      {players.length ? (
        <ul className="plain-list">
          {players.map((c) => {
            const d = normalizeSheet(c.data, c.category);
            return (
              <li key={c.id} className="row wrap">
                <span className="grow"><strong>{c.name || 'Sem nome'}</strong> <small className="muted">{catInfo(c.category).label}</small></span>
                <span className="chip coin">🪙 {d.coins}</span>
                <input className="input num" type="number" min="0" placeholder="0" value={amt[c.id] ?? ''} onChange={(e) => setAmt({ ...amt, [c.id]: e.target.value })} aria-label={`Valor para ${c.name}`} />
                <Btn size="sm" onClick={() => change(c, 'sub')} aria-label="Tirar moedas">−</Btn>
                <Btn size="sm" variant="primary" onClick={() => change(c, 'add')} aria-label="Dar moedas">+</Btn>
                <Btn size="sm" onClick={() => change(c, 'set')} aria-label="Definir saldo">=</Btn>
              </li>
            );
          })}
        </ul>
      ) : <Empty>Nenhum player ainda.</Empty>}
    </div>
  );
}

// ---------- itens da loja ----------
function ItemModal({ item, userId, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ name: '', description: '', image: '', price: 10, stock: '', max_per_player: '', active: true, ...item });
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (!f.name.trim()) { toast('Dê um nome ao item.', { tone: 'err' }); return; }
    setBusy(true);
    try { await saveShopItem({ ...f, name: f.name.trim() }); onSaved(); } catch (er) { toast(er.message, { tone: 'err' }); } finally { setBusy(false); }
  }
  return (
    <Modal title={item?.id ? 'Editar item' : 'Novo item da loja'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <Field label="Nome"><input className="input" autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Descrição"><textarea className="input" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <ImagePick value={f.image} userId={userId} onChange={(image) => setF({ ...f, image })} />
        <div className="grid-form">
          <Field label="Preço (moedas)"><input className="input" type="number" min="0" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
          <Field label="Quantidade máxima no total" hint="Vazio = ilimitado"><input className="input" type="number" min="0" value={f.stock ?? ''} onChange={(e) => setF({ ...f, stock: e.target.value })} /></Field>
          <Field label="Máximo por personagem" hint="Vazio = ilimitado"><input className="input" type="number" min="1" value={f.max_per_player ?? ''} onChange={(e) => setF({ ...f, max_per_player: e.target.value })} /></Field>
        </div>
        <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /><span>Disponível na loja</span></label>
        <div className="row end"><Btn onClick={onClose}>Cancelar</Btn><Btn variant="primary" type="submit" disabled={busy}>Salvar</Btn></div>
      </form>
    </Modal>
  );
}

function ShopAdmin({ userId }) {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [edit, setEdit] = useState(null);
  const load = useCallback(() => listShopItems().then(setItems).catch((e) => { toast(e.message, { tone: 'err' }); setItems([]); }), [toast]);
  useEffect(() => { load(); }, [load]);
  async function remove(it) {
    if (!window.confirm(`Apagar “${it.name}” da loja?`)) return;
    try { await deleteShopItem(it.id); load(); } catch (e) { toast(e.message, { tone: 'err' }); }
  }
  return (
    <div className="card stack-s">
      <div className="row wrap"><h3 className="grow">Itens da loja</h3><Btn variant="primary" onClick={() => setEdit({})}>+ Novo item</Btn></div>
      {items === null ? <p className="muted">Carregando…</p> : items.length ? (
        <ul className="plain-list">
          {items.map((it) => (
            <li key={it.id} className="row wrap">
              {it.image ? <img className="thumb" src={it.image} alt="" /> : <span className="thumb ph">🛒</span>}
              <span className="grow"><strong>{it.name}</strong>{!it.active ? <span className="chip"> oculto</span> : null}<br />
                <small className="muted">🪙 {it.price} · total {it.stock ?? '∞'} · por personagem {it.max_per_player ?? '∞'}</small></span>
              <Btn size="sm" onClick={() => setEdit(it)}>Editar</Btn>
              <Btn size="sm" variant="danger" onClick={() => remove(it)}>Apagar</Btn>
            </li>
          ))}
        </ul>
      ) : <Empty>Nenhum item ainda.</Empty>}
      {edit ? <ItemModal item={edit} userId={userId} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} /> : null}
    </div>
  );
}

export function LojaTab({ user, data }) {
  return (
    <div className="stack">
      <CoinsAdmin data={data} />
      <ShopAdmin userId={user.id} />
    </div>
  );
}

// ---------- cartas ----------
function RewardForm({ card, reward, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ kind: 'item', name: '', description: '', rarity: 'comum', weight: 60, payload: {}, card_id: card.id, ...reward });
  const fields = PAYLOAD_FIELDS[f.kind] || [];
  const setPay = (k, v) => setF({ ...f, payload: { ...f.payload, [k]: v } });
  async function submit(e) {
    e.preventDefault();
    if (!f.name.trim()) { toast('Dê um nome à recompensa.', { tone: 'err' }); return; }
    const payload = { ...f.payload };
    ['coins', 'qty'].forEach((k) => { if (payload[k] !== undefined) payload[k] = Math.max(0, Math.floor(Number(payload[k])) || 0); });
    if (f.kind === 'buff') {
      payload.mods = (payload.mods || []).map((m) => ({ target: m.target, kind: m.kind === 'flat' ? 'flat' : 'pct', value: Number(m.value) || 0 })).filter((m) => m.value !== 0);
      ['attr', 'modKind', 'modValue'].forEach((k) => delete payload[k]);
    }
    try { await saveReward({ ...f, name: f.name.trim(), payload }); onSaved(); } catch (er) { toast(er.message, { tone: 'err' }); }
  }
  return (
    <Modal title={reward?.id ? 'Editar recompensa' : 'Nova recompensa'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="grid-form">
          <Field label="Tipo">
            <select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value, payload: {} })}>
              {REWARD_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
          </Field>
          <Field label="Raridade" hint="Mais rara = peso menor sugerido">
            <select className="input" value={f.rarity} onChange={(e) => setF({ ...f, rarity: e.target.value, weight: defaultWeight(e.target.value) })}>
              {RARITIES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </Field>
          <Field label="Peso do sorteio" hint="Quanto maior, mais fácil de sair"><input className="input" type="number" min="0.01" step="any" value={f.weight} onChange={(e) => setF({ ...f, weight: e.target.value })} /></Field>
        </div>
        <Field label="Nome"><input className="input" autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Descrição"><textarea className="input" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        {fields.length ? (
          <div className="grid-form">
            {fields.map((p) => (
              <Field key={p.key} label={p.label}>
                {p.type === 'rank' ? (
                  <select className="input" value={f.payload[p.key] || (p.key === 'to' ? 'E' : 'F')} onChange={(e) => setPay(p.key, e.target.value)}>{RANKS.map((r) => <option key={r} value={r}>Rank {r}</option>)}</select>
                ) : p.type === 'select' ? (
                  <select className="input" value={f.payload[p.key] || p.options[0][0]} onChange={(e) => setPay(p.key, e.target.value)}>{p.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                ) : <input className="input" type={p.type} value={f.payload[p.key] ?? ''} onChange={(e) => setPay(p.key, e.target.value)} />}
              </Field>
            ))}
          </div>
        ) : null}
        {f.kind === 'buff' ? (
          <Field label="Status afetados (opcional)" hint="Ex.: +10% Físico e −5 pts Mana. Use − para diminuir.">
            <ModsEditor value={f.payload.mods || []} onChange={(mods) => setPay('mods', mods)} />
          </Field>
        ) : null}
        <div className="row end"><Btn onClick={onClose}>Cancelar</Btn><Btn variant="primary" type="submit">Salvar</Btn></div>
      </form>
    </Modal>
  );
}

function RewardsModal({ card, onClose }) {
  const toast = useToast();
  const [rewards, setRewards] = useState(null);
  const [edit, setEdit] = useState(null);
  const load = useCallback(() => listRewards(card.id).then(setRewards).catch((e) => { toast(e.message, { tone: 'err' }); setRewards([]); }), [card.id, toast]);
  useEffect(() => { load(); }, [load]);
  const pcts = useMemo(() => new Map(chances(rewards || []).map((c) => [c.id, c.pct])), [rewards]);
  async function remove(r) {
    try { await deleteReward(r.id); load(); } catch (e) { toast(e.message, { tone: 'err' }); }
  }
  return (
    <Modal title={`Recompensas · ${roman(card.number)} ${card.name}`} onClose={onClose} wide>
      <div className="row wrap">
        <p className="hint grow">Cada aposta sorteia uma recompensa pelo peso. {isEvolutionCard(card.number) ? 'Esta carta (4ª em diante) é de evolução: cadastre “Evolução de habilidade” (ex.: F → E).' : ''}</p>
        <Btn variant="primary" onClick={() => setEdit({})}>+ Recompensa</Btn>
      </div>
      {rewards === null ? <p className="muted">Carregando…</p> : rewards.length ? (
        <ul className="plain-list">
          {rewards.map((r) => (
            <li key={r.id} className="row wrap reward">
              <span className={`chip rar-chip rar-${r.rarity}`}>{r.kind === 'nada' ? 'Azar' : rarityInfo(r.rarity).label}</span>
              <span className="grow"><strong>{r.name}</strong> <small className="muted">{kindLabel(r.kind)}{r.kind === 'evolucao' ? ` · ${r.payload?.from || 'F'}→${r.payload?.to || 'E'}` : r.kind === 'moedas' ? ` · +${r.payload?.coins || 0}` : ''}</small></span>
              <span className="chip">{(pcts.get(r.id) || 0).toFixed(1)}%</span>
              <Btn size="sm" onClick={() => setEdit(r)}>Editar</Btn>
              <Btn size="sm" variant="danger" onClick={() => remove(r)} aria-label="Apagar recompensa">✕</Btn>
            </li>
          ))}
        </ul>
      ) : <Empty>Sem recompensas — a carta não pode ser apostada ainda.</Empty>}
      {edit ? <RewardForm card={card} reward={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} /> : null}
    </Modal>
  );
}

function CardModal({ card, userId, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ number: 1, name: '', description: '', image: '', price: 50, active: true, ...card });
  async function submit(e) {
    e.preventDefault();
    if (!f.name.trim()) { toast('Dê um nome à carta.', { tone: 'err' }); return; }
    try { await saveCard({ ...f, name: f.name.trim() }); onSaved(); } catch (er) { toast(er.message, { tone: 'err' }); }
  }
  return (
    <Modal title={card?.id ? 'Editar carta' : 'Nova carta'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="grid-form">
          <Field label="Número da carta" hint="A partir da 4ª (The Earth) são cartas de evolução"><input className="input" type="number" min="0" value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} /></Field>
          <Field label="Nome"><input className="input" autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="The Earth" /></Field>
          <Field label="Preço da aposta (moedas)"><input className="input" type="number" min="0" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
        </div>
        <Field label="Descrição (o player vê)"><textarea className="input" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <ImagePick value={f.image} userId={userId} label="Arte da carta" onChange={(image) => setF({ ...f, image })} />
        <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /><span>Disponível para apostar</span></label>
        <div className="row end"><Btn onClick={onClose}>Cancelar</Btn><Btn variant="primary" type="submit">Salvar</Btn></div>
      </form>
    </Modal>
  );
}

export function CartasTab({ user }) {
  const toast = useToast();
  const [cards, setCards] = useState(null);
  const [draws, setDraws] = useState([]);
  const [edit, setEdit] = useState(null);
  const [rewards, setRewards] = useState(null);
  const load = useCallback(() => {
    listCards().then(setCards).catch((e) => { toast(e.message, { tone: 'err' }); setCards([]); });
    listDraws({ limit: 40 }).then(setDraws).catch(() => {});
  }, [toast]);
  useEffect(() => { load(); return subscribe('draws-feed', [{ table: 'tarot_draws', event: 'INSERT' }], () => load()); }, [load]);
  async function remove(c) {
    if (!window.confirm(`Apagar a carta “${c.name}” e suas recompensas?`)) return;
    try { await deleteCard(c.id); load(); } catch (e) { toast(e.message, { tone: 'err' }); }
  }
  return (
    <div className="stack">
      <div className="card row wrap"><h3 className="grow">Cartas de aposta</h3><Btn variant="primary" onClick={() => setEdit({})}>+ Nova carta</Btn></div>
      {cards === null ? <p className="muted pad">Carregando…</p> : cards.length ? (
        <ul className="list">
          {cards.map((c) => (
            <li key={c.id} className="card row wrap">
              {c.image ? <img className="thumb tall" src={c.image} alt="" /> : <span className="thumb tall ph">{roman(c.number)}</span>}
              <div className="grow">
                <strong>{roman(c.number)} · {c.name}</strong>{isEvolutionCard(c.number) ? <span className="chip fx fx-buff">Evolução</span> : null}{!c.active ? <span className="chip">oculta</span> : null}
                <p className="muted">🪙 {c.price}{c.description ? ` · ${c.description}` : ''}</p>
              </div>
              <Btn size="sm" variant="primary" onClick={() => setRewards(c)}>Recompensas</Btn>
              <Btn size="sm" onClick={() => setEdit(c)}>Editar</Btn>
              <Btn size="sm" variant="danger" onClick={() => remove(c)}>Apagar</Btn>
            </li>
          ))}
        </ul>
      ) : <Empty>Nenhuma carta ainda. Cadastre a primeira (ex.: 4 · The Earth).</Empty>}
      {draws.length ? (
        <div className="card stack-s">
          <h3>Últimas apostas</h3>
          <ul className="history">
            {draws.map((x) => (
              <li key={x.id} className={x.kind === 'nada' ? 'fail' : x.rarity === 'lendario' || x.rarity === 'epico' ? 'crit' : ''}>
                <span className="when">{fmtDate(x.created_at)}</span><b>{x.character_name}</b><span>{x.card_name} → {x.reward_name}</span><em>{x.kind === 'nada' ? 'azar' : rarityInfo(x.rarity).label}</em>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {edit ? <CardModal card={edit} userId={user.id} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} /> : null}
      {rewards ? <RewardsModal card={rewards} onClose={() => setRewards(null)} /> : null}
    </div>
  );
}
