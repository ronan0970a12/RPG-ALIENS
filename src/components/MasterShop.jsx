import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { copyRewards, deleteCard, deleteReward, listCardAccess, listPlayerSheets, setCardAccess, deleteShopItem, listCards, listDraws, listRewards, listShopItems, saveCard, saveReward, saveShopItem, setSystem, subscribe } from '../lib/api.js';
import { uploadPhoto } from '../lib/image.js';
import { RANKS, catInfo, normalizeSheet } from '../lib/sheet.js';
import { PartsEditor, PayloadFields } from './PayloadFields.jsx';
import { SHOP_KINDS, shopKind, HIGH_RARITIES, cleanPayload, rewardSummary, REWARD_KINDS, RARITIES, chances, defaultWeight, isEvolutionCard, kindLabel, rarityInfo, roman } from '../lib/tarot.js';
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
function ItemModal({ item, userId, cats, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ name: '', description: '', image: '', price: 10, stock: '', max_per_player: '', active: true, kind: 'item', category: '', skill_rank: 'F', ...item });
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
        <div className="grid-form">
          <Field label="Tipo">
            <select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
              {SHOP_KINDS.map((k) => <option key={k.id} value={k.id}>{k.icon} {k.label}</option>)}
            </select>
          </Field>
          <Field label="Categoria" hint="Opcional. Agrupa na loja (ex.: Armas, Poções)"><input className="input" list="shop-cats" value={f.category} maxLength={40} onChange={(e) => setF({ ...f, category: e.target.value })} /></Field>
          {f.kind === 'habilidade' ? (
            <Field label="Rank da habilidade"><select className="input" value={f.skill_rank} onChange={(e) => setF({ ...f, skill_rank: e.target.value })}>{RANKS.map((r) => <option key={r}>{r}</option>)}</select></Field>
          ) : null}
        </div>
        <datalist id="shop-cats">{(cats || []).map((c) => <option key={c} value={c} />)}</datalist>
        {f.kind === 'habilidade' ? <p className="hint">Habilidade vai direto para as skills da ficha, uma por jogador (quem já tem não pode comprar de novo).</p> : null}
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
                <small className="muted">{shopKind(it.kind).icon} {shopKind(it.kind).label}{it.category ? ` · ${it.category}` : ''} · 🪙 {it.price} · total {it.stock ?? '∞'} · por personagem {it.max_per_player ?? '∞'}</small></span>
              <Btn size="sm" onClick={() => setEdit(it)}>Editar</Btn>
              <Btn size="sm" variant="danger" onClick={() => remove(it)}>Apagar</Btn>
            </li>
          ))}
        </ul>
      ) : <Empty>Nenhum item ainda.</Empty>}
      {edit ? <ItemModal item={edit} userId={userId} cats={[...new Set((items || []).map((x) => x.category).filter(Boolean))]} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} /> : null}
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
  const setPay = (k, v) => setF({ ...f, payload: { ...f.payload, [k]: v } });
  async function submit(e) {
    e.preventDefault();
    if (!f.name.trim()) { toast('Dê um nome à recompensa.', { tone: 'err' }); return; }
    const payload = cleanPayload(f.kind, f.payload);
    if (f.kind === 'combo' && !payload.parts.length) { toast('Adicione ao menos uma parte à combinação.', { tone: 'err' }); return; }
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
        {f.kind === 'combo' ? (
          <Field label="Recompensas desta carta" hint="Tudo isso vem junto quando esta recompensa for sorteada.">
            <PartsEditor value={f.payload.parts || []} onChange={(parts) => setPay('parts', parts)} />
          </Field>
        ) : <PayloadFields kind={f.kind} payload={f.payload} onChange={(payload) => setF({ ...f, payload })} />}
        <div className="row end"><Btn onClick={onClose}>Cancelar</Btn><Btn variant="primary" type="submit">Salvar</Btn></div>
      </form>
    </Modal>
  );
}

