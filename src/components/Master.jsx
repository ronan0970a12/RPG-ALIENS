import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addShare, createCharacter, deleteCharacter, getCombat, listAll, listPlayers, listRolls, listShares, removeShare, saveCombat, setBars, subscribe } from '../lib/api.js';
import { BARS, CATEGORIES, adjustBar, catInfo, normalizeSheet } from '../lib/sheet.js';
import { AdjustedPhoto } from './PhotoBox.jsx';
import { Btn, Empty, Field, Modal, fmtDate } from './ui.jsx';
import { useToast } from './Toast.jsx';
import { CartasTab, LojaTab } from './MasterShop.jsx';

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function useAll() {
  const [all, setAll] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => { try { setAll(await listAll()); setErr(''); } catch (e) { setErr(e.message); } }, []);
  useEffect(() => { load(); return subscribe('master-chars', [{ table: 'characters' }], () => load()); }, [load]);
  return { all, setAll, err, reload: load };
}

// ---------- fichas ----------
function NewNpcModal({ onClose, onCreate }) {
  const [cat, setCat] = useState('alien');
  const [name, setName] = useState('');
  return (
    <Modal title="Novo NPC" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); onCreate(cat, name.trim()); }}>
        <div className="cat-grid">
          {CATEGORIES.map((c) => (
            <button type="button" key={c.id} className={`cat-opt${cat === c.id ? ' on' : ''}`} onClick={() => setCat(c.id)}><span className="cat-ico">{c.icon}</span><strong>{c.label}</strong></button>
          ))}
        </div>
        <Field label="Nome do NPC"><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div className="row end"><Btn onClick={onClose}>Cancelar</Btn><Btn variant="primary" type="submit">Criar NPC</Btn></div>
      </form>
    </Modal>
  );
}

function SheetsTab({ user, data, onOpen }) {
  const toast = useToast();
  const { all, err, reload } = data;
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [kind, setKind] = useState('');
  const [npcModal, setNpcModal] = useState(false);
  const list = useMemo(() => (all || []).filter((c) => (!cat || c.category === cat) && (!kind || (kind === 'npc') === c.is_npc)
    && (!q || norm(`${c.name} ${c.data?.info?.player || ''} ${c.data?.info?.rank || ''}`).includes(norm(q)))), [all, q, cat, kind]);
  async function createNpc(category, name) {
    try { const row = await createCharacter({ ownerId: user.id, category, isNpc: true, name }); setNpcModal(false); onOpen(row.id); } catch (e) { toast(e.message, { tone: 'err' }); }
  }
  async function remove(c) {
    if (!window.confirm(`Apagar “${c.name || 'sem nome'}”? Isso não pode ser desfeito.`)) return;
    try { await deleteCharacter(c.id); reload(); } catch (e) { toast(e.message, { tone: 'err' }); }
  }
  return (
    <div className="stack">
      <div className="card row wrap">
        <input className="input search grow" type="search" placeholder="Buscar por nome, player ou rank…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input w-auto" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoria">
          <option value="">Todas as categorias</option>
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <select className="input w-auto" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Tipo">
          <option value="">Players e NPCs</option><option value="player">Só players</option><option value="npc">Só NPCs</option>
        </select>
        <Btn variant="primary" onClick={() => setNpcModal(true)}>+ Novo NPC</Btn>
      </div>
      {err ? <div className="notice warn">{err}</div> : null}
      {all === null ? <p className="muted pad">Carregando…</p> : list.length ? (
        <div className="char-grid">
          {list.map((c) => {
            const d = normalizeSheet(c.data, c.category);
            return (
              <article key={c.id} className="card char">
                <button type="button" className="char-open" onClick={() => onOpen(c.id)}>
                  <AdjustedPhoto src={d.photos[0]} adj={d.photoAdjust[0]} className="photo-sm" label="" />
                  <div className="char-info">
                    <span className="badge">{catInfo(c.category).icon} {catInfo(c.category).label}{c.is_npc ? ' · NPC' : ''}</span>
                    <h3>{c.name || 'Sem nome'}</h3>
                    <p className="muted">{c.is_npc ? 'NPC do mestre' : `Player: ${d.info.player || '—'}`}</p>
                    <div className="mini-bars">{BARS.map((b) => <span key={b.key} className={`mb tone-${b.tone}`} title={b.label}>{d.bars[b.key].cur}/{d.bars[b.key].max}</span>)}</div>
                  </div>
                </button>
                <Btn size="sm" variant="danger" onClick={() => remove(c)}>Apagar</Btn>
              </article>
            );
          })}
        </div>
      ) : <Empty>Nenhuma ficha encontrada.</Empty>}
      {npcModal ? <NewNpcModal onClose={() => setNpcModal(false)} onCreate={createNpc} /> : null}
    </div>
  );
}

