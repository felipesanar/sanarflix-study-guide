CREATE FUNCTION public.get_gestor_alunos_acerto_sem_tri(p_ies_id uuid, p_semestre text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_ies uuid; v_sems integer[]; v_result jsonb;
BEGIN
 IF NOT (public.has_role(v_uid,'admin'::public.app_role) OR public.has_role(v_uid,'gestor'::public.app_role) OR public.has_role(v_uid,'gestor_grupo'::public.app_role)) THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 v_ies := p_ies_id;
 IF v_ies IS NULL THEN SELECT id_ies INTO v_ies FROM public.users WHERE id=v_uid; END IF;
 IF v_ies IS NULL THEN v_ies := (public.get_accessible_ies(v_uid))[1]; END IF;
 IF v_ies IS NULL OR NOT public.gestor_pode_acessar_ies(v_ies) THEN RAISE EXCEPTION 'Permission denied: cannot access this IES' USING ERRCODE='42501'; END IF;
 IF p_semestre IS NULL OR p_semestre='geral' THEN v_sems := NULL;
 ELSIF p_semestre='6ano' THEN v_sems := ARRAY[11,12];
 ELSIF p_semestre ~ '^(1[0-2]|[1-9])$' THEN v_sems := ARRAY[p_semestre::int];
 ELSE RAISE EXCEPTION 'semestre_invalido' USING ERRCODE='22023'; END IF;
 WITH sims AS (
 SELECT sa.id,sa.nome,coalesce(sa.data_realizacao,sa.data_encerramento,sa.data_liberacao,sa.created_at) AS data_ref
 FROM public.simulados_admin sa WHERE sa.type='simulado_enamed' AND v_ies=ANY(sa.ies_ids) AND sa.simulado_pai_id IS NULL AND sa.status IN ('ativo','encerrado')
 AND (sa.liberacao_desempenho='imediato' OR (sa.liberacao_desempenho='agendado' AND sa.data_liberacao_desempenho<=now()) OR (sa.liberacao_desempenho='ao_encerrar' AND (sa.status='encerrado' OR sa.data_encerramento<=now())))
 AND NOT EXISTS (SELECT 1 FROM public.resultados_alunos_tri r JOIN public.simulados_admin rs ON rs.id=r.simulado_id WHERE r.college_id=v_ies AND coalesce(rs.simulado_pai_id,rs.id)=sa.id AND r.score_proprio IS NOT NULL)
 ), grupo AS (
 SELECT sa.id AS simulado_id,coalesce(sa.simulado_pai_id,sa.id) AS pai_id,sa.created_at FROM public.simulados_admin sa WHERE sa.type='simulado_enamed' AND coalesce(sa.simulado_pai_id,sa.id) IN (SELECT id FROM sims)
 ), coorte AS MATERIALIZED (
 SELECT c.* FROM public.gestor_coorte_simulado(v_ies,v_sems,ARRAY(SELECT simulado_id FROM grupo)) c WHERE NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id=c.user_id)
 ), ultima AS (
 SELECT DISTINCT ON (sf.user_id,g.pai_id) sf.user_id,g.pai_id,sf.simulado_id FROM public.simulados_finalizados sf JOIN grupo g ON g.simulado_id=sf.simulado_id JOIN coorte c ON c.user_id=sf.user_id AND c.simulado_id=sf.simulado_id
 ORDER BY sf.user_id,g.pai_id,sf.finalizado_em DESC NULLS LAST,sf.tentativa_numero DESC,sf.id
 ), ultima_fb AS (
 SELECT DISTINCT ON (ap.user_id,g.pai_id) ap.user_id,g.pai_id,ap.simulado AS simulado_id FROM public.answer_progress ap JOIN grupo g ON g.simulado_id=ap.simulado JOIN coorte c ON c.user_id=ap.user_id AND c.simulado_id=ap.simulado
 WHERE NOT EXISTS (SELECT 1 FROM ultima t WHERE t.user_id=ap.user_id AND t.pai_id=g.pai_id)
 ORDER BY ap.user_id,g.pai_id,g.created_at DESC NULLS LAST,g.simulado_id
 ), tentativas AS (SELECT * FROM ultima UNION ALL SELECT * FROM ultima_fb), notas AS (
 SELECT t.pai_id,t.user_id,round(100.0*count(*) FILTER (WHERE ap.correct)/nullif(count(*),0),1) AS pct
 FROM tentativas t JOIN public.answer_progress ap ON ap.user_id=t.user_id AND ap.simulado=t.simulado_id JOIN public.questoes_simulado q ON q.id=ap.question_id
 WHERE coalesce(q.anulada,false)=false GROUP BY t.pai_id,t.user_id
 )
 SELECT jsonb_build_object('data',coalesce(jsonb_agg(jsonb_build_object('simuladoId',s.id,'nome',s.nome,'dataRef',s.data_ref,'alunos',(SELECT jsonb_agg(jsonb_build_object('alunoId',n.user_id,'acertoPct',n.pct) ORDER BY n.user_id) FROM notas n WHERE n.pai_id=s.id)) ORDER BY s.data_ref,s.nome,s.id),'[]'::jsonb)) INTO v_result
 FROM sims s WHERE EXISTS (SELECT 1 FROM notas n WHERE n.pai_id=s.id);
 RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION public.get_gestor_alunos_acerto_sem_tri(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_gestor_alunos_acerto_sem_tri(uuid,text) TO authenticated,service_role;