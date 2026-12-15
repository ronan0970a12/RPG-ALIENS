import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newSheet, normalizeSheet, adjustBar, setBarMax, raceEditable, effectiveRace, validateSheet,
  infoFieldsFor, exportSheet, parseImport, moveItem, filterItems, CATEGORIES, BARS, LISTS, ATTRS,
} from '../src/lib/sheet.js';

test('categorias: Humano, Alien, Predador Apex e Outros', () => {
  assert.deepEqual(CATEGORIES.map((c) => c.id), ['humano', 'alien', 'predador', 'outros']);
});
test('barras iniciais: Insanidade 0/100, Sangue 30/30, Mana 10/10, Resistência 15/15', () => {
  const s = newSheet('humano');
  assert.deepEqual(s.bars.insanidade, { cur: 0, max: 100 });
  assert.deepEqual(s.bars.sangue, { cur: 30, max: 30 });
  assert.deepEqual(s.bars.mana, { cur: 10, max: 10 });
  assert.deepEqual(s.bars.resistencia, { cur: 15, max: 15 });
  assert.deepEqual(BARS.map((b) => b.key), ['insanidade', 'sangue', 'mana', 'resistencia']);
});
test('sem nível/XP e sem Kagune/Quinque', () => {
  const s = newSheet('alien');
  const txt = JSON.stringify(s).toLowerCase();
  for (const w of ['kagune', 'quinque', 'xp', 'nivel', 'level']) assert.ok(!txt.includes(w), w);
  assert.deepEqual(Object.keys(s.attrs), ['fisico', 'foco', 'mental']);
  assert.ok(LISTS.some((l) => l.key === 'skills') && LISTS.some((l) => l.key === 'talentos') && LISTS.some((l) => l.key === 'mutacoes'));
});
test('raça editável só em Outros', () => {
  assert.equal(raceEditable('outros'), true);
  for (const c of ['humano', 'alien', 'predador']) assert.equal(raceEditable(c), false);
  const s = newSheet('outros'); s.info.race = 'Synth';
  assert.equal(effectiveRace(s, 'outros'), 'Synth');
  assert.equal(effectiveRace(newSheet('predador'), 'predador'), 'Predador Apex');
  assert.equal(infoFieldsFor('outros').find((f) => f.key === 'race').readOnly, false);
  assert.equal(infoFieldsFor('alien').find((f) => f.key === 'race').readOnly, true);
});
test('validação: nome obrigatório e raça em Outros', () => {
  assert.equal(validateSheet(newSheet('humano'), 'humano').length, 1);
  const s = newSheet('outros'); s.info.name = 'X';
  assert.equal(validateSheet(s, 'outros').length, 1);
  s.info.race = 'Y';
  assert.equal(validateSheet(s, 'outros').length, 0);
});
test('barras não passam do máximo, mas podem ficar negativas', () => {
  let b = { cur: 5, max: 10 };
  assert.equal(adjustBar(b, 99).cur, 10);
  assert.equal(adjustBar(b, -99).cur, -94);
  assert.deepEqual(setBarMax({ cur: 8, max: 10 }, 4), { cur: 4, max: 4 });
});
test('normalizeSheet completa o que falta e corrige valores ruins', () => {
  const s = normalizeSheet({ info: { name: 'A' }, bars: { sangue: { cur: 999, max: 20 } }, attrs: { fisico: 'x' } }, 'predador');
  assert.equal(s.bars.sangue.cur, 20);
  assert.equal(s.attrs.fisico, 0);
  assert.equal(s.info.race, 'Predador Apex');
  assert.equal(s.lists.skills.length, 0);
  assert.equal(normalizeSheet(null).bars.mana.max, 10);
});
test('exportar e importar ficha', () => {
  const s = newSheet('alien'); s.info.name = 'Rainha';
  const txt = exportSheet({ category: 'alien', name: 'Rainha', data: s });
  const back = parseImport(txt);
  assert.equal(back.category, 'alien');
  assert.equal(back.data.info.name, 'Rainha');
  assert.throws(() => parseImport('{{'), /JSON/);
  assert.throws(() => parseImport('{"a":1}'), /não é uma ficha/);
});
test('listas: reordenar e buscar', () => {
  const a = [{ id: 1, name: 'Pulso', extra: '', desc: '' }, { id: 2, name: 'Faca', extra: '', desc: 'afiada' }];
  assert.deepEqual(moveItem(a, 0, 1).map((x) => x.id), [2, 1]);
  assert.deepEqual(moveItem(a, 0, -1).map((x) => x.id), [1, 2]);
  assert.equal(filterItems(a, 'AFIADA').length, 1);
  assert.equal(filterItems(a, 'pulso')[0].i, 0);
  assert.equal(filterItems(a, '').length, 2);
});

