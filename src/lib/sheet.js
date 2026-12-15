// Regras da ficha: categorias, campos, barras, listas e valores padrão.
import { EFFECT_CATALOG, effectIcon } from './effects.js';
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
  { key: 'equipamentos', label: 'Equipamentos', one: 'Equipamento', extra: 'Qtd. / tipo', photo: true },
  { key: 'skills', label: 'Skills', one: 'Skill', extra: 'Custo', rank: true, photo: true },
  { key: 'talentos', label: 'Talentos', one: 'Talento', extra: 'Custo', rank: true, photo: true },
  { key: 'mutacoes', label: 'Mutações', one: 'Mutação', extra: 'Estágio' },
  { key: 'anotacoes', label: 'Anotações', one: 'Anotação', extra: '' },
  { key: 'historico', label: 'Histórico', one: 'Registro', extra: '' },
];

// Ranks das habilidades (a evolução sobe um degrau: F -> E -> D ...)
export const RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S'];
export const nextRank = (r) => RANKS[Math.min(RANKS.length - 1, Math.max(0, RANKS.indexOf(r)) + 1)];

// Estados atuais (só o mestre adiciona): BUFF (bom) ou DEBUFF (ruim)
export const EFFECT_TYPES = [{ id: 'buff', label: 'BUFF' }, { id: 'debuff', label: 'DEBUFF' }];
export const EFFECT_PRESETS = [...new Set([...EFFECT_CATALOG.map((c) => c[1]), 'Envenenado', 'Cansaço', 'Fadiga', 'Exaustão', 'Sobrecarga', 'Terror', 'Desespero'])];
const foldName = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Qual atributo um efeito costuma afetar (sugestão automática; o mestre pode trocar no formulário)
const ATTR_RULES = [
  ['mental', /concentra|esper|mental|terror|desespero|alucina|paranoi|confus|medo|panico|sanidade|loucura|foco mental/],
  ['foco', /alcance|perfura|ricochet|critic|mira|projetil|precisao|pontaria/],
  ['fisico', /forca|resist|velocidade|agilidade|acelera|fisico|defesa|fraqueza|lentidao|adrenalina|inquebr|leveza|paralisia|fadiga|cansaco|exaust|sobrecarga|vulneravel/],
];
export const effectAttr = (name) => {
  const n = foldName(name);
  const hit = ATTR_RULES.find(([, re]) => re.test(n));
  return hit ? hit[0] : '';
};
// Alvos que um efeito pode alterar: atributos (valor real) e barras (valor máximo)
export const MOD_TARGETS = [
  { key: 'fisico', label: 'Físico', group: 'attr' }, { key: 'foco', label: 'Foco', group: 'attr' }, { key: 'mental', label: 'Mental', group: 'attr' },
  { key: 'resistencia', label: 'Resistência', group: 'bar' }, { key: 'mana', label: 'Mana', group: 'bar' },
  { key: 'sangue', label: 'Sangue', group: 'bar' }, { key: 'insanidade', label: 'Insanidade', group: 'bar' },
];
const TARGET_KEYS = MOD_TARGETS.map((t) => t.key);
export const targetLabel = (k) => MOD_TARGETS.find((t) => t.key === k)?.label || k;
/** Lista de mudanças [{target, kind:'pct'|'flat', value (com sinal)}] de um efeito (aceita o formato antigo attr/mod) */
export const effectMods = (e) => {
  if (!e) return [];
  if (Array.isArray(e.mods)) {
    return e.mods.map((m) => ({ target: m?.target, kind: m?.kind === 'flat' ? 'flat' : 'pct', value: Number(m?.value) || 0 })).filter((m) => TARGET_KEYS.includes(m.target) && m.value !== 0);
  }
  if (e.mod && e.attr) {
    const target = e.attr === 'auto' ? effectAttr(e.name) : e.attr;
    const v = Number(e.mod.value) || 0;
    if (TARGET_KEYS.includes(target) && v) return [{ target, kind: e.mod.kind === 'flat' ? 'flat' : 'pct', value: e.type === 'buff' ? v : -v }];
  }
  return [];
};
export const newEffect = ({ type = 'debuff', name = '', desc = '', duration = '', mods } = {}) => {
  const e = { id: makeId(), type, name, desc, duration, source: 'mestre' };
  const list = effectMods({ mods: Array.isArray(mods) ? mods : [] });
  if (list.length) e.mods = list;
  return e;
};
export const fmtMod = (m) => `${m.value > 0 ? '+' : '−'}${Math.abs(m.value)}${m.kind === 'flat' ? ' pts' : '%'} ${targetLabel(m.target)}`;
/** Descrição curta de todas as mudanças, ex.: "+10% Físico, −5 pts Mana" */
export const modLabel = (e) => effectMods(e).map(fmtMod).join(', ');
const applyMods = (base, effects, target) => {
  let pct = 0; let flat = 0;
  (effects || []).forEach((e) => effectMods(e).forEach((m) => { if (m.target !== target) return; if (m.kind === 'flat') flat += m.value; else pct += m.value; }));
  return Math.round(base * (1 + pct / 100) + flat);
};
/** Valores reais dos atributos com todos os efeitos: base × (1 + Σ%/100) + Σ pontos */
export const effectiveAttrs = (data) => {
  const out = {};
  ATTR_KEYS.forEach((k) => { out[k] = Math.max(0, applyMods(Number(data?.attrs?.[k]) || 0, data?.effects, k)); });
  return out;
};
/** Barras com o valor máximo já alterado pelos efeitos (o atual só é limitado a esse máximo na exibição; o mestre edita o base) */
export const effectiveBars = (data) => {
  const out = {};
  BARS.forEach((b) => {
    const bar = data?.bars?.[b.key] || { cur: 0, max: 1 };
    const max = Math.max(1, applyMods(Number(bar.max) || 1, data?.effects, b.key));
    out[b.key] = { ...bar, cur: Math.min(bar.cur, max), max };
  });
  return out;
};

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

