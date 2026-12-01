-- Teste da trava de exclusão e da RPC de inativação (Fase 2).
-- SEGURO POR CONSTRUÇÃO: só mexe em usuários sintéticos criados dentro do próprio bloco (uuid novo,
-- e-mail @teste.local) e termina SEMPRE com RAISE EXCEPTION, o que desfaz a transação inteira.
-- Os usuários reais aparecem apenas como "sub" de um JWT simulado (admins) e nunca como alvo de DELETE.
-- Depois de rodar, conferir em chamada separada que auth.users / public.users não mudaram de total
-- e que não existe e-mail teste_trava_% (nada persistiu).
--
-- Reexecutar nas Fases 5 e 7 (qualquer mudança em delete-user, FKs ou RPCs de usuário).
--
-- RESULTADO (produção, 01/12/2026, após a migration 20261201162701):
--   A auth com fato = bloqueado; B public com fato = bloqueado; D cadastro vazio = apagado;
--   F bypass com flag = apagado; G1 não-admin = negado (42501); G3 admin inativa só o alvo (ele mesmo,
--   outro admin e uuid inexistente vão para "ignorados"; login bloqueado em 2999; 1 linha de auditoria);
--   G4 repetir = "já está inativo"; G5 inativo continua bloqueado para exclusão; G6 aluno mudar o próprio
--   status = barrado; G7 aluno mudar o próprio nome = ok (sem regressão); G8 flag não vaza; G9 CHECK = ok.
--   NÃO TESTÁVEIS por SQL: C e E (SET ROLE supabase_auth_admin é negado ao postgres). Cobertura
--   equivalente: usuario_possui_historico() chamada por um papel SEM SELECT nas tabelas de fato
--   devolveu true/false corretos (SECURITY DEFINER, search_path vazio); o caminho HTTP (edge function
--   delete-user e auth.admin.deleteUser) exige JWT de admin e fica para o teste manual na tela.
--
-- TESTE MANUAL NA TELA (João, 01/12/2026): "com histórico" recusado com a mensagem esperada. "Vazio": a
--   função passou da pré-checagem e apagou public.users, mas auth.admin.deleteUser falhou com
--   "Database error loading user" por ARTEFATO DO TESTE: usuário criado por INSERT em auth.users deixa
--   NULL em confirmation_token, recovery_token, email_change e email_change_token_new, e o GoTrue não
--   consegue ler a linha (usuários reais têm '' em todas as colunas de token). Para testar o GoTrue
--   com sintético, inserir essas colunas como '' (e phone_change, phone_change_token,
--   reauthentication_token, email_change_token_current também). A exclusão de um usuário real sem
--   histórico pela função v143 (modo lote, 16:37 UTC, linha em admin_audit_log) concluiu normalmente.
--   Os 2 sintéticos foram removidos em 01/12/2026 (contagens voltaram ao normal).
--
-- LIMPEZA dos 2 sintéticos persistidos para o teste manual na tela (JÁ EXECUTADA em 01/12/2026):
--   DO $c$ BEGIN
--     PERFORM set_config('app.permitir_exclusao_usuario', 'on', true);
--     DELETE FROM auth.users WHERE email IN ('teste_trava_edge_com_historico@teste.local',
--                                            'teste_trava_edge_vazio@teste.local');
--   END $c$;
DO $t$
DECLARE
  u1 uuid := gen_random_uuid();  -- sintético COM fato (simulados_iniciados)
  u2 uuid := gen_random_uuid();  -- sintético SEM dado (cadastro vazio, delete como postgres)
  u3 uuid := gen_random_uuid();  -- sintético sem papel (não-admin)
  u4 uuid := gen_random_uuid();  -- sintético SEM dado (delete como supabase_auth_admin = caminho do GoTrue)
  u5 uuid := gen_random_uuid();  -- sintético COM fato, apagado com a flag de bypass
  adm1 uuid; adm2 uuid; sim uuid;
  v_msg text := ''; n int; v_state text; v_txt text; r jsonb; v_status text; v_ban timestamptz; v_em timestamptz;
