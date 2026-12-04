-- Fase 7 (inativar, não excluir): inativar → reativar → anonimizar com usuário
-- sintético na IES de teste. Bloco atômico: termina SEMPRE em RAISE EXCEPTION
-- (rollback). Antes e depois, em chamadas separadas:
--   select count(*) from auth.users; select count(*) from public.answer_progress;
DO $teste$
DECLARE
  u1    uuid := gen_random_uuid();
  v_ies uuid := '00000000-0000-5000-a000-00003ef75c87';      -- TESTE_IES Performance Acadêmica
  v_sim uuid := '00000000-0000-5000-a000-00002a585a99';      -- TESTE_Simulado Diagnóstico
  v_adm uuid := '06e92113-21c8-4ac8-a50a-4b01ec3417a4';      -- admin
  v_q   uuid;
  v_msg text := '';
  ok    boolean := true;
  j     jsonb;
  r     record;
BEGIN
  INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change, email_change_token_new)
  VALUES ('00000000-0000-0000-0000-000000000000', u1, 'authenticated', 'authenticated',
          'teste_fase7_1@teste.local', 'x', now(), '{}'::jsonb,
          jsonb_build_object('full_name', 'TESTE fase7 1'), now(), now(), '', '', '', '');
  INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
  VALUES (u1::text, u1, jsonb_build_object('sub', u1::text, 'email', 'teste_fase7_1@teste.local'), 'email', now(), now());
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  UPDATE public.users SET id_ies = v_ies, semestre = 8, telefone = '11999990000', matricula_ra = 'TESTEF7-1' WHERE id = u1;
  SELECT question_id INTO v_q FROM public.answer_progress WHERE simulado = v_sim LIMIT 1;
  INSERT INTO public.answer_progress (user_id, question_id, simulado, correct) VALUES (u1, v_q, v_sim, true);

  PERFORM set_config('request.jwt.claims', json_build_object('role','authenticated','sub',v_adm)::text, true);

  -- 1) inativar
  j := public.admin_inativar_usuarios(ARRAY[u1], 'teste');
  SELECT u.status, a.banned_until INTO r FROM public.users u JOIN auth.users a ON a.id = u.id WHERE u.id = u1;
  v_msg := v_msg || '1.inativar=' || r.status || ' ban=' || (r.banned_until IS NOT NULL) || '; ';
  IF r.status <> 'inativo' OR r.banned_until IS NULL THEN ok := false; END IF;

  -- 2) reativar
  j := public.admin_reativar_usuarios(ARRAY[u1], 'teste');
  SELECT u.status, u.inativado_em, a.banned_until INTO r FROM public.users u JOIN auth.users a ON a.id = u.id WHERE u.id = u1;
  v_msg := v_msg || '2.reativar=' || r.status || ' ban=' || (r.banned_until IS NOT NULL) || ' ret=' || (j->'reativados')::text || '; ';
  IF r.status <> 'ativo' OR r.banned_until IS NOT NULL OR r.inativado_em IS NOT NULL THEN ok := false; END IF;

  -- 2b) reativar quem já está ativo é ignorado
  j := public.admin_reativar_usuarios(ARRAY[u1], NULL);
  v_msg := v_msg || '2b.ignorado=' || (j->'ignorados'->0->>'motivo') || '; ';
  IF jsonb_array_length(j->'reativados') <> 0 THEN ok := false; END IF;

  -- 3) anonimizar (a partir de ativo)
  j := public.admin_anonimizar_usuario(u1, 'teste LGPD');
  SELECT u.nome, u.email, u.telefone, u.matricula_ra, u.status, a.email AS aemail, a.raw_user_meta_data, a.banned_until,
         a.encrypted_password,
         (SELECT count(*) FROM auth.identities i WHERE i.user_id = u1) AS idents,
         (SELECT count(*) FROM public.answer_progress p WHERE p.user_id = u1) AS respostas
    INTO r FROM public.users u JOIN auth.users a ON a.id = u.id WHERE u.id = u1;
  v_msg := v_msg || '3.anon nome=' || r.nome || ' email=' || r.email || ' tel=' || coalesce(r.telefone,'null')
        || ' mat=' || coalesce(r.matricula_ra,'null') || ' status=' || r.status || ' aemail=' || r.aemail
        || ' meta=' || r.raw_user_meta_data::text || ' idents=' || r.idents || ' respostas=' || r.respostas || '; ';
  IF r.nome NOT LIKE 'Aluno anonimizado #%' OR r.email NOT LIKE 'anonimizado+%' OR r.telefone IS NOT NULL
     OR r.matricula_ra IS NOT NULL OR r.status <> 'anonimizado' OR r.aemail <> r.email OR r.raw_user_meta_data <> '{}'::jsonb
     OR r.idents <> 0 OR r.respostas <> 1 OR r.banned_until IS NULL OR r.encrypted_password <> '' THEN ok := false; END IF;

  -- 4) anonimizado não reativa; anonimizar de novo é no-op
  j := public.admin_reativar_usuarios(ARRAY[u1], NULL);
  v_msg := v_msg || '4.reativar_anon=' || (j->'ignorados'->0->>'motivo');
  IF jsonb_array_length(j->'reativados') <> 0 THEN ok := false; END IF;
  j := public.admin_anonimizar_usuario(u1, NULL);
  IF (j->>'anonimizado')::boolean THEN ok := false; END IF;

  -- 5) não-admin não chama
  PERFORM set_config('request.jwt.claims', json_build_object('role','authenticated','sub',u1)::text, true);
  BEGIN
    j := public.admin_anonimizar_usuario(v_adm, NULL);
    ok := false; v_msg := v_msg || ' 5.NAO_BARROU';
  EXCEPTION WHEN insufficient_privilege THEN v_msg := v_msg || ' 5.barrado';
  END;

  RAISE EXCEPTION 'ROLLBACK teste fase7: %  RESULTADO=%', v_msg, CASE WHEN ok THEN 'OK' ELSE 'FALHA' END;
END
$teste$;
