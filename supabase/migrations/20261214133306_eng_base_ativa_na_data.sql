-- eng_base_ativa_na_data(p_ies, p_data): a base ativa de uma IES em uma data (a "foto" daquele dia).
--
-- Contexto: o card "Base ativa" do Engajamento do gestor mostrava só a base de HOJE (eng_base_ativa lê
-- dim_aluno_b2b.status_atual = 'ativo', sem data). As IES pagam por mês pelo número de alunos ativos e
-- consultam esse número no card, então ele precisa responder ao período filtrado: vale a foto do último dia.
--
-- Devolve as mesmas colunas de eng_base_ativa (sanarflix_user_id, id_ies, nome, email, semestre). A fonte
-- depende da data, na ordem:
--   1. p_data nula ou >= hoje (America/Sao_Paulo) -> eng_base_ativa(p_ies), sem nenhuma mudança (zero regressão);
--   2. existe foto em dim_aluno_b2b_snapshot naquele dia -> a foto, com o mesmo filtro de eng_base_ativa
--      (perfil 'aluno', status_atual 'ativo', semestre de 1 a 12). Perfil, semestre e IES são os DA DATA, e
--      os alunos que já saíram do Lake continuam lá. Há foto diária desde 01/10/2026 (faltam 02, 03 e 04/10);
--   3. sem foto (antes de 01/10/2026, ou os 3 dias que faltam) -> dim_aluno_b2b com algum intervalo de
--      b2b_question_access_intervals cobrindo o dia (comparado no dia de São Paulo, extremos incluídos), com o
--      mesmo filtro de perfil e semestre e SEM status_atual (ele é o de hoje). Aqui perfil, semestre e IES são
--      os de hoje, e ficam de fora os alunos que já saíram do Lake (~0,3% medido contra as fotos). O EXISTS
--      conta cada aluno uma vez, mesmo com os intervalos sobrepostos (437 pares em 14/12/2026).
--
-- STABLE e SECURITY INVOKER, como eng_base_ativa: só é chamada de dentro das RPCs (SECURITY DEFINER) do
-- Engajamento. Sem acesso direto de PUBLIC, anon ou authenticated.

CREATE OR REPLACE FUNCTION public.eng_base_ativa_na_data(p_ies uuid, p_data date)
RETURNS TABLE (sanarflix_user_id text, id_ies uuid, nome text, email text, semestre smallint)
LANGUAGE sql STABLE SET search_path = public, pg_temp
AS $$
  -- 1. hoje (ou depois, ou data nula): a base atual
  SELECT b.sanarflix_user_id, b.id_ies, b.nome, b.email, b.semestre
  FROM public.eng_base_ativa(p_ies) b
  WHERE p_data IS NULL OR p_data >= public.eng_hoje()

  UNION ALL

  -- 2. dia com foto
  SELECT s.sanarflix_user_id, s.id_ies, btrim(s.nome), s.email_normalizado, s.semestre_atual
  FROM public.dim_aluno_b2b_snapshot s
  WHERE p_data < public.eng_hoje()
    AND s.snapshot_date = p_data
    AND (p_ies IS NULL OR s.id_ies = p_ies)
    AND lower(btrim(s.perfil)) = 'aluno'
    AND s.status_atual = 'ativo'
    AND s.semestre_atual BETWEEN 1 AND 12

  UNION ALL

  -- 3. dia sem foto: pelos intervalos de acesso
  SELECT d.sanarflix_user_id, d.id_ies, btrim(d.nome), d.email_normalizado, d.semestre_atual
  FROM public.dim_aluno_b2b d
  WHERE p_data < public.eng_hoje()
    AND NOT EXISTS (SELECT 1 FROM public.dim_aluno_b2b_snapshot s WHERE s.snapshot_date = p_data)
    AND (p_ies IS NULL OR d.id_ies = p_ies)
    AND lower(btrim(d.perfil)) = 'aluno'
    AND d.semestre_atual BETWEEN 1 AND 12
    AND EXISTS (
      SELECT 1 FROM public.b2b_question_access_intervals i
      WHERE i.sanarflix_user_id = d.sanarflix_user_id
        AND (i.valid_from  AT TIME ZONE 'America/Sao_Paulo')::date <= p_data
        AND (i.valid_until AT TIME ZONE 'America/Sao_Paulo')::date >= p_data
    )
$$;

-- tabela/função nova nasce com privilégio total para anon e authenticated (default ACL do Supabase)
REVOKE ALL ON FUNCTION public.eng_base_ativa_na_data(uuid, date) FROM PUBLIC, anon, authenticated;
