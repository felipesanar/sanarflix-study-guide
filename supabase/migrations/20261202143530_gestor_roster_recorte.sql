-- Fase 5 (inativar, não excluir): lista de alunos (roster) do recorte do gestor.
--
-- Roster = quem está ATIVO hoje na IES e no recorte de semestre (linha viva)
--        + quem tem fato (finalização, nota TRI ou resposta) num par
--          (aluno, simulado) da coorte do recorte (gestor_coorte_simulado),
--          o que traz o inativo que fez simulado ali e o aluno que mudou de
--          semestre depois de fazer o simulado.
-- É a base das listas de alunos e dos denominadores ("x de y alunos têm
-- resultado", taxa de adesão): assim a taxa nunca passa de 100%.
-- Inativo sem nenhum fato no recorte não aparece. Não filtra papéis.

CREATE OR REPLACE FUNCTION public.gestor_roster_recorte(p_ies uuid, p_sems integer[], p_simulados uuid[])
RETURNS TABLE (user_id uuid, inativo boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT u.id, false
    FROM public.users u
   WHERE u.id_ies = p_ies
     AND u.status = 'ativo'
     AND (p_sems IS NULL OR u.semestre = ANY (p_sems))
  UNION
  SELECT c.user_id, c.inativo
    FROM public.gestor_coorte_simulado(p_ies, p_sems, p_simulados) c
   WHERE EXISTS (SELECT 1 FROM public.simulados_finalizados sf
                  WHERE sf.user_id = c.user_id AND sf.simulado_id = c.simulado_id)
      OR EXISTS (SELECT 1 FROM public.resultados_alunos_tri r
                  WHERE r.student_id = c.user_id AND r.simulado_id = c.simulado_id)
      OR EXISTS (SELECT 1 FROM public.answer_progress ap
                  WHERE ap.user_id = c.user_id AND ap.simulado = c.simulado_id);
$function$;

REVOKE ALL ON FUNCTION public.gestor_roster_recorte(uuid, integer[], uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gestor_roster_recorte(uuid, integer[], uuid[]) TO service_role;
