# Simulados canônicos + Angoff — plano

## Contexto

Hoje cada aplicação de um simulado numa IES é um registro em `simulados_admin` com 100 linhas próprias em `questoes_simulado`. O mesmo conjunto de questões é reenviado por XLSX várias vezes. Dados de produção (04/12):

- 8.640 linhas de questões, mas só ~2.900 enunciados distintos.
- ~15 famílias de simulados com o mesmo conjunto (uma delas aparece em 11 simulados).
- As cópias já divergem: **79 questões idênticas têm gabarito diferente** entre cópias, 10 têm anulação diferente e 657 têm comentário diferente.
- A UNIATENAS recebe as mesmas questões em outra ordem. Conferido caso a caso: as alternativas e a letra do gabarito são as mesmas. As diferenças de texto são só de formatação ("A) " no início, ponto final).
- Angoff não existe no Academy. Hoje o corte de proficiência é `score_proprio >= 60`, fixo nas RPCs do gestor e do mentor.

O objetivo é que as questões e o limítrofe de Angoff morem num **simulado canônico** (A, B, C… por ano) e que cada aplicação (o nome que gestor e aluno veem) herde os dois.

### Decisões já tomadas com o João
1. **Cópia gerenciada.** O admin cadastra as questões uma vez, no canônico. Ao criar a aplicação, o banco gera sozinho as linhas em `questoes_simulado`, com ponteiro para a questão canônica. Assim nenhuma das ~40 RPCs, edge functions ou telas que leem `questoes_simulado` precisa mudar. Deduplicar de verdade economizaria só ~20 MB (a tabela tem 29 MB) e exigiria refazer RLS, escritas e embeds.
2. **Legado intocado.** Os simulados existentes continuam exatamente como estão: linhas, ids, respostas, `answer_progress`, notas TRI, anulações e divergências. Ficam com `canonico_id = null` e são marcados como "legado" no admin. **Nenhuma recalibração e nenhuma escrita em dado histórico.** **Única exceção:** a família do 2º Simulado UVA (com o 8º USCS de 30/10 e o FUNEPE de 03/11), que ainda não tem TRI e entra no canônico só por ponteiro (Fase 1b).
3. **UNIATENAS = especial vinculado.** Herda as questões e o Angoff do canônico, só que com ordem própria. Na prática:
   - O admin escolhe "Especial", escolhe o canônico (ex.: C/2026) e sobe **o mesmo XLSX da prova da UNIATENAS que ele já recebe hoje**.
   - O sistema casa cada questão do XLSX com a questão canônica pelo enunciado normalizado (sem espaços, "A)" e pontuação), como o De:Para do PARACATU é montado hoje.
   - Ele mostra uma prévia: "nº UNIATENAS → nº canônico, % de semelhança, gabarito confere?".
   - Se todas casam 1 para 1 e o gabarito bate, o admin confirma. O banco gera as 100 linhas na ordem da UNIATENAS, com o conteúdo do canônico. O conteúdo do XLSX é só usado para casar, não é gravado.
   - Se alguma questão não casa, ou casa com gabarito diferente, a criação é bloqueada e a linha aparece destacada. O admin corrige o XLSX ou escolhe a questão manualmente na prévia.
   - Nenhum mapa precisa ser montado à mão.
4. **Angoff = um número por canônico.**
5. **Correções no canônico; anulação por aplicação.** Enunciado, comentário, tema e área são corrigidos uma vez e propagam. A anulação pode valer para uma aplicação só ou ser disparada para todas.
6. **Uma rodada TRI = um canônico.** A calibração é pooled entre as aplicações dele, como a skill já faz por rodada. Numa reaplicação, a calibração junta as antigas e as novas, e só as novas sobem.
7. **O motor ancora o Angoff (acerto esperado %) em 60, com DP 15.** Front e RPCs não mudam. Detalhes na Fase 4.
8. **TRI sem Angoff continua existindo** (decisão do João em 15/12). Alguns simulados terão TRI calibrado sem Angoff, com o script atual (escala própria 65/15). Cada aplicação guarda seu **modo de TRI**:
   - `angoff`: calibra com o Angoff do canônico, limítrofe em 60;
   - `sem_angoff`: calibra como hoje, sem `--angoff`;
   - `nenhum`: não entra no TRI (reciclados, aplicações atípicas).

   O modo `angoff` só é permitido se o canônico tiver `angoff_questoes`. Um canônico pode existir sem Angoff, e aí as aplicações dele são `sem_angoff` ou `nenhum`.

