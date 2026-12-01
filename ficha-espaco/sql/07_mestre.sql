// remover mestre
delete from public.masters
where user_id = (select id from auth.users where email = 'ronandasilva0983@gmail.com');

//adicionar mestre
insert into public.masters (user_id)
select id from auth.users
where email in ('ronandasilva0983@gmail.com');
