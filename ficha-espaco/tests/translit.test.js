import test from 'node:test';
import assert from 'node:assert/strict';
import { transliterate, LANGS } from '../src/lib/translit.js';

test('japonês (katakana)', () => {
  assert.equal(transliterate('Ronan', 'ja'), 'ロナン');
  assert.equal(transliterate('Silva', 'ja'), 'シルヴァ');
  assert.equal(transliterate('Kim Yuri', 'ja'), 'キム・ユリ');
});
test('coreano (hangul)', () => {
  assert.equal(transliterate('Ronan', 'ko'), '로난');
  assert.equal(transliterate('Kim', 'ko'), '킴');
});
test('chinês', () => assert.equal(transliterate('Ronan', 'zh'), '罗纳恩'));
test('russo', () => assert.equal(transliterate('Ronan Silva', 'ru'), 'Ронан Силва'));
test('árabe', () => assert.equal(transliterate('Ronan', 'ar'), 'رونان'));
test('grego', () => assert.equal(transliterate('Ronan', 'el'), 'Ροναν'));
test('acentos, cedilha e dígrafos do português não quebram', () => {
  assert.equal(transliterate('João Gonçalves', 'ru'), 'Жоао Гонсалвес');
  assert.ok(transliterate('Chaves', 'ja').startsWith('チャ'));
  assert.ok(transliterate('Nhandú', 'ja').length > 0);
});
test('nenhum e idioma desconhecido devolvem vazio; nome vazio também', () => {
  assert.equal(transliterate('Ronan', 'none'), '');
  assert.equal(transliterate('Ronan', 'xx'), '');
  assert.equal(transliterate('', 'ja'), '');
  assert.equal(transliterate('   ', 'ko'), '');
});
test('todos os idiomas listados funcionam', () => {
  for (const l of LANGS.filter((x) => x.id !== 'none')) assert.ok(transliterate('Elisa Torres', l.id).length > 0, l.id);
});
