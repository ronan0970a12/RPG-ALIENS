-- ============================================================
-- 06_cartas.sql  |  Cartas atuais (ARQUIVO ÚNICO e seguro de rodar quantas vezes quiser)
-- ------------------------------------------------------------
-- Instalação nova : rode depois do 05.
-- Já instalou antes: rode só este arquivo para atualizar as cartas (substitui os antigos 09–14).
-- Inclui:
--  • raridades Comum … Lendário, Mítico, Secreto, Divino e recompensa "Combinação";
--  • buff/debuff com vários status (payload.mods) e marca da carta de origem;
--  • buffs de carta não acumulam (por carta + status; raridade maior substitui);
--  • habilidades já adquiridas (mesmo nome) não duplicam;
--  • giros de 1 a 10 cartas de uma vez (draw_cards, tudo ou nada).
-- Mudanças futuras nas cartas devem ser feitas AQUI, não em arquivos novos.
-- ============================================================

alter table public.tarot_rewards drop constraint if exists tarot_rewards_kind_check;
alter table public.tarot_rewards add constraint tarot_rewards_kind_check
  check (kind in ('nada','moedas','item','buff','habilidade','evolucao','combo'));
alter table public.tarot_rewards drop constraint if exists tarot_rewards_rarity_check;
alter table public.tarot_rewards add constraint tarot_rewards_rarity_check
  check (rarity in ('comum','incomum','raro','epico','lendario','mitico','secreto','divino'));

-- Buffs/debuffs de carta NÃO acumulam: para cada (carta, status, sinal) só um valor conta.
-- Raridade maior substitui o anterior; raridade igual ou menor não conta. Cartas diferentes e status diferentes contam separado.
create or replace function public.sys_card_buff(d jsonb, nm text, ds text, pl jsonb, cn integer, rar text)
returns jsonb language plpgsql set search_path = public as $$
declare
  order_ text[] := array['comum','incomum','raro','epico','lendario','mitico','secreto','divino'];
  new_rank integer := coalesce(array_position(order_, rar), 1);
  keep jsonb := '[]'::jsonb; m jsonb; e jsonb; ex jsonb; old_rank integer; sgn numeric; i integer; effs jsonb; out_effs jsonb; em jsonb; blocked boolean; sub jsonb;
begin
  effs := coalesce(d->'effects', '[]'::jsonb);
  for m in select * from jsonb_array_elements(pl->'mods') limit 12 loop
    if (m->>'target') not in ('fisico','foco','mental','resistencia','mana','sangue','insanidade') then continue; end if;
    if coalesce((m->>'value')::numeric, 0) = 0 then continue; end if;
    sgn := sign((m->>'value')::numeric);
    blocked := false;
    out_effs := '[]'::jsonb;
    for e in select * from jsonb_array_elements(effs) loop
      if e->>'source' = 'carta' and (e->>'card')::int = cn and jsonb_typeof(e->'mods') = 'array'
         and exists (select 1 from jsonb_array_elements(e->'mods') x where x->>'target' = m->>'target' and sign(coalesce((x->>'value')::numeric, 0)) = sgn) then
        old_rank := coalesce(array_position(order_, e->>'rarity'), 1);
        if new_rank > old_rank then
          -- troca: tira o valor antigo desse status do efeito antigo
          sub := coalesce((select jsonb_agg(x) from jsonb_array_elements(e->'mods') x
                           where not (x->>'target' = m->>'target' and sign(coalesce((x->>'value')::numeric, 0)) = sgn)), '[]'::jsonb);
          if jsonb_array_length(sub) > 0 then out_effs := out_effs || jsonb_build_array(jsonb_set(e, '{mods}', sub)); end if;
        else
          blocked := true; out_effs := out_effs || jsonb_build_array(e);
        end if;
      else
        out_effs := out_effs || jsonb_build_array(e);
      end if;
    end loop;
    effs := out_effs;
    if not blocked then keep := keep || jsonb_build_array(m); end if;
  end loop;
  if jsonb_array_length(keep) > 0 then
    effs := effs || jsonb_build_array(jsonb_build_object(
      'id', gen_random_uuid()::text, 'type', coalesce(nullif(pl->>'type', ''), 'buff'), 'name', nm, 'desc', ds,
      'duration', coalesce(pl->>'duration', ''), 'source', 'carta', 'card', cn, 'rarity', rar, 'mods', keep));
  end if;
  return jsonb_set(d, '{effects}', effs, true);
