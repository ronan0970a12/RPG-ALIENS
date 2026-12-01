// Regras da ficha: categorias, campos, barras, listas e valores padrão.
import { ATTR_KEYS } from './dice.js';

export const CATEGORIES = [
  { id: 'humano', label: 'Humano', plural: 'Humanos', race: 'Humano', icon: '🧑‍🚀' },
  { id: 'alien', label: 'Alien', plural: 'Aliens', race: 'Alien', icon: '👽' },
  { id: 'predador', label: 'Predador Apex', plural: 'Predadores Apex', race: 'Predador Apex', icon: '🎯' },
  { id: 'outros', label: 'Outros', plural: 'Outros', race: '', icon: '✦' },
];
export const catInfo = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[0];

// Ordem pedida: Insanidade, Sangue, Mana, Resistência
export const BARS = [
  { key: 'insanidade', label: 'Insanidade', cur: 0, max: 100, tone: 'madness', inverted: true },
  { key: 'sangue', label: 'Sangue', cur: 30, max: 30, tone: 'blood' },
  { key: 'mana', label: 'Mana', cur: 10, max: 10, tone: 'mana' },
  { key: 'resistencia', label: 'Resistência', cur: 15, max: 15, tone: 'res' },
];

export const ATTRS = ATTR_KEYS.map((k) => ({ key: k, label: { fisico: 'Físico', foco: 'Foco', mental: 'Mental' }[k] }));

export const LISTS = [
  { key: 'equipamentos', label: 'Equipamentos', one: 'Equipamento', extra: 'Qtd. / tipo' },
  { key: 'skills', label: 'Skills', one: 'Skill', extra: 'Custo', rank: true },
  { key: 'talentos', label: 'Talentos', one: 'Talento', extra: 'Custo', rank: true },
  { key: 'mutacoes', label: 'Mutações', one: 'Mutação', extra: 'Estágio' },
  { key: 'anotacoes', label: 'Anotações', one: 'Anotação', extra: '' },
  { key: 'historico', label: 'Histórico', one: 'Registro', extra: '' },
];

// Ranks das habilidades (a evolução sobe um degrau: F -> E -> D ...)
export const RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S'];
export const nextRank = (r) => RANKS[Math.min(RANKS.length - 1, Math.max(0, RANKS.indexOf(r)) + 1)];

// Estados atuais (só o mestre adiciona): BUFF (bom) ou DEBUFF (ruim)
export const EFFECT_TYPES = [{ id: 'buff', label: 'BUFF' }, { id: 'debuff', label: 'DEBUFF' }];
export const EFFECT_PRESETS = ['Fraqueza', 'Veneno', 'Veneno necrosante', 'Envenenado', 'Sangramento', 'Vulnerável', 'Cansaço', 'Fadiga', 'Exaustão', 'Sobrecarga', 'Terror', 'Desespero', 'Infecção', 'Paralisia', 'Queimadura'];
export const newEffect = ({ type = 'debuff', name = '', desc = '', duration = '' } = {}) => ({ id: makeId(), type, name, desc, duration, source: 'mestre' });

// Dados que só o mestre altera (o servidor desfaz tentativas do player)
export const PROTECTED_KEYS = ['bars', 'attrs', 'attrMax', 'effects', 'coins', 'inventory'];
export const pickProtected = (data) => {
  const o = {};
  PROTECTED_KEYS.forEach((k) => { if (data && data[k] !== undefined) o[k] = data[k]; });
  return o;
};
export const stripProtected = (data) => {
  const o = { ...(data || {}) };
  PROTECTED_KEYS.forEach((k) => delete o[k]);
  return o;
};
export const sameUnprotected = (a, b) => JSON.stringify(stripProtected(a)) === JSON.stringify(stripProtected(b));

/** Porcentagem inteira (0–100) que o player enxerga no lugar do valor real. */
/** % com sinal (pode ser 0 ou negativo quando a barra passa de 0; no máximo 100). */
export const pctSigned = (cur, max) => (max > 0 ? Math.min(100, Math.round((cur / max) * 100)) || 0 : 0);
export const BAR_MIN = -999999;
export const pct = (cur, max) => (max > 0 ? Math.max(0, Math.min(100, Math.round((cur / max) * 100))) : 0);

