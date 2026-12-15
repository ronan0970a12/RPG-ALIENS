// Acesso ao Supabase (tabelas e funções seguras).
import { supabase } from '../supabase.js';
import { normalizeSheet, newSheet } from './sheet.js';

const ok = ({ data, error }) => {
  if (error) throw new Error(error.message || 'Erro de comunicação com o servidor');
  return data;
};

export const CHAR_COLS = 'id,owner_id,is_npc,category,name,data,rev,share_token,share_enabled,created_at,updated_at';

// ---------- conta ----------
export async function checkMaster(userId) {
  const { data, error } = await supabase.from('masters').select('user_id').eq('user_id', userId).maybeSingle();
  if (error) return false;
  return Boolean(data);
}

// ---------- fichas ----------
export const listMine = async (userId) =>
  ok(await supabase.from('characters').select(CHAR_COLS).eq('owner_id', userId).eq('is_npc', false).order('updated_at', { ascending: false }));

export const listSharedNpcs = async () =>
  ok(await supabase.from('characters').select(CHAR_COLS).eq('is_npc', true).order('name'));

export const listAll = async () =>
  ok(await supabase.from('characters').select(CHAR_COLS).order('updated_at', { ascending: false }));

export const getCharacter = async (id) =>
  ok(await supabase.from('characters').select(CHAR_COLS).eq('id', id).maybeSingle());

export async function createCharacter({ ownerId, category, isNpc = false, name = '', player = '' }) {
  const data = newSheet(category, player);
  data.info.name = name;
  return ok(
    await supabase.from('characters').insert({ owner_id: ownerId, category, is_npc: isNpc, name, data }).select(CHAR_COLS).single(),
  );
}

export async function createFromImport({ ownerId, category, data, isNpc = false }) {
  const clean = normalizeSheet(data, category);
  return ok(
    await supabase.from('characters').insert({ owner_id: ownerId, category, is_npc: isNpc, name: clean.info.name || 'Importada', data: clean }).select(CHAR_COLS).single(),
  );
}

/** Salva com bloqueio otimista: só grava se a revisão no servidor ainda é a que o cliente conhece. */
export async function saveCharacter(id, rev, patch) {
  const { data, error } = await supabase.from('characters').update(patch).eq('id', id).eq('rev', rev).select(CHAR_COLS);
  if (error) throw new Error(error.message);
  if (!data || !data.length) return { conflict: true };
  return { row: data[0] };
}

export const deleteCharacter = async (id) => ok(await supabase.from('characters').delete().eq('id', id));

export async function setShare(id, enabled, token) {
  const patch = { share_enabled: enabled };
  if (token) patch.share_token = token;
  // não passa pelo bloqueio otimista: só liga/desliga o link
  const { data, error } = await supabase.from('characters').update(patch).eq('id', id).select(CHAR_COLS).single();
  if (error) throw new Error(error.message);
  return data;
}
export const makeToken = () => {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
};

export const getShared = async (token) => ok(await supabase.rpc('get_shared_character', { p_token: token }));

// ---------- dados ----------
export const insertRoll = async (row) => ok(await supabase.from('rolls').insert(row).select().single());
export async function listRolls({ characterId, limit = 50, before } = {}) {
  let q = supabase.from('rolls').select('*').order('created_at', { ascending: false }).limit(limit);
  if (characterId) q = q.eq('character_id', characterId);
  if (before) q = q.lt('created_at', before);
  return ok(await q);
}

// ---------- mestre ----------
export const setBars = async (id, bars) => ok(await supabase.rpc('set_bars', { p_id: id, p_bars: bars }));
export const listPlayers = async () => ok(await supabase.rpc('list_players'));
export const listShares = async (characterId) =>
  ok(await supabase.from('npc_shares').select('user_id').eq('character_id', characterId));
export const addShare = async (characterId, userId) =>
  ok(await supabase.from('npc_shares').upsert({ character_id: characterId, user_id: userId }));
