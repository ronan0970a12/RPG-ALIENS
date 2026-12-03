import { useCallback, useEffect, useRef, useState } from 'react';
import { useCharacter } from '../lib/useCharacter.js';
import { effectiveAttrs, LISTS, catInfo, exportSheet, parseImport, validateSheet } from '../lib/sheet.js';
import { formatRoll, roll } from '../lib/dice.js';
import { insertRoll, listRolls, makeToken, setShare } from '../lib/api.js';
import { Btn, Modal } from './ui.jsx';
import { useToast } from './Toast.jsx';
import { CardSection, DiceSection, InfoSection, ListSection, Overview, RollResult } from './sections.jsx';
import SistemaSection from './Sistema.jsx';
import Icon from './Icon.jsx';

const SECTIONS = [
  { id: 'geral', label: 'Visão geral', icon: 'geral' },
  { id: 'info', label: 'Informações pessoais', icon: 'info' },
  { id: 'sistema', label: 'Sistema', icon: 'sistema' },
  { id: 'dados', label: 'Dados', icon: 'dados' },
  ...LISTS.map((l) => ({ id: l.key, label: l.label, icon: l.key })),
  { id: 'cartao', label: 'Cartão', icon: 'cartao' },
];

function ShareModal({ char, onClose, onChanged }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const url = char.share_token ? `${window.location.origin}/#/ler/${char.share_token}` : '';
  async function toggle() {
    setBusy(true);
    try {
      const enable = !char.share_enabled;
      const row = await setShare(char.id, enable, enable && !char.share_token ? makeToken() : undefined);
      onChanged(row);
    } catch (e) { toast(e.message, { tone: 'err' }); } finally { setBusy(false); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(url); toast('Link copiado!'); } catch { toast('Copie o link manualmente.'); }
  }
  return (
    <Modal title="Link de leitura" onClose={onClose}>
      <p>Qualquer pessoa com o link vê a ficha, sem precisar entrar e sem poder editar. Você pode desativar quando quiser.</p>
      {char.share_enabled && url ? (
        <div className="row">
          <input className="input" readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Link de leitura" />
          <Btn onClick={copy}>Copiar</Btn>
        </div>
      ) : <p className="muted">O link está desativado.</p>}
      <div className="row end">
        <Btn variant={char.share_enabled ? 'danger' : 'primary'} onClick={toggle} disabled={busy}>{char.share_enabled ? 'Desativar link' : 'Ativar link'}</Btn>
      </div>
    </Modal>
  );
}

function InstallModal({ install, onClose }) {
  return (
    <Modal title="Instalar app" onClose={onClose}>
      {install.isIOS ? (
        <ol className="steps-list">
          <li>Abra este site no <strong>Safari</strong>.</li>
          <li>Toque no botão <strong>Compartilhar</strong> (quadrado com seta).</li>
          <li>Escolha <strong>Adicionar à Tela de Início</strong>.</li>
        </ol>
      ) : install.canPrompt ? (
        <>
          <p>Instale para abrir em tela cheia e usar mais rápido.</p>
          <div className="row end"><Btn variant="primary" onClick={async () => { await install.prompt(); onClose(); }}>Instalar agora</Btn></div>
        </>
      ) : <p>Use o menu do navegador e escolha “Instalar app” ou “Adicionar à tela inicial”.</p>}
    </Modal>
  );
}

