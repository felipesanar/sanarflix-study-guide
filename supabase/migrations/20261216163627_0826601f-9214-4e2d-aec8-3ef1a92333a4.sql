DO $$
DECLARE v_admin uuid; v_doc jsonb; v_n integer; v_prev text := current_setting('request.jwt.claim.sub',true);
BEGIN
 PERFORM set_config('request.jwt.claim.sub','',true);
 BEGIN
  PERFORM public.get_gestor_alunos_acerto_sem_tri('ac2f94a5-d33b-4547-94ed-ae4d0877fbc7','geral');
  RAISE EXCEPTION 'Teste falhou: acesso sem usuario permitido';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 SELECT user_id INTO v_admin FROM public.user_roles WHERE role='admin' LIMIT 1;
 IF v_admin IS NULL THEN RAISE EXCEPTION 'Teste requer admin existente'; END IF;
 PERFORM set_config('request.jwt.claim.sub',v_admin::text,true);
 v_doc := public.get_gestor_alunos_acerto_sem_tri('ac2f94a5-d33b-4547-94ed-ae4d0877fbc7','geral');
 SELECT jsonb_array_length(x->'alunos') INTO v_n FROM jsonb_array_elements(v_doc->'data') x WHERE x->>'simuladoId'='e7424b2f-ef76-4ca0-9d2d-0d50a81048dd';
 IF v_n IS DISTINCT FROM 95 THEN RAISE EXCEPTION '13/10: esperado 95 alunos, encontrado %',v_n; END IF;
 SELECT jsonb_array_length(x->'alunos') INTO v_n FROM jsonb_array_elements(v_doc->'data') x WHERE x->>'simuladoId'='a67d0258-fa24-435a-b7ca-99b047cbdf1f';
 IF v_n IS DISTINCT FROM 63 THEN RAISE EXCEPTION '23/10: esperado 63 alunos, encontrado %',v_n; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_doc->'data') x WHERE x->>'simuladoId'='fbba8a55-eb36-4dcf-a453-d8e301dfd721') THEN RAISE EXCEPTION 'Teste falhou: simulado com TRI no fallback'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_doc->'data') x CROSS JOIN LATERAL jsonb_array_elements(x->'alunos') a WHERE (a->>'acertoPct')::numeric NOT BETWEEN 0 AND 100) THEN RAISE EXCEPTION 'Teste falhou: percentual invalido'; END IF;
 BEGIN
  PERFORM public.get_gestor_alunos_acerto_sem_tri('ac2f94a5-d33b-4547-94ed-ae4d0877fbc7','13');
  RAISE EXCEPTION 'Teste falhou: semestre invalido aceito';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;
 PERFORM set_config('request.jwt.claim.sub',coalesce(v_prev,''),true);
END;
$$;