import { pct, nextRank, RANKS, pickProtected, stripProtected, sameUnprotected, PROTECTED_KEYS, newEffect, newItem } from '../src/lib/sheet.js';

test('o player vê só %: 500 de 1000 vira 50%', () => {
  assert.equal(pct(500, 1000), 50);
  assert.equal(pct(0, 100), 0);
  assert.equal(pct(30, 30), 100);
  assert.equal(pct(5, 0), 0);
  assert.equal(pct(2000, 1000), 100);
});
test('sistema: estados, moedas, inventário e teto dos atributos', () => {
  const s = newSheet('humano');
  assert.deepEqual([s.effects, s.coins, s.inventory], [[], 0, []]);
  assert.equal(s.attrMax.fisico, 20);
  const e = newEffect({ type: 'debuff', name: 'Veneno' });
  assert.equal(e.type, 'debuff');
  const n = normalizeSheet({ coins: -5, attrMax: { foco: 0 }, effects: 'x' }, 'alien');
  assert.equal(n.coins, 0);
  assert.equal(n.attrMax.foco, 20);
  assert.deepEqual(n.effects, []);
});
test('dados protegidos: a ficha com mudança só neles não conta como edição de outra pessoa', () => {
  const a = { info: { name: 'A' }, coins: 1, bars: { x: 1 } };
  const b = { info: { name: 'A' }, coins: 99, bars: { x: 5 } };
  assert.equal(sameUnprotected(a, b), true);
  assert.equal(sameUnprotected(a, { ...b, info: { name: 'B' } }), false);
  assert.deepEqual(Object.keys(pickProtected(a)).sort(), ['bars', 'coins']);
  assert.equal('coins' in stripProtected(a), false);
  assert.deepEqual(PROTECTED_KEYS, ['bars', 'attrs', 'attrMax', 'effects', 'coins', 'inventory']);
});
test('ranks sobem um degrau: F → E → D', () => {
  assert.equal(nextRank('F'), 'E');
  assert.equal(nextRank('E'), 'D');
  assert.equal(nextRank('S'), 'S');
  assert.deepEqual(RANKS.slice(0, 3), ['F', 'E', 'D']);
});
test('skills e talentos nascem com rank F', () => {
  assert.equal(newItem('skills').rank, 'F');
  assert.equal(newItem('talentos').rank, 'F');
  assert.equal('rank' in newItem('equipamentos'), false);
});

import { BAR_SPECIALS, barBuffWinner, barImageIndex, barSpecial, pctSigned, barHidden, fearActive } from '../src/lib/sheet.js';
test('imagem da barra por porcentagem', () => {
  const t = (cur, max, state) => barImageIndex({ cur, max, state });
  assert.equal(t(100, 100), 0); assert.equal(t(95, 100), 1); assert.equal(t(75, 100), 2); assert.equal(t(50, 100), 3);
  assert.equal(t(25, 100), 4); assert.equal(t(10, 100), 5); assert.equal(t(5, 100), 6); assert.equal(t(1, 100), 7);
  assert.equal(t(1, 1000), 7, 'qualquer valor > 0 nunca mostra vazio'); assert.equal(t(0, 100), 8); assert.equal(t(0, 0), 8);
  assert.equal(t(50, 100, 'b'), 10); assert.equal(t(0, 100, 'c'), 11); assert.equal(t(50, 100, 'x'), 3);
});