// ---------- NPCs e compartilhamento ----------
function ShareModal({ npc, onClose }) {
  const toast = useToast();
  const [players, setPlayers] = useState(null);
  const [shared, setShared] = useState(new Set());
  useEffect(() => {
    Promise.all([listPlayers(), listShares(npc.id)]).then(([p, s]) => { setPlayers(p); setShared(new Set(s.map((x) => x.user_id))); }).catch((e) => toast(e.message, { tone: 'err' }));
  }, [npc.id, toast]);
  async function toggle(uid) {
    const on = shared.has(uid);
    try {
      if (on) await removeShare(npc.id, uid); else await addShare(npc.id, uid);
      setShared((s) => { const n = new Set(s); if (on) n.delete(uid); else n.add(uid); return n; });
    } catch (e) { toast(e.message, { tone: 'err' }); }
  }
  return (
    <Modal title={`Compartilhar “${npc.name || 'NPC'}”`} onClose={onClose}>
      <p className="hint">Os players marcados veem este NPC (somente leitura) e podem convidá-lo para uma party — com a sua aprovação.</p>
      {players === null ? <p className="muted">Carregando players…</p> : players.length ? (
        <ul className="plain-list">
          {players.map((p) => (
            <li key={p.user_id}>
              <label className="check">
                <input type="checkbox" checked={shared.has(p.user_id)} onChange={() => toggle(p.user_id)} />
                <span><strong>{p.email}</strong><small>{p.characters?.length ? p.characters.join(', ') : 'sem fichas ainda'}</small></span>
              </label>
            </li>
          ))}
        </ul>
      ) : <Empty>Nenhuma conta encontrada.</Empty>}
    </Modal>
  );
}

function NpcsTab({ data, onOpen }) {
  const npcs = (data.all || []).filter((c) => c.is_npc);
  const [sharing, setSharing] = useState(null);
  return (
    <div className="stack">
      {npcs.length ? (
        <div className="char-grid">
          {npcs.map((c) => (
            <article key={c.id} className="card char">
              <button type="button" className="char-open" onClick={() => onOpen(c.id)}>
                <AdjustedPhoto src={normalizeSheet(c.data, c.category).photos[0]} adj={normalizeSheet(c.data, c.category).photoAdjust[0]} className="photo-sm" label="" />
                <div className="char-info"><span className="badge">{catInfo(c.category).icon} NPC</span><h3>{c.name || 'Sem nome'}</h3></div>
              </button>
              <Btn size="sm" onClick={() => setSharing(c)}>Compartilhar</Btn>
            </article>
          ))}
        </div>
      ) : <Empty>Você ainda não criou NPCs. Use “+ Novo NPC” na aba Fichas.</Empty>}
      {sharing ? <ShareModal npc={sharing} onClose={() => setSharing(null)} /> : null}
    </div>
  );
}