end $$;
revoke all on function public.sys_card_buff(jsonb, text, text, jsonb, integer, text) from public;

-- Aplica UMA recompensa (moedas, item, estado, habilidade, evolução) em um jsonb de ficha
drop function if exists public.sys_apply_part(jsonb, text, text, text, jsonb);
drop function if exists public.sys_apply_part(jsonb, text, text, text, jsonb, integer);
create or replace function public.sys_apply_part(d jsonb, k text, nm text, ds text, pl jsonb, cn integer default null, rar text default null)
returns jsonb language plpgsql set search_path = public as $$
begin
  pl := coalesce(pl, '{}'::jsonb);
  if k = 'moedas' then
    d := jsonb_set(d, '{coins}', to_jsonb(coalesce((d->>'coins')::int, 0) + greatest(0, coalesce((pl->>'coins')::int, 0))), true);
  elsif k = 'item' then
    d := jsonb_set(d, '{inventory}', public.sys_inv_add(d->'inventory', jsonb_build_object(
           'id', gen_random_uuid()::text, 'kind', 'item', 'name', nm, 'desc', ds,
           'qty', greatest(1, coalesce((pl->>'qty')::int, 1))) || jsonb_strip_nulls(jsonb_build_object('card', cn))), true);
  elsif k = 'buff' and cn is not null and jsonb_typeof(pl->'mods') = 'array' then
    d := public.sys_card_buff(d, nm, ds, pl, cn, rar);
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
    -- habilidade que o jogador já tem (mesmo nome) não é adicionada de novo
    if exists (select 1 from jsonb_array_elements(coalesce(d #> '{lists,skills}', '[]'::jsonb)) x
               where lower(btrim(x->>'name')) = lower(btrim(nm))) then
      return d;
    end if;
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
revoke all on function public.sys_apply_part(jsonb, text, text, text, jsonb, integer, text) from public;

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
                                     coalesce(nullif(part->>'description', ''), rw.description), part->'payload', cd.number, rw.rarity);
        end if;
      end loop;
    end if;
  else
    d := public.sys_apply_part(d, rw.kind, rw.name, rw.description, pl, cd.number, rw.rarity);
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

-- ---------- giros múltiplos ----------
create or replace function public.draw_cards(p_char uuid, p_card uuid, p_count integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  ch public.characters; cd public.tarot_cards; one jsonb; rewards jsonb := '[]'::jsonb; last_out jsonb; i integer;
begin
  if p_count is null or p_count < 1 or p_count > 10 then raise exception 'Escolha de 1 a 10 giros'; end if;
  select * into ch from public.characters where id = p_char;
  if not found then raise exception 'Ficha não encontrada'; end if;
  select * into cd from public.tarot_cards where id = p_card and active;
  if not found then raise exception 'Carta indisponível'; end if;
  if coalesce((ch.data->>'coins')::int, 0) < cd.price * p_count then
    raise exception 'Moedas insuficientes para % giros (precisa de % moedas)', p_count, cd.price * p_count;
  end if;
  for i in 1..p_count loop
    one := public.draw_card(p_char, p_card);
    rewards := rewards || jsonb_build_array(one->'reward');
    last_out := one;
  end loop;
  return jsonb_build_object('character', last_out->'character', 'card', last_out->'card', 'rewards', rewards);
end $$;
grant execute on function public.draw_cards(uuid, uuid, integer) to authenticated;
