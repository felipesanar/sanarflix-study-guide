-- Fase 5 (inativar, não excluir): get_gestor_questao_respondentes.
-- Base: definição de produção em 02/12/2026. O que mudou:
--   * answer_progress deixa de ser filtrado por "users.id_ies = IES hoje" e passa
--     a ser filtrado pelo PAR (aluno, simulado da questão) da coorte congelada
--     (gestor_coorte_simulado, todos os semestres). Como antes, sem filtro de
--     user_roles (a versão de produção não tinha);
--   * cada respondente ganha "inativo".

CREATE OR REPLACE FUNCTION public.get_gestor_questao_respondentes(p_ies_id uuid, p_question_id uuid, p_alternativa text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid    uuid := auth.uid();
  v_ies    uuid;
  v_alt    text;
  v_result jsonb;
BEGIN
  IF NOT (
       has_role(v_uid,'admin'::app_role)
    OR has_role(v_uid,'gestor'::app_role)
    OR has_role(v_uid,'gestor_grupo'::app_role)
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  IF p_question_id IS NULL THEN
    RAISE EXCEPTION 'question_id_obrigatorio' USING ERRCODE = '22023';
  END IF;

  v_alt := upper(btrim(COALESCE(p_alternativa, '')));
  IF v_alt NOT IN ('A','B','C','D','E') THEN
    RAISE EXCEPTION 'alternativa_invalida' USING ERRCODE = '22023';
  END IF;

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

  IF NOT public.gestor_pode_acessar_ies(v_ies) THEN
    RAISE EXCEPTION 'Permission denied: cannot access this IES';
  END IF;

  WITH coorte AS (
    -- Fase 5: pares (aluno, simulado da questão) da IES, pelo contexto congelado.
    SELECT c.user_id, c.simulado_id
    FROM public.gestor_coorte_simulado(
           v_ies, NULL,
           ARRAY(SELECT q.simulado_id FROM public.questoes_simulado q WHERE q.id = p_question_id)) c
  ),
  respondentes AS (
    SELECT DISTINCT u.id, u.nome, (u.status <> 'ativo') AS inativo
    FROM public.answer_progress ap
    JOIN public.users u ON u.id = ap.user_id
    WHERE ap.question_id = p_question_id
      AND upper(ap.resposta_usuario) = v_alt
      AND (ap.user_id, ap.simulado) IN (SELECT c.user_id, c.simulado_id FROM coorte c)
  )
  SELECT jsonb_build_object(
    'data', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('alunoId', r.id, 'nome', r.nome, 'inativo', r.inativo) ORDER BY r.nome)
      FROM respondentes r), '[]'::jsonb),
    'meta', jsonb_build_object(
      'fonte',        'answer_progress · users',
      'atualizadoEm', to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
    )
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_gestor_questao_respondentes(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_gestor_questao_respondentes(uuid, uuid, text) TO authenticated, service_role;