test('DEBUFFs ativam estados especiais das barras', () => {
  const d = (name, type = 'debuff') => ({ type, name });
  assert.equal(barSpecial('resistencia', [d('Cansaço')]), 'a');
  assert.equal(barSpecial('resistencia', [d('Fadiga'), d('Exaustão')]), 'b');
  assert.equal(barSpecial('resistencia', [d('Sobrecarga')]), 'c');
  assert.equal(barSpecial('sangue', [d('Envenenado')]), 'c');
  assert.equal(barSpecial('sangue', [d('Veneno necrozante')]), 'b');
  assert.equal(barSpecial('sangue', [d('Vulnerável')]), 'd');
  assert.equal(barSpecial('sangue', [d('Sangramento')]), 'a');
  assert.equal(barSpecial('sangue', [d('Infecção')]), 'e');
  assert.equal(barSpecial('sangue', [d('Vulnerável'), d('Veneno')]), 'c', 'o mais grave prevalece');
  assert.equal(barSpecial('resistencia', [d('Fadiga')]), 'd');
  assert.equal(barSpecial('resistencia', [d('Fraqueza')]), 'e');
  assert.equal(barSpecial('resistencia', [d('Paralisia'), d('Exaustão')]), 'f');
  assert.equal(barSpecial('insanidade', [d('Terror')]), 'd');
  assert.equal(barSpecial('insanidade', [d('Desespero')]), 'c');
  assert.equal(barSpecial('sangue', [d('Veneno', 'buff')]), '', 'BUFF não ativa');
  assert.equal(barSpecial('mana', [d('Veneno')]), '');
  assert.equal(barSpecial('sangue', []), ''); assert.equal(barSpecial('sangue', undefined), '');
});

test('porcentagem com sinal: 0% e negativo continuam aparecendo', () => {
  assert.equal(pctSigned(500, 1000), 50); assert.equal(pctSigned(0, 100), 0); assert.equal(pctSigned(-25, 100), -25);
  assert.equal(pctSigned(-1, 1000), 0, 'sem "-0"'); assert.equal(pctSigned(5, 0), 0);
  assert.equal(barImageIndex({ cur: -20, max: 100 }), 8);
  assert.equal(barImageIndex({ cur: -20, max: 100, state: 'b' }), 10);
  assert.equal(barImageIndex({ cur: 50, max: 100, state: 'f' }), 14);
});

test('insanidade é invertida: 0 = imagem cheia, máximo = imagem vazia', () => {
  const t = (cur, state) => barImageIndex({ cur, max: 100, state }, true);
  assert.equal(t(0), 0); assert.equal(t(-20), 0); assert.equal(t(10), 1); assert.equal(t(25), 2); assert.equal(t(50), 3);
  assert.equal(t(75), 4); assert.equal(t(90), 5); assert.equal(t(95), 6); assert.equal(t(99), 7); assert.equal(t(100), 8);
  assert.equal(t(100, 'a'), 9, 'estado especial continua valendo');
});

test('Desespero/Terror: jogador só enxerga a % da Mana', () => {
  const fx = (name, type = 'debuff') => [{ type, name }];
  assert.equal(barHidden('sangue', fx('Terror')), true); assert.equal(barHidden('insanidade', fx('Desespero')), true);
  assert.equal(barHidden('resistencia', fx('Pavor')), true); assert.equal(barHidden('mana', fx('Terror')), false);
  assert.equal(barHidden('sangue', fx('Terror', 'buff')), false); assert.equal(barHidden('sangue', fx('Veneno')), false);
  assert.equal(fearActive([]), false); assert.equal(fearActive(undefined), false);
});

import { effectIcon, fxPath, EFFECT_CATALOG } from '../src/lib/effects.js';
import { existsSync } from 'node:fs';
test('ícones de estados: nome -> imagem existente', () => {
  assert.equal(effectIcon('Veneno'), 'veneno'); assert.equal(effectIcon('Envenenado'), 'veneno');
  assert.equal(effectIcon('veneno necrozante'), 'veneno-necrotico'); assert.equal(effectIcon('Paralisia'), 'paralisia');
  assert.equal(effectIcon('Sangramento'), 'sangramento'); assert.equal(effectIcon('Buff de Força'), 'buff-forca');
  assert.equal(effectIcon('Aumento de dano físico'), 'dano-fisico-mais'); assert.equal(effectIcon('Exaustão'), '');
  assert.equal(effectIcon(''), '');
  assert.equal(new Set(EFFECT_CATALOG.map((c) => c[0])).size, EFFECT_CATALOG.length, 'ids únicos');
  for (const [id] of EFFECT_CATALOG) assert.ok(existsSync(new URL(`../public/${fxPath(id)}`, import.meta.url)), id);
});

