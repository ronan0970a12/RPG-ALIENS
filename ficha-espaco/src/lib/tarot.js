// Cartas de aposta: raridades, tipos de recompensa e a mesma regra de sorteio ponderado usada no servidor (draw_card).

export const RARITIES = [
  { id: 'comum', label: 'Comum', weight: 60 },
  { id: 'incomum', label: 'Incomum', weight: 25 },
  { id: 'raro', label: 'Raro', weight: 10 },
  { id: 'epico', label: 'Épico', weight: 4 },
  { id: 'lendario', label: 'Lendário', weight: 1 },
  { id: 'mitico', label: 'Mítico', weight: 0.5 },
  { id: 'secreto', label: 'Secreto', weight: 0.25 },
  { id: 'divino', label: 'Divino', weight: 0.1 },
];
/** Raridades que destacam o sorteio no histórico */
export const HIGH_RARITIES = ['epico', 'lendario', 'mitico', 'secreto', 'divino'];
export const rarityInfo = (id) => RARITIES.find((r) => r.id === id) || RARITIES[0];
/** Peso sugerido: quanto mais raro, menor (mais difícil de sair). */
export const defaultWeight = (rarity) => rarityInfo(rarity).weight;

export const REWARD_KINDS = [
  { id: 'nada', label: 'Nada (azar)' },
  { id: 'moedas', label: 'Moedas' },
  { id: 'item', label: 'Item' },
  { id: 'buff', label: 'Estado (BUFF/DEBUFF)' },
  { id: 'habilidade', label: 'Habilidade nova' },
  { id: 'evolucao', label: 'Evolução de habilidade' },
  { id: 'combo', label: 'Combinação (várias recompensas juntas)' },
];
/** Tipos que podem entrar dentro de uma Combinação */
export const PART_KINDS = REWARD_KINDS.filter((k) => !['nada', 'combo'].includes(k.id));
export const MAX_PARTS = 12;
export const kindLabel = (id) => REWARD_KINDS.find((k) => k.id === id)?.label || id;

/** Cartas a partir da 4ª (The Earth) trazem evoluções de habilidade. */
export const EVOLUTION_FROM = 4;
export const isEvolutionCard = (number) => Number(number) >= EVOLUTION_FROM;

const ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
export function roman(n) {
  let x = Math.floor(Number(n)) || 0;
  if (x <= 0) return '0';
  let out = '';
  for (const [v, s] of ROMAN) while (x >= v) { out += s; x -= v; }
  return out;
}

/** Chance (%) de cada recompensa de uma carta, somando 100. */
export function chances(rewards) {
  const total = rewards.reduce((a, r) => a + (Number(r.weight) > 0 ? Number(r.weight) : 0), 0);
  return rewards.map((r) => ({ id: r.id, pct: total > 0 ? ((Number(r.weight) > 0 ? Number(r.weight) : 0) / total) * 100 : 0 }));
}

/** Sorteio ponderado: r = rng()*total; vence quem acumular peso acima de r. */
export function pickReward(rewards, rng = Math.random) {
  const list = rewards.filter((r) => Number(r.weight) > 0);
  const total = list.reduce((a, r) => a + Number(r.weight), 0);
  if (total <= 0) return null;
  const r = rng() * total;
  let acc = 0;
  for (const rw of list) {
    acc += Number(rw.weight);
    if (r < acc) return rw;
  }
  return list[list.length - 1];
}

/** Campos extras (payload) de cada tipo de recompensa, para o formulário do mestre. */
export const PAYLOAD_FIELDS = {
  nada: [],
  moedas: [{ key: 'coins', label: 'Moedas ganhas', type: 'number' }],
  item: [{ key: 'qty', label: 'Quantidade', type: 'number' }],
  buff: [{ key: 'type', label: 'Tipo', type: 'select', options: [['buff', 'BUFF'], ['debuff', 'DEBUFF']] }, { key: 'duration', label: 'Duração (ex.: 3 turnos)', type: 'text' }],
  habilidade: [{ key: 'rank', label: 'Rank inicial', type: 'rank' }],
  evolucao: [{ key: 'from', label: 'De (rank)', type: 'rank' }, { key: 'to', label: 'Para (rank)', type: 'rank' }],
};

