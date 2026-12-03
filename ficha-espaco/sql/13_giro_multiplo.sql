-- 13: apostar em até 10 cartas de uma vez (tudo ou nada: se faltar moeda, nenhum giro é feito).
-- Usa a função draw_card do 12, então rode o 12 antes. Seguro rodar de novo.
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