test('barras: imagens novas por DEBUFF', () => {
  const d = (name) => ({ type: 'debuff', name });
  assert.equal(barSpecial('sangue', [d('Queimadura')]), 'f');
  assert.equal(barSpecial('sangue', [d('Chamas')]), 'f');
  assert.equal(barSpecial('sangue', [d('Hemorragia')]), 'g');
  assert.equal(barSpecial('sangue', [d('Derretimento')]), 'h');
  assert.equal(barSpecial('sangue', [d('Sangue quente')]), 'i');
  assert.equal(barSpecial('mana', [d('Silêncio')]), 'a');
  assert.equal(barSpecial('mana', [d('Corrupção')]), 'c');
  assert.equal(barSpecial('mana', [d('Mana drenada')]), 'd');
  assert.equal(barSpecial('mana', [d('Diminuição de mana')]), 'd');
  assert.equal(barSpecial('resistencia', [d('Lentidão')]), 'g');
  assert.equal(barSpecial('resistencia', [d('Atordoado')]), 'h');
  assert.equal(barSpecial('resistencia', [d('Sono')]), 'i');
  assert.equal(barSpecial('resistencia', [d('Calor extremo')]), 'j');
  assert.equal(barSpecial('resistencia', [d('Cegueira')]), 'k');
  assert.equal(barSpecial('insanidade', [d('Ganho de insanidade')]), 'e');
  assert.equal(barSpecial('insanidade', [d('Alucinação')]), 'f');
  assert.equal(barImageIndex({ cur: 50, max: 100, state: 'k' }), 19);
});

test('barras: BUFF maior que o DEBUFF mantém a barra normal', () => {
  const d = (name) => ({ type: 'debuff', name });
  const b = (name) => ({ type: 'buff', name });
  assert.equal(barSpecial('sangue', [d('Sangramento'), b('Regeneração de sangue')]), '', 'regeneração > sangramento');
  assert.equal(barSpecial('sangue', [d('Sangramento'), b('Regeneração de sangue menor')]), 'a', 'regeneração menor não vence');
  assert.equal(barSpecial('sangue', [d('Hemorragia'), b('Regeneração de sangue')]), 'g', 'empate: o DEBUFF continua');
  assert.equal(barSpecial('sangue', [d('Veneno necrosante'), b('Regeneração de sangue')]), 'b', 'DEBUFF grave continua');
  assert.equal(barSpecial('sangue', [d('Hemorragia'), d('Sangramento'), b('Regeneração de sangue')]), 'g', 'só some o que o BUFF supera');
  assert.equal(barSpecial('mana', [d('Mana drenada'), b('Regeneração de mana')]), '');
  assert.equal(barSpecial('resistencia', [d('Cansaço'), b('Aumento de resistência')]), '');
  assert.equal(barSpecial('resistencia', [d('Cansaço'), b('Regeneração de sangue')]), 'a', 'BUFF de outra barra não conta');
});

test('nomes dos estados: sem erros de português conhecidos', () => {
  const names = EFFECT_CATALOG.map((c) => c[1]);
  for (const ruim of ['Buff Drogas', 'Buff Resistência', 'Spike', 'Veneno Necrótico', 'Regeneração de Mana']) assert.ok(!names.includes(ruim), ruim);
  for (const bom of ['Buff de drogas', 'Buff de resistência', 'Espinhos', 'Veneno necrótico', 'Regeneração de mana', 'Corrupção', 'Cegueira']) assert.ok(names.includes(bom), bom);
});

test('"Cerqueira" (erro de digitação) vale como Cegueira', () => {
  assert.equal(barSpecial('resistencia', [{ type: 'debuff', name: 'Cerqueira' }]), 'k');
  assert.equal(effectIcon('Cerqueira'), 'cegueira');
  assert.ok(!EFFECT_CATALOG.some((c) => c[1] === 'Cerqueira'));
});

test('atributos: cada um tem ícone em public/attrs', async () => {
  const { existsSync } = await import('node:fs');
  for (const a of ATTRS) assert.ok(existsSync(new URL(`../public/attrs/${a.key}.webp`, import.meta.url)), a.key);
});

test('BUFF mais forte que o DEBUFF vira a imagem principal da barra', () => {
  const fx = (type, name) => ({ type, name });
  // Regeneração de sangue (força 2) > Sangramento (gravidade 1): vence o BUFF
  const a = [fx('debuff', 'Sangramento'), fx('buff', 'Regeneração de sangue')];
  assert.equal(barSpecial('sangue', a), ''); assert.equal(barBuffWinner('sangue', a).name, 'Regeneração de sangue');
  // empate (Hemorragia = 2): o DEBUFF continua
  const b = [fx('debuff', 'Hemorragia'), fx('buff', 'Regeneração de sangue')];
  assert.equal(barSpecial('sangue', b), 'g'); assert.equal(barBuffWinner('sangue', b), null);
  // sem DEBUFF o BUFF também aparece; BUFF de outra barra não conta
  assert.equal(barBuffWinner('sangue', [fx('buff', 'Regeneração de sangue')]).name, 'Regeneração de sangue');
  assert.equal(barBuffWinner('mana', a), null);
});

