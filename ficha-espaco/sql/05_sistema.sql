-- ============================================================
-- 05_sistema.sql  |  Sistema: % para o player, estados (BUFF/DEBUFF), moedas,
--                    inventário, loja, cartas de aposta e evolução de habilidades.
-- Rode DEPOIS dos arquivos 01 a 04.
-- ============================================================

-- ---------- 1) Dados que só o mestre altera ----------
-- Chaves protegidas dentro de characters.data: bars, attrs, attrMax, effects, coins, inventory.
-- O player continua salvando o resto da ficha normalmente; se tentar mexer nessas chaves, o servidor desfaz.
create or replace function public.characters_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  priv boolean := public.is_master() or coalesce(current_setting('app.system_write', true), '') = '1';
  keys text[] := array['bars','attrs','attrMax','effects','coins','inventory'];
begin
  if tg_op = 'INSERT' then
    if not priv then
      new.data := coalesce(new.data, '{}'::jsonb) - array['effects','coins','inventory'];
    end if;
    return new;
  end if;

  new.rev := old.rev + 1;
  new.updated_at := now();
  new.created_at := old.created_at;
  if not public.is_master() then
    new.owner_id := old.owner_id;
    new.is_npc   := old.is_npc;
  end if;
  if not priv then
    new.data := (coalesce(new.data, '{}'::jsonb) - keys) || jsonb_strip_nulls(jsonb_build_object(
      'bars', old.data->'bars', 'attrs', old.data->'attrs', 'attrMax', old.data->'attrMax',
      'effects', old.data->'effects', 'coins', old.data->'coins', 'inventory', old.data->'inventory'));
  end if;
  return new;
end $$;

drop trigger if exists characters_guard_trg on public.characters;
create trigger characters_guard_trg before insert or update on public.characters
  for each row execute function public.characters_guard();

-- ---------- 2) Tabelas ----------
create table if not exists public.shop_items (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  description    text not null default '',
  image          text not null default '',
  price          integer not null default 0 check (price >= 0),
  stock          integer check (stock is null or stock >= 0),            -- quantidade máxima no total (vazio = ilimitado)
  max_per_player integer check (max_per_player is null or max_per_player >= 1), -- limite por personagem (vazio = ilimitado)
  active         boolean not null default true,
  sort           integer not null default 0,
  created_at     timestamptz not null default now()
);

-- tipo do item (Item, Equipamento ou Habilidade), categoria livre para agrupar e rank inicial da habilidade
alter table public.shop_items add column if not exists kind text not null default 'item';
alter table public.shop_items drop constraint if exists shop_items_kind_check;
alter table public.shop_items add constraint shop_items_kind_check check (kind in ('item','equipamento','habilidade'));
alter table public.shop_items add column if not exists category text not null default '';
alter table public.shop_items add column if not exists skill_rank text not null default 'F';

create table if not exists public.shop_purchases (
  id           uuid primary key default gen_random_uuid(),
  item_id      uuid not null references public.shop_items(id) on delete cascade,
  character_id uuid not null references public.characters(id) on delete cascade,
  qty          integer not null check (qty > 0),
  price        integer not null,
  created_at   timestamptz not null default now()
);
create index if not exists shop_purchases_item_idx on public.shop_purchases(item_id);

