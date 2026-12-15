# Fichas de RPG · Espaço, Xenomorfos & Aliens

App web de fichas de RPG de mesa em português do Brasil. Categorias: **Humano**, **Alien**, **Predador Apex** e **Outros** (o jogador escreve a raça).
React 18 + Vite (JavaScript) · Supabase (login, Postgres, Storage, Realtime) · Vercel · PWA.

## O que tem
- **Ficha**: Nome, Raça, Idade, Altura, Peso, Profissões, Hierarquia/Rank, Player, nascimento e local.
- **Barras** (atual/máximo, botões −10…+10): Insanidade 0/100, Sangue 30/30, Mana 10/10, Resistência 15/15.
- **Atributos** Físico, Foco e Mental, com − / + e botão d20 (1d20 + atributo). Não há nível nem XP.
- **Dados**: `1d20+Físico+2`, `2d6+1d4`, `2d20kh1` (vantagem), `2d20kl1` (desvantagem), botões d4…d100, crítico/falha crítica no d20, histórico e atalhos salvos por ficha.
- **Listas**: Equipamentos, Skills, Talentos, Mutações, Anotações e Histórico (adicionar, editar na hora, ▲▼, busca, “Desfazer” ao remover).
- **Cartão universal** (um único modelo): título editável na faixa do topo, foto com moldura, nome e nome no idioma escolhido (japonês, coreano, chinês, russo, árabe, grego ou nenhum), Rank/Hierarquia, dados, código de barras, cores personalizáveis, baixar PNG e imprimir/PDF.
- **Fotos** (2 por ficha, moldura 7:10): redução e compressão no navegador, envio ao Storage, “Ajustar” com arrastar e zoom (vale na ficha e no cartão).
- **Mestre**: vê e edita todas as fichas; histórico completo de dados ao vivo; cria NPCs; compartilha NPCs com um ou vários players (eles só leem); painel de combate (iniciativa, rodadas, turnos e barras de vários personagens).
- **Party**: qualquer pessoa cria; o dono convida players (que aceitam) ou NPCs. **NPC nunca entra sozinho**: fica “aguardando o mestre”, que aprova ou recusa. (Se quem convida é o mestre, o NPC entra direto.)
- **Salvamento automático** (700 ms) com bloqueio otimista: nunca sobrescreve alteração de outra pessoa sem avisar (“Carregar a versão nova” / “Manter a minha”) e atualiza em **tempo real**.
- Exportar/importar JSON, **link de leitura** por token (sem login, desativável), última ficha em cache para abrir offline só para leitura, PWA instalável.
- Fundo galáctico em vídeo (`public/space.mp4`), com botão 🌌 para ligar/desligar. Com “reduzir movimento” ativado no sistema, usa só a imagem estática.

## Como colocar no ar

### 1) Supabase
1. Crie um projeto em supabase.com.
2. No **SQL Editor**, rode **na ordem**: `sql/01_tabelas.sql`, `02_funcoes_e_rls.sql`, `03_storage.sql`, `04_rpcs_e_realtime.sql`, `05_sistema.sql` e **`06_cartas.sql`** (cartas atuais). Opcional: `07_opcional_exemplo_loja_cartas.sql`. Já instalou antes? Rode só o `06_cartas.sql` (seguro rodar de novo). Detalhes em `sql/LEIA-ME.md`.
3. Em **Authentication → Providers**, deixe E-mail/senha ligado. Em **Authentication → URL Configuration**, coloque o endereço do seu site (Vercel) em *Site URL* e em *Redirect URLs* (necessário para “Esqueci minha senha”).
4. Crie sua conta no app e depois rode o bloco **3** do `sql/08_mestres.sql` (troque o e-mail) para virar mestre. O mesmo arquivo lista quem é mestre (bloco 1), mostra todas as contas (bloco 2) e remove mestre (bloco 4).

### 2) Rodar no seu computador
```bash
npm install
cp .env.example .env     # preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY
npm run dev
npm test                 # testes de dados, transliteração e regras da ficha
```

