-- get_gestor_aluno: ficha do aluno estourava o statement_timeout (8s) em IES
-- grandes com muitos simulados (Paracatu: 12 simulados, ~299 mil respostas).
-- Causa: para a ficha de UM aluno, `ultima_fb` lia todas as respostas da IES
-- e `areas_ies` juntava cada resposta com questoes_simulado.
-- Mudanças (contrato de saída, guardas e regras INALTERADOS):
--   * coorte/alunos materializados uma vez;
--   * ultima_fb parte dos pares da coorte e sonda answer_progress por EXISTS;
--   * areas_ies agrega por question_id antes de juntar com questoes_simulado.
-- A migration compara a versão nova com a anterior numa amostra e aborta se
-- houver diferença, se uma guarda de acesso falhar ou se continuar lenta.

ALTER FUNCTION public.get_gestor_aluno(uuid, uuid, uuid[]) RENAME TO get_gestor_aluno_antiga_tmp;

CREATE OR REPLACE FUNCTION public.get_gestor_aluno(p_ies_id uuid, p_aluno_id uuid, p_simulados uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid    uuid := auth.uid();
  v_ies    uuid;
  v_result jsonb;
BEGIN
  IF NOT (
       has_role(v_uid,'admin'::app_role)
    OR has_role(v_uid,'gestor'::app_role)
    OR has_role(v_uid,'gestor_grupo'::app_role)
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  -- resolucao de v_ies (ainda NAO autoriza)
  IF p_ies_id IS NOT NULL THEN
    v_ies := p_ies_id;
  ELSE
    SELECT u.id_ies INTO v_ies FROM public.users u WHERE u.id = v_uid;
    IF v_ies IS NULL THEN
      v_ies := (public.get_accessible_ies(v_uid))[1];
    END IF;
  END IF;
  IF v_ies IS NULL THEN
    RAISE EXCEPTION 'IES not resolved';
  END IF;

  -- autorizacao da IES RESOLVIDA, por papel (achado 15/card 119, substitui
  -- public.user_can_access_ies -- gestor puro so acessa users.id_ies, nunca
  -- get_accessible_ies, mesmo com user_groups orfao).
  IF NOT public.gestor_pode_acessar_ies(v_ies) THEN
    RAISE EXCEPTION 'Permission denied: cannot access this IES';
  END IF;

  IF p_aluno_id IS NULL THEN
    RAISE EXCEPTION 'aluno_obrigatorio' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = p_aluno_id
      AND u.id_ies = v_ies
      AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = u.id)
  ) THEN
    RAISE EXCEPTION 'aluno_nao_encontrado' USING ERRCODE = '42501';
  END IF;

  WITH sims AS (
    SELECT sa.id, sa.nome,
           COALESCE(sa.data_realizacao, sa.data_encerramento, sa.data_liberacao, sa.created_at) AS data_ref
    FROM (SELECT * FROM public.simulados_admin WHERE type = 'simulado_enamed') sa
    WHERE v_ies = ANY (sa.ies_ids)
      AND sa.simulado_pai_id IS NULL
      AND sa.status IN ('ativo','encerrado')
      AND (
        sa.liberacao_desempenho = 'imediato'
        OR (sa.liberacao_desempenho = 'agendado'
            AND sa.data_liberacao_desempenho IS NOT NULL
            AND sa.data_liberacao_desempenho <= now())
        OR (sa.liberacao_desempenho = 'ao_encerrar'
            AND (sa.status = 'encerrado'
                 OR (sa.data_encerramento IS NOT NULL AND sa.data_encerramento <= now())))
      )
      AND (p_simulados IS NULL OR array_length(p_simulados,1) IS NULL OR sa.id = ANY (p_simulados))
  ),
  sims_ord AS (
    SELECT s.*, row_number() OVER (ORDER BY s.data_ref NULLS LAST, s.nome) AS ord FROM sims s
  ),
  grupo AS (
    SELECT sa.id AS simulado_id, COALESCE(sa.simulado_pai_id, sa.id) AS pai_id
    FROM (SELECT * FROM public.simulados_admin WHERE type = 'simulado_enamed') sa
    WHERE COALESCE(sa.simulado_pai_id, sa.id) IN (SELECT id FROM sims)
  ),
  -- Fase 5: pares (aluno, simulado) da IES (todos os semestres), com o contexto
  -- congelado do par; ids incluem os simulados filhos.
  coorte AS MATERIALIZED (
    SELECT c.user_id, c.simulado_id, c.semestre, c.inativo
    FROM public.gestor_coorte_simulado(v_ies, NULL::int[], ARRAY(SELECT g.simulado_id FROM grupo g)) c
  ),
  -- Fase 5: roster da IES = gestor_roster_recorte (todos os semestres); user_roles mantido.
  alunos AS MATERIALIZED (
    SELECT u.id, u.nome, u.semestre
    FROM public.users u
    WHERE NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = u.id)
      AND u.id IN (SELECT r.user_id
                   FROM public.gestor_roster_recorte(v_ies, NULL::int[], ARRAY(SELECT g.simulado_id FROM grupo g)) r)
  ),
  -- Fase 5: dados do aluno consultado direto de users (a guarda acima já garante
  -- id_ies = v_ies e ausência de papel); vale também para aluno inativo.
  aluno_alvo AS (
    SELECT u.nome, u.semestre, (u.status <> 'ativo') AS inativo
    FROM public.users u WHERE u.id = p_aluno_id
  ),
  ultima AS (
    SELECT DISTINCT ON (sf.user_id, g.pai_id) sf.user_id, g.pai_id, sf.simulado_id
    FROM public.simulados_finalizados sf
    JOIN grupo g ON g.simulado_id = sf.simulado_id
    WHERE sf.user_id IN (SELECT id FROM alunos)
      AND (sf.user_id, sf.simulado_id) IN (SELECT c.user_id, c.simulado_id FROM coorte c)
    ORDER BY sf.user_id, g.pai_id, sf.finalizado_em DESC NULLS LAST
  ),
  -- Reserva por answer_progress: parte dos pares (aluno, simulado) da coorte e
  -- sonda answer_progress UMA vez por par, em vez de ler todas as respostas da
  -- IES (era a maior parte do tempo). Mesmo conjunto de pares de antes.
  ultima_fb AS (
    SELECT DISTINCT ON (c.user_id, g.pai_id) c.user_id, g.pai_id, c.simulado_id
    FROM coorte c
    JOIN grupo g ON g.simulado_id = c.simulado_id
    JOIN (SELECT * FROM public.simulados_admin WHERE type = 'simulado_enamed') sa_ord ON sa_ord.id = c.simulado_id
    WHERE c.user_id IN (SELECT id FROM alunos)
      AND NOT EXISTS (SELECT 1 FROM ultima u WHERE u.user_id = c.user_id AND u.pai_id = g.pai_id)
      AND EXISTS (SELECT 1 FROM public.answer_progress ap
                   WHERE ap.user_id = c.user_id AND ap.simulado = c.simulado_id)
    ORDER BY c.user_id, g.pai_id, sa_ord.created_at DESC NULLS LAST
  ),
  tentativas AS (SELECT * FROM ultima UNION ALL SELECT * FROM ultima_fb),
  tri_raw AS (
    SELECT COALESCE(sa.simulado_pai_id, sa.id) AS pai_id, r.student_id, r.score_proprio, r.num_correct
    FROM public.resultados_alunos_tri r
    JOIN (SELECT * FROM public.simulados_admin WHERE type = 'simulado_enamed') sa ON sa.id = r.simulado_id
    WHERE r.college_id = v_ies
      AND COALESCE(sa.simulado_pai_id, sa.id) IN (SELECT id FROM sims)
  ),
  -- gap 112: UMA linha por (student_id, pai_id) ANTES de qualquer max/contagem.
  -- Critério de desempate CANÔNICO (igual ao de get_gestor_visao_geral e ao de
  -- get_gestor_alunos): MAIOR score_proprio por (student_id, pai_id). NULLS LAST
  -- é OBRIGATÓRIO aqui: esta função NÃO filtra score_proprio IS NOT NULL em
  -- tri_raw -- precisa preservar a linha pendente quando é a ÚNICA para aquele
  -- (aluno, pai), para não regredir o achado 4 (aguardando_resultado).
  tri AS (
    SELECT DISTINCT ON (tr.student_id, tr.pai_id)
           tr.pai_id, tr.student_id, tr.score_proprio, tr.num_correct
    FROM tri_raw tr
    ORDER BY tr.student_id, tr.pai_id, tr.score_proprio DESC NULLS LAST
  ),
  -- Área crítica da IES: agrega por questão ANTES de juntar com
  -- questoes_simulado (mesmo conjunto de tentativas, mesmo resultado).
  areas_ies AS (
    SELECT q.grande_area AS area, sum(x.total) AS total, sum(x.acertos) AS acertos
    FROM (
      SELECT ap.question_id, count(*) AS total, count(*) FILTER (WHERE ap.correct) AS acertos
      FROM tentativas t
      JOIN public.answer_progress ap ON ap.user_id = t.user_id AND ap.simulado = t.simulado_id
      GROUP BY ap.question_id
    ) x
    JOIN public.questoes_simulado q ON q.id = x.question_id
    WHERE COALESCE(q.anulada,false) = false AND q.grande_area IS NOT NULL
    GROUP BY q.grande_area
  ),
  linha AS (
    SELECT s.id AS pai_id, s.nome, s.data_ref, s.ord,
           EXISTS (SELECT 1 FROM tentativas t WHERE t.user_id = p_aluno_id AND t.pai_id = s.id) AS participou,
           (SELECT count(*) FILTER (WHERE ap.correct)
              FROM tentativas t
              JOIN public.answer_progress ap ON ap.user_id = t.user_id AND ap.simulado = t.simulado_id
              JOIN public.questoes_simulado q ON q.id = ap.question_id
             WHERE t.user_id = p_aluno_id AND t.pai_id = s.id AND COALESCE(q.anulada,false) = false) AS acertos_calc,
           (SELECT max(tr.score_proprio) FROM tri tr WHERE tr.student_id = p_aluno_id AND tr.pai_id = s.id) AS proficiencia,
           (SELECT count(*) FROM tri tr WHERE tr.pai_id = s.id AND tr.score_proprio IS NOT NULL) AS n_total,
           (SELECT count(*) FROM tri tr WHERE tr.pai_id = s.id AND tr.score_proprio >
                   COALESCE((SELECT max(t2.score_proprio) FROM tri t2 WHERE t2.student_id = p_aluno_id AND t2.pai_id = s.id), -1)) AS n_acima,
           -- Fase 5: semestre do par na coorte; prefere o simulado (filho) da tentativa, depois o pai.
           (SELECT c.semestre
              FROM coorte c JOIN grupo g ON g.simulado_id = c.simulado_id
             WHERE c.user_id = p_aluno_id AND g.pai_id = s.id
             ORDER BY (c.simulado_id = (SELECT t.simulado_id FROM tentativas t
                                         WHERE t.user_id = p_aluno_id AND t.pai_id = s.id LIMIT 1)) DESC NULLS LAST,
                      (c.simulado_id = s.id) DESC, c.simulado_id
             LIMIT 1) AS semestre_na_data
    FROM sims_ord s
  ),
  linha_var AS (
    SELECT l.*,
           l.proficiencia - lag(l.proficiencia) OVER (ORDER BY l.ord) AS variacao
    FROM linha l
  )
  SELECT jsonb_build_object(
    'data', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id',           p_aluno_id,
               'nome',         (SELECT a.nome FROM aluno_alvo a),
               'semestre',     (SELECT a.semestre FROM aluno_alvo a),
               'inativo',      (SELECT a.inativo FROM aluno_alvo a),
               'semestreNaData', lv.semestre_na_data,
               'simuladoId',   lv.pai_id,
               'simuladoNome', lv.nome,
               'simuladoData', to_char(lv.data_ref AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
               'participou',   lv.participou,
               'acertos',      CASE WHEN lv.participou THEN lv.acertos_calc END,
               'proficiencia', CASE WHEN lv.proficiencia IS NULL THEN NULL
                                    ELSE round(lv.proficiencia::numeric, 1) END,
               'situacao',     CASE WHEN NOT lv.participou           THEN 'nao_participou'
                                    WHEN lv.proficiencia IS NULL     THEN 'aguardando_resultado'
                                    WHEN lv.proficiencia >= 60       THEN 'proficiente'
                                    ELSE 'abaixo_do_limiar' END,
               'posicao',      CASE WHEN lv.proficiencia IS NOT NULL AND lv.n_total > 0
                                    THEN jsonb_build_object(
                                           'lugar',     lv.n_acima + 1,
                                           'total',     lv.n_total,
                                           'percentil', round(100.0 * (lv.n_total - lv.n_acima) / lv.n_total, 0))
                               END,
               'acertoPorArea', CASE WHEN lv.participou THEN COALESCE((
                                  SELECT jsonb_agg(jsonb_build_object(
                                           'area',      x.area,
                                           'acertoPct', round(100.0 * x.acertos / NULLIF(x.total,0), 0),
                                           'critica',   COALESCE((SELECT (100.0 * ai.acertos / NULLIF(ai.total,0)) < 30
                                                                  FROM areas_ies ai WHERE ai.area = x.area), false)
                                         ) ORDER BY x.area)
                                  FROM (
                                    SELECT q.grande_area AS area,
                                           count(*) AS total,
                                           count(*) FILTER (WHERE ap.correct) AS acertos
                                    FROM tentativas t
                                    JOIN public.answer_progress ap ON ap.user_id = t.user_id AND ap.simulado = t.simulado_id
                                    JOIN public.questoes_simulado q ON q.id = ap.question_id
                                    WHERE t.user_id = p_aluno_id AND t.pai_id = lv.pai_id
                                      AND COALESCE(q.anulada,false) = false AND q.grande_area IS NOT NULL
                                    GROUP BY q.grande_area
                                  ) x), '[]'::jsonb) END,
               'variacao',     CASE WHEN lv.variacao IS NULL THEN NULL ELSE round(lv.variacao::numeric, 1) END
             ) ORDER BY lv.ord)
      FROM linha_var lv), '[]'::jsonb),
    'meta', jsonb_build_object(
      'periodo',      COALESCE((SELECT to_char(min(s.data_ref),'DD/MM/YYYY') || ' — ' || to_char(max(s.data_ref),'DD/MM/YYYY')
                                FROM sims_ord s), 'sem simulado na seleção'),
      'fonte',        'resultados_alunos_tri · answer_progress · questoes_simulado · simulados_admin · users',
      'atualizadoEm', to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'criterio',    'Proficiência = score_proprio (0–100); proficiente >= 60. Quando o simulado tem 2+ "filhos" (simulados-irmãos) com resultado, considera a MELHOR tentativa do aluno por filho (maior score_proprio), a mesma linha que a tabela de alunos mostra. Aluno que não participou: participou=false e todas as métricas null, nunca 0. Aluno que participou e ainda não tem nota TRI processada: situacao=aguardando_resultado e proficiencia null (não é abaixo do limiar). Posição calculada só entre alunos com proficiência no mesmo simulado. Variação = diferença de proficiência em relação ao simulado imediatamente anterior da seleção; null quando falta um dos dois valores. acertoPorArea em % de acerto, questão anulada ignorada.',
      'partial',     (SELECT count(*) FROM linha_var WHERE participou AND proficiencia IS NULL) > 0,
      'lowSample',   COALESCE((SELECT max(lv.n_total) FROM linha_var lv), 0) < 10
    )
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_gestor_aluno(uuid, uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_gestor_aluno(uuid, uuid, uuid[]) TO authenticated, service_role;

-- Conferência antigo × novo + guardas + tempo. Só roda onde os dados de
-- referência existem (em banco vazio/replay, não faz nada).
DO $t$
DECLARE
  v_admin uuid := 'bba141aa-ef45-457a-949e-648d31d4eec5';
  v_par   uuid := 'd86c32ba-2d09-4c7e-a426-1d981ec7b595';
  v_val   uuid := 'ac2f94a5-d33b-4547-94ed-ae4d0877fbc7';
  v_sim_val uuid := 'a67d0258-fa24-435a-b7ca-99b047cbdf1f';
  v_sims uuid[] := ARRAY[
    '141b2554-eed7-4003-b872-109bb0311c11','21c9af65-0222-4da2-b5cb-0220795ed5f5',
    '55926f94-075a-45dc-9e6c-86e56ad34b13','5cd72677-789c-4096-a208-2731826b4c14',
    '5eb57704-f625-4430-9bf0-c30448aa6e88','71982237-2cd6-4d80-8d1e-4e289df92ebb',
    '89513f46-2622-4dcb-9531-ba4db9618c30','9820c45a-cd8a-490d-bbc0-6eeed967dced',
    'a67d0258-fa24-435a-b7ca-99b047cbdf1f','a8638b83-a7b7-4139-bdac-aec319470683',
    'c76f6fb7-1ded-4515-9b53-b916ac574ce3','e6cd87a3-7df8-456a-8e62-ec1d697b8278']::uuid[];
  r record; t0 timestamptz; a jsonb; b jsonb; d numeric;
  n int := 0; ms_old numeric := 0; ms_new numeric := 0; max_new numeric := 0;
  v_ok boolean; v_gestor uuid; v_aluno_val uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = v_admin AND role = 'admin')
     OR NOT EXISTS (SELECT 1 FROM public.ies WHERE id = v_par)
     OR NOT EXISTS (SELECT 1 FROM public.ies WHERE id = v_val) THEN
    RETURN;
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  FOR r IN
    SELECT * FROM (
      (SELECT v_par AS ies, u.id AS aluno, v_sims AS sims FROM public.users u
        WHERE u.id = '80e60116-80d2-42a8-8e12-c88889e0f245')
      UNION ALL
      (SELECT v_par, u.id, v_sims FROM public.users u
        WHERE u.id_ies = v_par
          AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = u.id)
          AND EXISTS (SELECT 1 FROM public.resultados_alunos_tri t WHERE t.student_id = u.id AND t.simulado_id = ANY (v_sims))
        ORDER BY md5(u.id::text) LIMIT 1)
      UNION ALL
      (SELECT v_par, u.id, v_sims[1:2] FROM public.users u
        WHERE u.id_ies = v_par
          AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = u.id)
        ORDER BY md5(u.id::text) LIMIT 4)
      UNION ALL
      (SELECT v_val, u.id, ARRAY[v_sim_val] FROM public.users u
        WHERE u.id_ies = v_val
          AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = u.id)
          AND EXISTS (SELECT 1 FROM public.simulados_finalizados sf WHERE sf.user_id = u.id AND sf.simulado_id = v_sim_val)
        ORDER BY md5(u.id::text) LIMIT 3)
      UNION ALL
      (SELECT v_val, u.id, ARRAY[v_sim_val] FROM public.users u
        WHERE u.id_ies = v_val
          AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = u.id)
          AND NOT EXISTS (SELECT 1 FROM public.simulados_finalizados sf WHERE sf.user_id = u.id AND sf.simulado_id = v_sim_val)
          AND EXISTS (SELECT 1 FROM public.answer_progress ap WHERE ap.user_id = u.id AND ap.simulado = v_sim_val)
        ORDER BY md5(u.id::text) LIMIT 2)
      UNION ALL
      (SELECT v_val, u.id, NULL::uuid[] FROM public.users u
        WHERE u.id_ies = v_val
          AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = u.id)
          AND EXISTS (SELECT 1 FROM public.simulados_finalizados sf WHERE sf.user_id = u.id)
        ORDER BY md5(u.id::text) LIMIT 1)
    ) c
  LOOP
    t0 := clock_timestamp();
    a := public.get_gestor_aluno_antiga_tmp(r.ies, r.aluno, r.sims);
    ms_old := ms_old + 1000 * extract(epoch FROM clock_timestamp() - t0);
    t0 := clock_timestamp();
    b := public.get_gestor_aluno(r.ies, r.aluno, r.sims);
    d := 1000 * extract(epoch FROM clock_timestamp() - t0);
    ms_new := ms_new + d; max_new := greatest(max_new, d);
    IF a IS DISTINCT FROM b THEN
      RAISE EXCEPTION 'get_gestor_aluno: resultado diferente do anterior (ies %, aluno %)', r.ies, r.aluno;
    END IF;
    n := n + 1;
    v_aluno_val := CASE WHEN r.ies = v_val THEN r.aluno ELSE v_aluno_val END;
  END LOOP;

  IF n < 5 THEN
    RAISE EXCEPTION 'get_gestor_aluno: amostra insuficiente (% casos)', n;
  END IF;
  IF max_new > 2000 THEN
    RAISE EXCEPTION 'get_gestor_aluno: ainda lenta (casos %, antes % ms, depois % ms, pior caso % ms)',
      n, round(ms_old), round(ms_new), round(max_new);
  END IF;

  -- guarda: aluno de outra IES
  v_ok := false;
  BEGIN PERFORM public.get_gestor_aluno(v_par, v_aluno_val, v_sims);
  EXCEPTION WHEN OTHERS THEN v_ok := true; END;
  IF NOT v_ok THEN RAISE EXCEPTION 'get_gestor_aluno: aceitou aluno de outra IES'; END IF;

  -- guarda: gestor de outra IES
  SELECT ur.user_id INTO v_gestor
    FROM public.user_roles ur JOIN public.users u ON u.id = ur.user_id
   WHERE ur.role = 'gestor' AND u.id_ies IS NOT NULL AND u.id_ies <> v_par
     AND NOT EXISTS (SELECT 1 FROM public.user_roles x WHERE x.user_id = ur.user_id AND x.role IN ('admin','gestor_grupo'))
   LIMIT 1;
  IF v_gestor IS NOT NULL THEN
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_gestor, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', v_gestor::text, true);
    v_ok := false;
    BEGIN PERFORM public.get_gestor_aluno(v_par, '80e60116-80d2-42a8-8e12-c88889e0f245', v_sims);
    EXCEPTION WHEN OTHERS THEN v_ok := true; END;
    IF NOT v_ok THEN RAISE EXCEPTION 'get_gestor_aluno: aceitou gestor de outra IES'; END IF;
  END IF;

  -- guarda: sem login
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  v_ok := false;
  BEGIN PERFORM public.get_gestor_aluno(v_par, '80e60116-80d2-42a8-8e12-c88889e0f245', v_sims);
  EXCEPTION WHEN OTHERS THEN v_ok := true; END;
  IF NOT v_ok THEN RAISE EXCEPTION 'get_gestor_aluno: aceitou chamada sem login'; END IF;

  EXECUTE format('COMMENT ON FUNCTION public.get_gestor_aluno(uuid, uuid, uuid[]) IS %L',
    format('Ficha do aluno (Portal do Gestor). Otimizada em 23/12/2026: %s casos identicos a versao anterior; tempo somado antes %s ms, depois %s ms, pior caso %s ms; gestor de outra IES testado: %s.',
           n, round(ms_old), round(ms_new), round(max_new), (v_gestor IS NOT NULL)));
END
$t$;

DROP FUNCTION public.get_gestor_aluno_antiga_tmp(uuid, uuid, uuid[]);