## Arquitetura

```
simulados_canonicos (A/2026, B/2026…, angoff_questoes)
  └─ questoes_canonicas (numero 1..N, conteúdo, gabarito)
        │  instanciar (cópia gerenciada + trigger de propagação)
        ▼
simulados_admin (nome público, IES, datas; canonico_id, modo_tri)
  └─ questoes_simulado (como hoje + questao_canonica_id)
        └─ answer_progress / resultados_*_tri (inalterados)
```

Tipos de simulado no admin:

| Tipo | `canonico_id` | Ordem | `modo_tri` | Origem das questões |
|---|---|---|---|---|
| Canônico | — (tabela própria) | numero canônico | — | XLSX, uma vez |
| Vinculado | sim | igual ao canônico | `angoff` (padrão se o canônico tem Angoff), `sem_angoff` ou `nenhum` | geradas pelo banco |
| Especial | sim | própria (UNIATENAS) ou padrão | qualquer um (reciclado = `nenhum`) | geradas pelo banco |
| Avulso | null | XLSX | `sem_angoff` ou `nenhum` (sem canônico, não há Angoff) | fluxo atual (trilhas, casos fora do padrão) |
| Legado | null | — | — | não muda |

## Fases (uma por sessão, worktree via `work\nova-tarefa.ps1`; nada em `sanarflix-principal`)

### Fase 0 — Preparação
- Criar a worktree `sanarflix-canonicos`, branch `feat/simulados-canonicos`.
- **Snapshot de garantia do legado.** Gravar em `docs/` uma query de checksum: md5 agregado das linhas de `questoes_simulado`, contagens e soma de `answer_progress`, `resultados_alunos_tri` e `resultados_ies_tri`, e md5 de `simulados_admin` (colunas atuais). Ela é rodada de novo ao fim de cada fase e precisa dar idêntico.
- Angoff no banco: inteiro de questões (decisão do João em 04/12). O motor recebe a proporção = `angoff_questoes / nº de questões do canônico` (ver Fase 4).
- Canônico de transição (Fase 1b), definido pelo João em 04/12: **Simulado H 2026** (`codigo = 'H'`, `ano = 2026`). Angoff de **65 questões**, gravado como `angoff_questoes = 65` (inteiro).

### Fase 1 — Banco (migration nova em `supabase/migrations/`)
- `simulados_canonicos`: `id, codigo text, ano int, nome_interno, descricao, angoff_questoes int null (nº de acertos esperado do aluno limítrofe; check entre 1 e o nº de questões do canônico; null = canônico sem Angoff), status ('rascunho','publicado','arquivado'), created_by, created_at, updated_at`, unique `(ano, codigo)`.
- `questoes_canonicas`: `id, canonico_id FK, numero int` (unique por canônico), os mesmos campos de conteúdo de `questoes_simulado` (`enunciado, alternativa_a..e, correta, comentario, imagem, imagem_2, imagem_comentario, grande_area, especialidade, tema, competencia`), `created_at, updated_at`. Reaproveitar o trigger `trg_normalize_grande_area`.
- `simulados_admin`:
  - `+ canonico_id uuid null FK ON DELETE RESTRICT`
  - `+ modo_tri text not null default 'sem_angoff' check (modo_tri in ('angoff','sem_angoff','nenhum'))`
  - Trigger de validação: `modo_tri = 'angoff'` exige `canonico_id` com `angoff_questoes` preenchido. Também bloqueia trocar o modo depois que o simulado já tem linhas em `resultados_alunos_tri`.
  - O default `sem_angoff` nos legados é só um rótulo, coerente com o que eles já são, e não dispara nada.
  - O RPC de criação define o padrão: `angoff` se o canônico tem Angoff, senão `sem_angoff`. O admin pode trocar.
  - `+ ordem_personalizada boolean not null default false`
  - Todas as colunas são aditivas e nullable/default, então o legado fica com null/true/false sem rewrite de dado. Conferir no snapshot que o default de `modo_tri` não altera o checksum das colunas antigas.