### 3) Vercel
Suba a pasta para o GitHub, importe no Vercel (preset **Vite**) e cadastre em *Settings → Environment Variables*:
`VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. O `vercel.json` já faz o roteamento do app.

## Estrutura
```
sql/                  01–05 base e sistema · 06_cartas (cartas atuais) · 07 exemplo · 08_mestres (admin de mestres) · LEIA-ME.md
src/lib/              dice.js (dados) · translit.js · sheet.js (regras) · card.js · image.js · api.js · useCharacter.js
src/components/       telas e seções (Sheet, Home, Master, Party, ReadView…)
public/               banner.jpg, space.mp4, manifest e service worker
public/Bar/<barra>/   imagens das barras: sangue/, mana/, insanidade/, resistencia/ (0.webp … 19.webp)
public/fx/buff/       ícones dos BUFFs · public/fx/debuff/  ícones dos DEBUFFs
public/attrs/ · ui/ · icons/   ícones dos atributos, menus e do site/PWA
tests/                node --test
```

## Notas e decisões
- A transliteração do nome é fonética e aproximada; o jogador pode corrigir à mão (botão “Editar” no cartão).
- A raça só é editável em **Outros**; nas demais categorias ela vem da categoria.
- Sem efeitos automáticos: tudo é número e botão manual (nada de penalidade automática).
- Para trocar o fundo: substitua `public/space.mp4` (ideal: curto, leve e sem áudio) e `public/banner.jpg` (proporção 3:1).
- Fontes (Inter, Orbitron e Noto Sans JP/KR/SC/Arabic) vêm do Google Fonts; sem internet o cartão usa a fonte padrão do sistema.


## Sistema, loja e cartas de buff

**Sistema** (menu da ficha) tem 4 abas: Status, Inventário, Loja e Cartas.

- **Status:** o jogador vê só **%** (ex.: 500 de 1000 = 50%). O mestre vê e edita o valor real (500/1000), os atributos (com máximo), o **Estado atual** (BUFF/DEBUFF: fraqueza, veneno…) e as **moedas** de cada ficha.
- **Quem edita o quê:** barras, atributos, estados, moedas e inventário só mudam pelo mestre (ou por compra/carta). Isso é garantido no servidor (trigger `characters_guard`): se o jogador tentar gravar esses campos, são revertidos.
- **Loja** (Painel do Mestre → Loja): o mestre cadastra itens com preço, **estoque total** e **limite por jogador** (vazio = ilimitado). O jogador compra com as moedas que o mestre deu à ficha dele.
- **Cartas** (Painel do Mestre → Cartas): o mestre cadastra cada carta (número, nome, preço) e suas **recompensas** com raridade (comum, incomum, raro, épico, lendário) e peso. O sorteio é ponderado: quanto menor o peso, mais difícil. O painel mostra a chance de cada recompensa. Tipos: nada, moedas, item, buff, habilidade e evolução.
- **Evolução:** da carta nº 4 (The Earth) em diante são cartas de evolução. A recompensa vira um item no inventário; o jogador usa em uma skill/talento (ex.: rank F → E). Só funciona se a skill estiver no rank de origem.
- O saldo de moedas aparece na Home, na Visão geral, na leitura por link e no **cartão** (PNG).

**Limite importante:** o jogador não consegue *alterar* os valores reais, mas eles continuam dentro dos dados da própria ficha (o navegador recebe o número; a interface só mostra %). Quem abrir as ferramentas do navegador consegue ver o valor. Esconder de verdade exigiria separar os dados em outra tabela.

**Suposições:** moedas são por ficha; o jogador nunca vê a lista de recompensas de uma carta; recompensa de buff adiciona um estado e a de habilidade adiciona uma skill.

## Imagens das barras

Sangue, Mana, Insanidade e Resistência mostram uma imagem que muda conforme a % (100, 90, 75, 50, 25, 10, 5, 1 e 0). Qualquer valor acima de 0 nunca mostra a imagem vazia. As imagens ficam em `public/Bar/<barra>/` (`public/Bar/sangue/0.webp … 19.webp`, igual para mana, insanidade e resistencia; `: 0 a 8 = faixas de %, 9 a 19 = estados especiais por DEBUFF).
Os estados especiais ligam sozinhos quando o mestre adiciona um **DEBUFF** com certos nomes (só DEBUFF; BUFF não conta; sem diferenciar acento/maiúscula; prevalece o mais grave):

