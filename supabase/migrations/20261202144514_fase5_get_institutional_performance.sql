-- Fase 5 (inativar, não excluir): get_institutional_performance.
-- Base: definição de PRODUÇÃO (pg_get_functiondef em 02/12/2026).
-- Única mudança: os fatos (simulados_finalizados em `ultima`, answer_progress em
-- `ultima_fallback`) deixam de ser filtrados por "aluno hoje na IES" e passam a ser
-- filtrados pelo PAR (aluno, simulado) de public.gestor_coorte_simulado(v_ies, NULL, grupo).
-- `ies_users` vira "alunos com par na coorte, sem papel em user_roles" e só serve para
-- trazer o semestre (de hoje, como antes) usado em bySemester. Sem headcount aqui:
-- totalStudents é número de participantes. Guardas e ACL inalterados.

CREATE OR REPLACE FUNCTION public.get_institutional_performance(p_simulado_id uuid, p_ies_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid;
  v_ies_id  uuid;
  result    json;
BEGIN
  IF NOT (public.user_has_feature('gestao.enabled')) THEN RAISE EXCEPTION 'feature_not_enabled' USING ERRCODE = '42501'; END IF;
  v_user_id := auth.uid();
  IF NOT (
       has_role(v_user_id, 'admin')
    OR has_role(v_user_id, 'professor')
    OR has_role(v_user_id, 'gestor')
    OR has_role(v_user_id, 'gestor_grupo')
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  IF p_ies_id IS NOT NULL THEN
    IF NOT public.user_can_access_ies(v_user_id, p_ies_id) THEN
      RAISE EXCEPTION 'Permission denied: cannot access this IES';
    END IF;
    v_ies_id := p_ies_id;
  ELSE
    SELECT u.id_ies INTO v_ies_id FROM users u WHERE u.id = v_user_id;
    IF v_ies_id IS NULL THEN
      v_ies_id := (public.get_accessible_ies(v_user_id))[1];
    END IF;
  END IF;

  WITH grupo AS (
    SELECT sa.id AS simulado_id
    FROM (SELECT * FROM public.simulados_admin WHERE type = 'simulado_enamed') sa
    WHERE sa.id = p_simulado_id OR sa.simulado_pai_id = p_simulado_id
  ),
  -- Fase 5: pares (aluno, simulado) da IES na data do simulado (inclui inativos).
  coorte AS (
    SELECT c.user_id, c.simulado_id
    FROM public.gestor_coorte_simulado(v_ies_id, NULL, ARRAY(SELECT simulado_id FROM grupo)) c
  ),
  ies_users AS (
    SELECT u.id, u.semestre
    FROM users u
    WHERE u.id IN (SELECT user_id FROM coorte)
      AND NOT EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id)
  ),
  ultima AS (
    SELECT DISTINCT ON (sf.user_id)
           sf.user_id, sf.simulado_id
    FROM simulados_finalizados sf
    WHERE sf.simulado_id IN (SELECT simulado_id FROM grupo)
      AND (sf.user_id, sf.simulado_id) IN (SELECT user_id, simulado_id FROM coorte)
      AND sf.user_id IN (SELECT id FROM ies_users)
    ORDER BY sf.user_id, sf.finalizado_em DESC NULLS LAST
  ),
  ultima_fallback AS (
    SELECT DISTINCT ON (ap.user_id)
           ap.user_id, ap.simulado AS simulado_id
    FROM answer_progress ap
    JOIN (SELECT * FROM public.simulados_admin WHERE type = 'simulado_enamed') sa_ord ON sa_ord.id = ap.simulado
    WHERE ap.simulado IN (SELECT simulado_id FROM grupo)
      AND (ap.user_id, ap.simulado) IN (SELECT user_id, simulado_id FROM coorte)
      AND ap.user_id IN (SELECT id FROM ies_users)
      AND ap.user_id NOT IN (SELECT user_id FROM ultima)
    ORDER BY ap.user_id, sa_ord.created_at DESC NULLS LAST
  ),
  ultima_final AS (
    SELECT * FROM ultima
    UNION ALL
    SELECT * FROM ultima_fallback
  ),
  ies_answers AS (
    SELECT ap.question_id, ap.correct, ap.user_id, iu.semestre,
           q.grande_area, q.especialidade, q.tema
    FROM ultima_final uf
    JOIN ies_users iu        ON iu.id = uf.user_id
    JOIN answer_progress ap  ON ap.user_id = uf.user_id AND ap.simulado = uf.simulado_id
    JOIN questoes_simulado q ON ap.question_id = q.id
  )
  SELECT json_build_object(
    'overallStats',  (SELECT json_build_object('total',COUNT(*),'acertos',COUNT(*) FILTER (WHERE correct),'totalStudents',COUNT(DISTINCT user_id)) FROM ies_answers),
    'bySemester',    (SELECT COALESCE(json_agg(row_to_json(t) ORDER BY t.semestre), '[]'::json) FROM (SELECT semestre, COUNT(*) AS total, COUNT(*) FILTER (WHERE correct) AS acertos, COUNT(DISTINCT user_id) AS num_students FROM ies_answers WHERE semestre IS NOT NULL GROUP BY semestre) t),
    'byArea',        (SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) FROM (SELECT grande_area AS name, COUNT(*) AS total, COUNT(*) FILTER (WHERE correct) AS acertos FROM ies_answers WHERE grande_area IS NOT NULL GROUP BY grande_area ORDER BY grande_area) t),
    'bySpecialty',   (SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) FROM (SELECT especialidade AS name, grande_area AS area_name, COUNT(*) AS total, COUNT(*) FILTER (WHERE correct) AS acertos FROM ies_answers WHERE especialidade IS NOT NULL GROUP BY especialidade, grande_area ORDER BY especialidade) t),
    'bySubspecialty',(SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) FROM (SELECT tema AS name, especialidade AS specialty_name, grande_area AS area_name, COUNT(*) AS total, COUNT(*) FILTER (WHERE correct) AS acertos FROM ies_answers WHERE tema IS NOT NULL GROUP BY tema, especialidade, grande_area ORDER BY tema) t)
  ) INTO result;
  RETURN result;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_institutional_performance(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_institutional_performance(uuid, uuid) TO authenticated, service_role;
