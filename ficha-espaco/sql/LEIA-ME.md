# SQL do projeto

Rode no **SQL Editor do Supabase**, na ordem:

| Arquivo | O que faz |
|---|---|
| `01_tabelas.sql` | tabelas |
| `02_funcoes_e_rls.sql` | funções, permissões (RLS) e party |
| `03_storage.sql` | bucket de fotos |
| `04_rpcs_e_realtime.sql` | funções do app e tempo real |
| `05_sistema.sql` | loja, cartas, inventário, bloqueio de campos do mestre |
| `06_cartas.sql` | **cartas atuais** (raridades, combinações, buffs com status, giros, regras anti-duplicação) |
| `07_opcional_exemplo_loja_cartas.sql` | opcional: item e carta de exemplo |

## Já instalei antes — o que rodo?
- Só o **`06_cartas.sql`** (é seguro rodar de novo e substitui os antigos 09 a 14).
- Se criar party dava erro de RLS e você nunca rodou o `07_correcao_party` antigo, rode o `02_funcoes_e_rls.sql` de novo (já inclui a correção).

## Regras para manter organizado
- Cada arquivo tem um assunto; mudanças em cartas vão no `06`, sem criar arquivos soltos novos.
- Todos usam `create or replace`/`if not exists`, então podem ser rodados de novo.
- Arquivos seus (ex.: definir o mestre) ficam fora desta pasta ou com prefixo `99_`.