import { effectAttr, effectiveAttrs, effectiveBars, effectMods, newEffect as newFx, modLabel } from '../src/lib/sheet.js';
test('efeitos com vários status: % e pontos, positivo e negativo (droga)', () => {
  const droga = newFx({ type: 'buff', name: 'Droga', mods: [
    { target: 'fisico', kind: 'pct', value: 10 }, { target: 'mental', kind: 'flat', value: -5 }, { target: 'mana', kind: 'pct', value: -20 }, { target: 'foco', kind: 'pct', value: 0 },
  ] });
  assert.equal(droga.mods.length, 3, 'valor 0 é ignorado');
  const d = { attrs: { fisico: 100, foco: 50, mental: 40 }, bars: { mana: { cur: 50, max: 100 }, sangue: { cur: 10, max: 30 } }, effects: [droga, newFx({ type: 'buff', name: 'Força', mods: [{ target: 'fisico', kind: 'pct', value: 10 }] })] };
  assert.deepEqual(effectiveAttrs(d), { fisico: 120, foco: 50, mental: 35 });
  const b = effectiveBars(d);
  assert.equal(b.mana.max, 80); assert.equal(b.mana.cur, 50); assert.equal(b.sangue.max, 30);
  assert.equal(modLabel(droga), '+10% Físico, −5 pts Mental, −20% Mana');
});
test('limites: atributo não fica negativo e barra tem máximo mínimo 1; alvo inválido é ignorado', () => {
  const d = { attrs: { fisico: 5 }, bars: { sangue: { cur: 3, max: 10 } }, effects: [newFx({ type: 'debuff', name: 'x', mods: [{ target: 'fisico', kind: 'flat', value: -99 }, { target: 'sangue', kind: 'flat', value: -99 }, { target: 'nada', kind: 'pct', value: 5 }] })] };
  assert.equal(effectiveAttrs(d).fisico, 0); assert.equal(effectiveBars(d).sangue.max, 1);
  assert.equal(effectMods(d.effects[0]).length, 2);
});
test('formato antigo (attr/mod, auto vindo da carta) continua valendo', () => {
  assert.equal(effectAttr('Aumento de controle Esper'), 'mental');
  assert.equal(effectAttr('Brilho'), '');
  const d = { attrs: { fisico: 100 }, effects: [
    { type: 'buff', name: 'Força', attr: 'auto', mod: { kind: 'pct', value: 50 } },
    { type: 'debuff', name: 'Fraqueza', attr: 'fisico', mod: { kind: 'flat', value: 10 } }] };
  assert.equal(effectiveAttrs(d).fisico, 140);
  assert.deepEqual(effectMods({ type: 'buff', name: 'Brilho', attr: 'auto', mod: { kind: 'pct', value: 5 } }), []);
});

test('barras: BUFF ativo aparece na barra mesmo sem DEBUFF', () => {
  const b = (name) => [{ type: 'buff', name }];
  assert.equal(barBuffWinner('sangue', b('Regeneração de sangue')).icon, 'reg-sangue');
  assert.equal(barBuffWinner('mana', b('Buff de mana')).icon, 'buff-mana');
  for (const n of ['Adrenalina', 'Leveza', 'Concentrado', 'Aceleração', 'Sorte']) for (const k of ['sangue', 'mana', 'insanidade', 'resistencia']) assert.equal(barBuffWinner(k, b(n)), null, n);
  assert.equal(barBuffWinner('sangue', [{ type: 'debuff', name: 'Hemorragia' }, ...b('Regeneração de sangue')]), null, 'DEBUFF mais forte continua');
});

test('imagens das barras existem em public/Bar/<barra>/<n>.webp', () => {
  for (const b of BARS) {
    const idx = new Set();
    for (const cur of [0, 1, 5, 10, 25, 50, 75, 90, 100]) idx.add(barImageIndex({ cur, max: 100 }, b.inverted));
    for (const l of Object.keys(BAR_SPECIALS[b.key])) idx.add(barImageIndex({ cur: 50, max: 100, state: l }, b.inverted));
    for (const n of idx) assert.ok(existsSync(`public/Bar/${b.key}/${n}.webp`), `${b.key}/${n}`);
  }
});
