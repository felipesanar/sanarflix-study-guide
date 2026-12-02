-- Fase 5 (inativar, não excluir): aluno que muda de semestre mantém a nota no
-- semestre da data do simulado; inativo aparece com selo. Usuário sintético na
-- IES de teste. Bloco atômico: termina SEMPRE em RAISE EXCEPTION (rollback).
-- Antes e depois, em chamadas separadas: select count(*) from auth.users;
-- select count(*) from public.resultados_alunos_tri;
DO $teste$
DECLARE
  u1    uuid := gen_random_uuid();
  v_ies uuid := '00000000-0000-5000-a000-00003ef75c87';      -- TESTE_IES Performance Acadêmica
  v_sim uuid := '00000000-0000-5000-a000-00002a585a99';      -- TESTE_Simulado Diagnóstico
  v_adm uuid := '06e92113-21c8-4ac8-a50a-4b01ec3417a4';      -- admin (para as RPCs)
  v_msg text := '';
  ok    boolean := true;
  j     jsonb;
  f_aluno jsonb;
BEGIN
  INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change, email_change_token_new)
  VALUES ('00000000-0000-0000-0000-000000000000', u1, 'authenticated', 'authenticated',
          'teste_fase5_1@teste.local', '', now(), '{}'::jsonb,
          jsonb_build_object('full_name', 'TESTE fase5 1'), now(), now(), '', '', '', '');
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  UPDATE public.users SET id_ies = v_ies, semestre = 8 WHERE id = u1;
  UPDATE public.aluno_vinculo_historico SET vigente_de = now() - interval '400 days' WHERE user_id = u1;

  -- nota TRI no semestre 8 (congelada pelo trigger da Fase 4)
  INSERT INTO public.resultados_alunos_tri (student_id, college_id, simulado_id, theta, score_proprio, is_proficient_proprio)
  VALUES (u1, v_ies, v_sim, 0.5, 77.7, true);

  -- aluno passa para o 9º
  UPDATE public.users SET semestre = 9 WHERE id = u1;

  PERFORM set_config('request.jwt.claims', json_build_object('role','authenticated','sub',v_adm)::text, true);

  -- recorte 8: aparece COM a nota
  j := public.get_gestor_alunos(v_ies, '8', 1, 100, 'nome', 'asc', 'TESTE fase5', NULL)::jsonb;
  SELECT e INTO f_aluno FROM jsonb_array_elements(j->'data'->'data') e WHERE e->>'id' = u1::text;
  v_msg := v_msg || '1.rec8=' || coalesce((SELECT string_agg(p->>'valor', ',') FROM jsonb_array_elements(f_aluno->'proficiencias') p WHERE p->>'valor' IS NOT NULL), 'AUSENTE') || '; ';
  IF f_aluno IS NULL OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(f_aluno->'proficiencias') p WHERE (p->>'valor')::numeric = 77.7) THEN ok := false; END IF;

  -- recorte 9: aparece (está no 9º hoje), SEM a nota antiga
  j := public.get_gestor_alunos(v_ies, '9', 1, 100, 'nome', 'asc', 'TESTE fase5', NULL)::jsonb;
  SELECT e INTO f_aluno FROM jsonb_array_elements(j->'data'->'data') e WHERE e->>'id' = u1::text;
  v_msg := v_msg || '2.rec9=' || CASE WHEN f_aluno IS NULL THEN 'AUSENTE' ELSE coalesce((SELECT string_agg(p->>'valor', ',') FROM jsonb_array_elements(f_aluno->'proficiencias') p WHERE p->>'valor' IS NOT NULL), 'sem nota') END || '; ';
  IF f_aluno IS NULL OR EXISTS (SELECT 1 FROM jsonb_array_elements(f_aluno->'proficiencias') p WHERE p->>'valor' IS NOT NULL) THEN ok := false; END IF;

  -- visão geral recorte 8: dispersão traz o aluno no semestre 8
  j := public.get_gestor_visao_geral(v_ies, '8')::jsonb;
  v_msg := v_msg || '3.vg8_dispersao=' || coalesce((SELECT e->>'semestre' FROM jsonb_array_elements(j->'data'->'dispersao') e WHERE e->>'alunoId' = u1::text), 'AUSENTE') || '; ';
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(j->'data'->'dispersao') e WHERE e->>'alunoId' = u1::text AND (e->>'semestre')::int = 8) THEN ok := false; END IF;

  -- detalhe do aluno: semestre hoje 9, na data do simulado 8
  j := public.get_gestor_aluno(v_ies, u1, ARRAY[v_sim])::jsonb;
  v_msg := v_msg || '4.aluno sem=' || (j->'data'->0->>'semestre') || ' naData=' || coalesce(j->'data'->0->>'semestreNaData','null') || '; ';
  IF (j->'data'->0->>'semestreNaData')::int IS DISTINCT FROM 8 THEN ok := false; END IF;

  -- inativar: some do headcount do 9º sem fato no 9º, continua no 8 com selo
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  PERFORM set_config('app.permitir_alteracao_status_usuario', 'on', true);
  UPDATE public.users SET status = 'inativo', inativado_em = now() WHERE id = u1;
  PERFORM set_config('request.jwt.claims', json_build_object('role','authenticated','sub',v_adm)::text, true);
  j := public.get_gestor_alunos(v_ies, '8', 1, 100, 'nome', 'asc', 'TESTE fase5', NULL)::jsonb;
  SELECT e INTO f_aluno FROM jsonb_array_elements(j->'data'->'data') e WHERE e->>'id' = u1::text;
  v_msg := v_msg || '5.inativo_rec8=' || coalesce(f_aluno->>'inativo', 'AUSENTE');
  IF coalesce((f_aluno->>'inativo')::boolean, false) IS NOT TRUE THEN ok := false; END IF;
  j := public.get_gestor_alunos(v_ies, '9', 1, 100, 'nome', 'asc', 'TESTE fase5', NULL)::jsonb;
  v_msg := v_msg || ' inativo_rec9=' || CASE WHEN EXISTS (SELECT 1 FROM jsonb_array_elements(j->'data'->'data') e WHERE e->>'id' = u1::text) THEN 'PRESENTE' ELSE 'ausente' END;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(j->'data'->'data') e WHERE e->>'id' = u1::text) THEN ok := false; END IF;

  RAISE EXCEPTION 'ROLLBACK teste fase5: %  RESULTADO=%', v_msg, CASE WHEN ok THEN 'OK' ELSE 'FALHA' END;
END
$teste$;
