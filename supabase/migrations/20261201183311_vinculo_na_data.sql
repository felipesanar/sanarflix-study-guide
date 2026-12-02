-- Fase 3 (inativar, não excluir): semestre e IES do aluno numa data, lidos de
-- aluno_vinculo_historico. NULL = desconhecido (sem histórico no instante ou
-- semestre anterior à última troca registrada). Uso interno (Fases 4 e 5).

CREATE OR REPLACE FUNCTION public.semestre_na_data(p_user_id uuid, p_ts timestamptz)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT h.semestre
    FROM public.aluno_vinculo_historico h
   WHERE h.user_id = p_user_id
     AND h.vigente_de <= p_ts
     AND (h.vigente_ate IS NULL OR h.vigente_ate > p_ts)
   ORDER BY h.vigente_de DESC
   LIMIT 1;
$function$;

CREATE OR REPLACE FUNCTION public.ies_na_data(p_user_id uuid, p_ts timestamptz)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT h.id_ies
    FROM public.aluno_vinculo_historico h
   WHERE h.user_id = p_user_id
     AND h.vigente_de <= p_ts
     AND (h.vigente_ate IS NULL OR h.vigente_ate > p_ts)
   ORDER BY h.vigente_de DESC
   LIMIT 1;
$function$;

REVOKE ALL ON FUNCTION public.semestre_na_data(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.ies_na_data(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.semestre_na_data(uuid, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.ies_na_data(uuid, timestamptz) TO service_role;