- **Sangue:** Sangramento/Ferido → sangramento; Queimadura/Chamas → queimadura; Hemorragia → hemorragia; Derretimento → derretimento; Sangue quente/Febre → sangue quente; Veneno/Envenenado → veneno; Veneno necrosante/necrótico → veneno necrosante; Infecção → infecção; Vulnerável/Vulnerabilidade → vulnerável.
- **Mana:** Silêncio → silêncio; Corrupção/Maldição → corrupção; Mana drenada/Diminuição de mana/Drenado → mana drenada.
- **Insanidade:** Colapso → colapso; Pânico/Loucura/Trauma → insanidade; Desespero/Pavor → desespero; Terror → terror; Ganho de insanidade → ganho de insanidade; Alucinação/Paranoia → alucinação.
- **Resistência:** Cansaço, Exaustão, Sobrecarga, Fadiga, Fraqueza, Paralisia (cada um com a sua), Lentidão, Atordoado, Sono, Calor/Calor extremo, Cegueira.

Com mais de um DEBUFF na mesma barra, vale o mais grave (ordem em `SPECIAL_PRIORITY`, `src/lib/sheet.js`). Cada estado é uma letra (a, b, c… k) que aponta para o arquivo 9, 10, 11… 19 da barra.

**BUFF na barra:** um BUFF da barra aparece sozinho (ícone do BUFF no lugar da imagem da %, com o nome ao lado), mesmo sem DEBUFF. **BUFF maior que o DEBUFF:** cada DEBUFF tem uma gravidade (1 leve, 2 média, 3 grave; `SPECIAL_SEVERITY`) e cada BUFF uma força por barra (`BUFF_RULES`). Se a força do BUFF for **maior** que a gravidade do DEBUFF, a barra mantém a imagem normal (o BUFF prevalece); empate ou menor, o DEBUFF continua. Ex.: *Regeneração de sangue* (2) vence *Sangramento* (1), mas não *Hemorragia* (2) nem *Veneno necrosante* (3); *Regeneração de sangue menor* (1) não vence nem o Sangramento. BUFFs que contam: Regeneração de sangue/mana/resistência (e "menor"), Aumento de sangue/mana/resistência, Buff de saúde/mana/resistência (Sangue, Mana e Resistência) e Perda de insanidade/Buff mental (Insanidade). Os demais BUFFs (dano, velocidade, defesa, Adrenalina, Leveza, Concentrado, Sorte etc.) não mexem nas barras. Regeneração "menor" tem força 1 e nunca vence um DEBUFF. BUFF de uma barra não afeta as outras.

Ao remover o DEBUFF, a barra volta a seguir só a %. As regras ficam em `DEBUFF_RULES` (`src/lib/sheet.js`).

As barras podem ficar em **0% ou negativas** (o mestre digita ou usa os botões −; o mínimo é -999999; o máximo continua sendo o teto). A porcentagem **sempre continua visível**, inclusive negativa (ex.: -20%), junto com a imagem de estado especial, se houver. A barra colorida fica vazia abaixo de 0.

**Insanidade é invertida:** em 0% a imagem é a "cheia" (bom) e em 100% é a "vazia" (ruim); a porcentagem exibida continua sendo a de insanidade (0% = são, 100% = insano). Os estados especiais por debuff valem em qualquer valor.

**Resolução das fotos:** a moldura (e a foto no cartão) tem proporção **7:10**. O ideal é **700 × 1000 px**; maiores na mesma proporção também servem (o app reduz para no máximo 1100 px no lado maior). Essa dica aparece embaixo das duas molduras.