/** Limpa o payload de um tipo (números inteiros, lista de status válida). */
export function cleanPayload(kind, payload) {
  const pl = { ...(payload || {}) };
  ['coins', 'qty'].forEach((k) => { if (pl[k] !== undefined) pl[k] = Math.max(0, Math.floor(Number(pl[k])) || 0); });
  if (kind === 'buff') {
    pl.mods = (pl.mods || []).map((m) => ({ target: m.target, kind: m.kind === 'flat' ? 'flat' : 'pct', value: Number(m.value) || 0 })).filter((m) => m.target && m.value !== 0);
    ['attr', 'modKind', 'modValue'].forEach((k) => delete pl[k]);
  }
  if (kind === 'combo') {
    pl.parts = (pl.parts || []).slice(0, MAX_PARTS).filter((x) => PART_KINDS.some((k) => k.id === x.kind))
      .map((x) => ({ kind: x.kind, name: String(x.name || '').trim(), description: String(x.description || '').trim(), payload: cleanPayload(x.kind, x.payload) }));
  }
  return pl;
}
/** Resumo curto de uma recompensa, ex.: "Combinação: Buff + Evolução + Habilidade" */
export function rewardSummary(r) {
  if (r.kind !== 'combo') return kindLabel(r.kind);
  const parts = r.payload?.parts || [];
  return parts.length ? parts.map((x) => (PART_KINDS.find((k) => k.id === x.kind)?.label || x.kind).replace(/ \(.*\)/, '')).join(' + ') : 'Combinação vazia';
}

/** Cartas que já têm arte em public/cards/<número>.webp (as demais mostram só o selo 🎴). */
export const CARD_ART = [4];
export const cardArt = (n) => (CARD_ART.includes(Number(n)) ? `cards/${Number(n)}.webp` : '');

/** Máximo de cartas puxadas de uma vez */
export const MAX_SPINS = 10;
/** Quantas cartas o jogador consegue puxar com as moedas que tem (0 a 10). */
export const maxSpins = (coins, price) => {
  const p = Math.max(0, Number(price) || 0);
  const c = Math.max(0, Math.floor(Number(coins) || 0));
  return p === 0 ? MAX_SPINS : Math.min(MAX_SPINS, Math.floor(c / p));
};
export const clampSpins = (n, max = MAX_SPINS) => Math.max(1, Math.min(Math.floor(Number(n)) || 1, Math.max(1, max)));
/** Ordem de raridade (da mais rara para a mais comum), usada para destacar o melhor prêmio */
export const rarityRank = (id) => RARITIES.findIndex((r) => r.id === id);

/** "12,5%" / "0,1%" (até 2 casas, sem zeros sobrando) */
export const fmtChance = (n) => `${String(Math.round((Number(n) || 0) * 100) / 100).replace('.', ',')}%`;

/** Raridades cuja chance o jogador não vê (aparecem como "???") */
export const HIDDEN_ODDS = ['secreto', 'divino'];
/** Linhas da tabela de chances: as visíveis vindas do servidor + Secreto/Divino sempre como "???" (mesmo que a carta não tenha) */
export function oddsRows(odds) {
  const rows = (odds || []).filter((o) => !HIDDEN_ODDS.includes(o.rarity)).map((o) => ({ rarity: o.rarity, chance: o.chance }));
  const hidden = HIDDEN_ODDS.map((rarity) => ({ rarity, chance: null }));
  const nada = rows.filter((r) => r.rarity === 'nada');
  return [...rows.filter((r) => r.rarity !== 'nada'), ...hidden, ...nada];
}

export const SHOP_KINDS = [{ id: 'item', label: 'Item', icon: '🎒' }, { id: 'equipamento', label: 'Equipamento', icon: '⚔️' }, { id: 'habilidade', label: 'Habilidade', icon: '✨' }];
export const shopKind = (id) => SHOP_KINDS.find((k) => k.id === id) || SHOP_KINDS[0];

/** Texto de um aviso do servidor sobre o resultado do giro */
export function noteText(n) {
  const nm = n?.name ? `“${n.name}”` : '';
  if (n?.type === 'skill_dup') return `Você já tinha a habilidade ${nm}: ela não foi adicionada de novo.`;
  if (n?.type === 'buff_refused') return `O estado ${nm} não contou: você já tem um de raridade igual ou maior vindo desta carta.`;
  if (n?.type === 'buff_replaced') return `O estado ${nm} substituiu um de raridade menor vindo desta carta.`;
  return '';
}
export const guaranteedText = (g) => (g === 'mitico' ? 'Garantia de Mítico ativada!' : g === 'lendario' ? 'Garantia de Lendário ativada!' : g === 'epico' ? 'Garantia do giro de 10: Épico ou melhor!' : '');
/** Pontuação para ordenar a revelação (azar < comum < … < divino) */
export const rewardScore = (r) => (r?.kind === 'nada' ? -1 : Math.max(0, rarityRank(r?.rarity)));
/** Ordem de revelação: do menos raro para o mais raro (o melhor vem por último) */
export const revealOrder = (list) => [...(list || [])].sort((a, b) => rewardScore(a) - rewardScore(b));
/** Todos os avisos de uma lista de recompensas, sem repetir texto igual */
export const allNotes = (list) => [...new Set((list || []).flatMap((r) => (r.notes || []).map(noteText)).filter(Boolean))];
