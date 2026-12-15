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
--  • giros de 1 a 10 cartas de uma vez (draw_cards, tudo ou nada);
--  • tabela de chances por raridade para o jogador (card_odds), sem revelar quais são as recompensas;
--  • garantia (pity) por carta: giros sem Lendário+ garantem um Lendário (padrão 100) e giros sem Mítico+ garantem um Mítico (padrão 0 = desligado); giro de 10 garante ao menos 1 Épico;
--  • avisos no resultado (habilidade repetida, buff recusado/substituído, garantia ativada);
--  • acesso por carta: todos ou só jogadores autorizados pelo mestre (tarot_card_access);
--  • grimório (card_grimoire): raridades já tiradas por carta.
-- Mudanças futuras nas cartas devem ser feitas AQUI, não em arquivos novos.
-- ============================================================

alter table public.tarot_rewards drop constraint if exists tarot_rewards_kind_check;
alter table public.tarot_rewards add constraint tarot_rewards_kind_check
  check (kind in ('nada','moedas','item','buff','habilidade','evolucao','combo'));
alter table public.tarot_rewards drop constraint if exists tarot_rewards_rarity_check;
alter table public.tarot_rewards add constraint tarot_rewards_rarity_check
  check (rarity in ('comum','incomum','raro','epico','lendario','mitico','secreto','divino'));

-- ---------- colunas e tabelas novas ----------
alter table public.tarot_cards add column if not exists pity_lendario integer not null default 100 check (pity_lendario >= 0); -- 0 = sem garantia
alter table public.tarot_cards add column if not exists pity_visivel boolean not null default true; -- false = o jogador não vê contador nem aviso da garantia
alter table public.tarot_cards add column if not exists pity_mitico   integer not null default 0   check (pity_mitico >= 0);   -- 0 = sem garantia
alter table public.tarot_cards add column if not exists access text not null default 'todos';
alter table public.tarot_cards drop constraint if exists tarot_cards_access_check;
alter table public.tarot_cards add constraint tarot_cards_access_check check (access in ('todos','selecionados'));

-- quais fichas o mestre autorizou (só vale quando access = 'selecionados')
create table if not exists public.tarot_card_access (
  card_id      uuid not null references public.tarot_cards(id) on delete cascade,
  character_id uuid not null references public.characters(id) on delete cascade,
  primary key (card_id, character_id)
);
-- giros seguidos sem Lendário (ou melhor), por ficha e carta
create table if not exists public.tarot_pity (
  character_id uuid not null references public.characters(id) on delete cascade,
  card_id      uuid not null references public.tarot_cards(id) on delete cascade,
  pulls        integer not null default 0,
  primary key (character_id, card_id)
);
alter table public.tarot_pity add column if not exists pulls_mitico integer not null default 0; -- giros seguidos sem Mítico (ou melhor)
alter table public.tarot_card_access enable row level security;
alter table public.tarot_pity        enable row level security;
drop policy if exists tarot_card_access_master on public.tarot_card_access;
create policy tarot_card_access_master on public.tarot_card_access for all to authenticated using (public.is_master()) with check (public.is_master());
drop policy if exists tarot_card_access_own on public.tarot_card_access;
create policy tarot_card_access_own on public.tarot_card_access for select to authenticated using (
  exists (select 1 from public.characters c where c.id = character_id and c.owner_id = auth.uid()));
drop policy if exists tarot_pity_read on public.tarot_pity;
create policy tarot_pity_read on public.tarot_pity for select to authenticated using (public.is_master()); -- jogador só vê via card_odds/draw (respeitam pity_visivel)

-- Carta liberada (ativa) para esta ficha? (todos, ou autorizada pelo mestre)
create or replace function public.card_allowed(p_card uuid, p_char uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.tarot_cards c where c.id = p_card and c.active
    and (c.access = 'todos' or exists (select 1 from public.tarot_card_access a where a.card_id = c.id and a.character_id = p_char)));
$$;
-- o jogador só LISTA as cartas liberadas para alguma ficha dele
drop policy if exists tarot_cards_read on public.tarot_cards;
create policy tarot_cards_read on public.tarot_cards for select to authenticated using (
  public.is_master() or (active and (access = 'todos' or exists (
    select 1 from public.tarot_card_access a join public.characters c on c.id = a.character_id
    where a.card_id = tarot_cards.id and c.owner_id = auth.uid()))));