function RewardsModal({ card, onClose }) {
  const toast = useToast();
  const [rewards, setRewards] = useState(null);
  const [edit, setEdit] = useState(null);
  const [copy, setCopy] = useState(undefined); // undefined = fechado; null = importar; objeto = copiar essa recompensa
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
        <Btn onClick={() => setCopy(null)}>Importar de outra carta</Btn>
        <Btn variant="primary" onClick={() => setEdit({})}>+ Recompensa</Btn>
      </div>
      {rewards === null ? <p className="muted">Carregando…</p> : rewards.length ? (
        <ul className="plain-list">
          {rewards.map((r) => (
            <li key={r.id} className="row wrap reward">
              <span className={`chip rar-chip rar-${r.rarity}`}>{r.kind === 'nada' ? 'Azar' : rarityInfo(r.rarity).label}</span>
              <span className="grow"><strong>{r.name}</strong> <small className="muted">{rewardSummary(r)}{r.kind === 'evolucao' ? ` · ${r.payload?.from || 'F'}→${r.payload?.to || 'E'}` : r.kind === 'moedas' ? ` · +${r.payload?.coins || 0}` : ''}</small></span>
              <span className="chip">{(pcts.get(r.id) || 0).toFixed(1)}%</span>
              <Btn size="sm" onClick={() => setCopy(r)}>Copiar p/…</Btn>
              <Btn size="sm" onClick={() => setEdit(r)}>Editar</Btn>
              <Btn size="sm" variant="danger" onClick={() => remove(r)} aria-label="Apagar recompensa">✕</Btn>
            </li>
          ))}
        </ul>
      ) : <Empty>Sem recompensas — a carta não pode ser apostada ainda.</Empty>}
      {edit ? <RewardForm card={card} reward={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} /> : null}
      {copy !== undefined ? <CopyModal card={card} reward={copy} onClose={() => setCopy(undefined)} onDone={() => { setCopy(undefined); load(); }} /> : null}
    </Modal>
  );
}

/** Copiar recompensas entre cartas: de uma recompensa para outra carta, ou importar todas de outra carta */
function CopyModal({ card, reward, onClose, onDone }) {
  const toast = useToast();
  const [cards, setCards] = useState(null);
  const [sel, setSel] = useState('');
  useEffect(() => { listCards().then((l) => { const o = l.filter((c) => c.id !== card.id); setCards(o); setSel(o[0]?.id || ''); }).catch(() => setCards([])); }, [card.id]);
  async function go() {
    try {
      const n = reward ? await copyRewards(card.id, sel, [reward.id]) : await copyRewards(sel, card.id);
      toast(`${n} recompensa(s) copiada(s).`); onDone();
    } catch (e) { toast(e.message, { tone: 'err' }); }
  }
  return (
    <Modal title={reward ? `Copiar “${reward.name}” para…` : 'Importar recompensas de…'} onClose={onClose}>
      {cards === null ? <p className="muted">Carregando…</p> : cards.length ? (
        <div className="stack">
          <Field label={reward ? 'Carta de destino' : 'Carta de origem (copia TODAS as recompensas dela para esta)'}>
            <select className="input" value={sel} onChange={(e) => setSel(e.target.value)}>{cards.map((c) => <option key={c.id} value={c.id}>{roman(c.number)} · {c.name}</option>)}</select>
          </Field>
          <p className="hint">A cópia é independente: mudar uma não muda a outra. Raridade, peso e conteúdo (buffs, habilidades…) vão juntos.</p>
          <div className="row end"><Btn onClick={onClose}>Cancelar</Btn><Btn variant="primary" disabled={!sel} onClick={go}>{reward ? 'Copiar' : 'Importar tudo'}</Btn></div>
        </div>
      ) : <Empty>Crie outra carta primeiro.</Empty>}
    </Modal>
  );
}

