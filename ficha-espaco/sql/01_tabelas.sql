-- ============================================================
-- 01_tabelas.sql  |  Fichas de RPG: Espaço / Xenomorfos / Aliens
-- Rode os arquivos 01 → 02 → 03 → 04 no SQL Editor do Supabase.
-- ============================================================
create extension if not exists pgcrypto;

-- Mestres (quem está aqui vê e edita tudo)
create table if not exists public.masters (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- Fichas de players e NPCs. Os dados da ficha ficam em "data" (jsonb).
create table if not exists public.characters (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references auth.users(id) on delete cascade, -- player dono (NPC: o mestre que criou)
  is_npc        boolean not null default false,
  category      text not null default 'humano'
                check (category in ('humano','alien','predador','outros')),
  name          text not null default '',
  data          jsonb not null default '{}'::jsonb,
  rev           integer not null default 1,           -- bloqueio otimista
  share_token   text unique,                          -- link de leitura
  share_enabled boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists characters_owner_idx on public.characters(owner_id);
create index if not exists characters_npc_idx   on public.characters(is_npc);

-- NPC compartilhado com um ou vários players (só leitura para eles)
create table if not exists public.npc_shares (
  character_id uuid not null references public.characters(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (character_id, user_id)
);

-- Histórico completo de dados
create table if not exists public.rolls (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  character_id   uuid references public.characters(id) on delete set null,
  character_name text not null default '',
  expression     text not null,
  total          integer not null,
  detail         jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);
create index if not exists rolls_created_idx on public.rolls(created_at desc);
create index if not exists rolls_char_idx    on public.rolls(character_id);

-- Parties
create table if not exists public.parties (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  owner_id   uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- status: invited (aguarda o player aceitar) | pending_master (NPC aguarda o mestre)
--         accepted | declined
create table if not exists public.party_members (
  id           uuid primary key default gen_random_uuid(),
  party_id     uuid not null references public.parties(id) on delete cascade,
  character_id uuid not null references public.characters(id) on delete cascade,
  status       text not null default 'invited'
               check (status in ('invited','pending_master','accepted','declined')),
  invited_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (party_id, character_id)
);
create index if not exists party_members_party_idx on public.party_members(party_id);

-- Combate do mestre (uma linha por mestre)
create table if not exists public.combats (
  master_id  uuid primary key references auth.users(id) on delete cascade,
  round      integer not null default 1,
  turn       integer not null default 0,
  entries    jsonb   not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
