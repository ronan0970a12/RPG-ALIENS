import test from 'node:test';
import assert from 'node:assert/strict';
import { chances, pickReward, defaultWeight, roman, isEvolutionCard, RARITIES } from '../src/lib/tarot.js';

const rewards = [
  { id: 'a', weight: 60 }, { id: 'b', weight: 30 }, { id: 'c', weight: 9 }, { id: 'd', weight: 1 },
];

test('raridades mais raras têm peso menor', () => {
  const w = RARITIES.map((r) => defaultWeight(r.id));
  assert.deepEqual(w, [...w].sort((x, y) => y - x));
  assert.ok(defaultWeight('lendario') < defaultWeight('comum'));
});
test('chances somam 100%', () => {
  const c = chances(rewards);
  assert.ok(Math.abs(c.reduce((a, x) => a + x.pct, 0) - 100) < 1e-9);
  assert.equal(c[3].pct, 1);
});
test('sorteio ponderado respeita as faixas', () => {
  assert.equal(pickReward(rewards, () => 0).id, 'a');
  assert.equal(pickReward(rewards, () => 0.59).id, 'a');
  assert.equal(pickReward(rewards, () => 0.6).id, 'b');
  assert.equal(pickReward(rewards, () => 0.89).id, 'b');
  assert.equal(pickReward(rewards, () => 0.9).id, 'c');
  assert.equal(pickReward(rewards, () => 0.99).id, 'd');
  assert.equal(pickReward([], () => 0.5), null);
  assert.equal(pickReward([{ id: 'x', weight: 0 }], () => 0.5), null);
});
test('na prática, o raro sai bem menos que o comum (10 mil sorteios)', () => {
  let seed = 12345;
  const rng = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const count = { a: 0, d: 0 };
  for (let i = 0; i < 10000; i++) { const r = pickReward(rewards, rng); if (count[r.id] !== undefined) count[r.id]++; }
  assert.ok(count.a > 5500 && count.a < 6500, `comum ${count.a}`);
  assert.ok(count.d > 40 && count.d < 200, `lendário ${count.d}`);
});
test('algarismos romanos e cartas de evolução (a partir da 4ª)', () => {
  assert.equal(roman(4), 'IV');
  assert.equal(roman(14), 'XIV');
  assert.equal(roman(0), '0');
  assert.equal(isEvolutionCard(3), false);
  assert.equal(isEvolutionCard(4), true);
  assert.equal(isEvolutionCard(9), true);
});

import { REWARD_KINDS, PART_KINDS, cleanPayload, rewardSummary, HIGH_RARITIES } from '../src/lib/tarot.js';
test('raridades Mítico, Secreto e Divino existem e são mais raras que Lendário', () => {
  const ids = RARITIES.map((r) => r.id);
  for (const id of ['mitico', 'secreto', 'divino']) assert.ok(ids.includes(id) && HIGH_RARITIES.includes(id), id);
  assert.ok(defaultWeight('divino') < defaultWeight('secreto') && defaultWeight('secreto') < defaultWeight('mitico') && defaultWeight('mitico') < defaultWeight('lendario'));
});
test('combinação: partes limpas, sem aninhar combinação e com resumo', () => {
  const pl = cleanPayload('combo', { parts: [
    { kind: 'buff', name: ' Bênção ', payload: { mods: [{ target: 'fisico', kind: 'pct', value: '10' }, { target: 'mana', value: 0 }] } },
    { kind: 'evolucao', payload: { from: 'F', to: 'E' } }, { kind: 'habilidade', payload: { rank: 'D' } },
    { kind: 'moedas', payload: { coins: '25.7' } }, { kind: 'combo' }, { kind: 'nada' }] });
  assert.equal(pl.parts.length, 4);
  assert.equal(pl.parts[0].name, 'Bênção'); assert.deepEqual(pl.parts[0].payload.mods, [{ target: 'fisico', kind: 'pct', value: 10 }]);
  assert.equal(pl.parts[3].payload.coins, 25);
  assert.ok(REWARD_KINDS.some((k) => k.id === 'combo') && !PART_KINDS.some((k) => k.id === 'combo'));
  assert.equal(rewardSummary({ kind: 'combo', payload: pl }), 'Estado + Evolução de habilidade + Habilidade nova + Moedas');
});