create table if not exists public.tarot_cards (
  id          uuid primary key default gen_random_uuid(),
  number      integer not null default 1,
  name        text not null,
  description text not null default '',
  image       text not null default '',
  price       integer not null default 0 check (price >= 0),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists public.tarot_rewards (
  id          uuid primary key default gen_random_uuid(),
  card_id     uuid not null references public.tarot_cards(id) on delete cascade,
  kind        text not null default 'item'
              check (kind in ('nada','moedas','item','buff','habilidade','evolucao')),
  name        text not null,
  description text not null default '',
  rarity      text not null default 'comum'
              check (rarity in ('comum','incomum','raro','epico','lendario')),
  weight      numeric not null default 10 check (weight > 0),   -- quanto MAIOR, mais fácil de sair
  payload     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists tarot_rewards_card_idx on public.tarot_rewards(card_id);

create table if not exists public.tarot_draws (
  id             uuid primary key default gen_random_uuid(),
  character_id   uuid references public.characters(id) on delete cascade,
  character_name text not null default '',
  card_id        uuid references public.tarot_cards(id) on delete set null,
  card_name      text not null default '',
  reward_name    text not null default '',
  rarity         text not null default 'comum',
  kind           text not null default 'nada',
  created_at     timestamptz not null default now()
);
create index if not exists tarot_draws_char_idx on public.tarot_draws(character_id, created_at desc);

-- ---------- 3) RLS ----------
alter table public.shop_items     enable row level security;
alter table public.shop_purchases enable row level security;
alter table public.tarot_cards    enable row level security;
alter table public.tarot_rewards  enable row level security;
alter table public.tarot_draws    enable row level security;

drop policy if exists shop_items_read on public.shop_items;
create policy shop_items_read on public.shop_items for select to authenticated using (active or public.is_master());
drop policy if exists shop_items_write on public.shop_items;
create policy shop_items_write on public.shop_items for all to authenticated using (public.is_master()) with check (public.is_master());

drop policy if exists shop_purchases_read on public.shop_purchases;
create policy shop_purchases_read on public.shop_purchases for select to authenticated using (
  public.is_master() or exists (select 1 from public.characters c where c.id = character_id and c.owner_id = auth.uid()));

drop policy if exists tarot_cards_read on public.tarot_cards;
create policy tarot_cards_read on public.tarot_cards for select to authenticated using (active or public.is_master());
drop policy if exists tarot_cards_write on public.tarot_cards;
create policy tarot_cards_write on public.tarot_cards for all to authenticated using (public.is_master()) with check (public.is_master());

-- recompensas: só o mestre enxerga (o player descobre ao apostar)
drop policy if exists tarot_rewards_master on public.tarot_rewards;
create policy tarot_rewards_master on public.tarot_rewards for all to authenticated using (public.is_master()) with check (public.is_master());

drop policy if exists tarot_draws_read on public.tarot_draws;
create policy tarot_draws_read on public.tarot_draws for select to authenticated using (
  public.is_master() or exists (select 1 from public.characters c where c.id = character_id and c.owner_id = auth.uid()));

-- ---------- 4) Funções (RPC) ----------
-- Soma um item ao inventário (agrupa quando já existe igual)
create or replace function public.sys_inv_add(inv jsonb, entry jsonb)
returns jsonb language plpgsql immutable as $$
declare out jsonb := '[]'::jsonb; el jsonb; found boolean := false;
begin
  inv := coalesce(inv, '[]'::jsonb);
  for el in select * from jsonb_array_elements(inv) loop
    if not found
       and coalesce(el->>'kind','')    = coalesce(entry->>'kind','')
       and coalesce(el->>'name','')    = coalesce(entry->>'name','')
       and coalesce(el->>'from','')    = coalesce(entry->>'from','')
       and coalesce(el->>'to','')      = coalesce(entry->>'to','')
       and coalesce(el->>'item_id','') = coalesce(entry->>'item_id','') then
      el := jsonb_set(el, '{qty}', to_jsonb(coalesce((el->>'qty')::int, 1) + coalesce((entry->>'qty')::int, 1)));
      found := true;
    end if;
    out := out || jsonb_build_array(el);
  end loop;
  if not found then out := out || jsonb_build_array(entry); end if;
  return out;
end $$;