export const removeShare = async (characterId, userId) =>
  ok(await supabase.from('npc_shares').delete().eq('character_id', characterId).eq('user_id', userId));

export const getCombat = async (masterId) =>
  ok(await supabase.from('combats').select('*').eq('master_id', masterId).maybeSingle());
export const saveCombat = async (masterId, { round, turn, entries }) =>
  ok(await supabase.from('combats').upsert({ master_id: masterId, round, turn, entries, updated_at: new Date().toISOString() }));

// ---------- party ----------
export const listParties = async () => ok(await supabase.from('parties').select('*').order('created_at', { ascending: false }));
export const createParty = async (name, ownerId) =>
  ok(await supabase.from('parties').insert({ name, owner_id: ownerId }).select().single());
export const deleteParty = async (id) => ok(await supabase.from('parties').delete().eq('id', id));
export const partyRoster = async (id) => ok(await supabase.rpc('party_roster', { p_party: id }));
export const listInvitable = async () => ok(await supabase.rpc('list_invitable'));
export const inviteToParty = async (partyId, characterId) =>
  ok(await supabase.rpc('invite_to_party', { p_party: partyId, p_character: characterId }));
export const respondInvite = async (memberId, accept) =>
  ok(await supabase.rpc('respond_invite', { p_member: memberId, p_accept: accept }));
export const masterDecide = async (memberId, approve) =>
  ok(await supabase.rpc('master_decide_npc', { p_member: memberId, p_approve: approve }));
export const leaveParty = async (memberId) => ok(await supabase.rpc('leave_party', { p_member: memberId }));
export const myInvites = async () =>
  ok(await supabase.from('party_members').select('id,status,party_id,character_id,parties(name),characters(name,category,is_npc)').eq('status', 'invited'));
export const pendingNpcs = async () =>
  ok(await supabase.from('party_members').select('id,status,party_id,character_id,parties(name),characters(name,category)').eq('status', 'pending_master'));

// ---------- tempo real ----------
/** specs: [{table, filter?, event?}] → chama cb(payload) em qualquer mudança. Retorna função para cancelar. */
export function subscribe(name, specs, cb) {
  let ch = supabase.channel(`${name}-${Math.random().toString(36).slice(2, 8)}`);
  specs.forEach((s) => {
    const cfg = { event: s.event || '*', schema: 'public', table: s.table };
    if (s.filter) cfg.filter = s.filter;
    ch = ch.on('postgres_changes', cfg, cb);
  });
  ch.subscribe();
  return () => { supabase.removeChannel(ch); };
}

// ---------- sistema (só o mestre altera) ----------
export const setSystem = async (id, patch) => ok(await supabase.rpc('set_system', { p_id: id, p_patch: patch }));

// ---------- loja ----------
export const shopOverview = async (charId) => ok(await supabase.rpc('shop_overview', { p_char: charId }));
export const buyItem = async (charId, itemId, qty = 1) => ok(await supabase.rpc('buy_item', { p_char: charId, p_item: itemId, p_qty: qty }));
export const listShopItems = async () => ok(await supabase.from('shop_items').select('*').order('sort').order('created_at'));
export async function saveShopItem(item) {
  const row = { name: item.name, description: item.description || '', image: item.image || '', price: Math.max(0, Math.floor(+item.price) || 0),
    stock: item.stock === '' || item.stock == null ? null : Math.max(0, Math.floor(+item.stock) || 0),
    max_per_player: item.max_per_player === '' || item.max_per_player == null ? null : Math.max(1, Math.floor(+item.max_per_player) || 1),
    kind: ['item', 'equipamento', 'habilidade'].includes(item.kind) ? item.kind : 'item', category: String(item.category || '').trim().slice(0, 40),
    skill_rank: item.skill_rank || 'F',
    active: item.active !== false, sort: Math.floor(+item.sort) || 0 };
  if (item.id) return ok(await supabase.from('shop_items').update(row).eq('id', item.id).select().single());
  return ok(await supabase.from('shop_items').insert(row).select().single());
}
export const deleteShopItem = async (id) => ok(await supabase.from('shop_items').delete().eq('id', id));

