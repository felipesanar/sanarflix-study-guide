-- Fase 5 (inativar, não excluir): função-base da coorte de simulado do gestor.
--
-- Devolve os pares (aluno, simulado) que pertencem ao recorte (IES + semestres)
-- de cada simulado informado:
--   * se existe contexto congelado do par (simulados_finalizados, tentativa mais
--     recente; senão resultados_alunos_tri), vale a IES/semestre congelados;
--   * senão, vale a linha viva de users (comportamento anterior à Fase 5).
-- p_sems NULL = todos os semestres. inativo = users.status <> 'ativo' hoje.
-- Não filtra papéis (user_roles): cada RPC mantém o seu filtro.
-- p_simulados deve trazer os ids onde os fatos estão gravados (filhos incluídos).

CREATE OR REPLACE FUNCTION public.gestor_coorte_simulado(p_ies uuid, p_sems integer[], p_simulados uuid[])
RETURNS TABLE (user_id uuid, simulado_id uuid, semestre integer, inativo boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  WITH ctx AS (
    SELECT DISTINCT ON (x.user_id, x.simulado_id)
           x.user_id, x.simulado_id, x.id_ies, x.semestre
      FROM (
        SELECT sf.user_id, sf.simulado_id, sf.id_ies_na_data AS id_ies, sf.semestre_na_data AS semestre,
               1 AS pri, sf.tentativa_numero AS tentativa
          FROM public.simulados_finalizados sf
         WHERE sf.simulado_id = ANY (p_simulados)
           AND sf.contexto_origem IS DISTINCT FROM 'sem_usuario'
        UNION ALL
        SELECT r.student_id, r.simulado_id, r.college_id, r.semestre_no_simulado,
               2, 0
          FROM public.resultados_alunos_tri r
         WHERE r.simulado_id = ANY (p_simulados)
      ) x
     ORDER BY x.user_id, x.simulado_id, x.pri, x.tentativa DESC
  ),
  pares AS (
    SELECT c.user_id, c.simulado_id, c.id_ies, c.semestre
      FROM ctx c
    UNION ALL
    SELECT u.id, s.sim, u.id_ies, u.semestre
      FROM public.users u
     CROSS JOIN unnest(p_simulados) AS s(sim)
     WHERE u.id_ies = p_ies
       AND NOT EXISTS (SELECT 1 FROM ctx c WHERE c.user_id = u.id AND c.simulado_id = s.sim)
  )
  SELECT p.user_id, p.simulado_id, p.semestre, (u.status <> 'ativo') AS inativo
    FROM pares p
    JOIN public.users u ON u.id = p.user_id
   WHERE p.id_ies = p_ies
     AND (p_sems IS NULL OR p.semestre = ANY (p_sems));
$function$;

REVOKE ALL ON FUNCTION public.gestor_coorte_simulado(uuid, integer[], uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gestor_coorte_simulado(uuid, integer[], uuid[]) TO service_role;