// ---------- rolagens ----------
function RollsTab() {
  const [rolls, setRolls] = useState(null);
  const [q, setQ] = useState('');
  const [more, setMore] = useState(true);
  useEffect(() => {
    listRolls({ limit: 60 }).then((r) => { setRolls(r); setMore(r.length === 60); }).catch(() => setRolls([]));
    return subscribe('rolls-feed', [{ table: 'rolls', event: 'INSERT' }], (p) => setRolls((l) => [p.new, ...(l || [])].slice(0, 500)));
  }, []);
  async function loadMore() {
    const last = rolls[rolls.length - 1];
    const r = await listRolls({ limit: 60, before: last?.created_at });
    setRolls((l) => [...l, ...r]); setMore(r.length === 60);
  }
  const shown = (rolls || []).filter((r) => !q || norm(`${r.character_name} ${r.expression}`).includes(norm(q)));
  return (
    <div className="stack">
      <div className="card row"><input className="input search grow" type="search" placeholder="Filtrar por personagem ou expressão…" value={q} onChange={(e) => setQ(e.target.value)} /><span className="live">● ao vivo</span></div>
      {rolls === null ? <p className="muted pad">Carregando…</p> : shown.length ? (
        <ul className="history card">
          {shown.map((r) => (
            <li key={r.id} className={r.detail?.crit || ''}>
              <span className="when">{fmtDate(r.created_at)}</span>
              <b>{r.character_name || '—'}</b>
              <code>{r.expression}</code>
              <strong>{r.total}</strong>
              {r.detail?.crit ? <em>{r.detail.crit === 'crit' ? 'crítico' : 'falha crítica'}</em> : null}
            </li>
          ))}
        </ul>
      ) : <Empty>Nenhuma rolagem ainda.</Empty>}
      {more && rolls?.length ? <Btn onClick={loadMore}>Carregar mais</Btn> : null}
    </div>
  );
}