/** Estados visuais especiais de cada barra (a, b, c = 3 últimas imagens). Ativados por DEBUFFs com certos nomes. */
export const BAR_SPECIALS = {
  sangue: { a: 'Sangramento', b: 'Veneno necrosante', c: 'Veneno', d: 'Vulnerável', e: 'Infecção' },
  mana: { a: 'Dano', b: 'Crítico', c: 'Envenenado' },
  insanidade: { a: 'Colapso', b: 'Insanidade', c: 'Desespero', d: 'Terror' },
  resistencia: { a: 'Cansaço', b: 'Exaustão', c: 'Sobrecarga', d: 'Fadiga', e: 'Fraqueza', f: 'Paralisia' },
};
// letra do estado -> número do arquivo public/bars/<barra>-<n>.webp
const SPECIAL_INDEX = { a: 9, b: 10, c: 11, d: 12, e: 13, f: 14 };
const fold = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Nome do DEBUFF (sem acento/maiúscula) -> estado especial por barra
const DEBUFF_RULES = [
  [/necro|putref|apodrec/, { sangue: 'b' }],
  [/envenen|veneno|toxic|intoxic/, { sangue: 'c' }],
  [/infec/, { sangue: 'e' }],
  [/vulneravel/, { sangue: 'd' }],
  [/sangr|hemorrag|ferid|queima/, { sangue: 'a' }],
  [/silenc|dren|sugad/, { mana: 'a' }],
  [/corromp|maldi|amaldic/, { mana: 'c' }],
  [/colapso/, { insanidade: 'a' }],
  [/panico|loucur|trauma|alucin/, { insanidade: 'b' }],
  [/desesper|pavor/, { insanidade: 'c' }],
  [/terror/, { insanidade: 'd' }],
  [/cansa/, { resistencia: 'a' }],
  [/exaust|esgot/, { resistencia: 'b' }],
  [/sobrecarg/, { resistencia: 'c' }],
  [/fadiga/, { resistencia: 'd' }],
  [/fraquez/, { resistencia: 'e' }],
  [/paralis/, { resistencia: 'f' }],
];
// Se houver mais de um DEBUFF na mesma barra, vale o primeiro desta lista (do mais grave ao menos grave)
const SPECIAL_PRIORITY = {
  sangue: ['b', 'c', 'e', 'a', 'd'],
  mana: ['b', 'c', 'a'],
  insanidade: ['b', 'd', 'c', 'a'],
  resistencia: ['f', 'b', 'c', 'e', 'd', 'a'],
};
/** Qual estado especial ('a'|'b'|'c'|'') uma barra assume pelos DEBUFFs ativos. */
/** Com DEBUFF de Desespero/Terror/Pavor o jogador só enxerga a % da Mana (só visual: o mestre vê tudo e os valores reais não mudam). */
export const FEAR_RE = /desesper|terror|pavor/;
export const fearActive = (effects) => (effects || []).some((e) => e?.type === 'debuff' && FEAR_RE.test(fold(e.name)));
export const barHidden = (barKey, effects) => barKey !== 'mana' && fearActive(effects);

export function barSpecial(barKey, effects) {
  const found = new Set();
  (effects || []).forEach((e) => {
    if (e?.type !== 'debuff') return;
    const n = fold(e.name);
    DEBUFF_RULES.forEach(([re, map]) => { if (map[barKey] && re.test(n)) found.add(map[barKey]); });
  });
  return (SPECIAL_PRIORITY[barKey] || ['b', 'c', 'a']).find((s) => found.has(s)) || '';
}
/** Índice da imagem (0..14): 100, 90, 75, 50, 25, 10, 5, 1, 0 (0 a 8) e os especiais por DEBUFF (9 a 14). Qualquer valor > 0 nunca mostra "vazio". */
export function barImageIndex(bar, inverted = false) {
  if (SPECIAL_INDEX[bar.state]) return SPECIAL_INDEX[bar.state];
  // Barra invertida (Insanidade): 0 é bom (imagem "cheia"), no máximo é ruim (imagem "vazia")
  const cur = inverted ? bar.max - bar.cur : bar.cur;
  if (!(cur > 0) || !(bar.max > 0)) return 8;
  const r = (cur / bar.max) * 100;
  if (r >= 100) return 0;
  if (r >= 90) return 1;
  if (r >= 75) return 2;
  if (r >= 50) return 3;
  if (r >= 25) return 4;
  if (r >= 10) return 5;
  if (r >= 5) return 6;
  return 7;
}

export const INFO_FIELDS = [
  { key: 'name', label: 'Nome', required: true },
  { key: 'race', label: 'Raça' },
  { key: 'age', label: 'Idade' },
  { key: 'height', label: 'Altura' },
  { key: 'weight', label: 'Peso' },
  { key: 'professions', label: 'Profissões' },
  { key: 'rank', label: 'Hierarquia / Rank' },
  { key: 'player', label: 'Player' },
  { key: 'birth', label: 'Data de nascimento', placeholder: '00/00/0000' },
  { key: 'birthPlace', label: 'Local de nascimento' },
];

/** Só a categoria "Outros" deixa o jogador escrever a raça; nas demais ela vem da categoria. */
export const raceEditable = (category) => category === 'outros';

export const infoFieldsFor = (category) =>
  INFO_FIELDS.map((f) => (f.key === 'race' ? { ...f, readOnly: !raceEditable(category), required: raceEditable(category), label: raceEditable(category) ? 'Raça (escreva a sua)' : 'Raça' } : f));

export const effectiveRace = (sheet, category) => (raceEditable(category) ? sheet.info.race || '' : catInfo(category).race);

