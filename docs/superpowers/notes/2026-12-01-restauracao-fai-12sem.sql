-- Restauração dos 95 alunos da FAI (12º semestre) apagados em 26/11/2026.
-- Fonte: schema bkp_fai_12sem_20261126 (fechado para anon/authenticated).
--
-- COMO USAR
--   v_commit := false  -> ENSAIO: faz tudo e termina com RAISE EXCEPTION (rollback total),
--                         devolvendo as contagens na mensagem de erro.
--   v_commit := true   -> EXECUÇÃO REAL: persiste. Rodar o bloco de validação logo depois.
--
-- DECISÕES
--   * Login bloqueado: banned_until = '2999-12-31' (mesmo valor de expire_temporary_accesses,
--     migration 20261117120000). NÃO usar 'infinity': o GoTrue pode não conseguir ler.
--   * auth.users/auth.identities: lista explícita de colunas (confirmed_at e identities.email são geradas).
--   * handle_new_user cria public.users só com id/email/nome; o UPDATE seguinte restaura o resto.
--     validate_user_update barra mudança de IES/semestre fora de service_role, por isso o
--     request.jwt.claims é setado na transação.
--   * NÃO restaurados de propósito: auth.sessions (342) e auth.one_time_tokens (5), efêmeros.
--   * Reapontamento da dim/snapshot só nas chaves que existem no backup (estado pré-exclusão).
--     Linhas de snapshot posteriores a 26/11 ficam como o ETL as gravou (sem vínculo): é o
--     registro verdadeiro do que aconteceu; a próxima carga do Lake religa por e-mail.
--   * INSERT ... SELECT * só é seguro se as colunas do backup = colunas atuais; o bloco
--     confere isso antes e aborta se houve drift de esquema.

-- RESULTADO (executado em produção em 01/12/2026, projeto gvqvrmkizemwsasmupmo)
--   Ensaio (v_commit=false): todas as contagens iguais ao backup, 0 divergências, rollback confirmado
--   (auth.users 8.915 antes e depois). Execução real (v_commit=true): auth.users 8.915 -> 9.010.
--   Validado: 95 users/identities, 48.753 answer_progress, 466 resultados_alunos_tri, 424 iniciados,
--   2.889 sessions, 379 caderno, dim religada 95, snapshot religado 5.130, 95 bloqueados,
--   EXCEPT contra o backup = 0 em public.users, answer_progress e resultados_alunos_tri;
--   resultados_alunos_tri da FAI por simulado = resultados_ies_tri.num_students (100/96/98/97/99);
--   simulados_finalizados órfãos: 445 -> 24; get_gestor_alunos da FAI total = 185 (90 + 95).
--
-- OBSERVAÇÃO (RESOLVIDA em 01/12/2026): idx_analytics_events_user_id e idx_page_views_user_id
--   devolviam MAIS linhas que a tabela em planos Index Only Scan (para os 95: analytics 5.218 contra
--   4.742; page_views 10.729 contra 9.343). Ao investigar, o defeito era maior: TODOS os índices de
--   page_views, analytics_events e simulados_finalizados divergiam da tabela (17 de 17 colunas
--   testadas, até as chaves primárias; ex.: simulados_finalizados 4.283 no plano padrão contra 4.068
--   reais). Correção: VACUUM (DISABLE_PAGE_SKIPPING, INDEX_CLEANUP ON, ANALYZE) nas 3 tabelas.
--   Depois: 0 colunas divergentes, contagens da tabela idênticas às de antes (nenhuma linha perdida)
--   e FAI = backup (analytics 4.742, page_views 9.343). REINDEX não foi necessário. Causa raiz não
--   provada (pg_visibility exige superusuário). Reconferir com
--   2026-12-01-verificacao-indices-vs-tabela.sql; o "24 órfãos" de simulados_finalizados era
--   inflado pelo mesmo defeito: o número real agora é 18.