**Medo (Desespero / Terror / Pavor):** enquanto o personagem tiver um DEBUFF com um desses nomes, o **jogador** só enxerga a % da **Mana**; as outras barras aparecem como "??%" (também na Home e no link de leitura). É só visual: o **mestre continua vendo os valores reais**, e nada muda nos dados. Fora isso, a % de cada barra continua aparecendo mesmo com qualquer outro efeito ativo, inclusive 0% ou negativa.

## Ícones de BUFF/DEBUFF

Os estados (Estado atual) mostram um ícone ao lado do nome, escolhido automaticamente pelo **nome** (sem acento/maiúscula): Veneno, Envenenado, Veneno necrosante/necrótico, Sangramento, Hemorragia, Queimadura, Chamas, Infecção, Fraqueza, Vulnerável, Paralisia, Silêncio, Atordoado, Lentidão, Calor, Sobrecarregado, Derretimento, Furtividade, Sono, Cegueira, Adrenalina, Sorte, Leveza, Buff de Força/Defesa/Crítico/Mental/Resistência/Agilidade, Aumento de dano físico etc. (70 ícones em `public/fx/buff/` e `public/fx/debuff/`). Sem ícone correspondente, aparece ▲/▼ como antes.
Para o mestre, **Escolher por ícone** (em Sistema → Status) lista todos: clicar preenche nome e tipo (BUFF/DEBUFF). A lista e as palavras-chave ficam em `src/lib/effects.js`. Os ícones são independentes das imagens das barras (que continuam trocando por DEBUFF).

### Ícones dos atributos
Físico, Foco e Mental têm ícone em `public/attrs/<fisico|foco|mental>.webp` (fundo transparente), exibido nos cartões de atributo, nos botões de rolagem, em Sistema → Atributos e na ficha de leitura (`AttrIcon`, em `src/components/sections.jsx`).

## Buffs/debuffs que mudam status
- Em **Sistema → Status → Adicionar estado**, "Status afetados" deixa o mestre adicionar **uma ou mais linhas**: status (Físico, Foco, Mental, Resistência, Mana, Sangue, Insanidade) + valor **positivo ou negativo** + **% ou pontos**. Ex. de droga (BUFF): +10% Físico, −5 pts Mental, −20% Mana. O tipo BUFF/DEBUFF é só o rótulo/ícone; cada linha tem seu próprio sinal.
- **Atributos** (Físico/Foco/Mental): o valor real vira `base × (1 + Σ%/100) + Σpontos` (mín. 0). Ex.: 100 com +10% → todos veem **110** (▲). Rolagens (1d20+Físico) usam o valor real. O mestre edita o valor base e vê o real ao lado.
- **Barras** (Resistência/Mana/Sangue/Insanidade): o efeito altera o **valor máximo** (mín. 1); o valor atual não muda (só é limitado ao novo máximo na exibição). A % e a imagem da barra usam o máximo real. O mestre edita o base e vê "Máximo real com efeitos". Esta interpretação (máximo, não valor atual) é decisão minha.
- **Cartas**: recompensa Buff/Debuff tem o mesmo editor; `draw_card` (sql/06_cartas.sql) copia a lista para a ficha. Efeitos antigos (campos `attr`/`mod`) continuam funcionando.