export const makeId = () =>
  (globalThis.crypto?.randomUUID?.() ?? `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

export const clamp = (n, min, max) => Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));

export function newSheet(category = 'humano', player = '') {
  const bars = {};
  BARS.forEach((b) => (bars[b.key] = { cur: b.cur, max: b.max }));
  const lists = {};
  LISTS.forEach((l) => (lists[l.key] = []));
  return {
    v: 1,
    info: {
      name: '', race: raceEditable(category) ? '' : catInfo(category).race, age: '', height: '', weight: '',
      professions: '', rank: '', player, birth: '', birthPlace: '',
    },
    photos: ['', ''],
    photoAdjust: [{ x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: 1 }],
    bars,
    attrs: { fisico: 0, foco: 0, mental: 0 },
    attrMax: { fisico: 20, foco: 20, mental: 20 },
    effects: [],
    coins: 0,
    inventory: [],
    lists,
    shortcuts: [],
    card: { title: '', lang: 'none', altName: '', altCustom: false, color: '#4a0a40', frame: '#e00000', rim: '#c9c9d3' },
  };
}

/** Completa campos que faltem (ficha antiga, importada ou editada à mão). */
export function normalizeSheet(raw, category = 'humano') {
  const base = newSheet(category);
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = {
    ...base,
    ...r,
    info: { ...base.info, ...(r.info || {}) },
    photos: [r.photos?.[0] || '', r.photos?.[1] || ''],
    photoAdjust: [0, 1].map((i) => ({ ...base.photoAdjust[i], ...(r.photoAdjust?.[i] || {}) })),
    attrs: { ...base.attrs, ...(r.attrs || {}) },
    attrMax: { ...base.attrMax, ...(r.attrMax || {}) },
    effects: Array.isArray(r.effects) ? r.effects : [],
    coins: Number.isFinite(+r.coins) ? Math.max(0, Math.floor(+r.coins)) : 0,
    inventory: Array.isArray(r.inventory) ? r.inventory : [],
    shortcuts: Array.isArray(r.shortcuts) ? r.shortcuts : [],
    card: { ...base.card, ...(r.card || {}) },
    bars: {},
    lists: {},
  };
  BARS.forEach((b) => {
    const x = r.bars?.[b.key] || {};
    const max = Number.isFinite(+x.max) && +x.max >= 0 ? +x.max : b.max;
    const cur = Number.isFinite(+x.cur) ? +x.cur : b.cur;
    out.bars[b.key] = { cur: clamp(cur, BAR_MIN, Math.max(max, 0)), max };
  });
  LISTS.forEach((l) => (out.lists[l.key] = Array.isArray(r.lists?.[l.key]) ? r.lists[l.key] : []));
  ATTRS.forEach((a) => {
    out.attrs[a.key] = Number.isFinite(+out.attrs[a.key]) ? +out.attrs[a.key] : 0;
    const m = Math.floor(+out.attrMax[a.key]);
    out.attrMax[a.key] = Number.isFinite(m) && m > 0 ? m : 20;
  });
  delete out.conditions; // substituído pelos estados (BUFF/DEBUFF) do mestre
  if (!raceEditable(category)) out.info.race = catInfo(category).race;
  return out;
}

/** Ajusta uma barra: atual nunca passa de 0..máximo. */
export function adjustBar(bar, delta) {
  return { ...bar, cur: clamp(bar.cur + delta, BAR_MIN, bar.max) };
}
export function setBarMax(bar, max) {
  const m = Math.max(0, Math.floor(max) || 0);
  return { ...bar, cur: Math.min(bar.cur, m), max: m };
}

export function listCounts(sheet) {
  const c = {};
  LISTS.forEach((l) => (c[l.key] = sheet.lists[l.key]?.length || 0));
  return c;
}

export function validateSheet(sheet, category) {
  const errors = [];
  if (!sheet.info.name?.trim()) errors.push('Informe o nome do personagem.');
  if (raceEditable(category) && !sheet.info.race?.trim()) errors.push('Em "Outros", escreva a raça.');
  return errors;
}

// ---------- exportar / importar ----------
export function exportSheet(character) {
  return JSON.stringify({ app: 'ficha-espaco', version: 1, category: character.category, name: character.name, data: character.data }, null, 2);
}
export function parseImport(text) {
  let obj;
  try { obj = JSON.parse(text); } catch { throw new Error('Arquivo inválido (não é JSON).'); }
  if (!obj || obj.app !== 'ficha-espaco' || !obj.data) throw new Error('Esse arquivo não é uma ficha deste app.');
  const category = CATEGORIES.some((c) => c.id === obj.category) ? obj.category : 'humano';
  return { category, data: normalizeSheet(obj.data, category) };
}

// ---------- listas ----------
export const newItem = (listKey) => {
  const it = { id: makeId(), name: '', extra: '', desc: '', photo: '' };
  if (LISTS.find((l) => l.key === listKey)?.rank) it.rank = 'F';
  return it;
};
export function moveItem(arr, index, dir) {
  const j = index + dir;
  if (j < 0 || j >= arr.length) return arr;
  const copy = arr.slice();
  [copy[index], copy[j]] = [copy[j], copy[index]];
  return copy;
}
export function filterItems(arr, q) {
  const s = String(q || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  if (!s) return arr.map((it, i) => ({ it, i }));
  return arr.map((it, i) => ({ it, i })).filter(({ it }) =>
    `${it.name} ${it.extra} ${it.desc}`.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(s));
}