// ---------- combate ----------
function CombatTab({ user, data }) {
  const toast = useToast();
  const { all, setAll } = data;
  const [st, setSt] = useState(null);
  const saveT = useRef(null);
  const byId = useMemo(() => new Map((all || []).map((c) => [c.id, c])), [all]);

  useEffect(() => {
    getCombat(user.id).then((c) => setSt(c ? { round: c.round, turn: c.turn, entries: c.entries || [] } : { round: 1, turn: 0, entries: [] })).catch(() => setSt({ round: 1, turn: 0, entries: [] }));
  }, [user.id]);

  const change = (fn) => setSt((s) => {
    const n = fn(s);
    clearTimeout(saveT.current);
    saveT.current = setTimeout(() => saveCombat(user.id, n).catch((e) => toast(e.message, { tone: 'err' })), 600);
    return n;
  });

  async function adjust(c, key, delta) {
    const d = normalizeSheet(c.data, c.category);
    const nb = adjustBar(d.bars[key], delta);
    setAll((l) => l.map((x) => (x.id === c.id ? { ...x, data: { ...x.data, bars: { ...d.bars, [key]: nb } } } : x))); // resposta imediata
    try { await setBars(c.id, { [key]: nb }); } catch (e) { toast(e.message, { tone: 'err' }); }
  }

  if (st === null || all === null) return <p className="muted pad">Carregando…</p>;
  const inCombat = new Set(st.entries.map((e) => e.character_id));
  const available = all.filter((c) => !inCombat.has(c.id));
  const next = (dir) => change((s) => {
    const n = s.entries.length;
    if (!n) return s;
    let turn = s.turn + dir, round = s.round;
    if (turn >= n) { turn = 0; round += 1; } else if (turn < 0) { turn = n - 1; round = Math.max(1, round - 1); }
    return { ...s, turn, round };
  });

  return (
    <div className="stack">
      <div className="card row wrap">
        <div className="round"><small>Rodada</small><strong>{st.round}</strong></div>
        <Btn onClick={() => next(-1)}>◀ Turno</Btn>
        <Btn variant="primary" onClick={() => next(1)}>Próximo turno ▶</Btn>
        <Btn onClick={() => change((s) => ({ ...s, turn: 0, entries: s.entries.slice().sort((a, b) => (b.init || 0) - (a.init || 0)) }))}>Ordenar por iniciativa</Btn>
        <Btn variant="danger" onClick={() => { if (window.confirm('Zerar o combate?')) change(() => ({ round: 1, turn: 0, entries: [] })); }}>Zerar</Btn>
        <select className="input w-auto" value="" onChange={(e) => { const id = e.target.value; if (id) change((s) => ({ ...s, entries: [...s.entries, { character_id: id, init: 0 }] })); }} aria-label="Adicionar ao combate">
          <option value="">+ Adicionar ao combate…</option>
          {available.map((c) => <option key={c.id} value={c.id}>{c.name || 'Sem nome'}{c.is_npc ? ' (NPC)' : ''}</option>)}
        </select>
      </div>
      {st.entries.length ? (
        <ul className="list">
          {st.entries.map((e, i) => {
            const c = byId.get(e.character_id);
            if (!c) return <li key={e.character_id} className="card muted">Ficha removida</li>;
            const d = normalizeSheet(c.data, c.category);
            return (
              <li key={e.character_id} className={`card combat-row${i === st.turn ? ' active' : ''}`}>
                <div className="combat-head">
                  <label className="mini"><span>Iniciativa</span><input className="input" type="number" value={e.init ?? 0} onChange={(ev) => change((s) => ({ ...s, entries: s.entries.map((x, k) => (k === i ? { ...x, init: Number(ev.target.value) || 0 } : x)) }))} /></label>
                  <div className="grow"><strong>{c.name || 'Sem nome'}</strong><small className="muted"> {catInfo(c.category).label}{c.is_npc ? ' · NPC' : ''}</small></div>
                  <Btn size="sm" onClick={() => change((s) => ({ ...s, turn: Math.min(s.turn, Math.max(0, s.entries.length - 2)), entries: s.entries.filter((_, k) => k !== i) }))} aria-label="Remover do combate">✕</Btn>
                </div>
                <div className="combat-bars">
                  {BARS.map((b) => (
                    <div key={b.key} className={`cbar tone-${b.tone}`}>
                      <span>{b.label}</span>
                      <div className="cbar-ctl">
                        <Btn size="sm" onClick={() => adjust(c, b.key, -5)}>−5</Btn>
                        <Btn size="sm" onClick={() => adjust(c, b.key, -1)}>−1</Btn>
                        <strong>{d.bars[b.key].cur}/{d.bars[b.key].max}</strong>
                        <Btn size="sm" onClick={() => adjust(c, b.key, 1)}>+1</Btn>
                        <Btn size="sm" onClick={() => adjust(c, b.key, 5)}>+5</Btn>
                      </div>
                    </div>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      ) : <Empty>Adicione personagens e NPCs ao combate para controlar iniciativa e barras.</Empty>}
    </div>
  );
}

export default function Master({ user, onOpen }) {
  const [tab, setTab] = useState('fichas');
  const data = useAll();
  const tabs = [['fichas', 'Fichas'], ['npcs', 'NPCs'], ['rolagens', 'Rolagens'], ['combate', 'Combate'], ['loja', 'Loja'], ['cartas', 'Cartas']];
  return (
    <main className="page">
      <h1 className="display pagetitle">Painel do Mestre</h1>
      <div className="tabs" role="tablist">
        {tabs.map(([k, l]) => <button type="button" role="tab" aria-selected={tab === k} key={k} className={`tab${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === 'fichas' ? <SheetsTab user={user} data={data} onOpen={onOpen} /> : null}
      {tab === 'npcs' ? <NpcsTab data={data} onOpen={onOpen} /> : null}
      {tab === 'rolagens' ? <RollsTab /> : null}
      {tab === 'combate' ? <CombatTab user={user} data={data} /> : null}
      {tab === 'loja' ? <LojaTab user={user} data={data} /> : null}
      {tab === 'cartas' ? <CartasTab user={user} /> : null}
    </main>
  );
}