BEGIN
  SELECT user_id INTO adm1 FROM public.user_roles WHERE role = 'admin' ORDER BY user_id LIMIT 1;
  SELECT user_id INTO adm2 FROM public.user_roles WHERE role = 'admin' AND user_id <> adm1 ORDER BY user_id LIMIT 1;
  SELECT id INTO sim FROM public.simulados_admin LIMIT 1;
  IF adm1 IS NULL OR adm2 IS NULL OR sim IS NULL THEN RAISE EXCEPTION 'pré-condição: precisa de 2 admins e 1 simulado'; END IF;

  INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  SELECT '00000000-0000-0000-0000-000000000000', x.id, 'authenticated', 'authenticated',
         'teste_trava_' || x.n || '@teste.local', '', now(), '{}'::jsonb,
         jsonb_build_object('full_name', 'TESTE trava ' || x.n), now(), now()
  FROM (VALUES (u1, 1), (u2, 2), (u3, 3), (u4, 4), (u5, 5)) AS x(id, n);

  INSERT INTO public.simulados_iniciados (user_id, simulado_id) VALUES (u1, sim), (u5, sim);
  v_msg := v_msg || 'criados=' || (SELECT count(*) FROM public.users WHERE id IN (u1,u2,u3,u4,u5)) || '; ';

  -- A: DELETE em auth.users de quem tem fato -> bloqueado
  BEGIN
    DELETE FROM auth.users WHERE id = u1;
    v_msg := v_msg || 'A_auth_com_fato=NAO_BLOQUEOU; ';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;
    v_msg := v_msg || 'A_auth_com_fato=' || CASE WHEN v_state = '23001' THEN 'bloqueado_ok' ELSE 'erro_' || v_state END || '; ';
  END;

  -- B: DELETE em public.users de quem tem fato -> bloqueado
  BEGIN
    DELETE FROM public.users WHERE id = u1;
    v_msg := v_msg || 'B_public_com_fato=NAO_BLOQUEOU; ';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;
    v_msg := v_msg || 'B_public_com_fato=' || CASE WHEN v_state = '23001' THEN 'bloqueado_ok' ELSE 'erro_' || v_state END || '; ';
  END;

  -- C: mesmo caminho do GoTrue (auth.admin.deleteUser roda como supabase_auth_admin) -> bloqueado
  BEGIN
    SET LOCAL ROLE supabase_auth_admin;
    DELETE FROM auth.users WHERE id = u1;
    RESET ROLE;
    v_msg := v_msg || 'C_como_auth_admin_com_fato=NAO_BLOQUEOU; ';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_txt = MESSAGE_TEXT;
    v_msg := v_msg || 'C_como_auth_admin_com_fato=' || CASE WHEN v_state = '23001' THEN 'bloqueado_ok' ELSE 'erro_' || v_state || '(' || left(v_txt, 80) || ')' END || '; ';
  END;

  -- o sintético com fato continua inteiro (auth, public, fato)
  v_msg := v_msg || 'u1_intacto=' || (SELECT count(*) FROM auth.users WHERE id = u1) || '/'
                 || (SELECT count(*) FROM public.users WHERE id = u1) || '/'
                 || (SELECT count(*) FROM public.simulados_iniciados WHERE user_id = u1) || '(esperado 1/1/1); ';

  -- D: cadastro vazio continua apagável (a trava não bloqueia indevidamente)
  DELETE FROM auth.users WHERE id = u2;
  v_msg := v_msg || 'D_vazio_postgres_apagado=' || (CASE WHEN NOT EXISTS (SELECT 1 FROM auth.users WHERE id = u2)
                                                         AND NOT EXISTS (SELECT 1 FROM public.users WHERE id = u2) THEN 'ok' ELSE 'FALHOU' END) || '; ';
  BEGIN
    SET LOCAL ROLE supabase_auth_admin;
    DELETE FROM auth.users WHERE id = u4;
    RESET ROLE;
    v_msg := v_msg || 'E_vazio_auth_admin_apagado=' || (CASE WHEN NOT EXISTS (SELECT 1 FROM auth.users WHERE id = u4) THEN 'ok' ELSE 'FALHOU' END) || '; ';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_txt = MESSAGE_TEXT;
    v_msg := v_msg || 'E_vazio_auth_admin_apagado=erro_' || v_state || '(' || left(v_txt, 80) || '); ';
  END;

  -- F: flag de bypass permite apagar (caminho reservado à anonimização / cadastro sem dado)
  PERFORM set_config('app.permitir_exclusao_usuario', 'on', true);
  DELETE FROM auth.users WHERE id = u5;
  PERFORM set_config('app.permitir_exclusao_usuario', '', true);
  v_msg := v_msg || 'F_bypass_com_flag=' || (CASE WHEN NOT EXISTS (SELECT 1 FROM auth.users WHERE id = u5) THEN 'ok' ELSE 'FALHOU' END) || '; ';

  -- G1: não-admin chamando a RPC -> 42501
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', u3, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', u3::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  BEGIN
    SET LOCAL ROLE authenticated;
    r := public.admin_inativar_usuarios(ARRAY[u1], 'teste');
    RESET ROLE;
    v_msg := v_msg || 'G1_nao_admin=NAO_BLOQUEOU; ';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;
    v_msg := v_msg || 'G1_nao_admin=' || CASE WHEN v_state = '42501' THEN 'negado_ok' ELSE 'erro_' || v_state END || '; ';
  END;

  -- G6: não-admin tentando mudar o PRÓPRIO status direto no UPDATE -> barrado pelo trigger
  BEGIN
    SET LOCAL ROLE authenticated;
    UPDATE public.users SET status = 'inativo', inativado_em = now() WHERE id = u3;
    GET DIAGNOSTICS n = ROW_COUNT;
    RESET ROLE;
    v_msg := v_msg || 'G6_status_proprio=NAO_BLOQUEOU(linhas=' || n || '); ';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_txt = MESSAGE_TEXT;
    v_msg := v_msg || 'G6_status_proprio=' || CASE WHEN v_txt LIKE 'O status do usuário%' THEN 'barrado_ok' ELSE 'erro_' || v_state || '(' || left(v_txt, 60) || ')' END || '; ';
  END;

  -- G7: não-admin continua podendo mudar o próprio nome (regressão de validate_user_update)
  BEGIN
    SET LOCAL ROLE authenticated;
    UPDATE public.users SET nome = 'TESTE trava 3 renomeado' WHERE id = u3;
    GET DIAGNOSTICS n = ROW_COUNT;
    RESET ROLE;
    v_msg := v_msg || 'G7_nome_proprio=' || CASE WHEN n = 1 THEN 'ok' ELSE 'linhas_' || n END || '; ';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_txt = MESSAGE_TEXT;
    v_msg := v_msg || 'G7_nome_proprio=erro_' || v_state || '(' || left(v_txt, 60) || '); ';
  END;

  -- G3: admin inativa [ele mesmo, outro admin, uuid inexistente, u1]; só u1 deve ser inativado
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', adm1, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', adm1::text, true);
  BEGIN
    SET LOCAL ROLE authenticated;
    r := public.admin_inativar_usuarios(ARRAY[adm1, adm2, gen_random_uuid(), u1], '  teste de inativação  ');
    RESET ROLE;
    v_msg := v_msg || 'G3_resultado=' || r::text || '; ';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_txt = MESSAGE_TEXT;
    v_msg := v_msg || 'G3_resultado=erro_' || v_state || '(' || left(v_txt, 80) || '); ';
  END;

  SELECT u.status, u.inativado_em INTO v_status, v_em FROM public.users u WHERE u.id = u1;
  SELECT a.banned_until INTO v_ban FROM auth.users a WHERE a.id = u1;
  v_msg := v_msg || 'G3_u1=' || coalesce(v_status, 'null') || '/em_preenchido=' || (v_em IS NOT NULL)
                 || '/motivo=' || coalesce((SELECT inativado_motivo FROM public.users WHERE id = u1), 'null')
                 || '/banned_2999=' || coalesce((v_ban >= '2999-01-01')::text, 'null')
                 || '/audit=' || (SELECT count(*) FROM public.admin_audit_log WHERE action = 'inactivate_user' AND target_user_id = u1) || '; ';
  v_msg := v_msg || 'G3_adm1_e_adm2_continuam_ativos=' || (SELECT count(*) FROM public.users WHERE id IN (adm1, adm2) AND status = 'ativo') || '(esperado 2); ';

  -- G4: repetir -> "já está inativo"
  BEGIN
    SET LOCAL ROLE authenticated;
    r := public.admin_inativar_usuarios(ARRAY[u1]);
    RESET ROLE;
    v_msg := v_msg || 'G4_repetido=' || r::text || '; ';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;
    v_msg := v_msg || 'G4_repetido=erro_' || v_state || '; ';
  END;

  -- G5: depois de inativado, ainda não pode ser apagado
  BEGIN
    DELETE FROM auth.users WHERE id = u1;
    v_msg := v_msg || 'G5_inativo_ainda_bloqueado=NAO_BLOQUEOU; ';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;
    v_msg := v_msg || 'G5_inativo_ainda_bloqueado=' || CASE WHEN v_state = '23001' THEN 'bloqueado_ok' ELSE 'erro_' || v_state END || '; ';
  END;

  -- G8: a flag de status não vaza para fora da RPC
  v_msg := v_msg || 'G8_flag_status_apos_rpc=[' || coalesce(current_setting('app.permitir_alteracao_status_usuario', true), 'null') || ']; ';

  -- G9: invariante inativo => inativado_em (service_role pula o trigger, mas não o CHECK)
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  BEGIN
    UPDATE public.users SET status = 'inativo', inativado_em = NULL WHERE id = u3;
    v_msg := v_msg || 'G9_check_inativado_em=NAO_BLOQUEOU; ';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;
    v_msg := v_msg || 'G9_check_inativado_em=' || CASE WHEN v_state = '23514' THEN 'check_ok' ELSE 'erro_' || v_state END || '; ';
  END;

  RAISE EXCEPTION 'TESTES (rollback forçado): %', v_msg;
END
$t$;