import { cardArt } from '../src/lib/tarot.js';
import { existsSync } from 'node:fs';
test('arte da carta IV existe e cartas sem arte devolvem vazio', () => {
  assert.equal(cardArt(4), 'cards/4.webp'); assert.ok(existsSync(new URL('../public/cards/4.webp', import.meta.url)));
  assert.equal(cardArt(5), '');
});

import { MAX_SPINS, maxSpins, clampSpins } from '../src/lib/tarot.js';
test('giros: máximo 10, limitado pelas moedas', () => {
  assert.equal(MAX_SPINS, 10);
  assert.equal(maxSpins(1000, 50), 10); assert.equal(maxSpins(120, 50), 2); assert.equal(maxSpins(49, 50), 0); assert.equal(maxSpins(0, 0), 10);
  assert.equal(clampSpins(99), 10); assert.equal(clampSpins(0), 1); assert.equal(clampSpins('4', 3), 3); assert.equal(clampSpins(5, 0), 1);
});

import { fmtChance } from '../src/lib/tarot.js';
test('formatação de chance', () => { assert.equal(fmtChance(12.5), '12,5%'); assert.equal(fmtChance(0.1), '0,1%'); assert.equal(fmtChance(100), '100%'); assert.equal(fmtChance(33.333), '33,33%'); });

import { oddsRows } from '../src/lib/tarot.js';
test('chances: secreto e divino sempre aparecem como ??? (null) e a chance real não vaza', () => {
  const rows = oddsRows([{ rarity: 'comum', chance: 60 }, { rarity: 'divino', chance: 7 }, { rarity: 'nada', chance: 10 }]);
  assert.deepEqual(rows.map((r) => r.rarity), ['comum', 'secreto', 'divino', 'nada']);
  assert.equal(rows.find((r) => r.rarity === 'divino').chance, null);
  assert.equal(rows.find((r) => r.rarity === 'secreto').chance, null);
  assert.equal(oddsRows([]).length, 2);
});

import { noteText, guaranteedText, revealOrder, allNotes } from '../src/lib/tarot.js';
test('avisos, garantias e ordem de revelação', () => {
  assert.match(noteText({ type: 'skill_dup', name: 'Foco' }), /já tinha/);
  assert.match(noteText({ type: 'buff_refused', name: 'X' }), /não contou/);
  assert.match(noteText({ type: 'buff_replaced', name: 'X' }), /substituiu/);
  assert.equal(noteText({ type: '??' }), '');
  assert.match(guaranteedText('lendario'), /Lendário/); assert.match(guaranteedText('epico'), /Épico/); assert.equal(guaranteedText(null), '');
  const o = revealOrder([{ rarity: 'lendario' }, { kind: 'nada', rarity: 'comum' }, { rarity: 'comum' }, { rarity: 'epico' }]);
  assert.deepEqual(o.map((r) => r.kind === 'nada' ? 'nada' : r.rarity), ['nada', 'comum', 'epico', 'lendario']);
  assert.equal(allNotes([{ notes: [{ type: 'skill_dup', name: 'A' }] }, { notes: [{ type: 'skill_dup', name: 'A' }] }]).length, 1);
});

import { SHOP_KINDS, shopKind } from '../src/lib/tarot.js';
test('tipos da loja e garantia de Mítico', () => {
  assert.deepEqual(SHOP_KINDS.map((k) => k.id), ['item', 'equipamento', 'habilidade']);
  assert.equal(shopKind('equipamento').label, 'Equipamento'); assert.equal(shopKind('x').id, 'item');
  assert.match(guaranteedText('mitico'), /Mítico/);
});