- `questoes_simulado`:
  - `+ questao_canonica_id uuid null FK ON DELETE RESTRICT`
  - unique parcial `(simulado_id, questao_canonica_id) WHERE questao_canonica_id IS NOT NULL`
- **RPC `admin_criar_simulado_vinculado(...)`** (SECURITY DEFINER, `has_role admin`, `search_path=''`). Numa transação só, cria a linha em `simulados_admin` e instancia as questões. Para cada questão canônica, aplica a ordem padrão (numero) ou o mapa recebido `[{numero_aplicacao, numero_canonico}]`, que precisa ser bijetivo e cobrir todas (validado de novo no servidor). Copia o conteúdo do canônico. `ordem = numero_questao = número da aplicação`. Substitui o insert + rollback manual feito hoje no client.
- **Trigger de propagação** em `questoes_canonicas` AFTER UPDATE:
  - Propaga enunciado, alternativas, comentário, imagens, área, especialidade e tema para as linhas ligadas.
  - **Bloqueia** (raise) mudança de `correta` ou de alternativas quando alguma aplicação ligada já tem `answer_progress`. O `answer_progress.correct` gravado não seria recorrigido, e as correções gravadas não mudam.
  - Bloqueia insert e delete de questão em canônico que já tem aplicação.
- **Trigger de proteção** em `questoes_simulado` BEFORE UPDATE: em linhas com `questao_canonica_id`, só `anulada` pode mudar diretamente. O conteúdo vem do canônico, exceto quando a escrita vem do trigger de propagação (flag de sessão `app.propagando_canonico`, mesmo padrão de `congelar_semestre_resultado_tri`).
- **RPC `admin_anular_questao_canonica(p_questao_canonica_id, p_motivo, p_simulado_ids uuid[] null)`**: chama o `admin_anular_questao` existente para cada linha ligada (todas ou só as escolhidas).
- RPCs admin de CRUD de canônico: criar com questões em lote, editar metadados e Angoff, publicar/arquivar, `admin_canonico_aplicacoes(id)`.
- RLS e ACL das tabelas novas: só admin. Revogar de `public, anon, authenticated` (ver a memória sobre o default ACL) e conceder só o necessário. Aluno e gestor nunca leem o canônico, só as cópias.
- Regenerar `src/integrations/supabase/types.ts` com `generate_typescript_types`.
- Repescagem (`simulado_pai_id`): o filho herda o `canonico_id` do pai no RPC de criação. A agregação por `COALESCE(simulado_pai_id, id)` continua igual.
- Aplicação em produção: `apply_migration` exige trocar o modo de permissão (ver memória). Aplicar só com OK explícito.

### Fase 1b — Migração do simulado de transição (2º Simulado UVA e irmãos)
É a única exceção à regra do legado, pedida pelo João em 04/12. É o primeiro canônico calibrado com Angoff e o piloto da Fase 4.

Família (conferida em produção em 04/12):

| Simulado | id | Alunos | Respostas | TRI |
|---|---|---|---|---|
| 2º Simulado UVA (30/10, 03/11 e 10/11) | `7d635b95-b20f-4b7e-a448-e02cccdfa3ea` | 17 | 1.700 | não |
| 8º simulado USCS - 30/10/2026 | `8dcfec79-d71d-447e-929e-570019e9b99f` | 35 | 3.500 | não |
| Simulado FUNEPE - 03/11/2026 | `8a64e106-329d-4166-b3c8-ee92c02e9f15` | 42 | 4.200 | não |

- As 100 questões são idênticas nas três cópias: mesma ordem e `numero_questao`, mesmo gabarito, alternativas, comentário, área e tema. Não há anulação, filho, slot de contrato nem resultado TRI.
- A única diferença é a URL das imagens em 16 questões (pasta do storage por simulado).

