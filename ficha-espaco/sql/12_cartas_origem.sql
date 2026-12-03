-- 12: igual ao 11 (substitui-o; rode este mesmo que já tenha rodado o 11) + marca o que veio de carta com o número dela ('card').
-- (antes: 11) cartas com raridades Mítico/Secreto/Divino e recompensas do tipo "Combinação" (várias de uma vez).
-- Substitui o 09/10: rode este mesmo que já tenha rodado aqueles. Seguro rodar de novo.

alter table public.tarot_rewards drop constraint if exists tarot_rewards_kind_check;
alter table public.tarot_rewards add constraint tarot_rewards_kind_check
  check (kind in ('nada','moedas','item','buff','habilidade','evolucao','combo'));
alter table public.tarot_rewards drop constraint if exists tarot_rewards_rarity_check;
alter table public.tarot_rewards add constraint tarot_rewards_rarity_check
  check (rarity in ('comum','incomum','raro','epico','lendario','mitico','secreto','divino'));

-- Aplica UMA recompensa (moedas, item, estado, habilidade, evolução) em um jsonb de ficha
drop function if exists public.sys_apply_part(jsonb, text, text, text, jsonb);
create or replace function public.sys_apply_part(d jsonb, k text, nm text, ds text, pl jsonb, cn integer default null)
returns jsonb language plpgsql set search_path = public as $$
begin
  pl := coalesce(pl, '{}'::jsonb);
  if k = 'moedas' then
    d := jsonb_set(d, '{coins}', to_jsonb(coalesce((d->>'coins')::int, 0) + greatest(0, coalesce((pl->>'coins')::int, 0))), true);
  elsif k = 'item' then
    d := jsonb_set(d, '{inventory}', public.sys_inv_add(d->'inventory', jsonb_build_object(
           'id', gen_random_uuid()::text, 'kind', 'item', 'name', nm, 'desc', ds,
           'qty', greatest(1, coalesce((pl->>'qty')::int, 1))) || jsonb_strip_nulls(jsonb_build_object('card', cn))), true);
  elsif k = 'buff' then
    d := jsonb_set(d, '{effects}', coalesce(d->'effects', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
           'id', gen_random_uuid()::text, 'type', coalesce(nullif(pl->>'type', ''), 'buff'), 'name', nm,
           'desc', ds, 'duration', coalesce(pl->>'duration', ''), 'source', 'carta') || jsonb_strip_nulls(jsonb_build_object('card', cn))
           || case when jsonb_typeof(pl->'mods') = 'array' and jsonb_array_length(pl->'mods') between 1 and 12
                   then jsonb_build_object('mods', pl->'mods')
                   when coalesce((pl->>'modValue')::numeric, 0) > 0 and coalesce(pl->>'attr', 'auto') <> ''
                   then jsonb_build_object('attr', coalesce(pl->>'attr', 'auto'),
                          'mod', jsonb_build_object('kind', case when pl->>'modKind' = 'flat' then 'flat' else 'pct' end, 'value', (pl->>'modValue')::numeric))
                   else '{}'::jsonb end), true);
  elsif k = 'habilidade' then
    d := jsonb_set(d, '{lists,skills}', coalesce(d #> '{lists,skills}', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
           'id', gen_random_uuid()::text, 'name', nm, 'extra', '', 'desc', ds, 'photo', '',
           'rank', coalesce(nullif(pl->>'rank', ''), 'F')) || jsonb_strip_nulls(jsonb_build_object('card', cn))), true);
  elsif k = 'evolucao' then
    d := jsonb_set(d, '{inventory}', public.sys_inv_add(d->'inventory', jsonb_build_object(
           'id', gen_random_uuid()::text, 'kind', 'evolucao', 'name', nm, 'desc', ds,
           'from', coalesce(nullif(pl->>'from', ''), 'F'), 'to', coalesce(nullif(pl->>'to', ''), 'E'), 'qty', 1) || jsonb_strip_nulls(jsonb_build_object('card', cn))), true);
  end if;
  return d;
end $$;
revoke all on function public.sys_apply_part(jsonb, text, text, text, jsonb, integer) from public;

create or replace function public.draw_card(p_char uuid, p_card uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  part jsonb;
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

  if rw.kind = 'combo' then
    if jsonb_typeof(pl->'parts') = 'array' then
      for part in select * from jsonb_array_elements(pl->'parts') limit 12 loop
        if part->>'kind' in ('moedas','item','buff','habilidade','evolucao') then
          d := public.sys_apply_part(d, part->>'kind', coalesce(nullif(part->>'name', ''), rw.name),
                                     coalesce(nullif(part->>'description', ''), rw.description), part->'payload', cd.number);
        end if;
      end loop;
    end if;
  else
    d := public.sys_apply_part(d, rw.kind, rw.name, rw.description, pl, cd.number);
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
