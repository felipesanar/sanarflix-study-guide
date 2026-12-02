# Fase 5: brief para reescrever RPCs do gestor (simulados)

Contexto: iniciativa "inativar, não excluir". Fatos de simulado agora guardam o contexto do aluno na data:
- `simulados_finalizados.id_ies_na_data`, `.semestre_na_data`
- `resultados_alunos_tri.college_id` (IES) e `.semestre_no_simulado`
- `users.status` in ('ativo','inativo','anonimizado')

Função-base já em produção:
`public.gestor_coorte_simulado(p_ies uuid, p_sems integer[], p_simulados uuid[]) RETURNS TABLE(user_id uuid, simulado_id uuid, semestre integer, inativo boolean)`.
Devolve os pares (aluno, simulado) do recorte: usa o contexto congelado do par (finalização, senão nota TRI) e, sem contexto, a linha viva de `users` (id_ies/semestre de hoje). `p_sems` NULL = todos. Não filtra `user_roles`. `p_simulados` precisa conter os ids onde os fatos estão gravados (simulados filhos incluídos: os fatos de simulado-filho ficam no id do filho).

## Regras da reescrita
1. **Base = definição de PRODUÇÃO** (`pg_get_functiondef`), não o arquivo do git (há drift). Mudança mínima; não refatore nada além do necessário. Mantenha assinatura, SECURITY DEFINER, search_path, guardas de acesso, mensagens, `meta` e ACLs (confira `proacl` antes e reaplique GRANT/REVOKE iguais se precisar).
2. **Fatos por par:** onde um fato (`resultados_alunos_tri`, `simulados_finalizados`, `answer_progress` — a coluna é `answer_progress.simulado`) é filtrado por "aluno pertence à coorte viva" (`users u WHERE u.id_ies = v_ies AND u.semestre = ANY(v_sems)`), troque por pertença do PAR: `(fato.user, fato.simulado) IN (SELECT c.user_id, c.simulado_id FROM public.gestor_coorte_simulado(v_ies, v_sems, <ids>) c)`. Mantenha o filtro de `user_roles` como está hoje.
3. **Lista de alunos (roster):** = quem está hoje na IES/recorte com `status='ativo'` UNION quem tem par na coorte do recorte (inclui inativos que têm fato). Cada item de aluno ganha `"inativo": true|false` (`users.status <> 'ativo'`). O campo `semestre` do aluno continua sendo o de hoje.
4. **Denominadores de taxa** (participação etc.): usam esse mesmo roster, para a taxa nunca passar de 100%. **Contagem de alunos da IES** (headcount, "alunos ativos", "x de y alunos"): só `status='ativo'`.
5. Não mexa em nenhuma função `eng_*`, `get_gestor_engajamento_*` nem `get_admin_engajamento`.

## Prova (obrigatória, só em ensaio com rollback)
Banco = PRODUÇÃO (`gvqvrmkizemwsasmupmo`). **Proibido** `apply_migration` e qualquer escrita que persista. Use `execute_sql` com um único texto que:
1. grava os hashes ANTES numa temp table;
2. `CREATE OR REPLACE` da versão nova;
3. calcula os hashes DEPOIS;
4. termina em `RAISE EXCEPTION` com o resumo (isso desfaz tudo).

Hash: `md5(regexp_replace((resultado::jsonb->'data')::text, ', "inativo": (true|false)|"inativo": (true|false), ', '', 'g'))` (o `meta` tem `atualizadoEm`, que muda a cada chamada). Chamar como admin: `select set_config('request.jwt.claims', '{"role":"authenticated","sub":"06e92113-21c8-4ac8-a50a-4b01ec3417a4"}', true);`.
Cobertura: todas as IES que aparecem em `simulados_admin.ies_ids`, recortes `geral`, `6ano` e cada semestre que a IES tem em `users`; para RPCs com outros parâmetros (simulado, área, aluno), uma amostra representativa (todos os simulados da IES; 3 alunos por IES incluindo, na FAI, um aluno inativo).
**Esperado:** hash idêntico em tudo, exceto na FAI (95 alunos `inativo`, IES `FAI`), onde só podem mudar contagens de alunos ativos/headcount. Qualquer outra diferença: investigue e explique antes de entregar. Depois de provar, confira também que `"inativo": true` aparece para alunos da FAI na saída nova.

## Entrega
- Um arquivo por RPC em `C:\Users\joao.nader\work\sanarflix-inativar\supabase\migrations\` com nome `20261202150XXX_fase5_<nome_da_rpc>.sql` (XXX = 001, 002, ... na ordem informada no seu pedido), contendo o `CREATE OR REPLACE FUNCTION` completo e as linhas de ACL, com comentário curto no topo (o que mudou).
- Relatório: por RPC, o que mudou (em 2–4 linhas), o resultado da prova (quantas combinações, quantas iguais, diferenças explicadas) e qualquer dúvida de produto que você encontrou. Não commite, não edite outros arquivos.
