-- ============================================================
-- 08_mestres.sql  |  ADMINISTRAÇÃO DE MESTRES (rode quando precisar, um bloco por vez)
-- Quem está na tabela public.masters é mestre: vê e edita tudo.
-- A pessoa precisa JÁ TER CRIADO a conta no app (para existir em auth.users).
-- No SQL Editor selecione só o bloco que quer rodar e clique em Run.
-- ============================================================

-- 1) QUEM É MESTRE AGORA
select m.user_id, u.email, u.created_at as conta_criada_em
from public.masters m
join auth.users u on u.id = m.user_id
order by u.email;

-- 2) TODAS AS CONTAS (para achar o e-mail certo) — "é_mestre" mostra quem já é
select u.email, u.id as user_id, u.created_at as conta_criada_em,
       exists (select 1 from public.masters m where m.user_id = u.id) as é_mestre
from auth.users u
order by u.created_at desc;

-- 3) ADICIONAR MESTRE POR E-MAIL  (troque o e-mail e rode; mostra quem foi adicionado)
insert into public.masters (user_id)
select id from auth.users where lower(email) = lower('email-do-mestre@exemplo.com')
on conflict (user_id) do nothing
returning user_id;
-- Se voltou 0 linhas: o e-mail não existe (a pessoa ainda não criou a conta) ou já era mestre.

-- 4) REMOVER MESTRE POR E-MAIL  (troque o e-mail; cuidado para não ficar sem nenhum mestre)
delete from public.masters
where user_id in (select id from auth.users where lower(email) = lower('email-do-mestre@exemplo.com'))
returning user_id;
