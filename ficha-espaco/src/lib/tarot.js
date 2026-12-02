// Cartas de aposta: raridades, tipos de recompensa e a mesma regra de sorteio ponderado usada no servidor (draw_card).

export const RARITIES = [
  { id: 'comum', label: 'Comum', weight: 60 },
  { id: 'incomum', label: 'Incomum', weight: 25 },
  { id: 'raro', label: 'Raro', weight: 10 },
  { id: 'epico', label: 'Épico', weight: 4 },
  { id: 'lendario', label: 'Lendário', weight: 1 },
];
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
];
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
  buff: [{ key: 'type', label: 'Tipo', type: 'select', options: [['buff', 'BUFF'], ['debuff', 'DEBUFF']] }, { key: 'duration', label: 'Duração (ex.: 3 turnos)', type: 'text' },
    { key: 'attr', label: 'Afeta o atributo', type: 'select', options: [['auto', 'Automático (pelo nome)'], ['fisico', 'Físico'], ['foco', 'Foco'], ['mental', 'Mental'], ['', 'Nenhum']] },
    { key: 'modKind', label: 'Valor em', type: 'select', options: [['pct', '% do atributo'], ['flat', 'Pontos']] },
    { key: 'modValue', label: 'Valor (0 = sem bônus)', type: 'number' }],
  habilidade: [{ key: 'rank', label: 'Rank inicial', type: 'rank' }],
  evolucao: [{ key: 'from', label: 'De (rank)', type: 'rank' }, { key: 'to', label: 'Para (rank)', type: 'rank' }],
};
