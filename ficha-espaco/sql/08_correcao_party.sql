-- Corrige "violação de regra (RLS)" ao criar party. Rode no SQL Editor se você já rodou o 02 antes.
drop policy if exists parties_select on public.parties;
create policy parties_select on public.parties for select using (
  owner_id = auth.uid() or public.is_master() or id in (select public.my_party_ids())
);
