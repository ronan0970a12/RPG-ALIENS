-- ============================================================
-- 04_rpcs_e_realtime.sql  |  funções seguras (RPC) e Realtime
-- ============================================================

-- Ajusta as barras de qualquer ficha (só o mestre) sem reescrever a ficha inteira
create or replace function public.set_bars(p_id uuid, p_bars jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_master() then raise exception 'Apenas o mestre pode usar set_bars'; end if;
  update public.characters
     set data = jsonb_set(data, '{bars}', coalesce(data->'bars', '{}'::jsonb) || p_bars, true)
   where id = p_id;
end $$;

-- Lista quem pode ser convidado: fichas de players (qualquer um) + NPCs disponíveis
-- (mestre: todos os NPCs; player: só os compartilhados com ele). Só devolve dados básicos.
create or replace function public.list_invitable()
returns table (id uuid, name text, category text, is_npc boolean, photo text)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.category, c.is_npc, c.data->'photos'->>0
    from public.characters c
   where auth.uid() is not null
     and ( c.is_npc = false
        or public.is_master()
        or exists (select 1 from public.npc_shares s where s.character_id = c.id and s.user_id = auth.uid()) )
   order by c.is_npc, c.name;
$$;

-- Convida uma ficha (player ou NPC) para a party
create or replace function public.invite_to_party(p_party uuid, p_character uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  ch public.characters%rowtype;
  st text;
  new_id uuid;
begin
  if me is null then raise exception 'Não autenticado'; end if;
  if not (public.is_master() or exists (select 1 from public.parties where id = p_party and owner_id = me)) then
    raise exception 'Só o dono da party (ou o mestre) pode convidar';
  end if;
  select * into ch from public.characters where id = p_character;
  if not found then raise exception 'Ficha não encontrada'; end if;

  if ch.is_npc then
    if public.is_master() then
      st := 'accepted';                -- o próprio mestre decide na hora
    elsif exists (select 1 from public.npc_shares where character_id = ch.id and user_id = me) then
      st := 'pending_master';          -- NPC nunca entra sozinho: o mestre aprova
    else
      raise exception 'Esse NPC não está disponível para você';
    end if;
  else
    st := case when ch.owner_id = me then 'accepted' else 'invited' end;
  end if;

  insert into public.party_members (party_id, character_id, status, invited_by)
  values (p_party, p_character, st, me)
  on conflict (party_id, character_id) do update set status = excluded.status, invited_by = me
  returning id into new_id;
  return new_id;
end $$;

-- O dono da ficha aceita ou recusa um convite
create or replace function public.respond_invite(p_member uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.party_members pm
     set status = case when p_accept then 'accepted' else 'declined' end
    from public.characters c
   where pm.id = p_member and c.id = pm.character_id
     and c.owner_id = auth.uid() and c.is_npc = false and pm.status = 'invited';
end $$;

-- O mestre aprova ou recusa NPC pendente
create or replace function public.master_decide_npc(p_member uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_master() then raise exception 'Apenas o mestre decide'; end if;
  update public.party_members
     set status = case when p_approve then 'accepted' else 'declined' end
   where id = p_member and status = 'pending_master';
end $$;

-- Sair / remover da party (dono da party, mestre ou dono da ficha)
create or replace function public.leave_party(p_member uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.party_members pm
   using public.parties p, public.characters c
   where pm.id = p_member and p.id = pm.party_id and c.id = pm.character_id
     and ( p.owner_id = auth.uid() or public.is_master() or c.owner_id = auth.uid() );
end $$;

-- Membros da party com dados básicos (nome, categoria, foto, barras)
create or replace function public.party_roster(p_party uuid)
returns table (member_id uuid, character_id uuid, status text, is_npc boolean,
               name text, category text, photo text, rank text, bars jsonb)
language sql stable security definer set search_path = public as $$
  select pm.id, c.id, pm.status, c.is_npc, c.name, c.category,
         c.data->'photos'->>0,
         c.data->'info'->>'rank',
         case when pm.status = 'accepted' then c.data->'bars' else null end
    from public.party_members pm
    join public.characters c on c.id = pm.character_id
   where pm.party_id = p_party
     and ( public.is_master() or p_party in (select public.my_party_ids()) )
   order by pm.created_at;
$$;

-- Leitura pública por token (sem login), só se o link estiver ativo
create or replace function public.get_shared_character(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'category', c.category,
                            'is_npc', c.is_npc, 'data', c.data)
    from public.characters c
   where c.share_token = p_token and c.share_enabled = true
   limit 1;
$$;


-- Lista de contas (para o mestre compartilhar NPCs): e-mail + nomes das fichas de cada um
create or replace function public.list_players()
returns table (user_id uuid, email text, characters text[])
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_master() then raise exception 'Apenas o mestre'; end if;
  return query
    select u.id, u.email::text,
           coalesce(array_agg(c.name order by c.name) filter (where c.id is not null), '{}')
      from auth.users u
      left join public.characters c on c.owner_id = u.id and c.is_npc = false
     group by u.id, u.email
     order by u.email;
end $$;

grant execute on function public.list_players()                 to authenticated;
grant execute on function public.is_master()                      to authenticated;
grant execute on function public.set_bars(uuid, jsonb)            to authenticated;
grant execute on function public.list_invitable()                 to authenticated;
grant execute on function public.invite_to_party(uuid, uuid)      to authenticated;
grant execute on function public.respond_invite(uuid, boolean)    to authenticated;
grant execute on function public.master_decide_npc(uuid, boolean) to authenticated;
grant execute on function public.leave_party(uuid)                to authenticated;
grant execute on function public.party_roster(uuid)               to authenticated;
grant execute on function public.get_shared_character(text)       to anon, authenticated;

-- Realtime
do $$
declare t text;
begin
  foreach t in array array['characters','rolls','parties','party_members','npc_shares','combats'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ------------------------------------------------------------
-- COMO TORNAR ALGUÉM MESTRE (troque o e-mail e rode):
--   insert into public.masters (user_id)
--   select id from auth.users where email = 'mestre@exemplo.com';
-- ------------------------------------------------------------
