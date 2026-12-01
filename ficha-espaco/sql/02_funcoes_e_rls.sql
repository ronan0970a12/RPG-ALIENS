-- ============================================================
-- 02_funcoes_e_rls.sql  |  funções auxiliares, gatilhos e RLS
-- ============================================================

-- É mestre?
create or replace function public.is_master()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.masters where user_id = auth.uid());
$$;

-- Parties que o usuário enxerga (dono, dono de personagem membro, ou NPC compartilhado com ele)
create or replace function public.my_party_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select p.id from public.parties p where p.owner_id = auth.uid()
  union
  select pm.party_id from public.party_members pm
    join public.characters c on c.id = pm.character_id where c.owner_id = auth.uid()
  union
  select pm.party_id from public.party_members pm
    join public.npc_shares s on s.character_id = pm.character_id where s.user_id = auth.uid();
$$;

-- Gatilho: sobe a revisão, atualiza updated_at e impede que player mude dono/tipo
create or replace function public.characters_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.rev := old.rev + 1;
    new.updated_at := now();
    new.created_at := old.created_at;
    if not public.is_master() then
      new.owner_id := old.owner_id;
      new.is_npc   := old.is_npc;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists characters_guard_trg on public.characters;
create trigger characters_guard_trg before update on public.characters
  for each row execute function public.characters_guard();

-- ---------------- RLS ----------------
alter table public.masters       enable row level security;
alter table public.characters    enable row level security;
alter table public.npc_shares    enable row level security;
alter table public.rolls         enable row level security;
alter table public.parties       enable row level security;
alter table public.party_members enable row level security;
alter table public.combats       enable row level security;

-- masters: cada um só descobre se ele mesmo é mestre
drop policy if exists masters_self on public.masters;
create policy masters_self on public.masters for select using (user_id = auth.uid());

-- characters
drop policy if exists chars_select on public.characters;
create policy chars_select on public.characters for select using (
  owner_id = auth.uid()
  or public.is_master()
  or exists (select 1 from public.npc_shares s where s.character_id = id and s.user_id = auth.uid())
);
drop policy if exists chars_insert on public.characters;
create policy chars_insert on public.characters for insert with check (
  (owner_id = auth.uid() and is_npc = false) or (public.is_master() and is_npc = true)
);
drop policy if exists chars_update on public.characters;
create policy chars_update on public.characters for update using (
  (owner_id = auth.uid() and is_npc = false) or public.is_master()
) with check (
  (owner_id = auth.uid() and is_npc = false) or public.is_master()
);
drop policy if exists chars_delete on public.characters;
create policy chars_delete on public.characters for delete using (
  (owner_id = auth.uid() and is_npc = false) or public.is_master()
);

-- npc_shares: o player vê o que é dele; só o mestre cria/remove
drop policy if exists shares_select on public.npc_shares;
create policy shares_select on public.npc_shares for select using (user_id = auth.uid() or public.is_master());
drop policy if exists shares_write on public.npc_shares;
create policy shares_write on public.npc_shares for all using (public.is_master()) with check (public.is_master());

-- rolls: cada um grava as próprias; lê as próprias; o mestre lê todas
drop policy if exists rolls_select on public.rolls;
create policy rolls_select on public.rolls for select using (user_id = auth.uid() or public.is_master());
drop policy if exists rolls_insert on public.rolls;
create policy rolls_insert on public.rolls for insert with check (user_id = auth.uid());
drop policy if exists rolls_delete on public.rolls;
create policy rolls_delete on public.rolls for delete using (public.is_master());

-- parties
drop policy if exists parties_select on public.parties;
create policy parties_select on public.parties for select using (
  owner_id = auth.uid() or public.is_master() or id in (select public.my_party_ids())
);
drop policy if exists parties_insert on public.parties;
create policy parties_insert on public.parties for insert with check (owner_id = auth.uid());
drop policy if exists parties_update on public.parties;
create policy parties_update on public.parties for update using (owner_id = auth.uid() or public.is_master());
drop policy if exists parties_delete on public.parties;
create policy parties_delete on public.parties for delete using (owner_id = auth.uid() or public.is_master());

-- party_members: leitura direta; escrita só pelas funções abaixo
drop policy if exists pm_select on public.party_members;
create policy pm_select on public.party_members for select using (
  public.is_master() or party_id in (select public.my_party_ids())
);

-- combats: só o mestre
drop policy if exists combats_master on public.combats;
create policy combats_master on public.combats for all
  using (public.is_master() and master_id = auth.uid())
  with check (public.is_master() and master_id = auth.uid());
