-- ============================================================
-- 07_opcional_exemplo_loja_cartas.sql  (OPCIONAL)  |  um item e a carta "The Earth" de exemplo.
-- Pode apagar tudo depois pelo Painel do Mestre. Rode só se quiser ver o sistema funcionando.
-- ============================================================
insert into public.shop_items (name, description, price, stock, max_per_player)
values ('Kit de primeiros socorros', 'Estanca ferimentos leves.', 20, 10, 3);

with c as (
  insert into public.tarot_cards (number, name, description, price)
  values (4, 'The Earth', 'Carta de evolução: pode fortalecer uma habilidade.', 50)
  returning id
)
insert into public.tarot_rewards (card_id, kind, name, description, rarity, weight, payload)
select c.id, v.kind, v.name, v.description, v.rarity, v.weight, v.payload::jsonb from c, (values
  ('nada',     'A terra permanece em silêncio', 'Nada aconteceu desta vez.',       'comum',    50, '{}'),
  ('moedas',   'Veio de volta',                 'Você recupera parte do que gastou.','comum',   25, '{"coins": 25}'),
  ('evolucao', 'Evolução F → E',                'Evolui uma habilidade do rank F para o E.', 'raro', 15, '{"from":"F","to":"E"}'),
  ('evolucao', 'Evolução E → D',                'Evolui uma habilidade do rank E para o D.', 'epico', 8, '{"from":"E","to":"D"}'),
  ('evolucao', 'Evolução D → C',                'Evolui uma habilidade do rank D para o C.', 'lendario', 2, '{"from":"D","to":"C"}')
) as v(kind, name, description, rarity, weight, payload);
