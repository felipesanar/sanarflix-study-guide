-- Verificação: o que o ÍNDICE devolve é igual ao que a TABELA tem? (somente leitura)
--
-- Para cada coluna indexada de page_views, analytics_events e simulados_finalizados, conta
--   (a) pela tabela   : seq scan, sem nenhum índice;
--   (b) pelo índice   : index-only scan forçado (é o plano que superestimava).
-- Se (b) > (a), o índice/mapa de visibilidade está mentindo e qualquer tela que conte por esse
-- caminho infla o número.
--
-- Termina SEMPRE com RAISE EXCEPTION para devolver o relatório (nada é escrito).
--
-- QUANDO RODAR: depois de qualquer carga ou exclusão em massa nessas tabelas, e como checagem de
-- rotina semanal enquanto a causa raiz não for provada.
-- CONSERTO (01/12/2026, funcionou sem REINDEX): uma chamada POR TABELA, fora de transação:
--   VACUUM (DISABLE_PAGE_SKIPPING, INDEX_CLEANUP ON, ANALYZE) public.<tabela>;
--
-- HISTÓRICO: 01/12/2026 antes do VACUUM = 17 de 17 colunas divergentes (ex.: simulados_finalizados
--   4.283 pelo índice contra 4.068 reais; page_views +1.495 a +2.774; analytics_events +2.385 a +2.978).
--   Depois do VACUUM = 0 divergentes, contagens da tabela inalteradas.
DO $chk$
DECLARE
  spec text[][] := ARRAY[
    ['simulados_finalizados','id'],['simulados_finalizados','user_id'],['simulados_finalizados','simulado_id'],
    ['simulados_finalizados','finalizado_em'],['simulados_finalizados','liberado_novamente'],['simulados_finalizados','tentativa_numero'],
    ['page_views','id'],['page_views','user_id'],['page_views','ies_id'],['page_views','created_at'],['page_views','page_path'],
    ['analytics_events','id'],['analytics_events','user_id'],['analytics_events','ies_id'],['analytics_events','created_at'],['analytics_events','event_name'],['analytics_events','event_category']
  ];
  i int; h bigint; x bigint; out text := ''; ndiv int := 0;
BEGIN
  FOR i IN 1..array_length(spec, 1) LOOP
    PERFORM set_config('enable_seqscan', 'on', true); PERFORM set_config('enable_indexscan', 'off', true);
    PERFORM set_config('enable_indexonlyscan', 'off', true); PERFORM set_config('enable_bitmapscan', 'off', true);
    EXECUTE format('select count(%I) from public.%I', spec[i][2], spec[i][1]) INTO h;
    PERFORM set_config('enable_seqscan', 'off', true); PERFORM set_config('enable_indexscan', 'on', true);
    PERFORM set_config('enable_indexonlyscan', 'on', true); PERFORM set_config('enable_bitmapscan', 'off', true);
    EXECUTE format('select count(%I) from public.%I', spec[i][2], spec[i][1]) INTO x;
    IF h <> x THEN ndiv := ndiv + 1; END IF;
    out := out || spec[i][1] || '.' || spec[i][2] || ' tabela=' || h || ' indice=' || x
           || CASE WHEN h <> x THEN ' <<< DIVERGE(' || (x - h) || ')' ELSE '' END || E'\n';
  END LOOP;
  RAISE EXCEPTION E'VERIFICACAO somente leitura: % colunas divergentes\n%', ndiv, out;
END
$chk$;
