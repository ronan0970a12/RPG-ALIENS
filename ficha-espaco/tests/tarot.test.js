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
