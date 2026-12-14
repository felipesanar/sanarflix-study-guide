# Inativar, não excluir: como o modelo funciona (encerramento, 04–14/12/2026)

Esta nota fecha a iniciativa "inativar, não excluir" (Fases 0–5, 7 e 8; a Fase 6 foi adiada).

Antes desta iniciativa, excluir um aluno apagava junto as notas, as respostas e o histórico de simulados, por cascata a partir de `auth.users`. Foi o que aconteceu com os 95 alunos do 12º semestre da FAI, apagados em 26/11/2026. Hoje um aluno nunca sai do banco: ele é **inativado**, e, se for preciso apagar dados pessoais, **anonimizado**.

## 1. Estados de um usuário

O estado fica em `public.users.status`, e as colunas `inativado_em` e `inativado_motivo` acompanham a mudança.

| status | Login | Aparece no gestor | Conta como ativo | Como entra | Como sai |
|---|---|---|---|---|---|
| `ativo` | sim | sim | sim | cadastro | inativar |
| `inativo` | não (`banned_until`) | sim, com selo "Inativo", nos simulados que fez | não | `admin_inativar_usuarios` | `admin_reativar_usuarios` |
| `anonimizado` | não (banido até 2999, sem senha nem identidades) | sim, com nome "Aluno anonimizado #XXXX" | não | `admin_anonimizar_usuario` | não sai (é irreversível) |

O status só muda por essas RPCs. O trigger `validate_user_update` recusa qualquer outra mudança de status, exceto quando ela vem de `service_role`.

## 2. Como inativar, reativar e anonimizar

**Pela tela (o caminho normal):** admin → Usuários → menu "Mais ações" da linha. Cada ação pede que se digite uma palavra de confirmação:
- Inativar: `INATIVAR`. Também funciona em massa, para alunos selecionados ou para uma IES inteira. Nesse caso a edge `delete-user` processa em lotes de 500.
- Reativar: não aparece para quem está anonimizado nem para acesso temporário expirado. Para esses casos, renovar o acesso em "Acessos temporários".
- Anonimizar: `ANONIMIZAR`. É irreversível.

A tela **não exclui ninguém**. A edge function `delete-user` (v144) manteve o nome, mas só inativa.

**Por SQL** (todas exigem admin via `auth.uid()`, com no máximo 2.000 ids por chamada):

```sql
select public.admin_inativar_usuarios(array['<uuid>']::uuid[], 'motivo');
select public.admin_reativar_usuarios(array['<uuid>']::uuid[], 'motivo');  -- {reativados, ignorados}
select public.admin_anonimizar_usuario('<uuid>', 'motivo');               -- recusa a si mesmo e admins
```

Para rodar pelo MCP, imitar o admin antes da chamada:
`select set_config('request.jwt.claims','{"role":"authenticated","sub":"<uuid do admin>"}', true);`

Todas as ações ficam registradas na auditoria do admin: `inactivate_user`, `reactivate_user` e `anonymize_user`.

### O que a anonimização faz
- **Troca:** nome, e-mail (`anonimizado+<id>@anonimizado.invalid`), telefone, matrícula/RA e metadados do Auth.
- **Também em:** `study_progress.user_email`, nas 5 tabelas `mentoria_*`, em `mural_destinatarios`, `mentoria_vinculos`, `dim_aluno_b2b` e `dim_aluno_b2b_snapshot`.
- **Apaga:** identidades, sessões, MFA, tokens, push e lembretes de estudo.
- **Não apaga:** respostas, finalizações, notas TRI, vínculo histórico e nenhum outro fato.
- **Atenção:** se o Lake reenviar o aluno, o nome real pode voltar em `dim_aluno_b2b*`.

## 3. Travas que impedem apagar fatos

1. **Trigger `BEFORE DELETE` em `public.users` e em `auth.users`.** Recusa o delete quando `usuario_possui_historico(id)` é verdadeiro.
2. **FKs com `ON DELETE RESTRICT` para `public.users`.** Valem para `answer_progress`, `answer_progress_historico` e `simulados_iniciados`, todas validadas. Em `simulados_finalizados` a FK está `NOT VALID`, porque há 18 órfãos antigos; mesmo assim ela vale para linhas novas e para deletes. Mesmo que o trigger seja desligado, o banco recusa o delete com o erro 23503.
3. **Não existe mais cascata a partir de `auth.users` para os fatos.** As FKs `answer_progress_user_id_fkey` e `simulados_iniciados_user_id_fkey`, que tinham CASCADE, foram removidas.

Cadastro **sem nenhum fato** continua podendo ser apagado normalmente.

## 4. Semestre e IES na data