-- Avisos do resultado (ficam numa variável da transação e saem no JSON do giro)
create or replace function public.sys_note(t text, nm text)
returns void language plpgsql as $$
begin
  perform set_config('app.draw_notes', (coalesce(nullif(current_setting('app.draw_notes', true), ''), '[]')::jsonb
          || jsonb_build_array(jsonb_build_object('type', t, 'name', nm)))::text, true);
end $$;

-- Buffs/debuffs de carta NÃO acumulam: para cada (carta, status, sinal) só um valor conta.
-- Raridade maior substitui o anterior; raridade igual ou menor não conta. Cartas diferentes e status diferentes contam separado.
create or replace function public.sys_card_buff(d jsonb, nm text, ds text, pl jsonb, cn integer, rar text)
returns jsonb language plpgsql set search_path = public as $$
declare
  order_ text[] := array['comum','incomum','raro','epico','lendario','mitico','secreto','divino'];
  new_rank integer := coalesce(array_position(order_, rar), 1);
  keep jsonb := '[]'::jsonb; m jsonb; e jsonb; ex jsonb; old_rank integer; sgn numeric; i integer; effs jsonb; out_effs jsonb; em jsonb; blocked boolean; sub jsonb; replaced boolean := false; had boolean := false;
begin
  effs := coalesce(d->'effects', '[]'::jsonb);
  for m in select * from jsonb_array_elements(pl->'mods') limit 12 loop
    if (m->>'target') not in ('fisico','foco','mental','resistencia','mana','sangue','insanidade') then continue; end if;
    if coalesce((m->>'value')::numeric, 0) = 0 then continue; end if;
    sgn := sign((m->>'value')::numeric);
    had := true;
    blocked := false;
    out_effs := '[]'::jsonb;
    for e in select * from jsonb_array_elements(effs) loop
      if e->>'source' = 'carta' and (e->>'card')::int = cn and jsonb_typeof(e->'mods') = 'array'
         and exists (select 1 from jsonb_array_elements(e->'mods') x where x->>'target' = m->>'target' and sign(coalesce((x->>'value')::numeric, 0)) = sgn) then
        old_rank := coalesce(array_position(order_, e->>'rarity'), 1);
        if new_rank > old_rank then
          replaced := true;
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
  if had and jsonb_array_length(keep) = 0 then perform public.sys_note('buff_refused', nm);
  elsif replaced then perform public.sys_note('buff_replaced', nm); end if;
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
      perform public.sys_note('skill_dup', nm);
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

