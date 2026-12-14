-- get_gestor_engajamento_base_ativa: a LISTA NOMINAL da base ativa numa data (nome, e-mail, semestre e perfil).
--
-- Para quê: o card "Base ativa" mostra a base no último dia do período (eng_base_ativa_na_data) e a IES paga por esse
-- número. Quando o número não bate com o da IES (caso real: a IES esperava 95 alunos em outubro e o card mostrava
-- 102), o gestor precisa ver QUEM são os alunos contados para conferir com a lista dele. É a mesma população do card,
-- na mesma data e no mesmo recorte de semestre: o tamanho da lista é o número do card.
--
-- p_data é o último dia do período (base do período) ou hoje (base atual); o front escolhe. Validada por
-- eng_validar_periodo(p_data, p_data): de 01/01/2025 até hoje.
-- p_semestre (opcional): o semestre DA DATA (o da foto diária quando existe, senão o atual), como no card.
--
-- Perfil: o perfil de aluno da própria fonte (foto do dia quando existe, senão o de hoje). A base só conta perfil
-- "aluno", então todas as linhas saem "Aluno"; a coluna existe para o gestor ver isso, não para filtrar.
-- Professores e outros perfis NÃO entram (nem na contagem, nem no arquivo).
--
-- Devolve e-mail, como get_gestor_engajamento_export_alunos: mesmo conjunto de papéis (admin, gestor e gestor_grupo
-- com gestor_pode_acessar_ies) e mesma liberação por IES (gestao.engajamento). O front só oferece a lista quando
-- contexto.podeExportar, como nas outras exportações com dado pessoal.
-- Aplicar DEPOIS de 20261214133306_eng_base_ativa_na_data.sql.

CREATE OR REPLACE FUNCTION public.get_gestor_engajamento_base_ativa(
  p_ies_id   uuid,
  p_data     date,
  p_semestre smallint DEFAULT NULL
)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid       uuid := auth.uid();
  v_ies       uuid;
  v_criterio  text := 'Base ativa: alunos com perfil de aluno e acesso vigente na data, do 1º ao 12º semestre. Perfil e semestre são os da data quando há foto diária da base (desde 01/10/2026); antes disso, os de hoje.';
  v_r         jsonb;
BEGIN
  IF NOT ( has_role(v_uid,'admin'::app_role) OR has_role(v_uid,'gestor'::app_role) OR has_role(v_uid,'gestor_grupo'::app_role) ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;
  IF p_ies_id IS NOT NULL THEN
    v_ies := p_ies_id;
  ELSE
    SELECT u.id_ies INTO v_ies FROM public.users u WHERE u.id = v_uid;
    IF v_ies IS NULL THEN v_ies := (public.get_accessible_ies(v_uid))[1]; END IF;
  END IF;
  IF v_ies IS NULL THEN RAISE EXCEPTION 'IES not resolved'; END IF;
  IF NOT public.gestor_pode_acessar_ies(v_ies) THEN
    RAISE EXCEPTION 'Permission denied: cannot access this IES';
  END IF;
  -- Engajamento liberado para esta IES (gestao.engajamento) ou chamador admin (helper abaixo).
  IF NOT public.eng_acesso_liberado(v_ies) THEN
    RAISE EXCEPTION 'Permission denied: engajamento not enabled for this IES';
  END IF;

  PERFORM public.eng_validar_periodo(p_data, p_data);
  IF p_semestre IS NOT NULL AND p_semestre NOT BETWEEN 1 AND 12 THEN
    RAISE EXCEPTION 'semestre_invalido' USING ERRCODE = '22023';
  END IF;

  SELECT jsonb_build_object(
    'data', jsonb_build_object(
      'dataBase', p_data,
      'total', count(*),
      'alunos', coalesce(jsonb_agg(
        jsonb_build_object('nome', x.nome, 'email', x.email, 'semestre', x.semestre, 'perfil', x.perfil)
        ORDER BY x.nome, x.email), '[]'::jsonb)),
    'meta', public.eng_meta(p_data, p_data, false, v_criterio)
  )
  INTO v_r
  FROM (
    SELECT b.nome, b.email, b.semestre,
           initcap(btrim(coalesce(s.perfil, d.perfil))) AS perfil
    FROM public.eng_base_ativa_na_data(v_ies, p_data) b
    LEFT JOIN public.dim_aluno_b2b d ON d.sanarflix_user_id = b.sanarflix_user_id
    LEFT JOIN public.dim_aluno_b2b_snapshot s ON s.snapshot_date = p_data AND s.sanarflix_user_id = b.sanarflix_user_id
    WHERE p_semestre IS NULL OR b.semestre = p_semestre
  ) x;

  RETURN v_r;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_gestor_engajamento_base_ativa(uuid, date, smallint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_gestor_engajamento_base_ativa(uuid, date, smallint) TO authenticated;