-- Mestre altera barras, atributos, estados, moedas e inventário de qualquer ficha
create or replace function public.set_system(p_id uuid, p_patch jsonb)
returns public.characters language plpgsql security definer set search_path = public as $$
declare ch public.characters; d jsonb; k text;
begin
  if not public.is_master() then raise exception 'Apenas o mestre altera o sistema'; end if;
  select * into ch from public.characters where id = p_id for update;
  if not found then raise exception 'Ficha não encontrada'; end if;
  d := ch.data;
  foreach k in array array['bars','attrs','attrMax','effects','coins','inventory'] loop
    if p_patch ? k then d := jsonb_set(d, array[k], p_patch->k, true); end if;
  end loop;
  update public.characters set data = d where id = p_id returning * into ch;
  return ch;
end $$;

-- Vitrine da loja: itens ativos + quanto já foi vendido + quanto este personagem já comprou
drop function if exists public.shop_overview(uuid);
create or replace function public.shop_overview(p_char uuid)
returns table (id uuid, name text, description text, image text, price integer,
               stock integer, max_per_player integer, sold bigint, mine bigint,
               kind text, category text, skill_rank text)
language sql stable security definer set search_path = public as $$
  select i.id, i.name, i.description, i.image, i.price, i.stock, i.max_per_player,
         coalesce((select sum(p.qty) from public.shop_purchases p where p.item_id = i.id), 0),
         coalesce((select sum(p.qty) from public.shop_purchases p where p.item_id = i.id and p.character_id = p_char), 0),
         i.kind, i.category, i.skill_rank
    from public.shop_items i
   where i.active
   order by i.sort, i.created_at;
$$;

-- Compra: desconta moedas, respeita estoque e limite, entrega ao inventário
create or replace function public.buy_item(p_char uuid, p_item uuid, p_qty integer default 1)
returns public.characters language plpgsql security definer set search_path = public as $$
declare ch public.characters; it public.shop_items; sold integer; mine integer; cost integer; coins integer; entry jsonb;
begin
  if p_qty is null or p_qty < 1 then raise exception 'Quantidade inválida'; end if;
  select * into ch from public.characters where id = p_char for update;
  if not found then raise exception 'Ficha não encontrada'; end if;
  if not (public.is_master() or (ch.owner_id = auth.uid() and not ch.is_npc)) then raise exception 'Sem permissão'; end if;
  select * into it from public.shop_items where id = p_item and active for update;
  if not found then raise exception 'Item indisponível'; end if;

  if it.kind = 'habilidade' then
    if p_qty <> 1 then raise exception 'Habilidades são compradas uma de cada vez'; end if;
    if exists (select 1 from jsonb_array_elements(coalesce(ch.data #> '{lists,skills}', '[]'::jsonb)) x
                where lower(trim(x->>'name')) = lower(trim(it.name))) then
      raise exception 'Você já tem esta habilidade';
    end if;
  end if;
  select coalesce(sum(qty), 0) into sold from public.shop_purchases where item_id = p_item;
  if it.stock is not null and sold + p_qty > it.stock then raise exception 'Estoque insuficiente'; end if;
  select coalesce(sum(qty), 0) into mine from public.shop_purchases where item_id = p_item and character_id = p_char;
  if it.max_per_player is not null and mine + p_qty > it.max_per_player then raise exception 'Limite por personagem atingido'; end if;

  cost  := it.price * p_qty;
  coins := coalesce((ch.data->>'coins')::int, 0);
  if coins < cost then raise exception 'Moedas insuficientes'; end if;

  perform set_config('app.system_write', '1', true);
  if it.kind = 'habilidade' then
    update public.characters
       set data = jsonb_set(jsonb_set(data, '{coins}', to_jsonb(coins - cost), true),
                            '{lists,skills}', coalesce(data #> '{lists,skills}', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
                              'id', gen_random_uuid()::text, 'name', it.name, 'extra', '', 'desc', it.description, 'photo', it.image,
                              'rank', coalesce(nullif(it.skill_rank, ''), 'F'), 'origin', 'loja')), true)
     where id = p_char returning * into ch;
  else
    entry := jsonb_build_object('id', gen_random_uuid()::text, 'item_id', it.id::text, 'kind', it.kind,
                                'name', it.name, 'desc', it.description, 'image', it.image, 'qty', p_qty);
    update public.characters
       set data = jsonb_set(jsonb_set(data, '{coins}', to_jsonb(coins - cost), true),
                            '{inventory}', public.sys_inv_add(data->'inventory', entry), true)
     where id = p_char returning * into ch;
  end if;
  insert into public.shop_purchases (item_id, character_id, qty, price) values (p_item, p_char, p_qty, it.price);
  return ch;
end $$;

-- Aposta em uma carta: sorteio ponderado (peso maior = mais fácil; raros têm peso menor)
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
           'desc', rw.description, 'duration', coalesce(pl->>'duration', ''), 'source', 'carta')), true);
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