-- ---------- sorteio (uma carta) ----------
-- p_force: null | 'epico' (Épico ou melhor) | 'lendario'. A garantia de Lendário (pity) tem prioridade.
create or replace function public.sys_draw_one(p_char uuid, p_card uuid, p_force text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  part jsonb;
  ch public.characters; cd public.tarot_cards; rw public.tarot_rewards;
  total numeric; r numeric; acc numeric := 0; coins integer; d jsonb; pl jsonb;
  v_pulls integer; v_pm integer; mode text; modes text[]; m text; guaranteed text := null; notes jsonb;
  epic text[] := array['epico','lendario','mitico','secreto','divino'];
begin
  select * into ch from public.characters where id = p_char for update;
  if not found then raise exception 'Ficha não encontrada'; end if;
  if not (public.is_master() or (ch.owner_id = auth.uid() and not ch.is_npc)) then raise exception 'Sem permissão'; end if;
  if not public.card_allowed(p_card, p_char) then raise exception 'Carta indisponível'; end if;
  select * into cd from public.tarot_cards where id = p_card;
  coins := coalesce((ch.data->>'coins')::int, 0);
  if coins < cd.price then raise exception 'Moedas insuficientes'; end if;
  perform set_config('app.draw_notes', '[]', true);

  insert into public.tarot_pity (character_id, card_id, pulls) values (p_char, p_card, 0) on conflict do nothing;
  select t.pulls, t.pulls_mitico into v_pulls, v_pm from public.tarot_pity t where t.character_id = p_char and t.card_id = p_card for update;

  -- ordem de tentativa: garantia de Lendário, depois a garantia pedida (Épico), depois normal
  modes := array[]::text[];
  if cd.pity_mitico > 0 and v_pm + 1 >= cd.pity_mitico then modes := array_append(modes, 'pity_m'); end if;
  if cd.pity_lendario > 0 and v_pulls + 1 >= cd.pity_lendario then modes := array_append(modes, 'pity'); end if;
  if p_force is not null then modes := array_append(modes, p_force); end if;
  modes := array_append(modes, 'normal');
  foreach m in array modes loop
    select coalesce(sum(weight), 0) into total from public.tarot_rewards
      where card_id = p_card and weight > 0 and case m when 'pity_m' then rarity = 'mitico' when 'pity' then rarity = 'lendario' when 'lendario' then rarity = 'lendario'
                                                  when 'epico' then rarity = any(epic) else true end;
    if total > 0 then mode := m; exit; end if;
  end loop;
  if mode is null then raise exception 'Esta carta ainda não tem recompensas'; end if;
  if mode = 'pity_m' then guaranteed := 'mitico'; elsif mode = 'pity' then guaranteed := 'lendario'; elsif mode in ('epico','lendario') then guaranteed := mode; end if;

  r := random() * total;
  for rw in select * from public.tarot_rewards
            where card_id = p_card and weight > 0 and case mode when 'pity_m' then rarity = 'mitico' when 'pity' then rarity = 'lendario' when 'lendario' then rarity = 'lendario'
                                                         when 'epico' then rarity = any(epic) else true end
            order by id loop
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

  -- Lendário (ou melhor) zera a contagem; senão soma 1
  v_pulls := case when rw.rarity = any(array['lendario','mitico','secreto','divino']) and rw.kind <> 'nada' then 0 else v_pulls + 1 end;
  v_pm := case when rw.rarity = any(array['mitico','secreto','divino']) and rw.kind <> 'nada' then 0 else v_pm + 1 end;
  update public.tarot_pity t set pulls = v_pulls, pulls_mitico = v_pm where t.character_id = p_char and t.card_id = p_card;
  notes := coalesce(nullif(current_setting('app.draw_notes', true), ''), '[]')::jsonb;

  return jsonb_build_object(
    'character', to_jsonb(ch),
    'card',   jsonb_build_object('name', cd.name, 'number', cd.number),
    'pity',   case when cd.pity_visivel or public.is_master() then jsonb_build_object('pulls', v_pulls, 'limit', cd.pity_lendario, 'pulls_mitico', v_pm, 'limit_mitico', cd.pity_mitico)
                   else jsonb_build_object('pulls', 0, 'limit', 0, 'pulls_mitico', 0, 'limit_mitico', 0) end,
    'reward', jsonb_build_object('name', rw.name, 'description', rw.description, 'rarity', rw.rarity, 'kind', rw.kind,
                                 'payload', pl, 'notes', notes,
                                 'guaranteed', case when cd.pity_visivel or public.is_master() then guaranteed else null end));
end $$;
revoke all on function public.sys_draw_one(uuid, uuid, text) from public;

create or replace function public.draw_card(p_char uuid, p_card uuid)
returns jsonb language sql security definer set search_path = public as $$
  select public.sys_draw_one(p_char, p_card, null);
$$;
grant execute on function public.draw_card(uuid, uuid) to authenticated;

-- ---------- giros múltiplos ----------
-- 10 giros garantem ao menos 1 Épico (ou melhor): se nenhum dos 9 primeiros foi, o 10º é sorteado só entre Épico+.
create or replace function public.draw_cards(p_char uuid, p_card uuid, p_count integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  ch public.characters; cd public.tarot_cards; one jsonb; rewards jsonb := '[]'::jsonb; last_out jsonb; i integer; got_epic boolean := false;
begin
  if p_count is null or p_count < 1 or p_count > 10 then raise exception 'Escolha de 1 a 10 giros'; end if;
  select * into ch from public.characters where id = p_char;
  if not found then raise exception 'Ficha não encontrada'; end if;
  if not public.card_allowed(p_card, p_char) then raise exception 'Carta indisponível'; end if;
  select * into cd from public.tarot_cards where id = p_card;
  if coalesce((ch.data->>'coins')::int, 0) < cd.price * p_count then
    raise exception 'Moedas insuficientes para % giros (precisa de % moedas)', p_count, cd.price * p_count;
  end if;
  for i in 1..p_count loop
    one := public.sys_draw_one(p_char, p_card, case when p_count = 10 and i = 10 and not got_epic then 'epico' else null end);
    if (one->'reward'->>'kind') <> 'nada' and (one->'reward'->>'rarity') = any(array['epico','lendario','mitico','secreto','divino']) then got_epic := true; end if;
    rewards := rewards || jsonb_build_array(one->'reward');
    last_out := one;
  end loop;
  return jsonb_build_object('character', last_out->'character', 'card', last_out->'card', 'pity', last_out->'pity', 'rewards', rewards);
end $$;
grant execute on function public.draw_cards(uuid, uuid, integer) to authenticated;

-- ---------- chances por raridade + garantia (o jogador vê só raridade e %, nunca as recompensas; Secreto e Divino com chance oculta = null) ----------
drop function if exists public.card_odds(uuid);
create or replace function public.card_odds(p_card uuid, p_char uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare total numeric; res jsonb; ch public.characters; cd public.tarot_cards; v_pulls integer := 0; v_pm integer := 0;
begin
  if p_char is not null then
    select * into ch from public.characters where id = p_char;
    if not found or not (public.is_master() or ch.owner_id = auth.uid()) then raise exception 'Sem permissão'; end if;
    if not public.card_allowed(p_card, p_char) and not public.is_master() then raise exception 'Carta indisponível'; end if;
    select coalesce(max(t.pulls), 0), coalesce(max(t.pulls_mitico), 0) into v_pulls, v_pm from public.tarot_pity t where t.character_id = p_char and t.card_id = p_card;
  elsif not public.is_master() then
    raise exception 'Informe a ficha';
  end if;
  select * into cd from public.tarot_cards where id = p_card;
  if not found then raise exception 'Carta indisponível'; end if;
  select coalesce(sum(weight), 0) into total from public.tarot_rewards where card_id = p_card and weight > 0;
  if total <= 0 then return jsonb_build_object('odds', '[]'::jsonb, 'pity', jsonb_build_object('pulls', v_pulls, 'limit', 0, 'pulls_mitico', v_pm, 'limit_mitico', 0)); end if;
  select coalesce(jsonb_agg(jsonb_build_object('rarity', g.grp, 'chance', case when g.grp in ('secreto','divino') then null else round(g.w / total * 100, 2) end) order by g.ord), '[]'::jsonb) into res
  from (
    select case when kind = 'nada' then 'nada' else rarity end as grp,
           case when kind = 'nada' then 99
                else coalesce(array_position(array['comum','incomum','raro','epico','lendario','mitico','secreto','divino'], rarity), 1) end as ord,
           sum(weight) as w
    from public.tarot_rewards where card_id = p_card and weight > 0
    group by 1, 2
  ) g;
  if not cd.pity_visivel and not public.is_master() then
    return jsonb_build_object('odds', res, 'pity', jsonb_build_object('pulls', 0, 'limit', 0, 'pulls_mitico', 0, 'limit_mitico', 0));
  end if;
  return jsonb_build_object('odds', res, 'pity', jsonb_build_object('pulls', v_pulls,
    'limit', case when exists (select 1 from public.tarot_rewards where card_id = p_card and rarity = 'lendario' and weight > 0) then cd.pity_lendario else 0 end,
    'pulls_mitico', v_pm,
    'limit_mitico', case when exists (select 1 from public.tarot_rewards where card_id = p_card and rarity = 'mitico' and weight > 0) then cd.pity_mitico else 0 end));
end $$;
grant execute on function public.card_odds(uuid, uuid) to authenticated;

-- ---------- grimório: raridades já tiradas por carta ----------
create or replace function public.card_grimoire(p_char uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ch public.characters;
begin
  select * into ch from public.characters where id = p_char;
  if not found or not (public.is_master() or ch.owner_id = auth.uid()) then raise exception 'Sem permissão'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('card_id', c.id, 'number', c.number, 'name', c.name,
      'rarities', coalesce((select jsonb_object_agg(x.rarity, x.n) from (
          select d.rarity, count(*) as n from public.tarot_draws d where d.character_id = p_char and d.card_id = c.id and d.kind <> 'nada' group by d.rarity) x), '{}'::jsonb),
      'draws', (select count(*) from public.tarot_draws d where d.character_id = p_char and d.card_id = c.id)) order by c.number, c.created_at)
    from public.tarot_cards c where public.card_allowed(c.id, p_char)), '[]'::jsonb);
end $$;
grant execute on function public.card_grimoire(uuid) to authenticated;