export default function Sheet({ id, user, isMaster, install, onNav, onTheme, left }) {
  const toast = useToast();
  const ch = useCharacter(id, { userId: user.id, isMaster });
  const { draft, char, loading, canEdit, conflict, status, error, offline, notFound } = ch;
  const [sec, setSec] = useState('geral');
  const [menu, setMenu] = useState(false);
  const [modal, setModal] = useState('');
  const [last, setLast] = useState(null);
  const [history, setHistory] = useState([]);
  const [charOverride, setCharOverride] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => { if (draft) onTheme?.(draft.category); }, [draft?.category]); // eslint-disable-line
  useEffect(() => { setSec('geral'); setLast(null); }, [id]);
  useEffect(() => { listRolls({ characterId: id, limit: 40 }).then(setHistory).catch(() => setHistory([])); }, [id]);
  useEffect(() => {
    if (!menu) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menu]);

  const doRoll = useCallback(async (expr) => {
    if (!draft) return null;
    try {
      const res = roll(expr, effectiveAttrs(draft.data));
      const text = formatRoll(res);
      setLast({ ...res, text });
      const detail = { parts: res.parts, crit: res.crit };
      const name = draft.data.info.name || '';
      setHistory((h) => [{ id: `${Date.now()}${Math.random()}`, created_at: new Date().toISOString(), expression: expr, total: res.total, detail }, ...h].slice(0, 60));
      insertRoll({ user_id: user.id, character_id: id, character_name: name, expression: expr, total: res.total, detail }).catch(() => {});
      return res;
    } catch (e) { toast(e.message, { tone: 'err' }); return null; }
  }, [draft, id, user.id, toast, isMaster]);

  if (loading) return <main className="page"><p className="muted pad">Carregando ficha…</p></main>;
  if (notFound) return <main className="page"><div className="card pad"><h2>Ficha não encontrada</h2><p>Ela pode ter sido apagada ou você não tem acesso.</p><Btn onClick={() => onNav('home')}>Voltar</Btn></div></main>;
  if (!draft) return <main className="page"><div className="card pad"><h2>Não foi possível abrir</h2><p>{error}</p><Btn onClick={() => onNav('home')}>Voltar</Btn></div></main>;

  const shareChar = charOverride && charOverride.id === char.id ? { ...char, ...charOverride } : char;
  const ctx = { id, draft, userId: user.id, isMaster, canEdit, updateData: ch.updateData, update: ch.update, setSystem: ch.setSystem, runSystemRpc: ch.runSystemRpc, goto: setSec, doRoll, last, history };
  const cat = catInfo(draft.category);
  const errors = canEdit ? validateSheet(draft.data, draft.category) : [];

  function exportJson() {
    const blob = new Blob([exportSheet({ category: draft.category, name: draft.data.info.name, data: draft.data })], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ficha-${(draft.data.info.name || 'personagem').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    setMenu(false);
  }
  async function importJson(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const { category, data } = parseImport(await f.text());
      if (!window.confirm('Substituir todos os dados desta ficha pelos do arquivo?')) return;
      ch.update((d) => ({ ...d, category, data }));
      toast('Ficha importada.');
    } catch (err) { toast(err.message, { tone: 'err' }); }
    setMenu(false);
  }

  const statusTxt = offline ? 'Somente leitura (offline)' : !canEdit ? 'Somente leitura' : status === 'saving' ? 'Salvando…' : status === 'pending' ? 'Alterações pendentes…' : status === 'saved' ? 'Salvo ✓' : status === 'error' ? 'Erro ao salvar — tentando de novo' : '';

  let body;
  if (sec === 'geral') body = <Overview ctx={ctx} />;
  else if (sec === 'info') body = <InfoSection ctx={ctx} />;
  else if (sec === 'sistema') body = <SistemaSection ctx={ctx} />;
  else if (sec === 'dados') body = <DiceSection ctx={ctx} />;
  else if (sec === 'cartao') body = <CardSection ctx={ctx} />;
  else body = <ListSection ctx={ctx} listKey={sec} key={sec} />;

  return (
    <>
      <div className="subbar">
        <div className="subbar-in">
          <button type="button" className="btn btn-ghost btn-sm menu-btn" onClick={() => setMenu(true)} aria-label="Abrir menu da ficha" aria-expanded={menu}>☰</button>
          <div className="subbar-title">
            <strong>{draft.data.info.name || 'Sem nome'}</strong>
            <span>{cat.icon} {cat.label} · {SECTIONS.find((s) => s.id === sec)?.label}</span>
          </div>
          <span className={`save-state ${status}`} aria-live="polite">{statusTxt}</span>
        </div>
      </div>

      {menu ? (
        <div className="drawer-back" onMouseDown={(e) => { if (e.target === e.currentTarget) setMenu(false); }}>
          <aside className="drawer" aria-label="Menu da ficha">
            <div className="drawer-head"><strong>Ficha</strong><button type="button" className="btn btn-ghost btn-sm" onClick={() => setMenu(false)} aria-label="Fechar menu">✕</button></div>
            <nav className="drawer-nav">
              {SECTIONS.map((s) => (
                <button type="button" key={s.id} className={sec === s.id ? 'on' : ''} onClick={() => { setSec(s.id); setMenu(false); }}><Icon name={s.icon} size={34} /><span>{s.label}</span></button>
              ))}
            </nav>
            <div className="drawer-actions">
              <small>Ações</small>
              <button type="button" onClick={exportJson}><Icon name="exportar" size={28} /><span>Exportar (JSON)</span></button>
              {canEdit ? <button type="button" onClick={() => fileRef.current?.click()}><Icon name="importar" size={28} /><span>Importar (JSON)</span></button> : null}
              {canEdit && !char.is_npc ? <button type="button" onClick={() => { setModal('share'); setMenu(false); }}><Icon name="link" size={28} /><span>Link de leitura</span></button> : null}
              {!install.installed ? <button type="button" onClick={() => { setModal('install'); setMenu(false); }}><Icon name="instalar" size={28} /><span>Instalar app</span></button> : null}
              <button type="button" onClick={() => onNav('home')}><Icon name="voltar" size={28} /><span>Voltar às fichas</span></button>
            </div>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importJson} />
          </aside>
        </div>
      ) : null}

      <main className="page">
        {char.is_npc ? <div className="notice">NPC — {isMaster ? 'só você (mestre) edita.' : 'compartilhado pelo mestre, somente leitura.'}</div> : null}
        {errors.length ? <div className="notice warn">{errors.join(' ')}</div> : null}
        {body}
      </main>

      {last && sec !== 'dados' ? <div className="roll-dock"><RollResult r={last} onClose={() => setLast(null)} /></div> : null}

      {conflict ? (
        <Modal title="Alguém alterou esta ficha" onClose={() => {}}>
          <p>Esta ficha foi alterada por outra pessoa enquanto você editava. O que você quer fazer?</p>
          <div className="row end wrap">
            <Btn onClick={() => ch.resolveConflict('load')}>Carregar a versão nova</Btn>
            <Btn variant="primary" onClick={() => ch.resolveConflict('keep')}>Manter a minha</Btn>
          </div>
        </Modal>
      ) : null}
      {modal === 'share' ? <ShareModal char={shareChar} onClose={() => setModal('')} onChanged={setCharOverride} /> : null}
      {modal === 'install' ? <InstallModal install={install} onClose={() => setModal('')} /> : null}
    </>
  );
}
