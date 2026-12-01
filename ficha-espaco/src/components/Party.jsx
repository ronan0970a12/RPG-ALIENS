import { useCallback, useEffect, useMemo, useState } from 'react';
import { createParty, deleteParty, inviteToParty, leaveParty, listInvitable, listParties, masterDecide, myInvites, partyRoster, pendingNpcs, respondInvite, subscribe } from '../lib/api.js';
import { BARS, catInfo, pctSigned } from '../lib/sheet.js';
import { Btn, Empty, Field } from './ui.jsx';
import { useToast } from './Toast.jsx';

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const STATUS = { accepted: ['Na party', 'ok'], invited: ['Convite enviado', 'wait'], pending_master: ['Aguardando o mestre', 'wait'], declined: ['Recusado', 'bad'] };

function PartyView({ party, user, isMaster, onBack, onDeleted }) {
  const toast = useToast();
  const [roster, setRoster] = useState(null);
  const [options, setOptions] = useState([]);
  const [q, setQ] = useState('');
  const canManage = isMaster || party.owner_id === user.id;

  const load = useCallback(async () => {
    try { setRoster(await partyRoster(party.id)); } catch (e) { toast(e.message, { tone: 'err' }); }
  }, [party.id, toast]);
  useEffect(() => {
    load();
    return subscribe(`party-${party.id}`, [{ table: 'party_members' }, { table: 'characters' }], () => load());
  }, [party.id, load]);
  useEffect(() => { if (canManage) listInvitable().then(setOptions).catch(() => setOptions([])); }, [canManage]);

  const inParty = useMemo(() => new Set((roster || []).filter((r) => r.status !== 'declined').map((r) => r.character_id)), [roster]);
  const candidates = options.filter((o) => !inParty.has(o.id) && (!q || norm(o.name).includes(norm(q))));

  async function invite(o) {
    try {
      await inviteToParty(party.id, o.id);
      toast(o.is_npc && !isMaster ? 'Pedido enviado: o mestre precisa aprovar o NPC.' : o.is_npc ? 'NPC adicionado.' : 'Convite enviado.');
      load();
    } catch (e) { toast(e.message, { tone: 'err' }); }
  }
  async function remove(m) {
    try { await leaveParty(m.member_id); load(); } catch (e) { toast(e.message, { tone: 'err' }); }
  }
  async function del() {
    if (!window.confirm(`Apagar a party “${party.name}”?`)) return;
    try { await deleteParty(party.id); onDeleted(); } catch (e) { toast(e.message, { tone: 'err' }); }
  }

  return (
    <div className="stack">
      <div className="card row wrap">
        <Btn size="sm" onClick={onBack}>← Parties</Btn>
        <h2 className="grow">{party.name}</h2>
        {canManage ? <Btn size="sm" variant="danger" onClick={del}>Apagar party</Btn> : null}
      </div>
      {roster === null ? <p className="muted pad">Carregando…</p> : roster.length ? (
        <ul className="list">
          {roster.map((m) => {
            const [label, tone] = STATUS[m.status] || [m.status, ''];
            return (
              <li key={m.member_id} className="card member">
                <div className="member-photo">{m.photo ? <img src={m.photo} alt="" loading="lazy" /> : <span>{catInfo(m.category).icon}</span>}</div>
                <div className="grow">
                  <strong>{m.name || 'Sem nome'}</strong>{' '}
                  <span className={`chip st-${tone}`}>{label}</span>{m.is_npc ? <span className="chip">NPC</span> : null}
                  <p className="muted">{[catInfo(m.category).label, m.rank].filter(Boolean).join(' · ')}</p>
                  {m.bars ? <div className="mini-bars">{BARS.map((b) => <span key={b.key} className={`mb tone-${b.tone}`} title={b.label}>{isMaster ? `${m.bars[b.key]?.cur}/${m.bars[b.key]?.max}` : `${pctSigned(m.bars[b.key]?.cur, m.bars[b.key]?.max)}%`}</span>)}</div> : null}
                </div>
                {canManage || m.status === 'invited' ? <Btn size="sm" onClick={() => remove(m)} aria-label="Remover da party">✕</Btn> : null}
              </li>
            );
          })}
        </ul>
      ) : <Empty>Ninguém na party ainda.</Empty>}

      {canManage ? (
        <div className="card stack-s">
          <h3>Convidar</h3>
          <p className="hint">Players aceitam o convite pela conta deles. NPCs {isMaster ? 'entram na hora' : 'dependem da aprovação do mestre'}.</p>
          <input className="input search" type="search" placeholder="Buscar player ou NPC…" value={q} onChange={(e) => setQ(e.target.value)} />
          {candidates.length ? (
            <ul className="plain-list">
              {candidates.slice(0, 40).map((o) => (
                <li key={o.id} className="row">
                  <span className="grow"><strong>{o.name || 'Sem nome'}</strong> <small className="muted">{catInfo(o.category).label}{o.is_npc ? ' · NPC' : ''}</small></span>
                  <Btn size="sm" variant="primary" onClick={() => invite(o)}>Convidar</Btn>
                </li>
              ))}
            </ul>
          ) : <Empty>Ninguém disponível para convidar.</Empty>}
        </div>
      ) : null}
    </div>
  );
}