Migration de backfill, numa transação, **depois** da Fase 1 e **antes** de ligar o trigger de proteção (ou com a flag de sessão):
1. Criar o canônico **H/2026** ("Simulado H 2026") com `angoff_questoes = 65`.
2. Inserir as 100 `questoes_canonicas` copiando o conteúdo das linhas do 2º UVA, com `numero = numero_questao`. As URLs de imagem apontam para os arquivos já existentes do 2º UVA. Nenhum arquivo é movido.
3. `UPDATE simulados_admin SET canonico_id = <H>, modo_tri = 'angoff'` nos 3 ids.
4. `UPDATE questoes_simulado SET questao_canonica_id` nas 300 linhas, casando por `numero_questao` **e** conferindo o hash do enunciado. Com `ASSERT`: exatamente 300 linhas casadas, todas as 3 × 100. Qualquer divergência aborta a transação.
- **Só as colunas novas são escritas.** Ids, enunciados, gabaritos, URLs das cópias, `answer_progress` e `simulados_finalizados` ficam intactos. Os simulados continuam com o nome atual.
- Prova: antes e depois do backfill, o checksum das colunas antigas dessas 300 linhas e a contagem e soma de `answer_progress` dos 3 simulados precisam ser idênticos.
- Status atual: 2º UVA e 8º USCS ainda estão `ativo` e podem receber respostas. Isso não afeta o backfill, porque as respostas novas caem nas mesmas linhas.
- A primeira rodada TRI no modo canônico (Fase 4) usa esses 3 simulados.

### Fase 2 — Imagens
- `admin-upload-simulado-images` ganha um modo canônico, com path `canonicos/{canonico_id}/{numero}_{slot}`. As cópias reutilizam a mesma URL, sem reupload.

### Fase 3 — Front admin (`src/components/admin/simulados/`, `src/services/admin/simulados.ts`)
- `SimuladoConfigDialog.tsx`: primeiro passo **"Que tipo de simulado?"** com as opções Canônico, Vinculado, Especial e Avulso.
  - **Canônico:** código, ano, nome interno, Angoff **opcional** (checkbox "Sem Angoff") e o XLSX. O Angoff pode ser preenchido depois, enquanto nenhuma aplicação dele tiver resultado TRI. Reaproveitar `handleFileChange`, o template e `xlsxImageExtractor.ts`. Não pede IES nem datas.
  - **Vinculado:** select de canônico publicado (mostra o Angoff e o nº de questões, sem preview do XLSX) mais os campos atuais (nome público, IES, duração, modalidade, datas, liberação). Chama `admin_criar_simulado_vinculado`.
  - **Especial:** o mesmo que Vinculado, mais:
    - um toggle "Ordem própria", em que o admin sobe o XLSX da prova da IES e o casamento automático com prévia acontece como descrito na decisão 3. A lógica de casamento fica em `src/features/simulados-canonicos/casarQuestoes.ts`, com testes;
    - o mesmo seletor de TRI do Vinculado; reciclado/atípico = "Não aplicar".
  - **Vinculado/Especial — seletor "TRI":** "Com Angoff (H/2026: 65 questões)", "Sem Angoff (escala atual)" ou "Não aplicar". "Com Angoff" fica desabilitado, com explicação, quando o canônico não tem Angoff.
  - **Avulso:** o fluxo atual, mais o seletor "TRI" com "Sem Angoff" ou "Não aplicar" (cobre trilhas).
- Nova aba **"Canônicos"** em `SimuladosPage.tsx`: lista com Angoff e status, as aplicações de cada um, edição de questões reaproveitando `QuestoesDialog.tsx` em modo canônico, e anulação "nesta aplicação / em todas".
- `ProvasTab.tsx`: badge do canônico (ex.: "C/2026"), "Especial", "Avulso" ou "Legado", mais um badge do modo de TRI ("TRI · Angoff", "TRI · sem Angoff", "Sem TRI"). Editar o modo segue as regras do trigger.
- `QuestoesDialog` numa aplicação vinculada: conteúdo só leitura, com o link "editar no canônico". A anulação local continua.
- Edit de simulado vinculado: não troca o canônico depois de haver respostas.