- **`aluno_vinculo_historico`:** uma linha por período de (IES, semestre, status). É mantida por trigger em `users`. A linha aberta tem `vigente_ate` nulo. Antes de 01/12/2026 só há o estado inferido (`origem='inferido'`), e o semestre anterior à última troca fica NULL.
- **`semestre_na_data(user, ts)` e `ies_na_data(user, ts)`:** só para `service_role`.
- **`semestre_no_simulado(user, simulado)`:** devolve `(semestre, origem)`. A ordem de prioridade é: a finalização do simulado, depois o histórico na data do simulado, depois o semestre atual.
- **Contexto congelado no fato:** `simulados_finalizados.id_ies_na_data`/`semestre_na_data` e `resultados_alunos_tri.semestre_no_simulado` são preenchidos no INSERT e não mudam em UPDATE (salvo `app.permitir_alteracao_contexto='on'`). `contexto_origem` diz de onde o valor veio: `trigger`, `historico`, `atual`, `sem_usuario` ou `manual`.
- **Gestor:**
  - `gestor_coorte_simulado(ies, sems, simulados)` devolve os pares aluno×simulado pelo contexto congelado;
  - `gestor_roster_recorte(...)` é o denominador: os ativos no recorte mais quem tem fato no recorte;
  - as RPCs `get_gestor_*` devolvem o campo `inativo`.
- **O Engajamento (`eng_*`, `get_gestor_engajamento_*`) não mudou.** Continua contando só a base ativa de hoje (D17). Isso é a Fase 6, que foi adiada.

## 5. Estado final da FAI (conferido em 04/12/2026)

- **Os 95 alunos:** existem em `public.users` e `auth.users`, com status `inativo` e `banned_until` no futuro.
- **Contra o backup de 26/11:** `answer_progress` tem 48.753 linhas, com 0 faltando, e `resultados_alunos_tri` tem 466 linhas, com 0 faltando e 0 sobrando.
- **`resultados_ies_tri` da FAI:** `num_students` é 99/100/96/98/97 nos 5 simulados, igual ao número de linhas por aluno. O conceito está intocado.
- **Gestor (`get_gestor_alunos`, admin):** lista 185 alunos, e os 95 aparecem com `inativo=true` e com nota. Nenhum outro aparece como inativo. A visão geral mostra os 5 simulados da FAI.
- **Backups (14/12/2026):**
  - os schemas `bkp_fai_12sem_20261126`, `bkp_inativar_fase2_20261201` e `bkp_inativar_fase4_20261201` (157 MB no banco) foram exportados com `pg_dump -Fc` (cliente 17.12) para `inativar_bkp_20261204.dump` (48 MB);
  - o dump foi conferido com `pg_restore`: as 24 tabelas têm a mesma contagem de linhas do banco, incluindo as 1.427.269 de `answer_progress`;
  - nenhum objeto fora dos backups dependia deles, e os 3 schemas foram descartados com `drop schema ... cascade`;
  - o arquivo fica fora do repositório, com o João. **Ele tem dados pessoais e hashes de senha, então nunca deve ir para o git.**
  - Para restaurar uma tabela: `pg_restore -d <conexão> -n <schema> -t <tabela> inativar_bkp_20261204.dump`.

## 6. Checklist de incidente: "apagaram um aluno"

1. **Parar.** Não rodar mais nenhum delete. Anotar o horário e quem executou.
2. **Confirmar o que sumiu.** Contar as linhas por `user_id` nas tabelas de fatos (`answer_progress`, `answer_progress_historico`, `simulados_iniciados`, `simulados_finalizados`, `resultados_alunos_tri`). Nas tabelas grandes, conferir contra a leitura da tabela com `2026-12-01-verificacao-indices-vs-tabela.sql`, porque índice já superestimou contagem.
3. **Com as travas atuais, um delete de usuário com fato deveria ter falhado.** Se não falhou, alguém desligou o trigger, removeu a FK ou apagou os fatos antes. Verificar:
   - `pg_trigger` em `users` e em `auth.users`;
   - `pg_constraint` das FKs `*_users_fkey`;
   - os logs da edge `delete-user`.
4. **Restaurar** a partir do PITR ou do backup diário do Supabase, ou de um `pg_dump`. Usar `2026-12-01-restauracao-fai-12sem.sql` como modelo:
   - fazer primeiro um ensaio em bloco `DO` terminando em `RAISE EXCEPTION`;
   - voltar com o usuário banido, por `banned_until`.
5. **Inativar** o usuário restaurado com `admin_inativar_usuarios`, em vez de apagá-lo de novo.
6. **Validar** linha a linha contra o backup, com `EXCEPT` nas duas direções. Depois, conferir `get_gestor_alunos` e `get_gestor_visao_geral` da IES.

## 7. Arquivos de referência

- **Restauração e ensaio:** `2026-12-01-restauracao-fai-12sem.sql`
- **Testes por fase:**
  - `2026-12-01-fase2-teste-trava.sql`
  - `2026-12-01-fase3-teste-vinculo.sql`
  - `2026-12-01-fase4-teste-contexto.sql`
  - `2026-12-02-fase5-teste-troca-semestre.sql`
  - `2026-12-02-fase7-teste-reativar-anonimizar.sql`
  - `2026-12-02-fase7-teste-fks-restrict.sql`
- **Índices vs. tabela:** `2026-12-01-verificacao-indices-vs-tabela.sql`
- **PRs mergeados na `main`:** #35 (Fase 2), #36 (Fases 3 e 4), #37 (Fase 5), #38 (Fase 7).
