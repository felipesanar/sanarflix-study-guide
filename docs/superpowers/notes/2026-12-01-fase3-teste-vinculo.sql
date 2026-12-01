-- Fase 3 (inativar, não excluir): teste do histórico de vínculo com usuário sintético.
-- Bloco atômico: termina SEMPRE em RAISE EXCEPTION (rollback). Nada persiste.
-- Antes e depois, em chamadas separadas, conferir:
--   select count(*) from auth.users; select count(*) from public.aluno_vinculo_historico;
--   select count(*) from auth.users where email like 'teste_vinculo_%';   -- deve ser 0
DO $teste$
DECLARE
  u1    uuid := gen_random_uuid();
  v_ies uuid := '00000000-0000-5000-a000-00003ef75c87';  -- TESTE_IES Performance Acadêmica
  v_msg text := '';
  v_n   int;
  v_r   record;
  ok    boolean := true;
BEGIN
  -- 1. criação: handle_new_user insere em public.users -> trigger abre a 1ª linha
  INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change, email_change_token_new)
  VALUES ('00000000-0000-0000-0000-000000000000', u1, 'authenticated', 'authenticated',
          'teste_vinculo_1@teste.local', '', now(), '{}'::jsonb,
          jsonb_build_object('full_name', 'TESTE vinculo 1'), now(), now(), '', '', '', '');
  SELECT count(*) INTO v_n FROM public.aluno_vinculo_historico
   WHERE user_id = u1 AND vigente_ate IS NULL AND origem = 'trigger' AND status = 'ativo';
  IF v_n <> 1 THEN ok := false; END IF;
  v_msg := v_msg || '1.criacao=' || v_n || '; ';

  -- 2. IES + semestre na mesma transação da criação: corrige a linha aberta (sem intervalo zero)
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  UPDATE public.users SET id_ies = v_ies, semestre = 8 WHERE id = u1;
  SELECT count(*) INTO v_n FROM public.aluno_vinculo_historico WHERE user_id = u1;
  IF v_n <> 1 OR NOT EXISTS (SELECT 1 FROM public.aluno_vinculo_historico
                              WHERE user_id = u1 AND vigente_ate IS NULL AND semestre = 8 AND id_ies = v_ies) THEN
    ok := false;
  END IF;
  v_msg := v_msg || '2.mesma_tx_linhas=' || v_n || '; ';

  -- 3. simula que a linha aberta é de 30 dias atrás e troca o semestre -> 2 linhas
  UPDATE public.aluno_vinculo_historico SET vigente_de = now() - interval '30 days' WHERE user_id = u1;
  UPDATE public.users SET semestre = 9 WHERE id = u1;
  SELECT count(*) INTO v_n FROM public.aluno_vinculo_historico WHERE user_id = u1;
  IF v_n <> 2 THEN ok := false; END IF;
  FOR v_r IN SELECT semestre, vigente_ate IS NULL AS aberta FROM public.aluno_vinculo_historico
              WHERE user_id = u1 ORDER BY vigente_de LOOP
    v_msg := v_msg || 'sem' || v_r.semestre || CASE WHEN v_r.aberta THEN '(aberta) ' ELSE '(fechada) ' END;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM public.aluno_vinculo_historico WHERE user_id = u1 AND semestre = 8 AND vigente_ate = now())
     OR NOT EXISTS (SELECT 1 FROM public.aluno_vinculo_historico WHERE user_id = u1 AND semestre = 9 AND vigente_ate IS NULL AND vigente_de = now()) THEN
    ok := false;
  END IF;
  v_msg := v_msg || '3.troca_linhas=' || v_n || '; ';

  -- 4. funções na data
  v_msg := v_msg || '4.sem_ha_10d=' || coalesce(public.semestre_na_data(u1, now() - interval '10 days')::text, 'null')
                 || ' sem_hoje=' || coalesce(public.semestre_na_data(u1, now())::text, 'null')
                 || ' sem_ha_60d=' || coalesce(public.semestre_na_data(u1, now() - interval '60 days')::text, 'null')
                 || ' ies_ok=' || (public.ies_na_data(u1, now() - interval '10 days') = v_ies) || '; ';
  IF public.semestre_na_data(u1, now() - interval '10 days') IS DISTINCT FROM 8
     OR public.semestre_na_data(u1, now()) IS DISTINCT FROM 9
     OR public.semestre_na_data(u1, now() - interval '60 days') IS NOT NULL THEN
    ok := false;
  END IF;

  -- 5. update que não muda vínculo não gera linha
  UPDATE public.users SET nome = 'TESTE vinculo 1b', semestre = 9 WHERE id = u1;
  SELECT count(*) INTO v_n FROM public.aluno_vinculo_historico WHERE user_id = u1;
  IF v_n <> 2 THEN ok := false; END IF;
  v_msg := v_msg || '5.sem_mudanca_linhas=' || v_n || '; ';

  -- 6. exclusão real (cadastro sem dados): AFTER DELETE fecha a linha aberta, histórico fica
  DELETE FROM auth.users WHERE id = u1;
  SELECT count(*) INTO v_n FROM public.aluno_vinculo_historico WHERE user_id = u1 AND vigente_ate IS NULL;
  IF v_n <> 0 OR (SELECT count(*) FROM public.aluno_vinculo_historico WHERE user_id = u1) <> 2 THEN ok := false; END IF;
  v_msg := v_msg || '6.abertas_apos_delete=' || v_n || '; ';

  RAISE EXCEPTION 'ROLLBACK teste fase3: %  RESULTADO=%', v_msg, CASE WHEN ok THEN 'OK' ELSE 'FALHA' END;
END
$teste$;