### Fase 4 — Processo TRI (decisões fechadas em 04/12; motor em `OneDrive\Documentos\Claude Projects\tri_questoes_supabase\01_process\tri_enamed`)

**Decisões:**
- O Angoff é **acerto esperado do aluno limítrofe (%)**.
- A escala dos canônicos põe o **limítrofe em 60, com DP 15**.
- Na **reaplicação** de um canônico, a calibração junta as aplicações antigas e as novas, mas o **upload é só dos simulados novos**. As notas já publicadas nunca são regravadas.

**Mudança no motor (`run.py` + `rasch_engine.py`):**
- O motor já tem `--scale-params` (DA/MA congelados), `--freeze-scale` e `--item-params`. A skill atual não documenta esses três.
- Nova opção `--angoff <0–1>`. A skill calcula o valor como `angoff_questoes / nº de questões do canônico` (H/2026: 65/100 = 0,65). Se houver itens anulados ou excluídos na calibração, a proporção é aplicada sobre os itens efetivamente calibrados, já que um Angoff único não tem julgamento por item. Depois de calibrar, o motor resolve `θ_corte` tal que `média_i P_i(θ_corte) = angoff` (curva característica do teste Rasch com os `b` calibrados, por bissecção). Daí calcula `DA = 15 / DP(θ da amostra)` e `MA = 60 − θ_corte · DA`, e aplica pela mesma rotina de `transform_theta_to_scale` usada pelo `--scale-params`.
- O `is_proficient_proprio` continua `score_proprio >= 60`.
- Sem `--angoff`, o comportamento atual (65/15) fica intacto. É assim que rodam o legado e os simulados `sem_angoff`. **O script atual não muda para esse caso.**
- O motor registra no log `θ_corte`, DA e MA, e grava esses valores num JSON da rodada para auditoria.
- Antes de mudar, fazer um backup versionado do motor (ou um repositório git local). Rodar a partir de uma cópia fora do OneDrive, como a skill já orienta.
- Testes no motor: para um conjunto sintético, o aluno com θ = θ_corte tem score 60; com angoff = acerto médio da amostra, o resultado bate com a TCC; a rodada sem `--angoff` dá o mesmo resultado bit a bit que hoje.

**Mudança na skill (nova versão, com o modo legado preservado):**
- **CP0:** a query de conferência pelo conector lista, para o canônico ou os simulados informados, o `modo_tri` de cada um, o nº de respondentes, se já têm resultado TRI e o Angoff do canônico. A skill decide o modo da rodada:
  - todos `angoff`: modo Angoff, com `--angoff`;
  - todos `sem_angoff` ou legado: fluxo atual, idêntico ao de hoje, sem `--angoff`;
  - simulado `nenhum`: é recusado;
  - **mistura de `angoff` com `sem_angoff` na mesma rodada é bloqueada.** As notas sairiam em escalas diferentes.

  O operador marca quais simulados **entram na calibração** e quais **sobem** (só os sem resultado).
- **Fase 1:** o SQL B2B do modo canônico troca `q.numero_questao` por `qc.numero` (join `questoes_canonicas` via `questao_canonica_id`). Isso elimina o De:Para nos simulados novos.
- **Fase 4:** passa `--angoff` só no modo Angoff.
- **Fase 5:** filtra os CSVs para só os `simulado_id` marcados para subir, e o checkpoint mostra a contagem do que **não** sobe. A regra do contrato de I/O "cada IES → 1 simulado" continua valendo **por simulado que sobe**. Se a mesma IES aparece num antigo e num novo, a linha agregada da IES na rodada junta os dois. Neste caso, o conceito da IES nova é recalculado só com os alunos do simulado novo (`compute_college_scores` sobre o subconjunto filtrado).
- B2C: continua casando por `question_number` (outra org), como hoje.

**Referência — como é hoje:**

