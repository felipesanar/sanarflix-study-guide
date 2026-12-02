-- Fase 5 (inativar, não excluir): get_ies_student_count.
-- Base: definição de PRODUÇÃO (pg_get_functiondef em 02/12/2026).
-- É o denominador da Taxa de Adesão ("x de y alunos") da Visão Institucional.
-- Passa a contar a lista de alunos do recorte (gestor_roster_recorte): ativos hoje
-- na IES/semestres + quem tem fato num simulado da IES no recorte (inativo que fez
-- simulado). Assim a adesão nunca passa de 100%. Fora quem tem papel em user_roles.
-- Guardas e ACL inalterados.

CREATE OR REPLACE FUNCTION public.get_ies_student_count(p_ies_id uuid, p_semestres integer[] DEFAULT NULL::integer[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_count   int;
BEGIN
  IF NOT (public.user_has_feature('gestao.enabled')) THEN RAISE EXCEPTION 'feature_not_enabled' USING ERRCODE = '42501'; END IF;
  IF NOT (
       public.has_role(v_user_id, 'admin'::public.app_role)
    OR public.has_role(v_user_id, 'professor'::public.app_role)
    OR public.has_role(v_user_id, 'gestor'::public.app_role)
    OR public.has_role(v_user_id, 'gestor_grupo'::public.app_role)
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  IF NOT public.user_can_access_ies(v_user_id, p_ies_id) THEN
    RAISE EXCEPTION 'Access denied to this IES';
  END IF;

  SELECT count(DISTINCT r.user_id)::int INTO v_count
  FROM public.gestor_roster_recorte(
         p_ies_id,
         CASE WHEN p_semestres IS NULL OR array_length(p_semestres, 1) IS NULL THEN NULL ELSE p_semestres END,
         ARRAY(SELECT sa.id FROM public.simulados_admin sa WHERE p_ies_id = ANY (sa.ies_ids)
               UNION
               SELECT f.id FROM public.simulados_admin f
                 JOIN public.simulados_admin p ON p.id = f.simulado_pai_id
                WHERE p_ies_id = ANY (p.ies_ids))
       ) r
  WHERE NOT EXISTS (
    SELECT 1 FROM public.user_roles ur WHERE ur.user_id = r.user_id
  );

  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_ies_student_count(uuid, integer[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_ies_student_count(uuid, integer[]) TO authenticated, service_role;