/** Quem pode ver e girar a carta: todos ou só as fichas autorizadas pelo mestre */
function AccessModal({ card, onClose, onSaved }) {
  const toast = useToast();
  const [mode, setMode] = useState(card.access === 'selecionados' ? 'selecionados' : 'todos');
  const [sheets, setSheets] = useState(null);
  const [ids, setIds] = useState([]);
  useEffect(() => { Promise.all([listPlayerSheets(), listCardAccess(card.id)]).then(([sh, a]) => { setSheets(sh); setIds(a); }).catch((e) => { toast(e.message, { tone: 'err' }); setSheets([]); }); }, [card.id, toast]);
  const toggle = (id) => setIds((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  async function save() {
    try { await setCardAccess(card.id, ids); await saveCard({ ...card, access: mode }); onSaved(); } catch (e) { toast(e.message, { tone: 'err' }); }
  }
  return (
    <Modal title={`Quem pode girar · ${roman(card.number)} ${card.name}`} onClose={onClose}>
      <div className="stack">
        <label className="check"><input type="radio" name="acc" checked={mode === 'todos'} onChange={() => setMode('todos')} /><span>Todos os jogadores (quando a carta estiver liberada)</span></label>
        <label className="check"><input type="radio" name="acc" checked={mode === 'selecionados'} onChange={() => setMode('selecionados')} /><span>Só as fichas que eu autorizar</span></label>
        {mode === 'selecionados' ? (
          sheets === null ? <p className="muted">Carregando…</p> : sheets.length ? (
            <ul className="plain-list access-list">
              {sheets.map((sh) => <li key={sh.id}><label className="check"><input type="checkbox" checked={ids.includes(sh.id)} onChange={() => toggle(sh.id)} /><span>{sh.name || 'Sem nome'}</span></label></li>)}
            </ul>
          ) : <Empty>Nenhuma ficha de jogador ainda.</Empty>
        ) : null}
        <p className="hint">Isso é separado de Liberar/Ocultar: a carta precisa estar <strong>liberada</strong> e o jogador precisa ter acesso.</p>
        <div className="row end"><Btn onClick={onClose}>Cancelar</Btn><Btn variant="primary" onClick={save}>Salvar</Btn></div>
      </div>
    </Modal>
  );
}

function CardModal({ card, userId, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ number: 1, name: '', description: '', image: '', price: 50, active: true, pity_lendario: 100, pity_mitico: 0, pity_visivel: true, access: 'todos', ...card });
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
        <div className="grid-form">
          <Field label="Garantia de Lendário (giros)" hint="Ex.: 100 = o 100º giro sem Lendário (ou melhor) é um Lendário garantido. 0 = sem garantia. Só vale se a carta tiver recompensa Lendária.">
            <input className="input" type="number" min="0" value={f.pity_lendario} onChange={(e) => setF({ ...f, pity_lendario: e.target.value })} />
          </Field>
          <Field label="Garantia de Mítico (giros)" hint="Igual, mas para Mítico. 0 = sem garantia. Se as duas coincidirem, o Mítico vem primeiro.">
            <input className="input" type="number" min="0" value={f.pity_mitico} onChange={(e) => setF({ ...f, pity_mitico: e.target.value })} />
          </Field>
        </div>
        <label className="check"><input type="checkbox" checked={f.pity_visivel !== false} onChange={(e) => setF({ ...f, pity_visivel: e.target.checked })} /><span>Jogadores veem o contador da garantia (desmarque para manter secreto; 0 giros = garantia desligada)</span></label>
        <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /><span>Liberada para compra (jogadores veem e podem apostar)</span></label>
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
  const [access, setAccess] = useState(null);
  const load = useCallback(() => {
    listCards().then(setCards).catch((e) => { toast(e.message, { tone: 'err' }); setCards([]); });
    listDraws({ limit: 40 }).then(setDraws).catch(() => {});
  }, [toast]);
  useEffect(() => { load(); return subscribe('draws-feed', [{ table: 'tarot_draws', event: 'INSERT' }], () => load()); }, [load]);
  async function toggle(c) {
    try { await saveCard({ ...c, active: !c.active }); load(); } catch (e) { toast(e.message, { tone: 'err' }); }
  }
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
                <strong>{roman(c.number)} · {c.name}</strong>{isEvolutionCard(c.number) ? <span className="chip fx fx-buff">Evolução</span> : null}<span className={`chip ${c.active ? 'fx fx-buff' : ''}`}>{c.active ? 'liberada' : 'oculta'}</span><span className="chip">{c.access === 'selecionados' ? 'só autorizados' : 'todos'}</span>
                <p className="muted">🪙 {c.price}{c.description ? ` · ${c.description}` : ''}</p>
              </div>
              <Btn size="sm" variant="primary" onClick={() => setRewards(c)}>Recompensas</Btn>
              <Btn size="sm" onClick={() => setAccess(c)} title="Escolher quais jogadores podem girar esta carta">Quem pode</Btn>
              <Btn size="sm" onClick={() => toggle(c)} title="Liberar ou ocultar esta carta para compra">{c.active ? 'Ocultar' : 'Liberar'}</Btn>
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
              <li key={x.id} className={x.kind === 'nada' ? 'fail' : HIGH_RARITIES.includes(x.rarity) ? 'crit' : ''}>
                <span className="when">{fmtDate(x.created_at)}</span><b>{x.character_name}</b><span>{x.card_name} → {x.reward_name}</span><em>{x.kind === 'nada' ? 'azar' : rarityInfo(x.rarity).label}</em>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {edit ? <CardModal card={edit} userId={user.id} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} /> : null}
      {rewards ? <RewardsModal card={rewards} onClose={() => setRewards(null)} /> : null}
      {access ? <AccessModal card={access} onClose={() => setAccess(null)} onSaved={() => { setAccess(null); load(); }} /> : null}
    </div>
  );
}