export default function Party({ user, isMaster }) {
  const toast = useToast();
  const [parties, setParties] = useState(null);
  const [invites, setInvites] = useState([]);
  const [pending, setPending] = useState([]);
  const [open, setOpen] = useState(null);
  const [name, setName] = useState('');

  const load = useCallback(async () => {
    try {
      const [p, i, n] = await Promise.all([listParties(), myInvites(), isMaster ? pendingNpcs() : Promise.resolve([])]);
      setParties(p);
      setInvites(i.filter((x) => x.characters)); // só convites das minhas fichas
      setPending(n);
    } catch (e) { toast(e.message, { tone: 'err' }); setParties((v) => v || []); }
  }, [isMaster, toast]);
  useEffect(() => { load(); return subscribe('parties', [{ table: 'parties' }, { table: 'party_members' }], () => load()); }, [load]);

  async function create(e) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    try { const p = await createParty(n, user.id); setName(''); setOpen(p.id); load(); } catch (er) { toast(er.message, { tone: 'err' }); }
  }
  async function answer(m, accept) { try { await respondInvite(m.id, accept); load(); } catch (e) { toast(e.message, { tone: 'err' }); } }
  async function decide(m, ok) { try { await masterDecide(m.id, ok); load(); } catch (e) { toast(e.message, { tone: 'err' }); } }

  const current = parties?.find((p) => p.id === open);
  if (current) return <main className="page"><PartyView party={current} user={user} isMaster={isMaster} onBack={() => setOpen(null)} onDeleted={() => { setOpen(null); load(); }} /></main>;

  return (
    <main className="page stack">
      <h1 className="display pagetitle">Party</h1>
      {invites.length ? (
        <div className="card stack-s">
          <h3>Convites para suas fichas</h3>
          {invites.map((m) => (
            <div key={m.id} className="row wrap">
              <span className="grow"><strong>{m.characters?.name || 'Sem nome'}</strong> foi convidado(a) para <strong>{m.parties?.name || 'uma party'}</strong></span>
              <Btn size="sm" variant="primary" onClick={() => answer(m, true)}>Aceitar</Btn>
              <Btn size="sm" onClick={() => answer(m, false)}>Recusar</Btn>
            </div>
          ))}
        </div>
      ) : null}
      {isMaster && pending.length ? (
        <div className="card stack-s">
          <h3>NPCs aguardando sua aprovação</h3>
          {pending.map((m) => (
            <div key={m.id} className="row wrap">
              <span className="grow"><strong>{m.characters?.name || 'NPC'}</strong> → <strong>{m.parties?.name || 'party'}</strong></span>
              <Btn size="sm" variant="primary" onClick={() => decide(m, true)}>Aprovar</Btn>
              <Btn size="sm" variant="danger" onClick={() => decide(m, false)}>Recusar</Btn>
            </div>
          ))}
        </div>
      ) : null}
      <form className="card row" onSubmit={create}>
        <input className="input" placeholder="Nome da nova party" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome da party" />
        <Btn variant="primary" type="submit">Criar party</Btn>
      </form>
      {parties === null ? <p className="muted pad">Carregando…</p> : parties.length ? (
        <div className="char-grid">
          {parties.map((p) => (
            <article key={p.id} className="card char">
              <button type="button" className="char-open" onClick={() => setOpen(p.id)}><div className="char-info"><h3>{p.name}</h3><p className="muted">{p.owner_id === user.id ? 'Criada por você' : 'Você participa'}</p></div></button>
            </article>
          ))}
        </div>
      ) : <Empty>Nenhuma party ainda. Crie a primeira ou aguarde um convite.</Empty>}
    </main>
  );
}
