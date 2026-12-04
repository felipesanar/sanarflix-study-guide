-- Fase 7 (inativar, não excluir): apagar usuário com fato é recusado pelo banco.
-- u1: tem answer_progress (trava BEFORE DELETE da Fase 2 + FK RESTRICT).
-- u2: só answer_progress_historico (a trava não olha essa tabela; só a FK barra).
-- u3: sem fato nenhum (apagar continua possível no banco; a tela não oferece mais).
-- Bloco atômico, termina SEMPRE em RAISE EXCEPTION (rollback).
DO $teste$
DECLARE
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); u3 uuid := gen_random_uuid();
  v_sim uuid := '00000000-0000-5000-a000-00002a585a99';
  v_q uuid; v_sf uuid; v_msg text := ''; ok boolean := true; u uuid; i int := 0;
BEGIN
  FOREACH u IN ARRAY ARRAY[u1, u2, u3] LOOP
    i := i + 1;
    INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change, email_change_token_new)
    VALUES ('00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated',
            'teste_fase7_fk' || i || '@teste.local', '', now(), '{}'::jsonb, jsonb_build_object('full_name', 'TESTE fase7 fk' || i), now(), now(), '', '', '', '');
  END LOOP;
  SELECT question_id INTO v_q FROM public.answer_progress WHERE simulado = v_sim LIMIT 1;
  INSERT INTO public.answer_progress (user_id, question_id, simulado, correct) VALUES (u1, v_q, v_sim, true);
  -- a linha de histórico exige uma finalização existente: usa uma do u1
  INSERT INTO public.simulados_finalizados (user_id, simulado_id, tempo_total_segundos) VALUES (u1, v_sim, 60) RETURNING id INTO v_sf;
  INSERT INTO public.answer_progress_historico (answer_id, user_id, question_id, simulado, correct, finalizacao_original_id)
  VALUES (gen_random_uuid(), u2, v_q, v_sim, true, v_sf);

  -- via public.users
  BEGIN DELETE FROM public.users WHERE id = u1; ok := false; v_msg := v_msg || 'u1.pub=APAGOU; ';
  EXCEPTION WHEN OTHERS THEN v_msg := v_msg || 'u1.pub=recusado(' || SQLSTATE || '); '; END;
  BEGIN DELETE FROM public.users WHERE id = u2; ok := false; v_msg := v_msg || 'u2.pub=APAGOU; ';
  EXCEPTION WHEN OTHERS THEN v_msg := v_msg || 'u2.pub=recusado(' || SQLSTATE || '); '; END;
  -- via auth.users (o que auth.admin.deleteUser faz)
  BEGIN DELETE FROM auth.users WHERE id = u1; ok := false; v_msg := v_msg || 'u1.auth=APAGOU; ';
  EXCEPTION WHEN OTHERS THEN v_msg := v_msg || 'u1.auth=recusado(' || SQLSTATE || '); '; END;
  BEGIN DELETE FROM auth.users WHERE id = u2; ok := false; v_msg := v_msg || 'u2.auth=APAGOU; ';
  EXCEPTION WHEN OTHERS THEN v_msg := v_msg || 'u2.auth=recusado(' || SQLSTATE || '); '; END;
  -- sem fato: apaga
  DELETE FROM auth.users WHERE id = u3;
  v_msg := v_msg || 'u3.sem_fato=' || CASE WHEN EXISTS (SELECT 1 FROM public.users WHERE id = u3) THEN 'ficou' ELSE 'apagado' END || '; ';
  -- fatos intactos
  IF (SELECT count(*) FROM public.answer_progress WHERE user_id = u1) <> 1
     OR (SELECT count(*) FROM public.answer_progress_historico WHERE user_id = u2) <> 1 THEN ok := false; END IF;
  -- fato novo para usuário inexistente é recusado (FK em linha nova, inclusive na NOT VALID)
  BEGIN INSERT INTO public.simulados_finalizados (user_id, simulado_id, tempo_total_segundos) VALUES (gen_random_uuid(), v_sim, 60);
        ok := false; v_msg := v_msg || 'sf_orfao=ACEITOU';
  EXCEPTION WHEN foreign_key_violation THEN v_msg := v_msg || 'sf_orfao=recusado';
            WHEN OTHERS THEN v_msg := v_msg || 'sf_orfao=erro(' || SQLSTATE || ' ' || SQLERRM || ')'; END;

  RAISE EXCEPTION 'ROLLBACK teste fase7 fks: %  RESULTADO=%', v_msg, CASE WHEN ok THEN 'OK' ELSE 'FALHA' END;
END
$teste$;