DO $restore$
DECLARE
  v_commit boolean := false;
  s        text    := 'bkp_fai_12sem_20261126';
  n        bigint;
  r        record;
  v_msg    text := '';
  v_tabs   text[][] := ARRAY[
    ['answer_progress',        'answer_progress__user_id'],
    ['simulados_iniciados',    'simulados_iniciados__user_id'],
    ['user_sessions',          'user_sessions__user_id'],
    ['error_notebook_entries', 'error_notebook_entries__user_id'],
    ['resultados_alunos_tri',  'resultados_alunos_tri__student_id']
  ];
  i int;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);

  -- 0. Pré-condições
  SELECT count(*) INTO n FROM auth.users a JOIN bkp_fai_12sem_20261126._ids i ON i.id = a.id;
  IF n <> 0 THEN RAISE EXCEPTION 'abortado: % dos 95 já existem em auth.users', n; END IF;
  SELECT count(*) INTO n FROM auth.users a JOIN bkp_fai_12sem_20261126.auth_users b
    ON lower(a.email) = lower(b.email) AND a.id <> b.id;
  IF n <> 0 THEN RAISE EXCEPTION 'abortado: % e-mails já usados por outro id', n; END IF;

  -- 0b. Drift de esquema nas tabelas restauradas com SELECT *
  FOR i IN 1..array_length(v_tabs, 1) LOOP
    IF (SELECT string_agg(column_name, ',' ORDER BY ordinal_position) FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = v_tabs[i][1])
       IS DISTINCT FROM
       (SELECT string_agg(column_name, ',' ORDER BY ordinal_position) FROM information_schema.columns
         WHERE table_schema = s AND table_name = v_tabs[i][2])
    THEN RAISE EXCEPTION 'abortado: colunas de % divergem do backup', v_tabs[i][1]; END IF;
  END LOOP;

  -- 1. auth.users (dispara handle_new_user -> public.users)
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, invited_at,
    confirmation_token, confirmation_sent_at, recovery_token, recovery_sent_at,
    email_change_token_new, email_change, email_change_sent_at, last_sign_in_at,
    raw_app_meta_data, raw_user_meta_data, is_super_admin, created_at, updated_at,
    phone, phone_confirmed_at, phone_change, phone_change_token, phone_change_sent_at,
    email_change_token_current, email_change_confirm_status, banned_until,
    reauthentication_token, reauthentication_sent_at, is_sso_user, deleted_at, is_anonymous)
  SELECT
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, invited_at,
    confirmation_token, confirmation_sent_at, recovery_token, recovery_sent_at,
    email_change_token_new, email_change, email_change_sent_at, last_sign_in_at,
    raw_app_meta_data, raw_user_meta_data, is_super_admin, created_at, updated_at,
    phone, phone_confirmed_at, phone_change, phone_change_token, phone_change_sent_at,
    email_change_token_current, email_change_confirm_status,
    '2999-12-31 00:00:00+00'::timestamptz,
    reauthentication_token, reauthentication_sent_at, is_sso_user, deleted_at, is_anonymous
  FROM bkp_fai_12sem_20261126.auth_users;
  GET DIAGNOSTICS n = ROW_COUNT; v_msg := v_msg || 'auth.users=' || n || '; ';

  -- 2. auth.identities
  INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at, id)
  SELECT provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at, id
  FROM bkp_fai_12sem_20261126.auth_identities__user_id;
  GET DIAGNOSTICS n = ROW_COUNT; v_msg := v_msg || 'identities=' || n || '; ';

  -- 3. public.users: completar o que o trigger não preenche
  UPDATE public.users u SET
    nome = b.nome, id_ies = b.id_ies, semestre = b.semestre,
    semestre_updated_at = b.semestre_updated_at, telefone = b.telefone,
    telefone_updated_at = b.telefone_updated_at, matricula_ra = b.matricula_ra
  FROM bkp_fai_12sem_20261126.public_users b WHERE u.id = b.id;
  GET DIAGNOSTICS n = ROW_COUNT; v_msg := v_msg || 'public.users=' || n || '; ';

  -- 4. Fatos
  FOR i IN 1..array_length(v_tabs, 1) LOOP
    EXECUTE format('INSERT INTO public.%I SELECT * FROM %I.%I ON CONFLICT DO NOTHING', v_tabs[i][1], s, v_tabs[i][2]);
    GET DIAGNOSTICS n = ROW_COUNT; v_msg := v_msg || v_tabs[i][1] || '=' || n || '; ';
  END LOOP;

  -- 5. Reapontar colunas zeradas por SET NULL (somente onde ainda está nulo)
  UPDATE public.dim_aluno_b2b d SET academy_user_id = b.academy_user_id, match_metodo = b.match_metodo
  FROM bkp_fai_12sem_20261126.dim_aluno_b2b__academy_user_id b
  WHERE d.sanarflix_user_id = b.sanarflix_user_id AND d.academy_user_id IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT; v_msg := v_msg || 'dim relink=' || n || '; ';

  UPDATE public.dim_aluno_b2b_snapshot d SET academy_user_id = b.academy_user_id, match_metodo = b.match_metodo
  FROM bkp_fai_12sem_20261126.dim_aluno_b2b_snapshot__academy_user_id b
  WHERE d.snapshot_date = b.snapshot_date AND d.sanarflix_user_id = b.sanarflix_user_id AND d.academy_user_id IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT; v_msg := v_msg || 'snapshot relink=' || n || '; ';

  UPDATE public.analytics_events t SET user_id = b.user_id
  FROM bkp_fai_12sem_20261126.analytics_events__user_id b WHERE t.id = b.id AND t.user_id IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT; v_msg := v_msg || 'analytics relink=' || n || '; ';

  UPDATE public.page_views t SET user_id = b.user_id
  FROM bkp_fai_12sem_20261126.page_views__user_id b WHERE t.id = b.id AND t.user_id IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT; v_msg := v_msg || 'page_views relink=' || n || '; ';

  -- 6. Validação interna: nenhuma linha do backup pode ficar de fora
  SELECT count(*) INTO n FROM (SELECT * FROM bkp_fai_12sem_20261126.answer_progress__user_id
                               EXCEPT SELECT * FROM public.answer_progress) x;
  v_msg := v_msg || 'ap_divergentes=' || n || '; ';
  SELECT count(*) INTO n FROM (SELECT * FROM bkp_fai_12sem_20261126.resultados_alunos_tri__student_id
                               EXCEPT SELECT * FROM public.resultados_alunos_tri) x;
  v_msg := v_msg || 'tri_divergentes=' || n || '; ';
  SELECT count(*) INTO n FROM auth.users a JOIN bkp_fai_12sem_20261126._ids i ON i.id = a.id
    WHERE a.banned_until > now() + interval '100 years';
  v_msg := v_msg || 'bloqueados=' || n || '; ';
  SELECT count(*) INTO n FROM auth.users; v_msg := v_msg || 'auth.users_total=' || n || '; ';

  IF NOT v_commit THEN
    RAISE EXCEPTION 'ENSAIO OK (rollback): %', v_msg;
  END IF;
END
$restore$;