## Cartas: combinações, raridades e liberação
- **Raridades:** Comum, Incomum, Raro, Épico, Lendário e as novas **Mítico, Secreto e Divino** (pesos sugeridos 0,5 / 0,25 / 0,1; o mestre pode mudar o peso de cada recompensa).
- **Combinação:** na recompensa, tipo "Combinação (várias recompensas juntas)" → adicione partes: Estado (BUFF/DEBUFF com vários status), Evolução de habilidade, Habilidade nova, Item e Moedas (até 12). Quando sorteada, **todas** vêm juntas para a ficha. Uma combinação não contém outra combinação.
- **Liberada para compra:** na lista de cartas há o botão **Ocultar/Liberar** (e o campo no editor). Carta oculta não aparece para os jogadores e o servidor recusa a aposta.
- **Origem da carta:** tudo que vem de um sorteio (estado/BUFF, skill, item, evolução) leva o número da carta (`card`). Estados com arte mostram a **arte da carta como ícone**; skills, itens e evoluções ganham o selo "Carta IV" com a miniatura. A arte fica em `public/cards/<número>.webp` (hoje só a IV · The Emperor; para outra carta, coloque o arquivo e inclua o número em `CARD_ART` em `src/lib/tarot.js`; sem arte aparece o selo 🎴).
- **Giros:** ao tocar numa carta, o jogador escolhe **Girar 1x**, **Girar 10x** ou arrasta a barra de 1 a 10 e toca em **Apostar Nx** (máximo 10 por vez, limitado pelas moedas; mostra o total). Vários giros são tudo-ou-nada no servidor (`draw_cards`, `sql/06_cartas.sql`); 1 giro usa o `draw_card` de sempre. O resultado de vários giros lista todos os prêmios e destaca o melhor.
- **Buffs de carta não acumulam:** para cada **carta + status + sinal (buff ou debuff)** só um valor conta. Raridade **maior** substitui o anterior (o antigo perde só aquele status); raridade **igual ou menor** não conta (o estado nem é adicionado se todos os status dele foram recusados). Status diferentes contam juntos, e **cartas diferentes** (1, 2, 3, 4…) contam separadas. Vale só para estados vindos de carta (`sql/06_cartas.sql`); estados criados à mão pelo mestre continuam acumulando.
- **Habilidades não duplicam:** se a carta der uma habilidade com o mesmo nome de uma que o jogador já tem (ignora maiúsculas e espaços), ela **não** é adicionada de novo (`sql/06_cartas.sql`). Itens e evoluções continuam acumulando.
- **Chances por raridade:** na janela de apostar há "Chances desta carta": cada raridade com a % de sair (e "Azar" se houver recompensa vazia), sem mostrar **quais** recompensas existem nem **quantas** por raridade (várias recompensas da mesma raridade somam numa linha só). Vem da função `card_odds` (`sql/06_cartas.sql`); carta oculta não revela chances.
- **Secreto e Divino:** na tabela de chances aparecem sempre como **"???"** (em todas as cartas, tenham ou não essas raridades). O servidor nem envia a chance real, então o jogador não consegue descobrir.

## Cartas — garantias, acesso e grimório (v10)
- **Garantias (pity) — configuradas na criação/edição da carta:** Lendário (padrão 100 giros) e Mítico (padrão 0 = desligado). Contam por ficha e carta; cada contador zera ao sair a raridade (ou melhor). Se as duas coincidirem, vem o Mítico.
- **Giro de 10x:** garante pelo menos 1 Épico (ou melhor).
- **Revelação em etapas:** nos giros múltiplos as cartas viram da menos rara para a mais rara; há botão "Pular" (respeita "reduzir movimento").
- **Avisos no resultado:** habilidade repetida, buff recusado/substituído e garantias ativadas.
- **Acesso por carta:** "Quem pode" no painel do mestre (todos ou só autorizados); é independente de Liberar/Ocultar.
- **Pacotes por carta:** copiar recompensas de outra carta (importar tudo ou copiar uma).
- **Grimório:** aba do jogador com cada carta e as raridades já tiradas.
- Rode `sql/06_cartas.sql` de novo no Supabase (idempotente).

## Loja — tipos e categorias
Cada item da loja tem **Tipo** (Item, Equipamento ou Habilidade) e **Categoria** opcional (filtro para o jogador). Habilidade vai direto para as skills (rank configurável) e só pode ser comprada uma vez. Rode `sql/05_sistema.sql` e depois `sql/06_cartas.sql` de novo.

**Pity visível ou secreto:** cada carta tem a opção "Jogadores veem o contador da garantia". Desmarcada, o jogador não recebe contador nem o aviso de garantia ativada (o servidor não envia). Valor 0 = garantia desligada.

- **Fotos nas listas:** Equipamentos, Skills e Talentos têm "Adicionar foto" (miniatura, clique para ampliar). Não precisa de SQL novo.
