// Carrega uma ficha, salva sozinho (700 ms), protege contra sobrescrever alterações de outras pessoas
// (bloqueio otimista por "rev") e acompanha mudanças em tempo real.
// Dados do Sistema (barras, atributos, estados, moedas, inventário) só o mestre altera: quando só eles mudam,
// a ficha de quem está editando recebe a novidade sem perguntar nada.
import { useCallback, useEffect, useRef, useState } from 'react';
import { getCharacter, saveCharacter, setSystem as rpcSetSystem, subscribe } from './api.js';
import { normalizeSheet, pickProtected, sameUnprotected } from './sheet.js';

const CACHE_KEY = 'ficha:last';
export const SAVE_DELAY = 700;

export function cacheSheet(c) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ id: c.id, category: c.category, name: c.name, data: c.data, at: Date.now() })); } catch { /* sem cache */ }
}
export function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; }
}

export function useCharacter(id, { userId, isMaster }) {
  const [st, setSt] = useState({ loading: true, char: null, draft: null, status: 'idle', conflict: null, offline: false, error: '', notFound: false });
  const r = useRef({ rev: 0, dirty: false, timer: null, saving: false, draft: null, conflict: null, char: null, base: null, canEdit: false });

  const canEdit = Boolean(st.char && !st.offline && (isMaster || (st.char.owner_id === userId && !st.char.is_npc)));
  r.current.canEdit = canEdit;

  const apply = useCallback((row) => {
    const c = r.current;
    c.rev = row.rev;
    c.char = { ...(c.char || {}), ...row };
    c.base = { category: row.category, data: row.data };
    c.draft = { category: row.category, data: normalizeSheet(row.data, row.category) };
    c.dirty = false;
    c.conflict = null;
    cacheSheet({ id: row.id, category: row.category, name: row.name, data: row.data });
    setSt((s) => ({ ...s, loading: false, char: c.char, draft: c.draft, conflict: null, status: 'idle', notFound: false, error: '' }));
  }, []);

  // Mescla só os dados protegidos (Sistema) na ficha que está sendo editada
  const mergeProtected = useCallback((row) => {
    const c = r.current;
    c.rev = row.rev;
    c.base = { category: row.category, data: row.data };
    c.char = { ...(c.char || {}), ...row };
    c.draft = { ...c.draft, data: { ...c.draft.data, ...pickProtected(normalizeSheet(row.data, row.category)) } };
    setSt((s) => ({ ...s, char: c.char, draft: c.draft }));
  }, []);

  // Chegou uma versão mais nova do servidor (tempo real, resposta de RPC ou conflito)
  const handleRemote = useCallback((row) => {
    const c = r.current;
    if (!row || row.rev <= c.rev) return;
    if (!c.dirty && !c.saving) { apply(row); return; }
    if (c.base && row.category === c.base.category && sameUnprotected(row.data, c.base.data)) { mergeProtected(row); return; }
    c.conflict = { server: row };
    setSt((s) => ({ ...s, conflict: { server: row } }));
  }, [apply, mergeProtected]);

  // carregar
  useEffect(() => {
    let cancelled = false;
    const c = r.current;
    clearTimeout(c.timer);
    c.timer = null;
    setSt({ loading: true, char: null, draft: null, status: 'idle', conflict: null, offline: false, error: '', notFound: false });
    (async () => {
      try {
        const row = await getCharacter(id);
        if (cancelled) return;
        if (!row) { setSt((s) => ({ ...s, loading: false, notFound: true })); return; }
        apply(row);
      } catch (e) {
        if (cancelled) return;
        const cached = readCache();
        if (cached && cached.id === id) {
          const row = { id, category: cached.category, name: cached.name, data: cached.data, rev: 0, owner_id: null, is_npc: false };
          c.char = row;
          c.draft = { category: row.category, data: normalizeSheet(row.data, row.category) };
          setSt({ loading: false, char: row, draft: c.draft, status: 'idle', conflict: null, offline: true, error: '', notFound: false });
        } else {
          setSt((s) => ({ ...s, loading: false, error: 'Sem conexão e essa ficha não está salva neste aparelho.' }));
        }
      }
    })();
    return () => { cancelled = true; clearTimeout(c.timer); };
  }, [id, apply]);

  const setStatus = (status, error = '') => setSt((s) => ({ ...s, status, error }));

  const flush = useCallback(async () => {
    const c = r.current;
    clearTimeout(c.timer);
    c.timer = null;
    if (c.saving || !c.dirty || c.conflict || !c.canEdit) return;
    c.saving = true;
    c.dirty = false;
    const snap = c.draft;
    setStatus('saving');
    try {
      const res = await saveCharacter(id, c.rev, { name: snap.data.info.name || '', category: snap.category, data: snap.data });
      if (res.conflict) {
        const server = await getCharacter(id);
        if (!server) { setSt((s) => ({ ...s, notFound: true })); return; }
        if (JSON.stringify(server.data) === JSON.stringify(snap.data) && server.category === snap.category) {
          c.rev = server.rev; // alguém salvou exatamente o mesmo conteúdo
          c.base = { category: server.category, data: server.data };
          setStatus('saved');
        } else if (c.base && server.category === c.base.category && sameUnprotected(server.data, c.base.data)) {
          mergeProtected(server); // só o Sistema mudou: segue em frente e tenta salvar de novo
          c.dirty = true;
        } else {
          c.dirty = true;
          c.conflict = { server };
          setSt((s) => ({ ...s, conflict: { server }, status: 'idle' }));
        }
      } else {
        c.rev = res.row.rev;
        c.char = { ...c.char, ...res.row };
        c.base = { category: res.row.category, data: res.row.data };
        cacheSheet({ id, category: res.row.category, name: res.row.name, data: res.row.data });
        // o servidor mantém os dados do Sistema: traz de volta para a tela caso o player tenha tentado mexer
        const prot = pickProtected(normalizeSheet(res.row.data, res.row.category));
        if (JSON.stringify(prot) !== JSON.stringify(pickProtected(c.draft.data))) {
          c.draft = { ...c.draft, data: { ...c.draft.data, ...prot } };
          setSt((s) => ({ ...s, draft: c.draft }));
        }
        setSt((s) => ({ ...s, char: c.char, status: 'saved', error: '' }));
      }
    } catch (e) {
      c.dirty = true;
      setStatus('error', e.message || 'Falha ao salvar');
      c.timer = setTimeout(flush, 5000);
    } finally {
      c.saving = false;
      if (c.dirty && !c.conflict && !c.timer) c.timer = setTimeout(flush, SAVE_DELAY);
    }
  }, [id, mergeProtected]);

  const update = useCallback((fn) => {
    const c = r.current;
    if (!c.canEdit || !c.draft) return;
    const next = fn(c.draft);
    if (!next || next === c.draft) return;
    c.draft = next;
    c.dirty = true;
    setSt((s) => ({ ...s, draft: next, status: c.conflict ? s.status : 'pending' }));
    clearTimeout(c.timer);
    if (!c.conflict) c.timer = setTimeout(flush, SAVE_DELAY);
  }, [flush]);

  const updateData = useCallback((fn) => update((d) => ({ ...d, data: fn(d.data) })), [update]);
  const setCategory = useCallback((category) => update((d) => ({ ...d, category, data: normalizeSheet(d.data, category) })), [update]);

  // Mestre: altera barras, atributos, estados, moedas e inventário pela função segura do servidor
  const setSystem = useCallback(async (patch) => {
    const c = r.current;
    if (!c.draft) return;
    c.draft = { ...c.draft, data: { ...c.draft.data, ...patch } }; // resposta imediata na tela
    setSt((s) => ({ ...s, draft: c.draft }));
    try {
      const row = await rpcSetSystem(id, patch);
      handleRemote(row);
    } catch (e) {
      setStatus('error', e.message || 'Falha ao alterar');
    }
  }, [id, handleRemote]);

  // Player (ou mestre): compra, aposta e evolução. Salva o que estiver pendente, chama o servidor e aplica a resposta.
  const runSystemRpc = useCallback(async (fn) => {
    await flush();
    const out = await fn();
    const row = out && out.character ? out.character : out;
    handleRemote(row);
    return out;
  }, [flush, handleRemote]);

  // tempo real
  useEffect(() => {
    if (!id) return undefined;
    return subscribe(`char-${id}`, [{ table: 'characters', filter: `id=eq.${id}` }], (p) => {
      if (p.eventType === 'DELETE') { setSt((s) => ({ ...s, notFound: true })); return; }
      handleRemote(p.new);
    });
  }, [id, handleRemote]);

  // salvar ao sair da aba
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
    const onUnload = (e) => { if (r.current.dirty) { flush(); e.preventDefault(); e.returnValue = ''; } };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onUnload);
    return () => { document.removeEventListener('visibilitychange', onHide); window.removeEventListener('beforeunload', onUnload); };
  }, [flush]);

  const resolveConflict = useCallback((choice) => {
    const c = r.current;
    const server = c.conflict?.server;
    if (!server) return;
    if (choice === 'load') apply(server);
    else {
      c.rev = server.rev;
      c.base = { category: server.category, data: server.data };
      c.conflict = null;
      c.dirty = true;
      setSt((s) => ({ ...s, conflict: null }));
      flush();
    }
  }, [apply, flush]);

  return { ...st, canEdit, update, updateData, setCategory, setSystem, runSystemRpc, resolveConflict, flush };
}
