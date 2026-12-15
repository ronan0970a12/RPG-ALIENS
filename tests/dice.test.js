import test from 'node:test';
import assert from 'node:assert/strict';
import { roll, tokenize, formatRoll, rollDie } from '../src/lib/dice.js';

const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
// rng que gera o valor n em um dado de "s" lados: (n-1)/s
const face = (n, s = 20) => (n - 1) / s + 0.0001;

test('1d20+Físico+2 soma atributo e número', () => {
  const r = roll('1d20+Físico+2', { fisico: 3 }, seq(face(10)));
  assert.equal(r.total, 15);
  assert.equal(r.crit, null);
});
test('atributo sem acento e maiúsculas', () => {
  assert.equal(roll('1d20 + FOCO', { foco: 4 }, seq(face(1))).total, 5);
});
test('2d6+1d4', () => {
  const r = roll('2d6+1d4', {}, seq(face(3, 6), face(4, 6), face(2, 4)));
  assert.equal(r.total, 3 + 4 + 2);
  assert.equal(r.parts.length, 2);
});
test('vantagem 2d20kh1 e desvantagem 2d20kl1', () => {
  assert.equal(roll('2d20kh1', {}, seq(face(5), face(17))).total, 17);
  assert.equal(roll('2d20kl1', {}, seq(face(5), face(17))).total, 5);
});
test('crítico e falha crítica só no d20', () => {
  assert.equal(roll('1d20', {}, seq(face(20))).crit, 'crit');
  assert.equal(roll('1d20', {}, seq(face(1))).crit, 'fail');
  assert.equal(roll('1d6', {}, seq(face(6, 6))).crit, null);
  assert.equal(roll('2d20kh1', {}, seq(face(20), face(3))).crit, 'crit');
  assert.equal(roll('2d20', {}, seq(face(20), face(20))).crit, null);
});
test('subtração e dados com d100', () => {
  assert.equal(roll('1d20-2', {}, seq(face(10))).total, 8);
  const r = roll('1d100', {}, () => 0.999);
  assert.equal(r.total, 100);
});
test('rollDie respeita os limites', () => {
  for (let i = 0; i < 500; i++) { const n = rollDie(6); assert.ok(n >= 1 && n <= 6); }
});
test('erros amigáveis', () => {
  assert.throws(() => roll(''), /expressão/i);
  assert.throws(() => roll('abc'), /Não entendi/);
  assert.throws(() => roll('0d6'), /dados/);
  assert.throws(() => roll('1d1'), /d2/);
  assert.throws(() => roll('2d20kh3'), /kh\/kl/);
  assert.throws(() => roll('1d20++'), /inválida|Não entendi/);
});
test('tokenize e formatRoll', () => {
  assert.equal(tokenize('1d20 + Físico - 1').length, 3);
  const txt = formatRoll(roll('2d20kh1+Mental', { mental: 2 }, seq(face(6), face(14))));
  assert.match(txt, /= 16$/);
});