-- Usa um item de evolução em uma habilidade (ex.: rank F -> E)
create or replace function public.use_evolution(p_char uuid, p_inv text, p_skill text)
returns public.characters language plpgsql security definer set search_path = public as $$
declare
  ch public.characters; d jsonb; inv jsonb; ev jsonb; frm text; tto text; lst text; sk jsonb; out jsonb;
  done boolean := false; new_inv jsonb := '[]'::jsonb; el jsonb; q integer;
begin
  select * into ch from public.characters where id = p_char for update;
  if not found then raise exception 'Ficha não encontrada'; end if;
  if not (public.is_master() or (ch.owner_id = auth.uid() and not ch.is_npc)) then raise exception 'Sem permissão'; end if;
  d := ch.data;
  inv := coalesce(d->'inventory', '[]'::jsonb);
  select e into ev from jsonb_array_elements(inv) e where e->>'id' = p_inv and e->>'kind' = 'evolucao' limit 1;
  if ev is null then raise exception 'Item de evolução não encontrado'; end if;
  frm := coalesce(ev->>'from', 'F'); tto := coalesce(ev->>'to', 'E');

  foreach lst in array array['skills', 'talentos'] loop
    out := '[]'::jsonb;
    for sk in select * from jsonb_array_elements(coalesce(d #> array['lists', lst], '[]'::jsonb)) loop
      if not done and sk->>'id' = p_skill then
        if coalesce(sk->>'rank', 'F') <> frm then
          raise exception 'Essa habilidade está no rank % e este item evolui do rank % para o %', coalesce(sk->>'rank', 'F'), frm, tto;
        end if;
        sk := jsonb_set(sk, '{rank}', to_jsonb(tto), true);
        done := true;
      end if;
      out := out || jsonb_build_array(sk);
    end loop;
    d := jsonb_set(d, array['lists', lst], out, true);
  end loop;
  if not done then raise exception 'Habilidade não encontrada'; end if;

  for el in select * from jsonb_array_elements(inv) loop
    if el->>'id' = p_inv then
      q := coalesce((el->>'qty')::int, 1) - 1;
      if q >= 1 then new_inv := new_inv || jsonb_build_array(jsonb_set(el, '{qty}', to_jsonb(q))); end if;
    else
      new_inv := new_inv || jsonb_build_array(el);
    end if;
  end loop;
  d := jsonb_set(d, '{inventory}', new_inv, true);

  perform set_config('app.system_write', '1', true);
  update public.characters set data = d where id = p_char returning * into ch;
  return ch;
end $$;

grant execute on function public.set_system(uuid, jsonb)             to authenticated;
grant execute on function public.shop_overview(uuid)                 to authenticated;
grant execute on function public.buy_item(uuid, uuid, integer)       to authenticated;
grant execute on function public.draw_card(uuid, uuid)               to authenticated;
grant execute on function public.use_evolution(uuid, text, text)     to authenticated;

-- Realtime
do $$
declare t text;
begin
  foreach t in array array['shop_items','tarot_cards','tarot_draws'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