// ---------- cartas de aposta ----------
export const cardOdds = async (cardId, charId) => ok(await supabase.rpc('card_odds', { p_card: cardId, p_char: charId }));
export const cardGrimoire = async (charId) => ok(await supabase.rpc('card_grimoire', { p_char: charId }));
export const listPlayerSheets = async () => ok(await supabase.from('characters').select('id,name,owner_id').eq('is_npc', false).order('name'));
export async function listCardAccess(cardId) {
  const rows = await ok(await supabase.from('tarot_card_access').select('character_id').eq('card_id', cardId));
  return (rows || []).map((r) => r.character_id);
}
export async function setCardAccess(cardId, charIds) {
  await ok(await supabase.from('tarot_card_access').delete().eq('card_id', cardId));
  if (charIds.length) await ok(await supabase.from('tarot_card_access').insert(charIds.map((character_id) => ({ card_id: cardId, character_id }))));
}
/** Copia recompensas (todas ou só as indicadas) de uma carta para outra */
export async function copyRewards(fromCardId, toCardId, onlyIds) {
  let rows = await listRewards(fromCardId);
  if (onlyIds) rows = rows.filter((r) => onlyIds.includes(r.id));
  const copies = rows.map((r) => ({ card_id: toCardId, kind: r.kind, name: r.name, description: r.description, rarity: r.rarity, weight: r.weight, payload: r.payload }));
  if (copies.length) await ok(await supabase.from('tarot_rewards').insert(copies));
  return copies.length;
}
export const listCards = async () => ok(await supabase.from('tarot_cards').select('*').order('number').order('created_at'));
export async function saveCard(c) {
  const row = { number: Math.max(0, Math.floor(+c.number) || 0), name: c.name, description: c.description || '', image: c.image || '',
    price: Math.max(0, Math.floor(+c.price) || 0), active: c.active !== false,
    pity_lendario: Math.max(0, Math.floor(+(c.pity_lendario ?? 100)) || 0), pity_mitico: Math.max(0, Math.floor(+(c.pity_mitico ?? 0)) || 0), pity_visivel: c.pity_visivel !== false, access: c.access === 'selecionados' ? 'selecionados' : 'todos' };
  if (c.id) return ok(await supabase.from('tarot_cards').update(row).eq('id', c.id).select().single());
  return ok(await supabase.from('tarot_cards').insert(row).select().single());
}
export const deleteCard = async (id) => ok(await supabase.from('tarot_cards').delete().eq('id', id));
export const listRewards = async (cardId) => ok(await supabase.from('tarot_rewards').select('*').eq('card_id', cardId).order('weight', { ascending: false }));
export async function saveReward(r) {
  const row = { card_id: r.card_id, kind: r.kind, name: r.name, description: r.description || '', rarity: r.rarity,
    weight: Math.max(0.01, Number(r.weight) || 1), payload: r.payload || {} };
  if (r.id) return ok(await supabase.from('tarot_rewards').update(row).eq('id', r.id).select().single());
  return ok(await supabase.from('tarot_rewards').insert(row).select().single());
}
export const deleteReward = async (id) => ok(await supabase.from('tarot_rewards').delete().eq('id', id));
export const drawCard = async (charId, cardId) => ok(await supabase.rpc('draw_card', { p_char: charId, p_card: cardId }));
export const drawCards = async (charId, cardId, count) => ok(await supabase.rpc('draw_cards', { p_char: charId, p_card: cardId, p_count: count }));
export async function listDraws({ characterId, limit = 30 } = {}) {
  let q = supabase.from('tarot_draws').select('*').order('created_at', { ascending: false }).limit(limit);
  if (characterId) q = q.eq('character_id', characterId);
  return ok(await q);
}
export const useEvolution = async (charId, invId, skillId) => ok(await supabase.rpc('use_evolution', { p_char: charId, p_inv: invId, p_skill: skillId }));