/** Estados visuais especiais de cada barra (letras a, b, c… = imagens 9, 10, 11… em public/Bar/<barra>/). Ativados por DEBUFFs com certos nomes. */
export const BAR_SPECIALS = {
  sangue: { a: 'Sangramento', b: 'Veneno necrosante', c: 'Veneno', d: 'Vulnerável', e: 'Infecção', f: 'Queimadura', g: 'Hemorragia', h: 'Derretimento', i: 'Sangue quente' },
  mana: { a: 'Silêncio', b: 'Crítico', c: 'Corrupção', d: 'Mana drenada' },
  insanidade: { a: 'Colapso', b: 'Insanidade', c: 'Desespero', d: 'Terror', e: 'Ganho de insanidade', f: 'Alucinação' },
  resistencia: { a: 'Cansaço', b: 'Exaustão', c: 'Sobrecarga', d: 'Fadiga', e: 'Fraqueza', f: 'Paralisia', g: 'Lentidão', h: 'Atordoado', i: 'Sono', j: 'Calor extremo', k: 'Cegueira' },
};
// letra do estado -> número do arquivo public/Bar/<barra>/<n>.webp (a = 9, b = 10, …)
const SPECIAL_INDEX = Object.fromEntries([...'abcdefghijk'].map((l, i) => [l, 9 + i]));
const fold = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Nome do DEBUFF (sem acento/maiúscula) -> estado especial por barra
const DEBUFF_RULES = [
  [/necro|putref|apodrec/, { sangue: 'b' }],
  [/envenen|veneno|toxic|intoxic/, { sangue: 'c' }],
  [/infec/, { sangue: 'e' }],
  [/vulneravel|vulnerabilidade/, { sangue: 'd' }],
  [/sangr|ferid/, { sangue: 'a' }],
  [/hemorrag/, { sangue: 'g' }],
  [/queima|\bchamas?\b|flame|incend|fogo/, { sangue: 'f' }],
  [/derret/, { sangue: 'h' }],
  [/sangue quente|febre/, { sangue: 'i' }],
  [/silenc/, { mana: 'a' }],
  [/corrup|corromp|maldi|amaldic/, { mana: 'c' }],
  [/dren|sugad|diminuicao de mana/, { mana: 'd' }],
  [/colapso/, { insanidade: 'a' }],
  [/panico|loucur|trauma/, { insanidade: 'b' }],
  [/desesper|pavor/, { insanidade: 'c' }],
  [/terror/, { insanidade: 'd' }],
  [/insanidade/, { insanidade: 'e' }],
  [/alucin|paranoi/, { insanidade: 'f' }],
  [/cansa/, { resistencia: 'a' }],
  [/exaust|esgot/, { resistencia: 'b' }],
  [/sobrecarg/, { resistencia: 'c' }],
  [/fadiga/, { resistencia: 'd' }],
  [/fraquez/, { resistencia: 'e' }],
  [/paralis/, { resistencia: 'f' }],
  [/lentid|lento/, { resistencia: 'g' }],
  [/atordo/, { resistencia: 'h' }],
  [/\bsono\b|sonolen|dorm|zzz/, { resistencia: 'i' }],
  [/calor|superaquec|hipertermia|insolac/, { resistencia: 'j' }],
  [/cegueir|cerqueir|\bcego\b/, { resistencia: 'k' }],
];
// Se houver mais de um DEBUFF na mesma barra, vale o primeiro desta lista (do mais grave ao menos grave)
const SPECIAL_PRIORITY = {
  sangue: ['b', 'h', 'c', 'g', 'e', 'f', 'i', 'a', 'd'],
  mana: ['b', 'c', 'a', 'd'],
  insanidade: ['b', 'd', 'c', 'a', 'e', 'f'],
  resistencia: ['f', 'b', 'c', 'h', 'k', 'j', 'i', 'e', 'd', 'g', 'a'],
};
// Gravidade de cada estado (1 leve, 2 média, 3 grave; sem número = 1). Um BUFF só "segura" a barra se for MAIOR que a gravidade.
const SPECIAL_SEVERITY = {
  sangue: { a: 1, d: 1, f: 1, i: 1, c: 2, e: 2, g: 2, b: 3, h: 3 },
  mana: { d: 1, a: 2, c: 3 },
  insanidade: { f: 1, b: 2, e: 2, a: 3, c: 3, d: 3 },
  resistencia: { a: 1, d: 1, g: 1, e: 2, h: 2, i: 2, j: 2, k: 2, b: 3, c: 3, f: 3 },
};
// BUFF (nome sem acento/maiúscula) -> força por barra. Se a força for maior que a do DEBUFF, a barra mantém a imagem normal (o BUFF prevalece).
const BUFF_RULES = [
  [/regeneracao de sangue menor/, { sangue: 1 }],
  [/regeneracao de sangue/, { sangue: 2 }],
  [/aumento de sangue|buff de saude/, { sangue: 2 }],
  [/regeneracao de mana menor/, { mana: 1 }],
  [/regeneracao de mana/, { mana: 2 }],
  [/aumento de mana|buff de mana/, { mana: 2 }],
  [/regeneracao de resistencia/, { resistencia: 2 }],
  [/aumento de resistencia|buff (de )?resistencia/, { resistencia: 2 }],
  [/perda de insanidade|buff mental/, { insanidade: 2 }],
];
/** Qual estado especial ('a'|'b'|'c'|'') uma barra assume pelos DEBUFFs ativos. */
/** Com DEBUFF de Desespero/Terror/Pavor o jogador só enxerga a % da Mana (só visual: o mestre vê tudo e os valores reais não mudam). */
export const FEAR_RE = /desesper|terror|pavor/;
export const fearActive = (effects) => (effects || []).some((e) => e?.type === 'debuff' && FEAR_RE.test(fold(e.name)));
export const barHidden = (barKey, effects) => barKey !== 'mana' && fearActive(effects);

