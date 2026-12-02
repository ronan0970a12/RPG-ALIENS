-- 10: cartas de buff/debuff copiam a lista de status afetados (payload.mods) para a ficha. Substitui o 09 (rode o 10 mesmo se já rodou o 09).
-- Rode uma vez no SQL Editor. Seguro rodar de novo.

create or replace function public.draw_card(p_char uuid, p_card uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  ch public.characters; cd public.tarot_cards; rw public.tarot_rewards;
  total numeric; r numeric; acc numeric := 0; coins integer; d jsonb; pl jsonb;
begin
  select * into ch from public.characters where id = p_char for update;
  if not found then raise exception 'Ficha não encontrada'; end if;
  if not (public.is_master() or (ch.owner_id = auth.uid() and not ch.is_npc)) then raise exception 'Sem permissão'; end if;
  select * into cd from public.tarot_cards where id = p_card and active;
  if not found then raise exception 'Carta indisponível'; end if;
  select coalesce(sum(weight), 0) into total from public.tarot_rewards where card_id = p_card;
  if total <= 0 then raise exception 'Esta carta ainda não tem recompensas'; end if;
  coins := coalesce((ch.data->>'coins')::int, 0);
  if coins < cd.price then raise exception 'Moedas insuficientes'; end if;

  r := random() * total;
  for rw in select * from public.tarot_rewards where card_id = p_card order by id loop
    acc := acc + rw.weight;
    if r < acc then exit; end if;
  end loop;

  perform set_config('app.system_write', '1', true);
  d  := jsonb_set(ch.data, '{coins}', to_jsonb(coins - cd.price), true);
  pl := coalesce(rw.payload, '{}'::jsonb);

  if rw.kind = 'moedas' then
    d := jsonb_set(d, '{coins}', to_jsonb(coins - cd.price + coalesce((pl->>'coins')::int, 0)), true);
  elsif rw.kind = 'item' then
    d := jsonb_set(d, '{inventory}', public.sys_inv_add(d->'inventory', jsonb_build_object(
           'id', gen_random_uuid()::text, 'kind', 'item', 'name', rw.name, 'desc', rw.description,
           'qty', greatest(1, coalesce((pl->>'qty')::int, 1)))), true);
  elsif rw.kind = 'buff' then
    d := jsonb_set(d, '{effects}', coalesce(d->'effects', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
           'id', gen_random_uuid()::text, 'type', coalesce(nullif(pl->>'type', ''), 'buff'), 'name', rw.name,
           'desc', rw.description, 'duration', coalesce(pl->>'duration', ''), 'source', 'carta')
           || case when jsonb_typeof(pl->'mods') = 'array' and jsonb_array_length(pl->'mods') between 1 and 12
                   then jsonb_build_object('mods', pl->'mods')
                   when coalesce((pl->>'modValue')::numeric, 0) > 0 and coalesce(pl->>'attr', 'auto') <> ''
                   then jsonb_build_object('attr', coalesce(pl->>'attr', 'auto'),
                          'mod', jsonb_build_object('kind', case when pl->>'modKind' = 'flat' then 'flat' else 'pct' end, 'value', (pl->>'modValue')::numeric))
                   else '{}'::jsonb end), true);
  elsif rw.kind = 'habilidade' then
    d := jsonb_set(d, '{lists,skills}', coalesce(d #> '{lists,skills}', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
           'id', gen_random_uuid()::text, 'name', rw.name, 'extra', '', 'desc', rw.description, 'photo', '',
           'rank', coalesce(nullif(pl->>'rank', ''), 'F'))), true);
  elsif rw.kind = 'evolucao' then
    d := jsonb_set(d, '{inventory}', public.sys_inv_add(d->'inventory', jsonb_build_object(
           'id', gen_random_uuid()::text, 'kind', 'evolucao', 'name', rw.name, 'desc', rw.description,
           'from', coalesce(nullif(pl->>'from', ''), 'F'), 'to', coalesce(nullif(pl->>'to', ''), 'E'), 'qty', 1)), true);
  end if;

  update public.characters set data = d where id = p_char returning * into ch;
  insert into public.tarot_draws (character_id, character_name, card_id, card_name, reward_name, rarity, kind)
  values (p_char, ch.name, p_card, cd.name, rw.name, rw.rarity, rw.kind);

  return jsonb_build_object(
    'character', to_jsonb(ch),
    'card',   jsonb_build_object('name', cd.name, 'number', cd.number),
    'reward', jsonb_build_object('name', rw.name, 'description', rw.description, 'rarity', rw.rarity, 'kind', rw.kind, 'payload', pl));
end $$;

grant execute on function public.draw_card(uuid, uuid) to authenticated;
