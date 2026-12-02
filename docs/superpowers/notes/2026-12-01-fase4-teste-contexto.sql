-- Fase 4 (inativar, não excluir): teste do contexto congelado com usuário sintético.
-- Bloco atômico: termina SEMPRE em RAISE EXCEPTION (rollback). Nada persiste.
-- Antes e depois, em chamadas separadas, conferir:
--   select count(*) from auth.users; select count(*) from public.simulados_finalizados;
--   select count(*) from public.resultados_alunos_tri;
--   select count(*) from auth.users where email like 'teste_contexto_%';   -- deve ser 0
DO $teste$
DECLARE
  u1    uuid := gen_random_uuid();
  v_ies uuid := '00000000-0000-5000-a000-00003ef75c87';  -- TESTE_IES Performance Acadêmica
  v_sim uuid;
  v_sim2 uuid;
  v_msg text := '';
  ok    boolean := true;
  r     record;
BEGIN
  SELECT id INTO v_sim  FROM public.simulados_admin ORDER BY created_at LIMIT 1;
  SELECT id INTO v_sim2 FROM public.simulados_admin ORDER BY created_at LIMIT 1 OFFSET 1;

  INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change, email_change_token_new)
  VALUES ('00000000-0000-0000-0000-000000000000', u1, 'authenticated', 'authenticated',
          'teste_contexto_1@teste.local', '', now(), '{}'::jsonb,
          jsonb_build_object('full_name', 'TESTE contexto 1'), now(), now(), '', '', '', '');
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  UPDATE public.users SET id_ies = v_ies, semestre = 8 WHERE id = u1;
  -- histórico aberto "há 30 dias", para a troca de semestre abaixo gerar linha nova
  UPDATE public.aluno_vinculo_historico SET vigente_de = now() - interval '30 days' WHERE user_id = u1;

  -- 1. finalização nova recebe o contexto vigente, mesmo se o cliente mandar outro valor
  INSERT INTO public.simulados_finalizados (user_id, simulado_id, tempo_total_segundos, semestre_na_data, contexto_origem)
  VALUES (u1, v_sim, 60, 99, 'manual');
  SELECT semestre_na_data, id_ies_na_data, contexto_origem INTO r
    FROM public.simulados_finalizados WHERE user_id = u1 AND simulado_id = v_sim;
  IF r.semestre_na_data IS DISTINCT FROM 8 OR r.id_ies_na_data IS DISTINCT FROM v_ies OR r.contexto_origem <> 'trigger' THEN ok := false; END IF;
  v_msg := v_msg || '1.sf_insert=' || r.semestre_na_data || '/' || r.contexto_origem || '; ';

  -- 2. nota TRI nova pega o semestre da finalização
  INSERT INTO public.resultados_alunos_tri (student_id, college_id, simulado_id, theta, semestre_no_simulado)
  VALUES (u1, v_ies, v_sim, 0.5, 99);
  SELECT semestre_no_simulado, contexto_origem INTO r
    FROM public.resultados_alunos_tri WHERE student_id = u1 AND simulado_id = v_sim;
  IF r.semestre_no_simulado IS DISTINCT FROM 8 OR r.contexto_origem <> 'trigger' THEN ok := false; END IF;
  v_msg := v_msg || '2.tri_insert=' || r.semestre_no_simulado || '/' || r.contexto_origem || '; ';

  -- 3. aluno muda para o 9º: as linhas antigas NÃO mudam
  UPDATE public.users SET semestre = 9 WHERE id = u1;
  IF (SELECT semestre_na_data FROM public.simulados_finalizados WHERE user_id = u1 AND simulado_id = v_sim) IS DISTINCT FROM 8
     OR (SELECT semestre_no_simulado FROM public.resultados_alunos_tri WHERE student_id = u1 AND simulado_id = v_sim) IS DISTINCT FROM 8 THEN
    ok := false;
  END IF;
  v_msg := v_msg || '3.apos_troca sf=' || (SELECT semestre_na_data FROM public.simulados_finalizados WHERE user_id = u1 AND simulado_id = v_sim)
                 || ' tri=' || (SELECT semestre_no_simulado FROM public.resultados_alunos_tri WHERE student_id = u1 AND simulado_id = v_sim) || '; ';

  -- 4. UPDATE comum (liberar de novo, recalibrar nota) não mexe no contexto
  UPDATE public.simulados_finalizados SET liberado_novamente = true, semestre_na_data = 99 WHERE user_id = u1 AND simulado_id = v_sim;
  UPDATE public.resultados_alunos_tri SET theta = 0.7, semestre_no_simulado = 99 WHERE student_id = u1 AND simulado_id = v_sim;
  IF (SELECT semestre_na_data FROM public.simulados_finalizados WHERE user_id = u1 AND simulado_id = v_sim) IS DISTINCT FROM 8
     OR (SELECT semestre_no_simulado FROM public.resultados_alunos_tri WHERE student_id = u1 AND simulado_id = v_sim) IS DISTINCT FROM 8 THEN
    ok := false;
  END IF;
  v_msg := v_msg || '4.update_preserva=ok?' || ok || '; ';

  -- 5. finalização nova depois da troca recebe o 9º
  INSERT INTO public.simulados_finalizados (user_id, simulado_id, tempo_total_segundos)
  VALUES (u1, v_sim2, 60);
  IF (SELECT semestre_na_data FROM public.simulados_finalizados WHERE user_id = u1 AND simulado_id = v_sim2) IS DISTINCT FROM 9 THEN ok := false; END IF;
  v_msg := v_msg || '5.sf_nova=' || (SELECT semestre_na_data FROM public.simulados_finalizados WHERE user_id = u1 AND simulado_id = v_sim2) || '; ';

  -- 6. com a flag, correção administrativa é possível
  PERFORM set_config('app.permitir_alteracao_contexto', 'on', true);
  UPDATE public.simulados_finalizados SET semestre_na_data = 7, contexto_origem = 'manual' WHERE user_id = u1 AND simulado_id = v_sim;
  IF (SELECT semestre_na_data FROM public.simulados_finalizados WHERE user_id = u1 AND simulado_id = v_sim) IS DISTINCT FROM 7 THEN ok := false; END IF;
  v_msg := v_msg || '6.flag_manual=' || (SELECT semestre_na_data FROM public.simulados_finalizados WHERE user_id = u1 AND simulado_id = v_sim) || '; ';

  RAISE EXCEPTION 'ROLLBACK teste fase4: %  RESULTADO=%', v_msg, CASE WHEN ok THEN 'OK' ELSE 'FALHA' END;
END
$teste$;
