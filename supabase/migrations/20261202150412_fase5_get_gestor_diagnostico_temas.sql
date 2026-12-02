-- Fase 5 (inativar, não excluir): get_gestor_diagnostico_temas.
-- Base: definição de produção em 02/12/2026. O que mudou: simulados_finalizados e
-- answer_progress passam a ser filtrados pelo PAR (aluno, simulado) da coorte
-- congelada (gestor_coorte_simulado), no lugar da coorte viva de users
-- (CTE alunos removida). Filtro de user_roles mantido. Sem lista de alunos.

CREATE OR REPLACE FUNCTION public.get_gestor_diagnostico_temas(p_ies_id uuid, p_semestre text, p_especialidade text, p_grande_area text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid     uuid := auth.uid();
  v_ies     uuid;
  v_sems    int[];
  v_recorte text;
  v_result  jsonb;
BEGIN
  IF NOT (
       has_role(v_uid,'admin'::app_role)
    OR has_role(v_uid,'gestor'::app_role)
    OR has_role(v_uid,'gestor_grupo'::app_role)
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  IF p_especialidade IS NULL OR btrim(p_especialidade) = '' THEN
    RAISE EXCEPTION 'especialidade_obrigatoria' USING ERRCODE = '22023';
  END IF;

  -- string vazia equivale a "grande área não informada" -- mesmo tratamento
  -- de 20260804132000, preservado. A diferença é o que acontece a seguir:
  -- antes, NULL era um valor válido (comportamento ambíguo); agora, NULL é
  -- rejeitado (ver "GAP 1 -- CARD 115" no cabeçalho).
  IF p_grande_area IS NOT NULL AND btrim(p_grande_area) = '' THEN
    p_grande_area := NULL;
  END IF;

  -- gap 115: escopo por grande área deixou de ser opcional na prática.
  -- Sem ele, a mesma especialidade cadastrada em duas grandes áreas somaria
  -- temas das duas -- o bug que 20260804132000 corrigiu no SQL mas que
  -- continuava se manifestando porque nenhum chamador enviava o parâmetro.
  IF p_grande_area IS NULL THEN
    RAISE EXCEPTION 'grande_area_obrigatoria' USING ERRCODE = '22023';
  END IF;

  -- resolucao de v_ies (ainda NAO autoriza -- ver "GAP 2 -- CARD 119" no
  -- cabecalho)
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

  -- autorizacao da IES RESOLVIDA, por papel (gap 119: gestor puro so acessa
  -- users.id_ies, nunca get_accessible_ies, mesmo com user_groups orfao)
  IF NOT public.gestor_pode_acessar_ies(v_ies) THEN
    RAISE EXCEPTION 'Permission denied: cannot access this IES';
  END IF;

  IF p_semestre IS NULL OR p_semestre = 'geral' THEN
    v_sems := NULL; v_recorte := 'todos os semestres, sem evidência';
  ELSIF p_semestre = '6ano' THEN
    v_sems := ARRAY[11,12]; v_recorte := 'somente o 6º ano (11º e 12º semestres)';
  ELSIF p_semestre ~ '^(1[0-2]|[1-9])$' THEN
    v_sems := ARRAY[p_semestre::int]; v_recorte := format('somente o %sº semestre', p_semestre);
  ELSE
    RAISE EXCEPTION 'semestre_invalido' USING ERRCODE = '22023';
  END IF;

  WITH sims AS (
    SELECT sa.id
    FROM (SELECT * FROM public.simulados_admin WHERE type = 'simulado_enamed') sa
    WHERE v_ies = ANY (sa.ies_ids)
      AND sa.simulado_pai_id IS NULL
      AND sa.status IN ('ativo','encerrado')
      AND (
        sa.liberacao_desempenho = 'imediato'
        OR (sa.liberacao_desempenho = 'agendado'
            AND sa.data_liberacao_desempenho IS NOT NULL
            AND sa.data_liberacao_desempenho <= now())
        OR (sa.liberacao_desempenho = 'ao_encerrar'
            AND (sa.status = 'encerrado'
                 OR (sa.data_encerramento IS NOT NULL AND sa.data_encerramento <= now())))
      )
  ),
  grupo AS (
    SELECT sa.id AS simulado_id, COALESCE(sa.simulado_pai_id, sa.id) AS pai_id
    FROM (SELECT * FROM public.simulados_admin WHERE type = 'simulado_enamed') sa
    WHERE COALESCE(sa.simulado_pai_id, sa.id) IN (SELECT id FROM sims)
  ),
  -- Fase 5: pares (aluno, simulado) do recorte, pelo contexto congelado.
  coorte AS (
    SELECT c.user_id, c.simulado_id
    FROM public.gestor_coorte_simulado(v_ies, v_sems, ARRAY(SELECT g.simulado_id FROM grupo g)) c
    WHERE NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = c.user_id)
  ),
  ultima AS (
    SELECT DISTINCT ON (sf.user_id, g.pai_id) sf.user_id, g.pai_id, sf.simulado_id
    FROM public.simulados_finalizados sf
    JOIN grupo g ON g.simulado_id = sf.simulado_id
    WHERE (sf.user_id, sf.simulado_id) IN (SELECT c.user_id, c.simulado_id FROM coorte c)
    ORDER BY sf.user_id, g.pai_id, sf.finalizado_em DESC NULLS LAST
  ),
  ultima_fb AS (
    SELECT DISTINCT ON (ap.user_id, g.pai_id) ap.user_id, g.pai_id, ap.simulado AS simulado_id
    FROM public.answer_progress ap
    JOIN grupo g ON g.simulado_id = ap.simulado
    JOIN (SELECT * FROM public.simulados_admin WHERE type = 'simulado_enamed') sa_ord ON sa_ord.id = ap.simulado
    WHERE (ap.user_id, ap.simulado) IN (SELECT c.user_id, c.simulado_id FROM coorte c)
      AND NOT EXISTS (SELECT 1 FROM ultima u WHERE u.user_id = ap.user_id AND u.pai_id = g.pai_id)
    ORDER BY ap.user_id, g.pai_id, sa_ord.created_at DESC NULLS LAST
  ),
  tentativas AS (
    SELECT * FROM ultima UNION ALL SELECT * FROM ultima_fb
  ),
  temas AS (
    SELECT q.tema AS nome,
           count(*) AS total,
           count(*) FILTER (WHERE ap.correct) AS acertos,
           count(DISTINCT t.user_id) AS amostra
    FROM tentativas t
    JOIN public.answer_progress ap ON ap.user_id = t.user_id AND ap.simulado = t.simulado_id
    JOIN public.questoes_simulado q ON q.id = ap.question_id
    WHERE COALESCE(q.anulada,false) = false
      AND q.especialidade = p_especialidade
      -- gap 115: p_grande_area agora é sempre NOT NULL neste ponto (a
      -- exceção acima já teria interrompido a função). Filtro direto, sem
      -- o "OR" permissivo que existia em 20260804132000.
      AND q.grande_area = p_grande_area
      AND q.tema IS NOT NULL
    GROUP BY q.tema
  )
  SELECT jsonb_build_object(
    'data', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id',        t.nome,
               'nome',      t.nome,
               'acertoPct', round(100.0 * t.acertos / NULLIF(t.total,0), 0),
               'amostra',   t.amostra,
               'respostas', t.total,
               'lowSample', (t.amostra < 10)
             ) ORDER BY round(100.0 * t.acertos / NULLIF(t.total,0), 0) NULLS LAST, t.nome)
      FROM temas t), '[]'::jsonb),
    'meta', jsonb_build_object(
      'periodo',      'todos os simulados com desempenho liberado para a IES',
      'fonte',        'answer_progress · questoes_simulado · simulados_admin · users',
      'atualizadoEm', to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'criterio',     format('Tema em %% de acerto sobre a última tentativa de cada aluno, questão anulada ignorada. Proficiência não se aplica a tema. Especialidade: %s. Grande área de origem: %s. Recorte: %s.', p_especialidade, p_grande_area, v_recorte),
      'partial',      false,
      'lowSample',    COALESCE((SELECT max(t.amostra) FROM temas t), 0) < 10
    )
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_gestor_diagnostico_temas(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_gestor_diagnostico_temas(uuid, text, text, text) TO authenticated, service_role;
