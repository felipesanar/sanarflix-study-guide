-- Fase 5 (inativar, não excluir): get_gestor_cronograma.
-- Base: definição de PRODUÇÃO (pg_get_functiondef em 02/12/2026).
-- Única mudança: a contagem `participantes` deixa de filtrar os fatos
-- (simulados_finalizados, answer_progress) por "aluno está hoje na IES" e passa a
-- filtrar pelo PAR (aluno, simulado) de public.gestor_coorte_simulado(v_ies, NULL, grupo),
-- mantendo a exclusão de quem tem papel em user_roles. Inativos que participaram
-- continuam contando (é participação, não headcount). Guardas, meta e ACL inalterados.

CREATE OR REPLACE FUNCTION public.get_gestor_cronograma(p_ies_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid    uuid := auth.uid();
  v_ies    uuid;
  v_result jsonb;
BEGIN
  IF NOT (
       has_role(v_uid,'admin'::app_role)
    OR has_role(v_uid,'gestor'::app_role)
    OR has_role(v_uid,'gestor_grupo'::app_role)
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  -- resolucao de v_ies (ainda NAO autoriza -- ver achado 15/card 119)
  IF p_ies_id IS NOT NULL THEN
    v_ies := p_ies_id;
  ELSE
    SELECT u.id_ies INTO v_ies FROM public.users u WHERE u.id = v_uid;
    IF v_ies IS NULL THEN
      v_ies := (public.get_accessible_ies(v_uid))[1];
    END IF;
  END IF;
  IF v_ies IS NULL THEN
    RAISE EXCEPTION 'IES not resolved';
  END IF;

  -- autorizacao da IES RESOLVIDA, por papel (achado 15/card 119 -- troca de
  -- user_can_access_ies por gestor_pode_acessar_ies, que para 'gestor' puro usa SOMENTE
  -- users.id_ies, nunca get_accessible_ies; uma linha orfa em user_groups nao amplia mais o
  -- acesso de quem a UI diz que nao troca de IES). Ver 20260804160000_gestor_pode_acessar_ies.sql.
  IF NOT public.gestor_pode_acessar_ies(v_ies) THEN
    RAISE EXCEPTION 'Permission denied: cannot access this IES';
  END IF;

  WITH
  -- simulados visíveis da IES (pais); cronograma inclui futuros, então NÃO filtra liberacao_desempenho
  sims AS (
    SELECT sa.id,
           sa.nome,
           sa.modalidade,
           sa.status,
           sa.data_encerramento,
           COALESCE(sa.data_realizacao, sa.data_liberacao) AS data_efetiva,
           sa.data_agendada_original
    FROM (SELECT * FROM public.simulados_admin WHERE type = 'simulado_enamed') sa
    WHERE v_ies = ANY (sa.ies_ids)
      AND sa.simulado_pai_id IS NULL
      AND lower(sa.status) NOT IN ('rascunho','draft','arquivado','cancelado')
  ),
  grupo AS (
    SELECT sa.id AS simulado_id, COALESCE(sa.simulado_pai_id, sa.id) AS pai_id
    FROM (SELECT * FROM public.simulados_admin WHERE type = 'simulado_enamed') sa
    WHERE COALESCE(sa.simulado_pai_id, sa.id) IN (SELECT id FROM sims)
  ),
  -- Fase 5: pares (aluno, simulado) da IES com o contexto da data do simulado
  -- (inclui inativos e quem saiu da IES depois); sem papel em user_roles, como antes.
  coorte AS (
    SELECT c.user_id, c.simulado_id
    FROM public.gestor_coorte_simulado(v_ies, NULL, ARRAY(SELECT simulado_id FROM grupo)) c
    WHERE NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = c.user_id)
  ),
  -- Participacao = simulados_finalizados UNIAO answer_progress. Alimenta o campo informativo
  -- `participantes`, exibido agora em QUALQUER status com pelo menos um registro (gap 114 --
  -- antes so aparecia com status = 'realizado', o que escondia o dado de uma prova aberta
  -- ainda sendo respondida). NAO decide o status (achado 10, inalterado por esta migration --
  -- ver a CASE de sim_status abaixo). O fallback answer_progress NAO e redundancia:
  -- simulados_finalizados esta populada para apenas 20 simulados e 9 IES, enquanto
  -- answer_progress cobre todas. Sem ele, um simulado com 276 respondentes reportaria 0
  -- participantes -- violando "nunca zero onde nao ha dado" (§4.10) e divergindo do numero
  -- que a Task 17 devolve para o MESMO simulado (ela ja usa esse fallback via `ultima_fb`). O
  -- UNION deduplica o par (pai_id, user_id), entao a contagem e de alunos distintos, nao de
  -- linhas.
  participacao AS (
    SELECT p.pai_id, count(DISTINCT p.user_id) AS n
    FROM (
      SELECT g.pai_id, sf.user_id
      FROM public.simulados_finalizados sf
      JOIN grupo g ON g.simulado_id = sf.simulado_id
      WHERE (sf.user_id, sf.simulado_id) IN (SELECT c.user_id, c.simulado_id FROM coorte c)
      UNION
      SELECT g.pai_id, ap.user_id
      FROM public.answer_progress ap
      JOIN grupo g ON g.simulado_id = ap.simulado
      WHERE (ap.user_id, ap.simulado) IN (SELECT c.user_id, c.simulado_id FROM coorte c)
    ) p
    GROUP BY p.pai_id
  ),
  com_tri AS (
    SELECT DISTINCT COALESCE(sa.simulado_pai_id, sa.id) AS pai_id
    FROM public.resultados_ies_tri r
    JOIN (SELECT * FROM public.simulados_admin WHERE type = 'simulado_enamed') sa ON sa.id = r.simulado_id
    WHERE r.college_id = v_ies
  ),
  sim_status AS (
    SELECT s.id, s.nome, s.modalidade, s.data_efetiva,
           COALESCE(p.n, 0) AS participantes,
           CASE
             -- Encerramento decidido SÓ por status/data (achado 10) -- participação (p.n) não
             -- entra aqui: uma prova aberta sendo respondida não é uma prova encerrada.
             WHEN (lower(s.status) = 'encerrado'
                   OR (s.data_encerramento IS NOT NULL AND s.data_encerramento < now()))
                  AND (EXISTS (SELECT 1 FROM com_tri c WHERE c.pai_id = s.id)
                       OR COALESCE(p.n, 0) > 0)
               THEN 'realizado'
             WHEN lower(s.status) = 'encerrado'
                  OR (s.data_encerramento IS NOT NULL AND s.data_encerramento < now())
               THEN 'processing'
             WHEN s.data_efetiva IS NULL THEN 'previsto'
             WHEN s.data_agendada_original IS NOT NULL
                  AND s.data_agendada_original <> s.data_efetiva THEN 'reagendado'
             ELSE 'agendado'
           END AS status
    FROM sims s
    LEFT JOIN participacao p ON p.pai_id = s.id
  ),
  slots AS (
    SELECT sp.id        AS slot_id,
           sp.ordem     AS ordem,
           sp.nome_previsto,
           sp.simulado_id
    FROM public.ies_simulado_previsto sp
    WHERE sp.ies_id = v_ies
  ),
  itens AS (
    -- slots do contrato (com ou sem simulado vinculado)
    SELECT COALESCE(ss.id, sl.slot_id)                       AS id,
           COALESCE(ss.nome, sl.nome_previsto, 'A definir')  AS nome,
           ss.data_efetiva                                   AS data,
           COALESCE(ss.status, 'previsto')                   AS status,
           ss.modalidade                                     AS modalidade,
           -- gap 114: participantes aparece em QUALQUER status com pelo menos um registro --
           -- inclui a prova aberta ainda sendo respondida, não só 'realizado'. 0 vira NULL,
           -- porque zero aqui significa "sem dado", não "ninguém compareceu" (§4.10).
           CASE WHEN ss.participantes > 0
                THEN ss.participantes END                    AS participantes,
           sl.ordem                                          AS ordem
    FROM slots sl
    LEFT JOIN sim_status ss ON ss.id = sl.simulado_id
    UNION ALL
    -- simulados reais da IES que não estão em nenhum slot
    SELECT ss.id, ss.nome, ss.data_efetiva, ss.status, ss.modalidade,
           CASE WHEN ss.participantes > 0
                THEN ss.participantes END,
           NULL::int
    FROM sim_status ss
    WHERE NOT EXISTS (SELECT 1 FROM slots sl WHERE sl.simulado_id = ss.id)
  )
  SELECT jsonb_build_object(
    'data', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id',          i.id,
               'nome',        i.nome,
               'data',        CASE WHEN i.data IS NULL THEN NULL
                                   ELSE to_char(i.data AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') END,
               'status',      i.status,
               'modalidade',  i.modalidade,
               'participantes', i.participantes,
               'indisponivelPorque', CASE
                                       WHEN i.status = 'previsto'   THEN 'Data a definir pela Sanar'
                                       WHEN i.status = 'processing' THEN 'Gabarito em processamento'
                                       ELSE NULL
                                     END
             ) ORDER BY i.data NULLS LAST, i.ordem NULLS LAST, i.nome)
      FROM itens i
    ), '[]'::jsonb),
    'meta', jsonb_build_object(
      'periodo',      COALESCE((
                        SELECT to_char(c.vigencia_inicio,'DD/MM/YYYY') || ' — ' || to_char(c.vigencia_fim,'DD/MM/YYYY')
                        FROM public.ies_contrato_simulados c
                        WHERE c.ies_id = v_ies
                        ORDER BY (current_date BETWEEN c.vigencia_inicio AND c.vigencia_fim) DESC, c.vigencia_fim DESC
                        LIMIT 1
                      ), 'sem contrato cadastrado'),
      'fonte',        'ies_contrato_simulados · ies_simulado_previsto · simulados_admin · simulados_finalizados · answer_progress · resultados_ies_tri',
      'atualizadoEm', to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'criterio',     'Encerramento decidido só por status=encerrado ou data_encerramento passada (nunca por participação: uma prova aberta sendo respondida não é uma prova encerrada). realizado = encerrado E (tem linha em resultados_ies_tri OU tem participação de aluno); processing = encerrado sem TRI e sem participação; reagendado = data futura cuja data_agendada_original difere da data efetiva; agendado = data futura sem reagendamento (ou dentro da janela, sem sinal de encerramento); previsto = slot sem simulado ou simulado sem data. Data efetiva = data_realizacao (presencial) ou data_liberacao (online). Participantes = alunos distintos da IES (sem role em user_roles) com registro em simulados_finalizados ou em answer_progress, exibido em qualquer status havendo pelo menos um registro -- inclui prova aberta ainda sendo respondida, não só a realizada; null quando não há nenhum registro, nunca 0.',
      'partial',      (SELECT count(*) FROM itens WHERE status IN ('previsto','processing')) > 0,
      'lowSample',    false
    )
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_gestor_cronograma(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_gestor_cronograma(uuid) TO authenticated, service_role;