function barDuel(barKey, effects) {
  const found = new Set();
  let boost = 0; let buff = null;
  (effects || []).forEach((e) => {
    const n = fold(e?.name);
    if (e?.type === 'buff') {
      const r = BUFF_RULES.find(([re]) => re.test(n));
      if (r && r[1][barKey] && r[1][barKey] > boost) { boost = r[1][barKey]; buff = e; }
      return;
    }
    if (e?.type !== 'debuff') return;
    DEBUFF_RULES.forEach(([re, map]) => { if (map[barKey] && re.test(n)) found.add(map[barKey]); });
  });
  const sev = SPECIAL_SEVERITY[barKey] || {};
  const special = (SPECIAL_PRIORITY[barKey] || ['b', 'c', 'a']).find((st) => found.has(st) && (sev[st] || 1) >= boost) || '';
  // BUFF mais forte que o(s) DEBUFF(s): a imagem do BUFF fica como principal
  const buffWins = !special && buff;
  return { special, buff: buffWins ? buff : null };
}
/** Qual estado especial ('a'|'b'|'c'…|'') uma barra assume pelos DEBUFFs ativos (vazio se um BUFF mais forte prevalecer). */
export function barSpecial(barKey, effects) { return barDuel(barKey, effects).special; }
/** BUFF que prevalece sobre o(s) DEBUFF(s) da barra: { name, icon } ou null. O ícone é o do próprio BUFF (public/fx). */
export function barBuffWinner(barKey, effects) {
  const { buff } = barDuel(barKey, effects);
  const icon = buff ? effectIcon(buff.name) : '';
  return buff && icon ? { name: buff.name, icon } : null;
}
/** Índice da imagem (0..19): 100, 90, 75, 50, 25, 10, 5, 1, 0 (0 a 8) e os especiais por DEBUFF (9 a 19). Qualquer valor > 0 nunca mostra "vazio". */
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