**Como é hoje** (skill `tri-enamed-supabase`, executada no Cowork, com checkpoints manuais):
- **CP0.** O operador informa a lista de `simulado_ids` B2B, o `simulado_id` B2C, a escala (`proprio` ou `enamed`) e, se houver, o De:Para de ordem.
- **Fase 1.** A skill gera o SQL de extração B2B (`answer_progress` + `questoes_simulado.numero_questao`, filtrando respondidas e não anuladas). O operador roda o SQL no Studio e exporta o CSV.
- **Fase 2.** O operador troca a org do conector, e a extração B2C segue o mesmo esquema.
- **Fase 3.** `unificar.py` aplica o De:Para (o PARACATU é montado à mão, casando enunciados com % de confiança), usa `item_id = número da questão` e aplica o corte de ≥95 respondidas.
- **Fase 4.** O motor `tri_enamed` faz uma **calibração pooled de todos os simulados da rodada** na régua dos 100 itens. Na escala `proprio`, ancora a média≈65 e o DP≈15 na amostra.
- **Fase 5.** Acrescenta o `simulado_id`, e o operador faz o upload em `resultados_*_tri`.
- Hoje a premissa de que "todos os simulados da rodada têm as mesmas 100 questões na mesma numeração" é **conferida só de cabeça** pelo operador.

O `unificar.py`, o corte de ≥95, a troca de organização, o formato dos CSVs e o upload manual não mudam.

## Outros problemas encontrados (para registrar, não corrigir agora)
- **79 questões idênticas com gabarito diferente entre cópias no legado.** Algumas IES podem ter sido corrigidas com gabarito errado. Vale um relatório à parte. Pela decisão 2, nada é alterado.
- `questoes_simulado` não tem unique em `(simulado_id, ordem)` nem em `numero_questao`. Para as linhas novas, o RPC garante isso.
- `dim_questoes_tri` aparece no doc de auditoria, mas **não existe em produção**. Os parâmetros dos itens só vivem no `item_parameters.csv` local de cada rodada. `resultados_alunos_tri`, `resultados_ies_tri` e `simulados_admin.type` foram criados fora das migrations, e várias RPCs do gestor foram reescritas direto em produção. Antes da Fase 1, conferir o drift do que a migration toca.
- O corte de 60 está fixo em várias RPCs. Fica assim pela decisão 7, mas vale documentar.
- `ies_simulado_previsto` (slots de contrato) poderia apontar para o canônico no futuro. Fora do escopo.
- Os B2C (`b2c_simulados`, outra org) entram no TRI unificado e podem usar os mesmos canônicos. Fora do escopo, a confirmar depois.

## Verificação
1. **Checksum do legado** (Fase 0) idêntico depois de cada fase aplicada em produção.
2. Na IES de teste (`TESTE_…`):
   - criar o canônico de teste com 10 questões;
   - criar um Vinculado e um Especial subindo um XLSX com a ordem invertida (casamento automático);
   - conferir que `questoes_simulado` tem `ordem`, `numero_questao`, `correta` e `questao_canonica_id` corretos;
   - testar também um XLSX com uma questão que não existe no canônico: a criação precisa ser bloqueada.
3. Fazer o simulado como aluno de teste (ModoProva → `corrigir-simulado`). Conferir a correção, a revisão (`SimuladoCorrecao`), o desempenho e as telas do gestor (`get_gestor_questoes` com o número da aplicação).
4. Importar respostas via `ImportarRespostasTab` no Especial: o casamento por `numero_questao` precisa respeitar a ordem da aplicação.
5. Editar o comentário no canônico e ver a propagação. Tentar mudar o gabarito com respostas existentes: precisa ser bloqueado. Anular "só nesta aplicação" e "em todas".
6. Rodar a suíte com `node node_modules/vitest/vitest.mjs`. O baseline é de 40 falhas pré-existentes e não pode aumentar. Adicionar testes para o parser do mapa do Especial e para o remapeamento de gabarito.
7. Rodar a skill TRI num simulado de teste vinculado: lê o Angoff e o limítrofe sai em 60.
8. Rodar a skill num simulado `sem_angoff`: o resultado precisa ser idêntico ao do script atual para o mesmo dataset. Tentar uma rodada misturando `angoff` com `sem_angoff`: precisa ser bloqueada no CP0. Tentar marcar `angoff` numa aplicação de canônico sem Angoff: o trigger precisa recusar.
