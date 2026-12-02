import { useCallback, useEffect, useRef, useState } from 'react';
import { createCharacter, createFromImport, deleteCharacter, listMine, listSharedNpcs, subscribe } from '../lib/api.js';
import { BARS, CATEGORIES, catInfo, normalizeSheet, parseImport, pctSigned, barHidden, effectiveBars } from '../lib/sheet.js';
import { Banner } from './Login.jsx';
import { AdjustedPhoto } from './PhotoBox.jsx';
import { Btn, Empty, Field, Modal } from './ui.jsx';
import { useToast } from './Toast.jsx';

function CharCard({ c, onOpen, onDelete, isMaster }) {
  const d = normalizeSheet(c.data, c.category);
  const cat = catInfo(c.category);
  return (
    <article className="card char">
      <button type="button" className="char-open" onClick={() => onOpen(c.id)} aria-label={`Abrir ${c.name || 'ficha sem nome'}`}>
        <AdjustedPhoto src={d.photos[0]} adj={d.photoAdjust[0]} className="photo-sm" label="" />
        <div className="char-info">
          <span className="badge">{cat.icon} {cat.label}</span>
          <h3>{c.name || 'Sem nome'}</h3>
          <p className="muted">{[d.info.rank, d.info.professions].filter(Boolean).join(' · ') || '—'}</p>
          <div className="mini-bars">
            {BARS.map((b) => { const eb = effectiveBars(d)[b.key]; return <span key={b.key} className={`mb tone-${b.tone}`} title={b.label}>{isMaster ? `${eb.cur}/${eb.max}` : (barHidden(b.key, d.effects) ? '??%' : `${pctSigned(eb.cur, eb.max)}%`)}</span>; })}
            <span className="mb coin" title="Moedas">🪙 {d.coins}</span>
          </div>
        </div>
      </button>
      {onDelete ? <Btn size="sm" variant="danger" onClick={() => onDelete(c)} aria-label={`Apagar ${c.name}`}>Apagar</Btn> : null}
    </article>
  );
}

function NewModal({ defaultCat, onClose, onCreate }) {
  const [cat, setCat] = useState(defaultCat || 'humano');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Nova ficha" onClose={onClose}>
      <form className="stack" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await onCreate(cat, name.trim()); } finally { setBusy(false); } }}>
        <div className="cat-grid" role="radiogroup" aria-label="Categoria">
          {CATEGORIES.map((c) => (
            <button type="button" role="radio" aria-checked={cat === c.id} key={c.id} className={`cat-opt${cat === c.id ? ' on' : ''}`} data-theme-preview={c.id} onClick={() => setCat(c.id)}>
              <span className="cat-ico">{c.icon}</span><strong>{c.label}</strong>
            </button>
          ))}
        </div>
        <Field label="Nome do personagem"><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Opcional agora, dá para preencher depois" /></Field>
        <div className="row end"><Btn onClick={onClose}>Cancelar</Btn><Btn variant="primary" type="submit" disabled={busy}>Criar ficha</Btn></div>
      </form>
    </Modal>
  );
}

export default function Home({ user, isMaster, category, onOpen, install }) {
  const toast = useToast();
  const [mine, setMine] = useState(null);
  const [npcs, setNpcs] = useState([]);
  const [err, setErr] = useState('');
  const [creating, setCreating] = useState(false);
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([listMine(user.id), listSharedNpcs()]);
      setMine(a); setNpcs(b); setErr('');
    } catch (e) { setErr(e.message); }
  }, [user.id]);
  useEffect(() => { load(); return subscribe('home', [{ table: 'characters' }, { table: 'npc_shares' }], () => load()); }, [load]);

  async function create(cat, name) {
    try {
      const row = await createCharacter({ ownerId: user.id, category: cat, name });
      onOpen(row.id);
    } catch (e) { toast(e.message, { tone: 'err' }); }
  }
  async function importFile(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const { category: cat, data } = parseImport(await f.text());
      const row = await createFromImport({ ownerId: user.id, category: cat, data });
      toast('Ficha importada.');
      onOpen(row.id);
    } catch (er) { toast(er.message, { tone: 'err' }); }
  }
  async function remove(c) {
    if (!window.confirm(`Apagar a ficha de “${c.name || 'sem nome'}”? Isso não pode ser desfeito.`)) return;
    try { await deleteCharacter(c.id); setMine((l) => l.filter((x) => x.id !== c.id)); } catch (e) { toast(e.message, { tone: 'err' }); }
  }

  const shown = (mine || []).filter((c) => !category || c.category === category);
  const shownNpcs = isMaster ? [] : npcs.filter((c) => !category || c.category === category);

  return (
    <main className="page">
      <Banner title="Suas fichas" sub={category ? catInfo(category).plural : 'Todas as categorias'} />
      <div className="row wrap toolbar">
        <Btn variant="primary" onClick={() => setCreating(true)}>+ Nova ficha</Btn>
        <Btn onClick={() => fileRef.current?.click()}>Importar JSON</Btn>
        {!install.installed ? <Btn onClick={install.open}>Instalar app</Btn> : null}
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importFile} />
      </div>
      {err ? <div className="notice warn">{err}</div> : null}
      {mine === null ? <p className="muted pad">Carregando…</p> : shown.length ? (
        <div className="char-grid">{shown.map((c) => <CharCard key={c.id} c={c} onOpen={onOpen} onDelete={remove} isMaster={isMaster} />)}</div>
      ) : <Empty>Nenhuma ficha {category ? `em ${catInfo(category).plural}` : ''} ainda. Crie a primeira!</Empty>}

      {shownNpcs.length ? (
        <>
          <h2 className="section-title">NPCs compartilhados comigo</h2>
          <div className="char-grid">{shownNpcs.map((c) => <CharCard key={c.id} c={c} onOpen={onOpen} isMaster={isMaster} />)}</div>
        </>
      ) : null}
      {creating ? <NewModal defaultCat={category} onClose={() => setCreating(false)} onCreate={create} /> : null}
    </main>
  );
}
